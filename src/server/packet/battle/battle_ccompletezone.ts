import { CmdID } from '../../../data/CmdID';

import CCompleteZone from '../../../data/def/battle/ccompletezone';
import SCompleteZone from '../../../data/def/battle/scompletezone';
import SUnlockFunc from '../../../data/def/notify/sunlockfunc';
import SEnterDungeon from '../../../server/import/battle/senterdungeon';
import SOpenDungeonList from '../../../server/import/battle/sopendungeonlist';
import { Floors, FloorByScene, GetProgress, SetProgress, UnlockedFunctions } from '../../../data/common/Progress/Progress';

// Клиент присылает floorId = id сцены (например 10003), а в ответ ждёт:
//   zoneId      — id СЛЕДУЮЩЕГО этажа сюжета (< 5000 => «основная линия», иначе «побочная»)
//   currentZone — id пройденного этажа (запись в cdungeonselectmainline)
// Раньше сервер возвращал id сцены, клиент принимал его за побочное задание,
// окно итогов падало — и загрузка висела бесконечно.
export default async function(socket:any, rawData:Buffer) {
    const client_message= CCompleteZone.Unmarshal(rawData);
    if (await CompleteSideStage(socket, client_message.floorId)) return;
    await CompleteZone(socket, client_message.floorId, client_message.outPoint);
    socket.inDungeonScene = 0; // этаж пройден: «Leave» в окне итогов — обычный возврат, не «Домой» (battle_centermaincity.ts)
}

// Этап Intangible Memory (Progress/SideQuest.ts): окно итогов этапа и выбор следующего. Последний этап (60006) игра
// заканчивает вместе с возвратом в город — его награда уходит в sentermaincity (battle_centermaincity.ts, sideReward)
async function CompleteSideStage(socket: any, scene: number): Promise<boolean> {
    const done = await require('../../../data/common/Progress/SideQuest').Complete(socket, scene);
    if (!done) return false;
    if (done.last) { socket.sideReward = done.firstPass; return true; }
    const loot = require('../../../data/common/Progress/FloorLoot').Take(socket);
    socket.send(CmdID.battle.scompletezone, SCompleteZone.Marshal({
        zoneId: done.next, currentZone: done.stage, money: loot.money, firstPassAward: done.firstPass, exploreAwards: loot.exploreAwards,
        topMessage: { messageId: 0, parameters: [] },
    }));
    socket.inDungeonScene = 0;
    return true;
}

// Этаж пройден (игрок дошёл до выхода). Вызывается и сервером сам — см. ZoneAutoComplete.ts
export async function CompleteZone(socket:any, floorId:number, outPoint:number) {
    const client_message = { floorId, outPoint };

    const { current, zoneId, currentZone, newFuncs, firstPass, teleport } = await MarkPassed(socket, client_message.floorId, client_message.outPoint);

    // «Трофеи» этажа: что получено в боях и сундуках (FloorLoot.ts)
    const loot = require('../../../data/common/Progress/FloorLoot').Take(socket);
    SCompleteZone.DefaultData.money = []; SCompleteZone.DefaultData.firstPassAward = []; SCompleteZone.DefaultData.exploreAwards = [];
    socket.send(CmdID.battle.scompletezone,
        SCompleteZone.Marshal({
            zoneId: zoneId,
            currentZone: currentZone,
            money:loot.money,
            firstPassAward:firstPass,
            exploreAwards:loot.exploreAwards,
            // окно выбора следующего этажа покажет сверху «Teleport Unlocked – Chrono Tower: Floor 5» (ctopmessage
            // 200001 — башня, 200003 — лес; параметр — номер этажа сцены). Раньше здесь было сообщение 1, которого нет.
            topMessage: teleport,
        })
    );

    SendUnlocked(socket, newFuncs);
    await SOpenDungeonList(socket);
    // Дальше игра сама: окно «завершено» → Clearance Rewards (первое прохождение) → Trophies → выбор следующего
    // этажа (Go — centerdungeon, Leave — centermaincity). Раньше сервер сразу переносил в город (сцена 30001),
    // и эти окна не показывались. Для этажа не из основной линии окна игры не работают — туда по-старому в город.
    if (!current) await SEnterDungeon(socket, 30001);
};

// прогресс сюжета: этаж пройден (+ награда за первое прохождение)
async function MarkPassed(socket: any, floorId: number, outPoint: number) {
    const current = FloorByScene(floorId);
    let zoneId = floorId;
    let currentZone = outPoint;
    let newFuncs: number[] = [];
    let firstPass: any[] = [];
    let teleport = { messageId: 0, parameters: [] as string[] };
    if (current) {
        const next = Floors[Floors.indexOf(current) + 1] || current;
        zoneId = next.id;
        currentZone = current.id;
        // прогресс сюжета: этаж пройден
        const before = GetProgress(socket.userData);
        if (current.sort > before) {
            SetProgress(socket.userData, current.sort);
            require('../../../data/common/Yard/Music').OnProgress(socket);
            require('../../../data/common/Progress/MainLineReward').OnProgress(socket, before, current.sort); // Adventure Journey: глава пройдена
            require('../../../data/common/Shop/PaidShop').OnFloorPassed(socket, before, current.sort); // награда II первого пополнения — за 2-13
            const had = new Set(UnlockedFunctions(before));
            newFuncs = UnlockedFunctions(current.sort).filter(id => !had.has(id));
            // награда за первое прохождение этажа (вкладка «Награды» в панели; по умолчанию — firstItems этажа)
            // телепорт открыт на СЛЕДУЮЩИЙ этаж: после 1-1 — «Chrono Tower: Floor 5» (начало 1-2, сцена 10004)
            // В промежуточных главах (2.5, 3.5, 4.5) этого сообщения нет: в оригинале после 2.5-1 «Floor 13» не приходит
            if (next !== current && !String(current.floor).includes('.')) teleport = TeleportMessage(next.sceneid);
            const items = require('../../../data/common/Battle/Rewards').FloorItems(current.id);
            if (items.length) {
                const AddItem = require('../../../data/common/Item/AddItem').default;
                // без окна «Items Obtained»: игра сама показывает эти предметы окном «Clearance Rewards» (scompletezone.firstPassAward)
                firstPass = (await AddItem(socket, items, true)).AddItemInfos;
                console.log(`[Награда] этаж ${current.floor} пройден впервые: ${JSON.stringify(items)}`);
            }
        }
        if (current.sort > before) require('../../../data/common/Guide/StartGuide').OnFloorPassed(socket, current.floor); // сценка в городе (2-2 → 2003, 2-13 → 2004)
        console.log(`[Zone] пройден этаж ${current.floor} (id ${current.id}), следующий ${next.floor} (id ${next.id}); прогресс ${before} -> ${GetProgress(socket.userData)}`);
    } else {
        console.log(`[Zone] сцена ${floorId} не найдена в основной линии`);
    }

    // пройден 1-3 — автобой и ×2 открыты, даже если бой 1313 обошли (Battle/BattleGuide.ts)
    require('../../../data/common/Battle/BattleGuide').EnsureAuto(socket);
    return { current, zoneId, currentZone, newFuncs, firstPass, teleport };
}

// Открыт телепорт на следующий этаж сюжета: номер этажа его первой сцены (csceneinfostatic.floor)
import CSceneInfoStatic from '../../../data/excel/scene/csceneinfostatic.json';
function TeleportMessage(sceneId: number) {
    const scene = Object.values<any>((CSceneInfoStatic as any).Data).find(s => s.id === sceneId);
    const id = String(sceneId);
    const messageId = id.startsWith('100') ? 200001 : id.startsWith('12') ? 200003 : 0;
    if (!scene || !messageId || !(Number(scene.floor) > 0)) return { messageId: 0, parameters: [] as string[] };
    return { messageId, parameters: [String(scene.floor)] };
}

function SendUnlocked(socket: any, newFuncs: number[]) {
    if (!newFuncs.length) return;
    // открылись новые функции — игра покажет окно «Открыто: ...»
    SUnlockFunc.DefaultData.funcLisk = [];
    socket.send(CmdID.notify.sunlockfunc, SUnlockFunc.Marshal({ funcLisk: newFuncs.map(id => ({ funId: id, sortId: id })) }));
    console.log(`[Zone] открыты функции: ${newFuncs.join(', ')}`);
}

// Этаж пройден без окна итогов (например 1-4 после катсцены «Магический лес» — ZoneAutoComplete.ts)
// silent — открывшиеся функции без окон «… is unlocked» (sallunlockfunc игра принимает молча): 1-3, засчитанный
// возвратом домой — в оригинале Commission Board и остальное после него просто появлялись (battle_centermaincity.ts)
// возвращает награду за первое прохождение — для окна «Clearance Rewards» в городе (sentermaincity.firstPassAward)
export async function PassZone(socket: any, sceneId: number, silent = false): Promise<any[]> {
    const { newFuncs, firstPass } = await MarkPassed(socket, sceneId, 1);
    socket.inDungeonScene = 0;
    require('../../../data/common/Progress/FloorLoot').Take(socket); // трофеи этажа уже показаны в итогах боёв
    if (silent) await require('../../import/notify/sallunlockfunc').default(socket);
    else SendUnlocked(socket, newFuncs);
    await SOpenDungeonList(socket);
    return firstPass;
}
