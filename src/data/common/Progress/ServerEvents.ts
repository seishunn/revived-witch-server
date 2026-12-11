// События этажей, которые запускает СЕРВЕР (eventType 8 и 9 в ceventconfig).
// У таких событий в игре нет своей проверки условия — она ждёт от сервера strigglesuccess { eventId }.
// Пример: 1-4, этаж 10 — после победы над Надзирателем измерений (бой 1127) событие 100253 открывает проход
// у зеркала (BlockChange 20,8). Раньше сервер их не запускал — зеркало оставалось невидимой стеной.
//
// Условия — data/excel/event/cservereventcondition.json (сделано из клиентского cconditionconfig.lua):
//   battleend { battle, expect: Success | Fail | Either } — чем кончился бой (запоминаем последний исход)
//   gridpos   { cells }  — герой стоит на одной из клеток
//   pretask   — сюжетное задание выдано (см. TASK_GIVERS ниже; остальные задания — «не выдано»)
// Одноразовое событие запускается один раз и записывается в finishedEvents — при следующих заходах игра
// сама повторит его действие (sunremainevents). Повторяемое — каждый раз, когда случился его триггер.
// Исходы боёв: PlayerInfo.UserInfo.battleResults = { [BattleID]: 'Success' | 'Fail' }.
import { CmdID } from '../../CmdID';
import ConditionTable from '../../excel/event/cservereventcondition.json';
import { FinishedEvents, FinishEvent } from './DungeonEvents';

type Trigger = { type: 'battleend'; battle: number; expect: string } | { type: 'gridpos'; cells: number[][] } | { type: 'pretask'; task: number };
interface ServerEvent { id: number; scene: number; isrepeat: number; op: string; triggers: Trigger[] }

// Эти события уже запускаются по-своему (DungeonEvents.ts, FORCED_EVENTS) — не трогаем
const HANDLED_ELSEWHERE = new Set([100630, 100491, 100472]);
// Место, которого нет в условии игры (там осталось только задание) — иначе событие выскакивает после первых шагов.
// 100497 (2-8 Bog, 12016): «Argh... Let all creatures perish...» и бой 1183 — когда ведьма подошла к Солейлю
// (NPC 10025, клетка 8,12). Бой проигран — дальше его начинает разговор с ним (cnpc.effect_id 13)
const around = (x: number, z: number) => [-1, 0, 1].flatMap(dx => [-1, 0, 1].map(dz => [x + dx, z + dz]));
const EXTRA_CELLS: Record<number, number[][]> = { 100497: around(8, 12) };

// Сценка, которой в оригинале не было, — засчитать молча, без пакета. 100470 (4-19, 14036): кот и «Is this… the entrance to the
// castle?» после боя с Sinmara (1355). Её смену объектов этажа (Story_1/2/3, runoninit) игра применит сама при загрузке 14036,
// раз событие в списке завершённых (sunremainevents) — поэтому засчитываем сразу после боя, до перехода
const SILENT = new Set<number>([100470]);

export const events: ServerEvent[] = ((ConditionTable as any).Data as ServerEvent[])
    .filter(e => e.triggers && e.triggers.length && !HANDLED_ELSEWHERE.has(Number(e.id)))
    .filter(e => !require('./ZoneAutoComplete').SKIPPED_EVENTS.has(Number(e.id)))
    .map(e => EXTRA_CELLS[Number(e.id)] ? { ...e, op: 'and', triggers: [...e.triggers, { type: 'gridpos' as const, cells: EXTRA_CELLS[Number(e.id)] }] } : e);

function Results(user: any): Record<string, string> {
    const info = user?.PlayerInfo?.UserInfo;
    if (!info) return {};
    if (!info.battleResults || typeof info.battleResults !== 'object') info.battleResults = {};
    // сюжетные бои, выигранные до того, как сервер начал запоминать исходы
    if (!info.battleResultsMigrated) {
        info.battleResultsMigrated = true;
        for (const b of Array.isArray(info.wonStoryBattles) ? info.wonStoryBattles : []) {
            if (!(b in info.battleResults)) info.battleResults[b] = 'Success';
        }
    }
    return info.battleResults;
}

// pretask, которому нужно задание выполненное, а не просто выданное. 10029 Search for Dejase идёт уже на первом заходе на 3.5-2
// (выдаёт Bluen), а 100478 прячет тело Dejase и кота — только после сценки 100418, которая это задание завершает
const PRETASK_DONE = new Set<number>([10029]);
function Check(t: Trigger, results: Record<string, string>, cell: number[] | null): boolean {
    if (t.type === 'battleend') {
        const r = results[t.battle];
        if (!r) return false;
        return t.expect === 'Either' || t.expect === r;
    }
    if (t.type === 'gridpos') return !!cell && t.cells.some(c => c[0] === cell[0] && c[1] === cell[1]);
    if (t.type === 'pretask') return PRETASK_DONE.has(Number(t.task))
        ? require('./Tasks').TaskDone(currentUser, Number(t.task))
        : AcceptedTasks(currentUser).includes(Number(t.task));
    return false;
}

// ---------- сюжетные задания, которые выдают NPC ----------
// Некоторые задания выдаёт и завершает разговор с NPC (в таблице условий — пустое условие), а события этажа ждут,
// что задание выдано (условие pretask).
// Пример: 2-1, сцена 12003 — Старший брат-гусеница (NPC 10011) просит найти младшего брата (задание 20001
// «Братья · Поиск»). Пока задание не выдано, событие 100185 разворачивает ведьму к гусенице; после разговора
// сервер запускает 100249, и оно убирает этот «барьер».
// Состояние заданий — Tasks.ts (PlayerInfo.UserInfo.storyTasks).
//   npc — номер NPC (cnpc), разговор с ним = ccommit kind 2, value = npc; task — какое задание он выдаёт;
//   complete — какое задание разговор завершает
//   atStart — задание завершается, как только разговор начался
export const TASK_GIVERS: { npc: number; scene: number; task?: number; complete?: number; atStart?: boolean }[] = [
    { npc: 10011, scene: 12003, task: 20001 },                  // 2-1: старший брат-гусеница → «Братья · Поиск»
    { npc: 10012, scene: 12010, complete: 20001 }, // 2-5: младший брат найден; «Братья · Ответ» — при входе на следующую сцену (Tasks.ts, START_ON_ENTER)
    { npc: 10023, scene: 12024, complete: 10017, atStart: true }, // 2-12: Phrygia получает свою Wand — «Лягушка и бабочка · Возвращение»:
                                                                  // «Return completed» в начале разговора, вместе с окном «Wand of Radiance» (его показывает сценка 3004)
    // 3 глава, 13001 (подножие Снегурочки)
    { npc: 10039, scene: 13001, task: 10024 },  // раненый охотник (разговор 802): «передай весть лорду Серебряному Луку»
    { npc: 10040, scene: 13001, task: 20010 },  // сердитый селянин (разговор 811): «лисы украли еду — проучи их»
    // 4 глава: старый охотник (4-11, 14022) отдаёт лук, отнятый у юноши (окно 20), — «Return the Hunting Bow»;
    // юноша на Frozen Lake Surface (4-12, 14023): «This is my precious bow… Did you help me retrieve it?»
    { npc: 10058, scene: 14022, task: 20015 },
    { npc: 10059, scene: 14023, complete: 20015 },
];
// Разговор с NPC завершает событие этажа, у которого в игре пустое условие (запускал сервер оригинала).
// 4-9 (14018): замёрзшая девочка — сценка 3018 сразу уносит ведьму на 4-10 (Jump), ccommit не будет; 100488 убирает
// «стену» 100463 у девочки (RemoveEvent) — сразу, пакетом, и при повторном заходе на этаж (игра повторит его при загрузке)
const NPC_EVENTS: Record<number, number> = { 10060: 100488 };
// Задания хранит Tasks.ts (журнал заданий). Здесь — какие из них выданы/выполнены, для условий этажей и NPC.
export function CompletedTasks(user: any): number[] {
    const T = require('./Tasks');
    return Object.keys(T.States(user)).map(Number).filter(id => T.TaskDone(user, id));
}
let currentUser: any = null;
export function AcceptedTasks(user: any): number[] {
    return Object.keys(require('./Tasks').States(user)).map(Number);
}
// Разговор с NPC начался (ctransaction kind 2): задание выдаётся в начале разговора, как в оригинале
// («Mission Claimed — Brothers: Search» сверху, пока Older Caterpillar ещё говорит). Завершение задания (complete) —
// по-прежнему в конце разговора; события этажа после выдачи (100249) — тоже в конце (OnNpcTalkEnd)
export function OnNpcTalkStart(socket: any, npcId: number) {
    const ev = NPC_EVENTS[Number(npcId)];
    // как сервер оригинала — пакетом strigglesuccess, чтобы игра сразу выполнила событие (100488 снимает «стену» 100463:
    // иначе сценка девочки 3018 проводит ведьму через ряд y=11, и «She needs warmth…» запускается после костра)
    if (ev && !FinishedEvents(socket.userData).includes(ev)) Fire(socket, { id: ev, scene: socket.inDungeonScene, isrepeat: 0 } as any, `разговор с NPC ${npcId}`);
    const g = TASK_GIVERS.find(g => g.npc === Number(npcId));
    if (g?.atStart && g.complete && require('./Tasks').HasTask(socket.userData, g.complete)) require('./Tasks').Finish(socket, g.complete);
    if (!g || !g.task || g.complete) return;
    require('./Tasks').Accept(socket, g.task);
}
// Разговор с NPC закончен (ccommit kind 2). true — NPC выдал задание
export function OnNpcTalkEnd(socket: any, npcId: number): boolean {
    const g = TASK_GIVERS.find(g => g.npc === Number(npcId));
    if (!g) return false;
    const T = require('./Tasks');
    const user = socket.userData;
    // завершить можно только взятое задание
    if (g.complete && !T.HasTask(user, g.complete)) return false;
    if (g.complete) T.Finish(socket, g.complete);
    if (g.task) T.Accept(socket, g.task);
    T.OnChange(socket);
    Evaluate(socket, g.scene, {});
    return true;
}

function Fire(socket: any, ev: ServerEvent, why: string) {
    const STriggleSuccess = require('../../def/battle/strigglesuccess').default;
    console.log(`[Событие сервера] сцена ${ev.scene}: запускаем ${ev.id} (${why})`);
    socket.send(CmdID.battle.strigglesuccess, STriggleSuccess.Marshal({ eventId: ev.id }));
    if (!ev.isrepeat) FinishEvent(socket.userData, ev.id);
    // тип 8 игра серверу не подтверждает — задания от него (Tasks.ts, STEPS: 100470 на 4-19) проверяем сразу;
    // тип 9 — когда игра пришлёт ccommit (конец сценки)
    if (!ev.isrepeat && EventType.get(Number(ev.id)) === 8) {
        const storyItems = require('./StoryItems');
        if (storyItems.EVENT_ITEMS[ev.id]) storyItems.OnEventFinished(socket, ev.id).catch(console.error);
        else require('./Tasks').OnChange(socket);
    }
}
const EventType = new Map<number, number>(((t: any) => Array.isArray(t.Data) ? t.Data : Object.values(t.Data))(require('../../excel/event/ceventconfig.json'))
    .map((e: any) => [Number(e.id), Number(e.eventType)]));

// reason: { battle } — только что закончился бой; { cell } — герой встал на клетку
function Evaluate(socket: any, scene: number, reason: { battle?: number; cell?: number[] }) {
    const user = socket.userData;
    currentUser = user;
    const results = Results(user);
    const done = FinishedEvents(user);
    const cell = reason.cell || socket.serverEventCell || null;
    for (const ev of events) {
        if (ev.scene !== Number(scene)) continue;
        if (!ev.isrepeat && done.includes(ev.id)) continue;
        if (SILENT.has(Number(ev.id))) continue;
        const ok = ev.op === 'or'
            ? ev.triggers.some(t => Check(t, results, cell))
            : ev.triggers.every(t => Check(t, results, cell));
        if (!ok) continue;
        if (ev.isrepeat) {
            // повторяемое — только в момент своего триггера
            const hit = ev.triggers.some(t =>
                (reason.battle !== undefined && t.type === 'battleend' && t.battle === reason.battle) ||
                (reason.cell && t.type === 'gridpos' && Check(t, results, reason.cell)));
            if (!hit) continue;
        }
        Fire(socket, ev, reason.battle !== undefined ? `бой ${reason.battle}` : `клетка ${cell}`);
    }
}

// Бой закончился (cbattleend). battleId — BattleID (например 1127), scene — этаж.
// Игра в это время ещё в бою — присланное она запустит, когда вернётся на этаж.
export function OnServerBattleEnd(socket: any, scene: number, battleId: number, won: boolean) {
    if (!battleId) return;
    Results(socket.userData)[battleId] = won ? 'Success' : 'Fail';
    if (scene) Evaluate(socket, scene, { battle: Number(battleId) });
    FinishSilent(socket.userData);
}
// События из SILENT, чьи условия выполнены (бои) — в завершённые, без показа. Ещё и при входе на этаж (до sunremainevents)
export function FinishSilent(user: any) {
    const results = Results(user), done = FinishedEvents(user);
    currentUser = user;
    for (const ev of events) {
        if (!SILENT.has(Number(ev.id)) || done.includes(ev.id)) continue;
        if (ev.triggers.every(t => t.type === 'battleend' && Check(t, results, null))) {
            FinishEvent(user, ev.id);
            console.log(`[Событие сервера] ${ev.id} засчитано без сценки (в оригинале её не было)`);
        }
    }
}

// Герой сделал шаг (crolemove)
export function OnServerMove(socket: any, scene: number, x: number, y: number) {
    const cell = [Math.round(Number(x)), Math.round(Number(y))];
    const prev = socket.serverEventCell;
    const moved = !prev || prev[0] !== cell[0] || prev[1] !== cell[1] || socket.serverEventScene !== Number(scene);
    socket.serverEventCell = cell;
    socket.serverEventScene = Number(scene);
    if (moved) Evaluate(socket, scene, { cell });
}

// Вход на этаж (senterdungeon) — забыть клетку прошлого захода
export function ResetServerEvents(socket: any) { socket.serverEventCell = null; socket.serverEventScene = 0; }

// Сброс прогресса в панели — забыть исходы боёв, от которых зависят события этих этажей
export function ForgetServerEventScenes(user: any, scenes: number[], extraBattles: number[] = []) {
    const set = new Set(scenes.map(Number));
    const results = Results(user);
    const battles = new Set<number>(extraBattles.map(Number));
    for (const ev of events) if (set.has(ev.scene)) for (const t of ev.triggers) if (t.type === 'battleend') battles.add(t.battle);
    for (const b of battles) delete results[b];
    // задания, которые выдают NPC этих этажей (и всё, что выдано после них), — снова не выданы
    const forget: number[] = [];
    for (const g of TASK_GIVERS) if (set.has(g.scene)) for (const id of [g.task, g.complete]) if (id) forget.push(id);
    require('./Tasks').Forget(user, forget);
    const won = user?.PlayerInfo?.UserInfo?.wonStoryBattles;
    if (Array.isArray(won)) for (const b of [...won]) if (battles.has(Number(b))) won.splice(won.indexOf(b), 1);
}
