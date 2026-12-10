// Сюжетные события на этажах (ceventconfig), которые уже случились у игрока.
//
// Событие с записью на сервер (eventType 4, 5, 6, 7, 9 — ролик, падение ведьмы после Косы смерти на 1-2 и т.п.)
// игра начинает запросом ctransaction и завершает ccommit (kind 1, value = номер события).
// При входе на этаж игра получает список завершённых событий (sunremainevents: [номер, 1]) и одноразовые больше не запускает.
// Раньше сервер ничего не запоминал — одноразовые события повторялись при каждом заходе
// (на 1-2 ведьма падала снова и снова, и до сундука и выхода дойти было нельзя).
// Хранится в PlayerInfo.UserInfo.finishedEvents — список номеров.
import { CmdID } from '../../CmdID';
import SUnRemainEvents from '../../def/battle/sunremainevents';
import EventTable from '../../excel/event/ceventconfig.json';

export const eventScene = new Map<number, number>(
    (Array.isArray((EventTable as any).Data) ? (EventTable as any).Data : Object.values((EventTable as any).Data))
        .map((e: any) => [Number(e.id), Number(e.scene)]));

export function FinishedEvents(user: any): number[] {
    const info = user?.PlayerInfo?.UserInfo;
    if (!info) return [];
    if (!Array.isArray(info.finishedEvents)) info.finishedEvents = [];
    return info.finishedEvents;
}
export function FinishEvent(user: any, id: number) {
    const list = FinishedEvents(user);
    if (Number.isInteger(id) && id > 0 && !list.includes(id)) list.push(id);
}
export function SendFinishedEvents(socket: any) {
    const events = FinishedEvents(socket.userData).filter(id => id !== VILLAGE_START.event).map(id => [id, 1] as [number, number]);
    SUnRemainEvents.DefaultData.events = [];
    socket.send(CmdID.battle.sunremainevents, SUnRemainEvents.Marshal({ events }));
}

// Забыть события на этих сценах (сброс прогресса в панели: этажи снова не пройдены — их сюжет должен идти заново)
export function ForgetScenes(user: any, scenes: number[]): number[] {
    const set = new Set(scenes);
    const list = FinishedEvents(user);
    const removed = list.filter(id => set.has(eventScene.get(id) ?? -1));
    for (const id of removed) list.splice(list.indexOf(id), 1);
    require('./StoryModules').ForgetModuleScenes(user, scenes);
    require('./MiniMap').Forget(user, scenes);
    // исходы всех сюжетных боёв этих этажей (в т.ч. боёв-«модулей», например 1187 на 1-3)
    require('./ServerEvents').ForgetServerEventScenes(user, scenes,
        storyBattles.filter((b: any) => set.has(StoryBattleScene(b))).map((b: any) => Number(b.BattleID)));
    require('./DungeonNpcs').ForgetBattleScenes(user, (b: number) => StoryBattleScene(storyBattles.find((x: any) => Number(x.BattleID) === b)), scenes);
    const pb = user?.PlayerInfo?.UserInfo?.pendingBattle;
    if (pb && set.has(Number(pb.scene))) delete user.PlayerInfo.UserInfo.pendingBattle;
    const sw = user?.PlayerInfo?.UserInfo?.sceneWins;
    if (sw) for (const k of Object.keys(sw)) if (set.has(Number(k))) delete sw[k];
    return removed;
}

// ---------- сюжетный бой, о котором игра ещё не узнала после возврата ----------
// Некоторые события ждут конца сюжетного боя (триггер battleend). На 1-2 после Косы смерти ведьма падает и игрок
// попадает в лобби — игра забывает, что бой был, и кот в конце карты не заговорит (событие 100630: «бой 1186 был» И «стоишь у кота»).
// Официальный сервер при следующем входе на этаж присылал этот бой в senterdungeon (lastbattleid + battleresult),
// игра заново отмечает «бой был» и отвечает cbattleendaction — тогда запись удаляется (один раз на бой).
// Только для сюжетных боёв (Isimportant != 0) — обычные монстры на карте сюда не попадают.
// Хранится в PlayerInfo.UserInfo.pendingBattle = { scene, id (cdungeonbattleconfig), result (1 — победа, 0 — нет) }.
import DungeonBattleTable from '../../excel/dungeonbattle/cdungeonbattleconfig.json';
export const storyBattles: any[] = (Array.isArray((DungeonBattleTable as any).Data) ? (DungeonBattleTable as any).Data : Object.values((DungeonBattleTable as any).Data))
    .filter((b: any) => Number(b.Isimportant) !== 0);
// На какой сцене идёт бой. В таблице у боя с Солейлем (10008, BattleID 1183) — 12015, а начинают его сценка 100497 и
// NPC 10025 на 12016 (2-8 Bog). Из-за этого перемотка на 2-8 считала его выигранным, и сразу шла сценка после победы (100208)
// 10012 (BattleID 1300, спор у ловушек) — в таблице 13008, а бой-«модуль» 6 стоит на 13005 (3-3); 10031 (1356) — 14038, а не 14035
const BATTLE_SCENE: Record<number, number> = { 10008: 12016, 10012: 13005, 10031: 14038 };
export const StoryBattleScene = (b: any): number => BATTLE_SCENE[Number(b?.id)] || Number(b?.Sceneid);

// Сценка закончилась переходом на другую сцену (JumpToScene / JumpToAnyScene в таймлайне: метель на 13002, зал 2.5-6, пещера
// на 13018, финал 3-18). Конец такой сценки (ccommit, cmodule 3 → 4) игра может и не прислать — уже грузит новую сцену.
// Без записи сценка начиналась бы заново при каждом заходе. Повторная запись ничего не меняет.
export async function CloseOnJump(socket: any, scene: number) {
    const ev = Number(socket.openEvent) || 0;
    socket.openEvent = 0;
    if (ev && eventScene.get(ev) === Number(scene) && !FinishedEvents(socket.userData).includes(ev)) {
        FinishEvent(socket.userData, ev);
        console.log(`[Событие] ${ev} завершено (переход на другую сцену)`);
        await require('./StoryItems').OnEventFinished(socket, ev);
        require('./Tasks').OnEventFinished(socket, ev);
    }
    await require('./StoryModules').CloseOnJump(socket, scene);
}

// Сюжетный ли это бой (BattleID из cbattleend)
export function IsStoryBattle(battleId: number): boolean {
    return storyBattles.some((b: any) => Number(b.BattleID) === Number(battleId));
}
// battleId — что присылает игра в cbattleend (BattleID, например 1186), scene — этаж, где был бой
export function RememberStoryBattle(user: any, scene: number, battleId: number, won: boolean) {
    const info = user?.PlayerInfo?.UserInfo;
    const same = (b: any) => Number(b.BattleID) === Number(battleId) || Number(b.id) === Number(battleId);
    // у некоторых боёв в таблице указана сцена самого боя, а не этажа (Надзиратель измерений на 1-4: 20009) — тогда ищем только по номеру
    const cfg = storyBattles.find((b: any) => Number(b.Sceneid) === Number(scene) && same(b)) || storyBattles.find(same);
    if (!info || !cfg) return;
    info.pendingBattle = { scene: Number(scene), id: Number(cfg.id), result: won ? 1 : 0 };
    // Победа запоминается навсегда: события «после победы» (например, проход за зеркалом на 1-4, этаж 10) игра
    // сама не сохраняет и при каждом входе на этаж должна снова узнать, что бой выигран
    if (won && !require('./StoryModules').IsModuleBattle(cfg.id)) {
        if (!info.sceneWins || typeof info.sceneWins !== 'object') info.sceneWins = {};
        info.sceneWins[Number(scene)] = Number(cfg.id);
    }
    console.log(`[Событие] сюжетный бой ${cfg.id} (${battleId}) на сцене ${scene}: ${won ? 'победа' : 'не победа'}`);
}
export function PendingBattle(user: any, scene: number): { id: number; result: number } | null {
    const p = user?.PlayerInfo?.UserInfo?.pendingBattle;
    if (p && Number(p.scene) === Number(scene) && Number(p.id) > 0) return { id: Number(p.id), result: Number(p.result) || 0 };
    const w = Number(user?.PlayerInfo?.UserInfo?.sceneWins?.[Number(scene)]);
    return w > 0 ? { id: w, result: 1 } : null; // выигранный сюжетный бой этажа — напоминаем при каждом входе
}
export function ClearPendingBattle(user: any, id?: number) {
    const info = user?.PlayerInfo?.UserInfo;
    if (info?.pendingBattle && (id === undefined || Number(info.pendingBattle.id) === Number(id))) delete info.pendingBattle;
}

// ---------- события, которые игра сама запустить не может ----------
// Кот на 1-2 (событие 100630): условие «стоишь на клетке 16..19,46 И бой 1186 кончился ЛЮБЫМ исходом (Either)».
// Игра проверяет «Either» с ошибкой — при возврате на этаж оно не выполняется никогда. А 16,46 — как раз точка входа
// на этаж, то есть после падения ведьма появляется у кота и разговор должен начаться сразу.
// Поэтому сервер сам запускает такое событие (strigglesuccess). Игра принимает его, только когда этаж уже загружен
// (присланное до входа теряется) — поэтому шлём при первом шаге героя на этаже (crolemove), один раз за заход.
//   scene — этаж, event — что запустить, after — какое событие должно уже случиться
const FORCED_EVENTS = [
    { scene: 10004, event: 100630, after: 100401 }, // 1-2: разговор с котом после падения (Коса смерти)
    // 4-19 (14037): сразу после капитана (100471) — кристалл «This must be the place that the captain told me», La Crima,
    // перенос на 4-20. Тип 9 — сама игра его не запускает; strigglesuccess до загрузки этажа она теряет
    { scene: 14037, event: 100472, after: 100471 },
];
// Событие, которое надо запустить сразу при входе на этаж (или 0). Игра запускает его из senterdungeon.reconnect
// (kind 1, value = событие) сразу после загрузки событий этажа — ведьма ещё стоит на точке входа и смотрит как надо,
// и сценка (например, кот на 1-2) идёт так, как задумано. Шаг героя (crolemove) остаётся запасным вариантом.
// 3-1: после дома старика (задание 10022) этаж начинается в деревне — событие 100491 переносит ведьму туда с точки входа.
// Запоминать его нельзя: завершённое событие типа 8 игра повторяет при каждой загрузке — и из домов ведьма выходила бы
// не к своей двери. byDoor — пришла из дома
export const VILLAGE_START = { scene: 13001, event: 100491, task: 10022 };
export function ForcedEventOnEnter(user: any, scene: number, byDoor = false): number {
    if (Number(scene) === VILLAGE_START.scene) return !byDoor && require('./Tasks').HasTask(user, VILLAGE_START.task) ? VILLAGE_START.event : 0;
    const done = FinishedEvents(user);
    const f = FORCED_EVENTS.find(f => f.scene === Number(scene) && done.includes(f.after) && !done.includes(f.event));
    return f ? f.event : 0;
}
// вход на этаж — можно снова присылать (senterdungeon)
export function ResetForcedEvents(socket: any) { socket.forcedEventsSent = new Set<number>(); }
// герой сделал шаг (crolemove)
export function SendForcedEvents(socket: any, scene: number) {
    const done = FinishedEvents(socket.userData);
    if (!socket.forcedEventsSent) socket.forcedEventsSent = new Set<number>();
    for (const f of FORCED_EVENTS) {
        if (f.scene !== Number(scene) || !done.includes(f.after) || done.includes(f.event) || socket.forcedEventsSent.has(f.event)) continue;
        socket.forcedEventsSent.add(f.event);
        const STriggleSuccess = require('../../def/battle/strigglesuccess').default;
        console.log(`[Событие] сцена ${scene}: запускаем ${f.event}`);
        socket.send(CmdID.battle.strigglesuccess, STriggleSuccess.Marshal({ eventId: f.event }));
    }
}
