// События-пазлы «Memory Shards» (拼图, клиент: dialog/activity/puzzle, BM_Puzzle / DM_Puzzle, менеджер 5).
// Баннеры с bannerfunction 10: 89 (11005), 90 (11006), 160 (11007), 170 (11008 — пазл к 1st Anniversary, ноябрь 2022).
//
// Что ждёт клиент (lua-код клиента EN 0.2.2):
//   - sopenpuzzle { actId, deadLine, leftTime, puzzleInfo: кусочек 1..12 -> 0/1, puzzleNum, progressReward: 1/3/6/9/12 -> 0/1 }
//     — без него баннер пишет «событие не идёт» (BM_Puzzle:OpenActivityDialog ищет пазл по actId);
//     puzzleInfo должен содержать все кусочки 1..12 по порядку (DM_Puzzle:OnSUnlockPuzzle обходит его через ipairs);
//   - кусочек (cjigsawconfig: sort_id, quantity) открывают за Memory Shards (35027): cunlockpuzzle { activityId, puzzleId }
//     -> sunlockpuzzle { activityId, puzzleId, puzzleNum };
//   - награды за число открытых кусочков (cjigsawmissionaward: 1 — 31037×2, 3/6/9/12 — души ×100/200/300/400):
//     cgetprogressreward { activityId, boxId } -> sgetprogressreward { activityId, progressReward };
//   - Memory Shards — за ежедневные задания (task.cactivitytasks 2 = JIGSAW_PUZZLE, cjigsawmissionconfig). Окно пазла
//     задания не запрашивает и показывает ровно 3 — сервер шлёт их сам вместе с sopenpuzzle;
//   - на руках не больше cjigsawresourceconfig.limit (21 — столько стоят все 12 кусочков; окно пишет «N/21»);
//   - собранный пазл (12 кусочков) — картинка в Архиве (Memory, calbumconfig.event_id), окно «пазл собран» ведёт туда.
//
// Выбрано здесь (на оригинальном сервере не сохранилось):
//   - задания ежедневные (сброс в 04:00): 3 разных дела на день, для каждого — вариант «1 раз» или «2 раза»
//     (выбор — от дня и игрока); сколько нужно — по тексту задания;
//   - награда за задание сверх лимита 21 не выдаётся (задание всё равно сдаётся).
import { CmdID } from '../../CmdID';
import AddItem from '../Item/AddItem';
import { IsEventOpen, LeftMs, GetEvents } from './Events';

export const TASKS = 2; // CActivityTasks.JIGSAW_PUZZLE
export const SHARDS = 35027;
const TS = { COMMITED: 1, FINISHED: 3, PROCESSING: 4 };
const DAY = 86400000, RESET_HOUR = 4;

// таблицы клиента EN (client_puzzle.json, tools/export_puzzle.py)
const Data: any = require('./client_puzzle.json');
const Pieces: any[] = Data.pieces;
const Missions: any[] = Data.missions;
const Awards: any[] = Data.awards;
const Albums: any[] = Data.albums;
const Banners: any[] = (() => { const b = require('./client_banners.json'); return (Array.isArray(b) ? b : b.rows || []) as any[]; })();

// баннер -> пазл (только пазлы, у которых в таблице есть кусочки)
export const BANNERS: Record<number, number> = Object.fromEntries(Banners
    .filter(b => Number(b.fn) === 10 && Pieces.some(p => Number(p.activity_id) === Number(b.eventid)))
    .map(b => [Number(b.id), Number(b.eventid)]));
export const IsPuzzleBanner = (id: number) => BANNERS[Number(id)] !== undefined;
const PiecesOf = (act: number) => Pieces.filter(p => Number(p.activity_id) === act).sort((a, b) => a.sort_id - b.sort_id);
const LimitOf = (act: number) => Number(Data.resource.find((r: any) => Number(r.id) === act)?.limit) || 21;

// дела заданий: текст задания -> дело, сколько нужно
export const EV = { STAGE: 'stage', SPIRIT: 'spirit', RES1: 'res1', RES2: 'res2', RES3: 'res3', RES4: 'res4', EQUIP_UP: 'equipUp',
    MIRROR: 'mirror', ASSIST: 'assist', GACHA: 'gacha', MANA: 'mana', SOULS: 'souls' };
const KINDS: [RegExp, string][] = [
    [/通关(\d+)次主线关卡/, EV.STAGE], [/消耗(\d+)点精神/, EV.SPIRIT],
    [/完成玛那副本(\d+)次/, EV.RES1], [/完成突破副本(\d+)次/, EV.RES2], [/完成技能副本(\d+)次/, EV.RES3], [/完成装备副本(\d+)次/, EV.RES4],
    [/装备强化(\d+)次/, EV.EQUIP_UP], [/异界之镜探索(\d+)次/, EV.MIRROR], [/使用(\d+)次好友助战/, EV.ASSIST],
    [/进行(\d+)次人偶召唤/, EV.GACHA], [/消耗(\d+)点玛那/, EV.MANA], [/消耗(\d+)点灵魂/, EV.SOULS],
];
export function Goal(m: any): { ev: string; need: number } | null {
    for (const [re, ev] of KINDS) { const r = re.exec(String(m.description || '')); if (r) return { ev, need: Number(r[1]) }; }
    return null;
}
// ресурсные миссии: typeID (cresourcedungeoninfo) -> дело
const RESOURCE_EV: Record<number, string> = { 1: EV.RES1, 2: EV.RES2, 3: EV.RES3, 4: EV.RES4 };

interface ActState { key: number; pieces: number[]; boxes: number[] }
export interface PuzzleState {
    acts: Record<string, ActState>;
    day: number;
    counts: Record<string, number>;   // дело -> сколько за день
    done: number[];                   // сданные сегодня задания
    daily: number[];                  // задания на сегодня
}
const TzMs = (t: number) => -new Date(t).getTimezoneOffset() * 60000;
const DayKey = (t: number) => Math.floor((t + TzMs(t) - RESET_HOUR * 3600000) / DAY);
const BannerKey = (banner: number) => Number(GetEvents().events?.[banner]?.start) || 0;

// идущие пазлы: [баннер, пазл]
export function OpenActs(): [number, number][] {
    return Object.entries(BANNERS).map(([b, a]) => [Number(b), a] as [number, number]).filter(([b]) => IsEventOpen(b));
}

export function GetState(user: any): PuzzleState {
    const info = user.PlayerInfo.UserInfo;
    if (!info.puzzle || typeof info.puzzle !== 'object') info.puzzle = {};
    const s = info.puzzle;
    for (const k of ['acts', 'counts']) if (!s[k] || typeof s[k] !== 'object') s[k] = {};
    if (!Array.isArray(s.done)) s.done = [];
    if (!Number.isFinite(s.day)) s.day = 0;
    const today = DayKey(Date.now());
    if (s.day !== today) { s.day = today; s.counts = {}; s.done = []; s.daily = []; }
    if (!Array.isArray(s.daily) || !s.daily.length || s.daily.some((id: number) => !Missions.some(m => m.id === id))) s.daily = PickDaily(s.done, today * 7919 + (Number(info.userid) || 0));
    return s;
}
// пазл события: заново, если событие включили снова (другое начало)
function Act(user: any, banner: number, act: number): ActState {
    const s = GetState(user), key = BannerKey(banner);
    const a = s.acts[act];
    if (!a || a.key !== key) s.acts[act] = { key, pieces: [], boxes: [] };
    const r = s.acts[act];
    if (!Array.isArray(r.pieces)) r.pieces = [];
    if (!Array.isArray(r.boxes)) r.boxes = [];
    return r;
}
const BannerOf = (act: number) => OpenActs().find(([, a]) => a === Number(act))?.[0];

// задания дня: 3 разных дела, у каждого — вариант «1 раз» или «2 раза» (уже сданное сегодня — остаётся)
function PickDaily(done: number[], seed: number): number[] {
    const groups = new Map<string, any[]>();
    for (const m of Missions) { const g = Goal(m); if (!g) continue; if (!groups.has(g.ev)) groups.set(g.ev, []); groups.get(g.ev)!.push(m); }
    const rnd = (i: number) => Math.abs(Math.imul(seed + i * 40503, 2654435761) ^ (seed >>> 7));
    const kinds = [...groups.keys()];
    const out: number[] = [];
    for (const m of Missions) {
        const k = Goal(m) && kinds.indexOf(Goal(m)!.ev);
        if (done.includes(m.id) && out.length < 3 && typeof k === 'number' && k >= 0) { out.push(m.id); kinds.splice(k, 1); }
    }
    for (let i = 0; out.length < 3 && kinds.length; i++) {
        const ev = kinds.splice(rnd(i) % kinds.length, 1)[0];
        const list = groups.get(ev)!;
        out.push(list[rnd(i + 100) % list.length].id);
    }
    return out;
}
const Today = (s: PuzzleState) => s.daily.map(id => Missions.find(m => m.id === id)).filter(Boolean);
// задания идут, пока идёт хоть один несобранный пазл
function TasksOpen(user: any) {
    return OpenActs().some(([b, a]) => Act(user, b, a).pieces.length < PiecesOf(a).length);
}

// ---------- пазл ----------
function PuzzleInfo(a: ActState, act: number): [number, number][] {
    return PiecesOf(act).map(p => [Number(p.sort_id), a.pieces.includes(Number(p.sort_id)) ? 1 : 0]);
}
const BoxInfo = (a: ActState): [number, number][] => Awards.map(w => [Number(w.id), a.boxes.includes(Number(w.id)) ? 1 : 0]);

export function SendPuzzles(socket: any) {
    const P = require('../../def/activity/sopenpuzzle').default;
    for (const [banner, act] of OpenActs()) {
        const a = Act(socket.userData, banner, act);
        const left = LeftMs(banner);
        socket.send(CmdID.activity.sopenpuzzle, P.Marshal({
            actId: act, deadLine: BigInt(Date.now() + left), leftTime: BigInt(left),
            puzzleInfo: PuzzleInfo(a, act), puzzleNum: a.pieces.length, progressReward: BoxInfo(a),
        }));
    }
}

export async function Unlock(socket: any, actId: number, puzzleId: number) {
    const banner = BannerOf(actId);
    const piece = PiecesOf(Number(actId)).find(p => Number(p.sort_id) === Number(puzzleId));
    if (!banner || !piece) { console.log(`[Пазл] ${actId}: кусочек ${puzzleId} — пазл не идёт`); return; }
    const a = Act(socket.userData, banner, Number(actId));
    if (a.pieces.includes(Number(puzzleId))) return;
    const cost = Number(piece.quantity) || 0;
    const { GetItemCount } = require('../Shop/ShopConfig');
    if (GetItemCount(socket.userData, SHARDS) < cost) {
        socket.send(CmdID.notify.ssendmsgnotify, require('../../def/notify/ssendmsgnotify').default.Marshal({ msgId: 100380, parameters: [] }));
        return;
    }
    if (cost > 0) await require('../Item/UseItem').default(socket, SHARDS, cost);
    const a2 = Act(socket.userData, banner, Number(actId)); // UseItem может заменить userData
    a2.pieces.push(Number(puzzleId));
    socket.send(CmdID.activity.sunlockpuzzle, require('../../def/activity/sunlockpuzzle').default.Marshal({
        activityId: Number(actId), puzzleId: Number(puzzleId), puzzleNum: a2.pieces.length,
    }));
    console.log(`[Пазл] ${socket.userData.PlayerInfo.UserInfo.userid}: пазл ${actId}, кусочек ${puzzleId} (${a2.pieces.length}/${PiecesOf(Number(actId)).length}) за ${cost} Memory Shards`);
    if (a2.pieces.length >= PiecesOf(Number(actId)).length) {
        const album = Albums.find(x => Number(x.event_id) === Number(actId));
        if (album) require('../User/Handbook').OnPuzzleDone(socket, Number(album.id));
    }
}

export async function GetReward(socket: any, actId: number, boxId: number) {
    const banner = BannerOf(actId);
    const w = Awards.find(x => Number(x.id) === Number(boxId));
    if (!banner || !w) return;
    const a = Act(socket.userData, banner, Number(actId));
    if (a.boxes.includes(w.id) || a.pieces.length < Number(w.id)) {
        if (!a.boxes.includes(w.id)) socket.send(CmdID.notify.ssendmsgnotify, require('../../def/notify/ssendmsgnotify').default.Marshal({ msgId: 100381, parameters: [] }));
        return;
    }
    a.boxes.push(w.id);
    await AddItem(socket, [[Number(w.rewarditem), Number(w.quantity)]]);
    const a2 = Act(socket.userData, banner, Number(actId));
    socket.send(CmdID.activity.sgetprogressreward, require('../../def/activity/sgetprogressreward').default.Marshal({
        activityId: Number(actId), progressReward: BoxInfo(a2),
    }));
    console.log(`[Пазл] ${socket.userData.PlayerInfo.UserInfo.userid}: пазл ${actId}, награда за ${w.id}: ${w.rewarditem}×${w.quantity}`);
}

// ---------- задания ----------
function Info(s: PuzzleState, m: any) {
    const g = Goal(m)!, need = g.need, have = Number(s.counts[g.ev]) || 0;
    const status = s.done.includes(m.id) ? TS.COMMITED : have >= need ? TS.FINISHED : TS.PROCESSING;
    return { taskid: m.id, taskstatus: status, conditions: [{ conditionIndex: 0, value: Math.min(have, need), destValue: need }], acceptTime: 0n, visitable: 0 };
}
export function SendTasks(socket: any) {
    const s = GetState(socket.userData);
    const list = TasksOpen(socket.userData) ? Today(s).map(m => Info(s, m)) : [];
    socket.puzzleSent = Object.fromEntries(list.map(i => [i.taskid, `${i.taskstatus}:${i.conditions[0].value}`]));
    const P = require('../../def/task/sactivitytasks').default;
    P.DefaultData.activityTasks = [];
    socket.send(CmdID.task.sactivitytasks, P.Marshal({ activityID: TASKS, activityTasks: list, refresh: 1 }));
}
// прислать изменившиеся задания (после дела в игре)
export function Sync(socket: any) {
    if (!socket || socket.offline || !socket.puzzleSent || !TasksOpen(socket.userData)) return;
    const s = GetState(socket.userData);
    const P = require('../../def/task/srefreshactivitytask').default;
    for (const m of Today(s)) {
        const i = Info(s, m), k = `${i.taskstatus}:${i.conditions[0].value}`;
        if (socket.puzzleSent[m.id] !== k) { socket.puzzleSent[m.id] = k; socket.send(CmdID.task.srefreshactivitytask, P.Marshal({ activityID: TASKS, taskinfo: i })); }
    }
}
async function Commit(socket: any, taskId: number) {
    const s = GetState(socket.userData);
    const m = Today(s).find(x => x.id === Number(taskId));
    if (!m || !TasksOpen(socket.userData) || Info(s, m).taskstatus !== TS.FINISHED) { SendTasks(socket); return; }
    s.done.push(m.id);
    // на руках — не больше лимита пазла (окно пишет «N/21»)
    const open = OpenActs().find(([b, a]) => Act(socket.userData, b, a).pieces.length < PiecesOf(a).length);
    const limit = open ? LimitOf(open[1]) : 21;
    const have = require('../Shop/ShopConfig').GetItemCount(socket.userData, SHARDS);
    const items = (m.rewarditem || []).map((id: number, i: number) => {
        let n = Number(m.rewardquantity?.[i]) || 0;
        if (Number(id) === SHARDS) n = Math.max(0, Math.min(n, limit - have));
        return [Number(id), n];
    }).filter(([id, n]: any) => id && n > 0);
    if (items.length) await AddItem(socket, items);
    console.log(`[Пазл] задание ${m.id} сдано: ${JSON.stringify(items)}`);
    Sync(socket);
}
export const TaskHandlers = { [TASKS]: { send: SendTasks, commit: Commit } };

// дело в игре: n раз (дух, мана, души — количеством)
const CHRONO_EV: Record<string, number> = { assist: 23, mirror: 9 }; // те же дела в заданиях Chrono Gifts
export function OnUser(user: any, ev: string, n = 1) {
    if (CHRONO_EV[ev]) require('./ChronoGifts').OnUser(user, CHRONO_EV[ev], n);
    if (!(n > 0) || !user?.PlayerInfo || !OpenActs().length) return;
    const s = GetState(user);
    s.counts[ev] = (Number(s.counts[ev]) || 0) + n;
}
export function On(socket: any, ev: string, n = 1) {
    try { OnUser(socket?.userData, ev, n); Sync(socket); require('./ChronoGifts').Sync(socket); } catch (e) { console.error(e); }
}
export function OnResourceWin(socket: any, stageId: number) {
    const rows = (p: string): any[] => { const d = require(p).Data; return (Array.isArray(d) ? d : Object.values(d)) as any[]; };
    const stage = rows('../../excel/dungeonselect/cresourcedungeonstage.json').find(r => Number(r.id) === Number(stageId));
    const info = stage && rows('../../excel/dungeonselect/cresourcedungeoninfo.json').find(r => Number(r.id) === Number(stage.dungeonID));
    const ev = info && RESOURCE_EV[Number(info.typeID)];
    if (ev) On(socket, ev);
}
// списаны предметы (UseItem): мана и души
export function OnItemSpent(socket: any, itemId: number, n: number) {
    if (itemId === 35002) On(socket, EV.MANA, n);
    else if (itemId === 35008) On(socket, EV.SOULS, n);
}

// вход в игру / событие включили в панели: пазлы и задания
export function OnLogin(socket: any) {
    try {
        if (!OpenActs().length) return;
        SendPuzzles(socket);
        SendTasks(socket);
    } catch (e) { console.error(e); }
}
