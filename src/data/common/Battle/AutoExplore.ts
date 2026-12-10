// Автоисследование (кнопка «Авто» у пройденного этапа). Пока — для ресурсных миссий.
//
// Как это идёт в игре (клиент: autoexplorecontinuedialog, teameditprewardialog, autotrapcontroller):
//   1. cclickautoexplore { zoneId } — открыт выбор отряда. Отряд автоисследования — отдельный, 5001; игра пишет
//      «Auto Exploration adopts the previous team lineup»: сервер кладёт в 5001 отряд, которым этап проходили раньше.
//   2. cstartautoexplore { zoneId, dungeonType } -> sstartautoexplore { zoneId, dungeonType, monsters: [[бой, пройден]] }.
//      Игра сама ведёт героя и начинает бои (обычные cbattlestart / cbattleend).
//   3. После последнего боя (или поражения) сервер шлёт sfinishautoexplore { battleResult: result 1 — победа, -1 — поражение }.
//      Игра показывает итог и, если запусков несколько, снова шлёт cstartautoexplore; в конце — centermaincity.
import { CmdID } from '../../CmdID';
import ResourceStageTable from '../../excel/dungeonselect/cresourcedungeonstage.json';

const AUTO_LINEUP = 5001;
const DUNGEON_TYPE = { MAIN: 2, RESOURCE: 3, ACTIVITY: 8 }; // protocol.battle.dungeontype
const rows = (t: any): any[] => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data));
const stages = new Map<number, any>(rows(ResourceStageTable).map(s => [Number(s.id), s]));
export const IsResourceStage = (id: number) => stages.has(Number(id));

// Отряд, которым проходили ресурсную миссию (cbattlestart): PlayerInfo.UserInfo.resourceLineups = { [dungeonID]: lineupId }
export function RememberResourceLineup(user: any, stageId: number, lineupId: number) {
    const st = stages.get(Number(stageId));
    const info = user?.PlayerInfo?.UserInfo;
    if (!st || !info || !(lineupId > 6000 && lineupId < 7000)) return;
    if (!info.resourceLineups || typeof info.resourceLineups !== 'object') info.resourceLineups = {};
    info.resourceLineups[st.dungeonID] = lineupId;
}

// 1. Выбор отряда: 5001 = прошлый отряд этого этапа
export function OnClick(socket: any, zoneId: number) {
    const user = socket.userData;
    const lineups: any[] = user.PlayerInfo.Lineups;
    let sourceId = 0;
    if (IsResourceStage(zoneId)) {
        sourceId = Number(user.PlayerInfo.UserInfo.resourceLineups?.[stages.get(zoneId).dungeonID]) || 0;
        // раньше сервер не запоминал — первый непустой отряд ресурсных миссий
        if (!sourceId) sourceId = lineups.find(l => l.id > 6000 && l.id < 7000 && l.roles.some(([, r]: any) => Number(r) > 0))?.id || 0;
    } else if (require('../Activity/StarMirage').VariantOfLevel(zoneId)) {
        sourceId = Number(require('../Activity/StarMirage').LastLineup(user, zoneId)) || Number(user.BattleInfo?.DungeonInfo?.floorLineupId) || 1;
    } else if (require('../Activity/Lunia').CanAutoExplore(user, zoneId)) {
        sourceId = require('../Activity/Lunia').LastLineup(user) || Number(user.BattleInfo?.DungeonInfo?.floorLineupId) || 1;
    } else if (require('../Activity/Christmas').BattleOf(zoneId)) {
        sourceId = Number(user.PlayerInfo.UserInfo.christmas?.lastLineup) || Number(user.BattleInfo?.DungeonInfo?.floorLineupId) || 1;
    } else if (require('../Activity/SummerEcho').IsEchoBattle(zoneId)) {
        sourceId = Number(user.PlayerInfo.UserInfo.summerEcho?.lastLineup) || Number(user.BattleInfo?.DungeonInfo?.floorLineupId) || 1;
    } else if (require('../Activity/IsleAdventure').IsIsleBattle(zoneId)) {
        sourceId = Number(user.PlayerInfo.UserInfo.isleAdventure?.lastLineup) || Number(user.BattleInfo?.DungeonInfo?.floorLineupId) || 1;
    } else if (require('../Activity/Halloween').BattleOf(zoneId)) {
        sourceId = Number(user.PlayerInfo.UserInfo.halloween?.lastLineup) || Number(user.BattleInfo?.DungeonInfo?.floorLineupId) || 1;
    } else {
        sourceId = Number(user.BattleInfo?.DungeonInfo?.floorLineupId) || 1;
    }
    const src = lineups.find(l => l.id === sourceId);
    let auto = lineups.find(l => l.id === AUTO_LINEUP);
    if (!auto) { auto = { id: AUTO_LINEUP, name: String(AUTO_LINEUP), roles: [[1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0]], skill: 0, power: 0 }; lineups.push(auto); }
    if (src) auto.roles = src.roles.map(([k, v]: any) => [k, v]);
    console.log(`[Автоисследование] этап ${zoneId}: отряд ${sourceId || '—'} -> ${AUTO_LINEUP} (${auto.roles.map((r: any) => r[1]).join('/')})`);
    socket.send(CmdID.login.schangeroles, require('../../def/login/schangeroles').default.Marshal({ lineupId: AUTO_LINEUP, roles: auto.roles, power: auto.power || 0 }));
}

// 2. Запуск
export function OnStart(socket: any, zoneId: number, dungeonType: number) {
    // Halloween Carnival: пройденный этап события (Activity/Halloween.ts); игра начнёт бой cbattlestart 15
    const halloween = dungeonType === DUNGEON_TYPE.ACTIVITY && (require('../Activity/Halloween').CanAutoExplore(socket.userData, zoneId)
        || require('../Activity/StarMirage').CanAutoExplore(socket.userData, zoneId) // и Phantom Mirror of Stars
        || require('../Activity/Christmas').CanAutoExplore(socket.userData, zoneId) // и Dazzling Stage
        || require('../Activity/Lunia').CanAutoExplore(socket.userData, zoneId) // и Journey to Lunia (ресурсные бои)
        || require('../Activity/SummerEcho').CanAutoExplore(socket.userData, zoneId) // и Summer Echo (ресурсные бои)
        || require('../Activity/IsleAdventure').CanAutoExplore(socket.userData, zoneId)); // и Isle Adventure (ресурсные бои)
    if (!halloween && (dungeonType !== DUNGEON_TYPE.RESOURCE || !IsResourceStage(zoneId))) {
        console.log(`[Автоисследование] этап ${zoneId} (тип ${dungeonType}) — сервер пока ведёт только ресурсные миссии`);
        return false;
    }
    // ресурсная миссия — один бой: его id = id этапа
    socket.autoExplore = { zoneId, dungeonType, battles: [zoneId], done: 0 };
    const di = socket.userData.BattleInfo.DungeonInfo;
    di.lineupId = AUTO_LINEUP; // бой без своего отряда (lineupID 0) возьмёт этот
    console.log(`[Автоисследование] старт: этап ${zoneId}`);
    socket.send(CmdID.battle.sstartautoexplore, require('../../def/battle/sstartautoexplore').default.Marshal({
        zoneId, dungeonType, monsters: [[zoneId, 0]], lastBattleId: 0, battleResult: 0,
        curBattleInfo: require('../../bean/battle/battleinfo').default.DefaultData,
    }));
    return true;
}

// 3. Бой закончился (cbattleend). Последний или поражение — итог автоисследования
export function OnBattleEnd(socket: any, battleId: number, won: boolean) {
    const a = socket.autoExplore;
    if (!a) return;
    a.done += 1;
    if (won && a.done < a.battles.length) return;
    socket.autoExplore = null;
    // вернуть отряд этажа (иначе вход на этаж получит 5001)
    const di = socket.userData.BattleInfo.DungeonInfo;
    if (di.floorLineupId) di.lineupId = di.floorLineupId;
    console.log(`[Автоисследование] итог: этап ${a.zoneId} — ${won ? 'победа' : 'поражение'}`);
    socket.send(CmdID.battle.sfinishautoexplore, require('../../def/battle/sfinishautoexplore').default.Marshal({
        dungeonType: a.dungeonType,
        battleResult: { battleId: Number(battleId) || a.zoneId, result: won ? 1 : -1, failTime: 0, resourceFirstWin: 0 },
    }));
}

// Автоисследование без возврата в город (летний остров) — наград сверх боёв нет
export function OnFinishWithoutBack(socket: any) {
    socket.autoExplore = null;
    socket.send(CmdID.battle.sfinishautoexplorewithoutback, require('../../def/battle/sfinishautoexplorewithoutback').default.Marshal({ money: [], exploreawards: [] }));
}
