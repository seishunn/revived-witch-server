// Событие «Summer Breeze» (仲夏微风): баннер 100, событие 34001. В клиенте — движок китайского Дня детей
// (папка children, BM_Children / DM_Children, менеджер 16).
//
// Что ждёт клиент (lua-код клиента 0.2.2):
//   - srefreshacttime { activityId 34001, leftTime } — без него баннер пишет «событие не идёт» (IsActivityOpen);
//   - schildrendayinfo { awards: узел -> 0 закрыт / 1 получен / 2 можно забрать, score — сколько Cicada Slough
//     потрачено в обмене, leftTimes: товар обмена -> сколько ещё можно, taskFinishLeft — мс до конца заданий };
//     получив его впервые, клиент сам просит задания (task.cactivitytasks 7) и магазин 41;
//   - вкладка «Задания»: дела по всей игре, награда — Cicada Slough (35055). Список в окне не прокручивается и
//     вмещает ровно 3 карточки (FrameTask 960 / ячейка 304), а в таблице задания разбиты по sortid на 3 группы:
//     1 — «Ежедневный вход», 2 и 3 — по 7 дел. Значит, в день было 3 задания: вход + одно дело из группы 2
//     + одно из группы 3 (выбираются заново каждый день в 04:00);
//   - вкладка «Обмен»: cawardexchange { node } — товар cchildrensdayshop за Cicada Slough; потраченное (score)
//     открывает награды cchildrensdayextraaward, их забирают cfetchscoreaward { node };
//   - вкладка «Магазин» (№41) — товары были только на сервере, здесь пустой.
//
// Выбрано здесь (на оригинальном сервере не сохранилось):
//   - задания ежедневные (сброс в 04:00): в таблице «Ежедневный вход» и дела на день;
//   - сколько нужно — по тексту задания: 3 боя ресурсной миссии, 30 энергии, остальное 1 раз;
//   - задания (Spinning Windmill) и наборы (Summer Pack) идут первые 7 дней события, обмен — всё событие
//     (справки 701886/701887: «July 5 – July 19» и «July 5 – July 12»);
//     settings.events.summerBreeze.taskDays — сколько дней от начала, 0 — до конца события.
//   - вкладка «Summer Pack» — Activity/SummerPacks.ts.
import { CmdID } from '../../CmdID';
import AddItem from '../Item/AddItem';
import { IsEventOpen, LeftMs, GetEvents } from './Events';

export const ACTIVITY_ID = 34001;
export const BANNER = 100;
export const TASKS = 7; // CActivityTasks.CHILDREN_DAY
export const SHOP = 41;
export const CICADA = 35055;
const TS = { COMMITED: 1, FINISHED: 3, PROCESSING: 4 };
const AW = { LOCKED: 0, FETCHED: 1, TO_FETCH: 2 };
const DAY = 86400000, RESET_HOUR = 4;

const rows = (p: string): any[] => { const d = require(p).Data; return (Array.isArray(d) ? d : Object.values(d)) as any[]; };
// таблицы клиента EN (client_summer_breeze.json, tools/export_summer_breeze.py)
const Data: any = require('./client_summer_breeze.json');
const Missions: any[] = Data.missions;
const Awards: any[] = Data.awards;
const Exchange: any[] = Data.exchange;

// дела заданий (endevent) -> сколько нужно
export const EV = { LOGIN: 1, MANA: 2, MAIN_STAGE: 3, BREAK: 4, YARD: 5, FRIEND_SHOP: 6, EQUIP_DUNGEON: 7, GIFT: 8, EQUIP_UP: 9, SKILL_DUNGEON: 10, ROLE_UP: 11, SPIRIT: 12, GACHA: 13, MIRROR: 14, ARENA: 15 };
const NEED: Record<number, number> = { [EV.MANA]: 3, [EV.BREAK]: 3, [EV.EQUIP_DUNGEON]: 3, [EV.SKILL_DUNGEON]: 3, [EV.SPIRIT]: 30 };
// ресурсные миссии: typeID (cresourcedungeoninfo) -> дело
const RESOURCE_EV: Record<number, number> = { 1: EV.MANA, 2: EV.BREAK, 3: EV.SKILL_DUNGEON, 4: EV.EQUIP_DUNGEON };

export function Settings(): any { return (GetEvents() as any).summerBreeze || {}; }

export interface SummerBreezeState {
    key: number; day: number;
    counts: Record<string, number>;   // дело -> сколько за день
    done: number[];                   // сданные сегодня задания
    score: number;                    // Cicada Slough, потраченные в обмене
    awards: number[];                 // полученные награды за потраченное
    bought: Record<string, number>;   // товар обмена -> куплено
    daily: number[];                  // задания на сегодня (по одному из каждой группы sortid)
}
function EventKey(): number { return Number(GetEvents().events?.[BANNER]?.start) || 0; }
const TzMs = (t: number) => -new Date(t).getTimezoneOffset() * 60000;
const DayKey = (t: number) => Math.floor((t + TzMs(t) - RESET_HOUR * 3600000) / DAY);

export function GetState(user: any): SummerBreezeState {
    const info = user.PlayerInfo.UserInfo;
    const key = EventKey();
    if (!info.summerBreeze || typeof info.summerBreeze !== 'object' || info.summerBreeze.key !== key) info.summerBreeze = { key };
    const s = info.summerBreeze;
    for (const k of ['counts', 'bought']) if (!s[k] || typeof s[k] !== 'object') s[k] = {};
    for (const k of ['done', 'awards']) if (!Array.isArray(s[k])) s[k] = [];
    for (const k of ['score', 'day']) if (!Number.isFinite(s[k])) s[k] = 0;
    const today = DayKey(Date.now());
    if (s.day !== today) { s.day = today; s.counts = {}; s.done = []; s.daily = []; }
    if (!Array.isArray(s.daily) || !s.daily.length || s.daily.some((id: number) => !Missions.some(m => m.id === id))) s.daily = PickDaily(s.done, today * 7919 + (Number(info.userid) || 0));
    return s;
}
// задания дня: по одному из каждой группы sortid (уже сданное сегодня — остаётся в списке)
// (выбор — от дня и игрока, без общего Math.random: не сдвигает случайности других систем)
function PickDaily(done: number[], seed: number): number[] {
    const groups = new Map<number, any[]>();
    for (const m of Missions) { const g = Number(m.sortid) || 0; if (!groups.has(g)) groups.set(g, []); groups.get(g)!.push(m); }
    return [...groups.keys()].sort((a, b) => a - b).map(g => {
        const list = groups.get(g)!;
        const kept = list.find(m => done.includes(m.id));
        const r = Math.abs(Math.imul(seed + g * 40503, 2654435761) ^ (seed >>> 7));
        return (kept || list[r % list.length]).id;
    });
}
const Today = (s: SummerBreezeState) => Missions.filter(m => s.daily.includes(m.id));

// задания идут, пока не кончилось событие (или taskDays дней от начала)
function TaskLeftMs(now = Date.now()) {
    const left = LeftMs(BANNER, now);
    const days = Settings().taskDays === undefined ? 7 : Number(Settings().taskDays) || 0;
    const start = EventKey() * 1000;
    if (!left || !days || !start) return left;
    return Math.max(0, Math.min(left, start + days * DAY - now));
}
const TasksOpen = () => TaskLeftMs() > 0;

// ---------- задания ----------
function Info(s: SummerBreezeState, m: any) {
    const need = NEED[Number(m.endevent)] || 1, have = Number(s.counts[m.endevent]) || 0;
    const status = s.done.includes(m.id) ? TS.COMMITED : have >= need ? TS.FINISHED : TS.PROCESSING;
    return { taskid: m.id, taskstatus: status, conditions: [{ conditionIndex: 0, value: Math.min(have, need), destValue: need }], acceptTime: 0n, visitable: 0 };
}
export function SendTasks(socket: any) {
    // игрок в игре с прошлого дня: «вход за день» — при первом открытии заданий в новый день
    if (IsEventOpen(BANNER) && !(Number(GetState(socket.userData).counts[EV.LOGIN]) > 0)) OnUser(socket.userData, EV.LOGIN);
    const s = GetState(socket.userData);
    const list = TasksOpen() ? Today(s).map(m => Info(s, m)) : [];
    socket.summerBreezeSent = Object.fromEntries(list.map(i => [i.taskid, `${i.taskstatus}:${i.conditions[0].value}`]));
    const P = require('../../def/task/sactivitytasks').default;
    P.DefaultData.activityTasks = [];
    socket.send(CmdID.task.sactivitytasks, P.Marshal({ activityID: TASKS, activityTasks: list, refresh: 1 }));
}
// прислать изменившиеся задания (после дела в игре)
export function Sync(socket: any) {
    if (!socket || socket.offline || !socket.summerBreezeSent || !TasksOpen()) return;
    const s = GetState(socket.userData);
    const P = require('../../def/task/srefreshactivitytask').default;
    for (const m of Today(s)) {
        const i = Info(s, m), k = `${i.taskstatus}:${i.conditions[0].value}`;
        if (socket.summerBreezeSent[m.id] !== k) { socket.summerBreezeSent[m.id] = k; socket.send(CmdID.task.srefreshactivitytask, P.Marshal({ activityID: TASKS, taskinfo: i })); }
    }
}
async function Commit(socket: any, taskId: number) {
    const s = GetState(socket.userData);
    const m = Today(s).find(x => x.id === Number(taskId));
    if (!m || !TasksOpen() || Info(s, m).taskstatus !== TS.FINISHED) { SendTasks(socket); return; }
    s.done.push(m.id);
    const items = (m.rewarditem || []).map((id: number, i: number) => [Number(id), Number(m.rewardquantity?.[i]) || 0]).filter(([id, n]: any) => id && n > 0);
    if (items.length) await AddItem(socket, items);
    console.log(`[Summer Breeze] задание ${m.id} сдано: ${JSON.stringify(items)}`);
    Sync(socket);
}
export const TaskHandlers = { [TASKS]: { send: SendTasks, commit: Commit } };

// дело в игре: n раз (энергия — количеством)
// те же дела в заданиях Chrono Gifts (endEvent cbpdailytaskconfig)
const CHRONO_EV: Record<number, number> = { [EV.YARD]: 21, [EV.FRIEND_SHOP]: 12, [EV.GIFT]: 6, [EV.EQUIP_UP]: 7, [EV.ROLE_UP]: 26, [EV.SPIRIT]: 25, [EV.ARENA]: 24 };
export function OnUser(user: any, ev: number, n = 1) {
    if (CHRONO_EV[ev]) require('./ChronoGifts').OnUser(user, CHRONO_EV[ev], n);
    if (!(n > 0) || !IsEventOpen(BANNER) || !TasksOpen()) return;
    const s = GetState(user);
    s.counts[ev] = (Number(s.counts[ev]) || 0) + n;
}
export function On(socket: any, ev: number, n = 1) {
    try { OnUser(socket?.userData, ev, n); Sync(socket); require('./ChronoGifts').Sync(socket); } catch (e) { console.error(e); }
}
// ресурсная миссия выиграна: этап -> тип миссии
export function OnResourceWin(socket: any, stageId: number) {
    const stage = rows('../../excel/dungeonselect/cresourcedungeonstage.json').find(r => Number(r.id) === Number(stageId));
    const info = stage && rows('../../excel/dungeonselect/cresourcedungeoninfo.json').find(r => Number(r.id) === Number(stage.dungeonID));
    const ev = info && RESOURCE_EV[Number(info.typeID)];
    if (ev) On(socket, ev);
}

// ---------- обмен и награды за потраченное ----------
function AwardStatus(s: SummerBreezeState, a: any) {
    return s.awards.includes(a.id) ? AW.FETCHED : s.score >= Number(a.neednum) ? AW.TO_FETCH : AW.LOCKED;
}
export function SendInfo(socket: any) {
    const s = GetState(socket.userData);
    const W = require('../../../util/buffer/BufferWriter').default;
    const w = new W();
    w.writeCompactInt32(Awards.length);
    for (const a of Awards) { w.writeInt32(a.id); w.writeInt32(AwardStatus(s, a)); }
    w.writeInt32(s.score);
    w.writeCompactInt32(Exchange.length);
    for (const e of Exchange) { w.writeInt32(e.id); w.writeInt32(Math.max(0, Number(e.Stock) - (Number(s.bought[e.id]) || 0))); }
    w.writeInt64(BigInt(TaskLeftMs()));
    socket.send(CmdID.childrenday.schildrendayinfo, w.getBuffer());
}
export async function ExchangeItem(socket: any, node: number) {
    const s = GetState(socket.userData);
    const e = Exchange.find(x => x.id === Number(node));
    const left = e ? Number(e.Stock) - (Number(s.bought[e.id]) || 0) : 0;
    const { GetItemCount } = require('../Shop/ShopConfig');
    if (!e || !IsEventOpen(BANNER) || left <= 0 || GetItemCount(socket.userData, Number(e.MoneyType)) < Number(e.Price)) {
        console.log(`[Summer Breeze] обмен ${node} отклонён`); SendInfo(socket); return;
    }
    await require('../Item/UseItem').default(socket, Number(e.MoneyType), Number(e.Price));
    s.bought[e.id] = (Number(s.bought[e.id]) || 0) + 1;
    if (Number(e.MoneyType) === CICADA) s.score += Number(e.Price);
    await AddItem(socket, [[Number(e.Items), Number(e.Nums) || 1]]);
    console.log(`[Summer Breeze] обмен ${e.id}: ${e.Items} ×${e.Nums} за ${e.Price}, потрачено всего ${s.score}`);
    SendInfo(socket);
}
export async function FetchAward(socket: any, node: number) {
    const s = GetState(socket.userData);
    const a = Awards.find(x => x.id === Number(node));
    if (a && AwardStatus(s, a) === AW.TO_FETCH) {
        s.awards.push(a.id);
        const items = (a.rewarditem || []).map((id: number, i: number) => [Number(id), Number(a.rewardquantity?.[i]) || 0]).filter(([id, n]: any) => id && n > 0);
        await AddItem(socket, items);
        console.log(`[Summer Breeze] награда ${a.id} получена`);
    }
    SendInfo(socket);
}

// ---------- вход в игру ----------
export function OnLogin(socket: any) {
    try {
        if (!IsEventOpen(BANNER)) return;
        OnUser(socket.userData, EV.LOGIN);
        SendInfo(socket);
    } catch (e) { console.log('[Summer Breeze] ошибка при входе:', e); }
}
