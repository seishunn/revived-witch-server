// Событие «Answers to Prayers» (双十一, Double Eleven): баннеры 19002 (EN, 18–25 октября 2022) и 46, функция 12,
// окно activity/doubleeleven (BM_DoubleEleven / DM_DoubleEleven, менеджер 9).
//
// Что ждёт клиент (lua-код клиента 0.2.2):
//   - ssenddoubleelevenactivity { state 0/1, startTime, endTime } — без state 1 баннер пишет «событие не идёт»;
//     получив state 1, клиент сам просит задания (task.cactivitytasks 4);
//   - вкладка «Daily Quests»: mission.celevenmissioncfg — пороги дневной активности 20/40/60/80/100
//     (Divination Crystal 1/1/2/2/4) и «500 активности за событие» (30, refreshType 1 — сверху окна);
//     сдача — ccommitactivitytask 4, ответ srefreshactivitytask; активность — ежедневные задания (User/DailyTasks.ts);
//   - вкладка «Lucky Divination»: copendoubleelevenactivity -> sopendoubleelevenactivity { poolId, openCards
//     {место 1–9: {itemId, itemNum}} }; copendoubleelevencard { poolId, position } -> sopendoubleelevencard
//     { poolId, position, cardType 0 обычная / 1 Bonus Card, itemInfo } — стоит 2 Divination Crystal
//     (activity.celevenitemcfg). Bonus Card — редкий предмет, после неё поле обновляется (клиент очищает карты
//     и берёт новый poolId из ответа). Окно наград клиент показывает сам.
//
// Выбрано здесь (на оригинальном сервере не сохранилось): что лежит в картах — settings/events.json →
// doubleEleven.cards { normal: [[id, n, вес]…], bonus: [[id, n, вес]…] }; Bonus Card — одно из 9 мест поля.
// Активность «за событие» — сумма дневной активности по дням, пока событие идёт.
import { CmdID } from '../../CmdID';
import AddItem from '../Item/AddItem';
import { IsEventOpen, LeftMs, GetEvents } from './Events';

export const BANNERS = [19002, 46];
export const TASKS = 4; // CActivityTasks.DOUBLE_ELEVEN
export const CRYSTAL = 35037;
const COST = 2, CARDS = 9;
const TS = { COMMITED: 1, FINISHED: 3, PROCESSING: 4 };
const NORMAL_CARD = 0, GOLD_CARD = 1;
const DAY = 86400000, RESET_HOUR = 4;
const rows = (p: string): any[] => { const d = require(p).Data; return (Array.isArray(d) ? d : Object.values(d)) as any[]; };
export const Missions: any[] = rows('../../excel/mission/celevenmissioncfg.json').sort((a, b) => a.sortid - b.sortid);
// сколько активности нужно — из описания задания («活跃度达到20», как английский текст «Activeness reaches 20»;
// в названии у 110002–110006 числа другие, а игра показывает описание)
const NeedOf = (m: any) => Number(/(\d+)/.exec(String(m.description || ''))?.[1]) || 0;
const IsTotal = (m: any) => Number(m.refreshType) === 1;

const DEFAULT_CARDS = {
    normal: [[35002, 5000, 20], [35017, 20, 15], [70001, 2, 15], [35008, 50, 10], [35018, 30, 10], [30076, 1, 10], [31038, 1, 10], [35009, 50, 10]] as [number, number, number][],
    bonus: [[35001, 100, 40], [30077, 1, 30], [40029, 1, 30]] as [number, number, number][],
};
export function Settings(): any { return (GetEvents() as any).doubleEleven || {}; }
const Triples = (v: any, def: [number, number, number][]) => Array.isArray(v) && v.length && v.every(p => Array.isArray(p) && p.length >= 2)
    ? v.map((p: any) => [Number(p[0]), Number(p[1]), Number(p[2]) || 1] as [number, number, number]).filter(([id, n, w]) => id > 0 && n > 0 && w > 0) : def;
const Cards = () => ({ normal: Triples(Settings().cards?.normal, DEFAULT_CARDS.normal), bonus: Triples(Settings().cards?.bonus, DEFAULT_CARDS.bonus) });

// ---------- время ----------
const Banner = () => BANNERS.find(b => IsEventOpen(b));
export const IsOpen = () => Banner() !== undefined;
const StartSec = () => { const b = Banner(); return b ? Number(GetEvents().events?.[b]?.start) || 0 : 0; };
const TzMs = (t: number) => -new Date(t).getTimezoneOffset() * 60000;
const DayKey = (t: number) => Math.floor((t + TzMs(t) - RESET_HOUR * 3600000) / DAY);

// ---------- состояние ----------
interface Pool { id: number; bonus: number; opened: Record<string, [number, number]> }
export interface DoubleElevenState { key: number; day: number; done: number[]; totalDone: number; days: Record<string, number>; pool: Pool }
const Uid = (user: any) => Number(user?.PlayerInfo?.UserInfo?.userid) || 0;
// случайность от игрока и поля, без общего Math.random
function Rand(seed: number) { let t = (seed >>> 0) + 0x6D2B79F5; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const NewPool = (user: any, id: number): Pool => ({ id, bonus: 1 + Math.floor(Rand(Uid(user) * 7919 + id * 104729) * CARDS), opened: {} });
export function GetState(user: any): DoubleElevenState {
    const info = user.PlayerInfo.UserInfo;
    const key = StartSec();
    if (!info.doubleEleven || typeof info.doubleEleven !== 'object' || info.doubleEleven.key !== key) info.doubleEleven = { key };
    const s = info.doubleEleven;
    if (!Array.isArray(s.done)) s.done = [];
    if (!s.days || typeof s.days !== 'object') s.days = {};
    s.totalDone = Number(s.totalDone) || 0;
    if (!s.pool || typeof s.pool !== 'object' || !(s.pool.id >= 1)) s.pool = NewPool(user, 1);
    if (!s.pool.opened || typeof s.pool.opened !== 'object') s.pool.opened = {};
    const today = DayKey(Date.now());
    if (s.day !== today) { s.day = today; s.done = []; }
    return s;
}
// активность сегодня и за событие
const TodayActive = (user: any) => Number(require('../User/DailyTasks').Active(user)) || 0;
function Remember(user: any, s: DoubleElevenState) {
    if (!IsOpen()) return;
    const k = String(DayKey(Date.now()));
    s.days[k] = Math.max(Number(s.days[k]) || 0, TodayActive(user));
}
const Total = (s: DoubleElevenState) => Object.values(s.days).reduce((a, n) => a + (Number(n) || 0), 0);

// ---------- событие ----------
export function SendActivity(socket: any) {
    const open = IsOpen(), now = Date.now();
    const left = open ? LeftMs(Banner()!) : 0;
    socket.send(CmdID.activity.ssenddoubleelevenactivity, require('../../def/activity/ssenddoubleelevenactivity').default.Marshal({
        state: open ? 1 : 0,
        startTime: BigInt(StartSec() ? StartSec() * 1000 : now), endTime: BigInt(open && left > 0 ? now + left : now),
    }));
}
export function OnLogin(socket: any) {
    try { SendActivity(socket); } catch (e) { console.log('[Answers to Prayers] ошибка при входе:', e); }
}

// ---------- задания ----------
function Info(user: any, s: DoubleElevenState, m: any) {
    const need = NeedOf(m), have = Math.min(IsTotal(m) ? Total(s) : TodayActive(user), need);
    const done = IsTotal(m) ? s.totalDone === m.id : s.done.includes(m.id);
    const status = done ? TS.COMMITED : have >= need ? TS.FINISHED : TS.PROCESSING;
    return { taskid: m.id, taskstatus: status, conditions: [{ conditionIndex: 0, value: have, destValue: need }], acceptTime: 0n, visitable: 0 };
}
const Key = (i: any) => `${i.taskstatus}:${i.conditions[0].value}`;
export function SendTasks(socket: any) {
    const user = socket.userData, s = GetState(user);
    Remember(user, s);
    const list = IsOpen() ? Missions.map(m => Info(user, s, m)) : [];
    socket.doubleElevenSent = Object.fromEntries(list.map(i => [i.taskid, Key(i)]));
    const P = require('../../def/task/sactivitytasks').default;
    P.DefaultData.activityTasks = [];
    socket.send(CmdID.task.sactivitytasks, P.Marshal({ activityID: TASKS, activityTasks: list, refresh: 1 }));
}
export function Sync(socket: any) {
    if (!socket || socket.offline || !socket.doubleElevenSent || !IsOpen()) return;
    const user = socket.userData, s = GetState(user);
    Remember(user, s);
    const P = require('../../def/task/srefreshactivitytask').default;
    for (const m of Missions) {
        const i = Info(user, s, m);
        if (socket.doubleElevenSent[m.id] !== Key(i)) { socket.doubleElevenSent[m.id] = Key(i); socket.send(CmdID.task.srefreshactivitytask, P.Marshal({ activityID: TASKS, taskinfo: i })); }
    }
}
// активность выросла (сдано ежедневное задание)
export function OnActive(socket: any) { try { Sync(socket); } catch (e) { console.error(e); } }
async function Commit(socket: any, taskId: number) {
    const user = socket.userData, s = GetState(user);
    Remember(user, s);
    const m = Missions.find(x => x.id === Number(taskId));
    if (!m || !IsOpen() || Info(user, s, m).taskstatus !== TS.FINISHED) { SendTasks(socket); return; }
    if (IsTotal(m)) s.totalDone = m.id; else s.done.push(m.id);
    const items = (m.rewarditem || []).map((id: number, i: number) => [Number(id), Number(m.rewardquantity?.[i]) || 0]).filter(([id, n]: any) => id && n > 0);
    if (items.length) await AddItem(socket, items);
    console.log(`[Answers to Prayers] ${Uid(user)}: задание ${m.id} сдано: ${JSON.stringify(items)}`);
    Sync(socket);
}
export const TaskHandlers = { [TASKS]: { send: SendTasks, commit: Commit } };

// ---------- Lucky Divination ----------
function OpenCards(pool: Pool) {
    return Object.entries(pool.opened).map(([pos, [itemId, itemNum]]) => [Number(pos), { itemId, itemNum }] as [number, any]);
}
export function SendCards(socket: any) {
    const s = GetState(socket.userData);
    socket.send(CmdID.activity.sopendoubleelevenactivity, require('../../def/activity/sopendoubleelevenactivity').default.Marshal({
        poolId: s.pool.id, openCards: OpenCards(s.pool),
    }));
}
function Pick(list: [number, number, number][], r: number): [number, number] {
    const sum = list.reduce((a, [, , w]) => a + w, 0);
    let x = r * sum;
    for (const [id, n, w] of list) { if ((x -= w) < 0) return [id, n]; }
    const [id, n] = list[list.length - 1];
    return [id, n];
}
export async function OpenCard(socket: any, poolId: number, position: number) {
    const user = socket.userData, s = GetState(user);
    const { GetItemCount } = require('../Shop/ShopConfig');
    const pos = Number(position);
    const ok = IsOpen() && Number(poolId) === s.pool.id && pos >= 1 && pos <= CARDS && !s.pool.opened[pos] && GetItemCount(user, CRYSTAL) >= COST;
    if (!ok) {
        console.log(`[Answers to Prayers] ${Uid(user)}: карта ${poolId}/${position} не открыта`);
        SendCards(socket); // окно перерисует поле и снова даст нажимать
        return;
    }
    await require('../Item/UseItem').default(socket, CRYSTAL, COST);
    const gold = pos === s.pool.bonus;
    const r = Rand(Uid(user) * 31 + s.pool.id * 7919 + Object.keys(s.pool.opened).length * 131 + pos);
    const [itemId, itemNum] = Pick(gold ? Cards().bonus : Cards().normal, r);
    const used = s.pool.id;
    if (gold) s.pool = NewPool(user, used + 1); else s.pool.opened[pos] = [itemId, itemNum];
    const { AddItemInfos } = await AddItem(socket, [[itemId, itemNum]], true);
    const info = (AddItemInfos || []).find((x: any) => Number(x.id) === itemId)
        || { gain: 0, id: itemId, itemtype: 1, bagtype: 0, number: itemNum, delTime: [] };
    socket.send(CmdID.activity.sopendoubleelevencard, require('../../def/activity/sopendoubleelevencard').default.Marshal({
        poolId: s.pool.id, position: pos, cardType: gold ? GOLD_CARD : NORMAL_CARD, itemInfo: { ...info, number: itemNum },
    }));
    console.log(`[Answers to Prayers] ${Uid(user)}: поле ${used}, карта ${pos}${gold ? ' (Bonus Card)' : ''} → ${itemId} × ${itemNum}`);
}
