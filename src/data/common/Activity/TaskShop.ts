// Событие «Autumn Harvest» (枫收时节): баннер 168, событие 45002 (EN: 22 ноября – 6 декабря 2022).
// В клиенте — общий шаблон «задания + магазин» (папка activitycommon, BM_CommonActivity / DM_CommonActivity;
// баннер bannerfunction 19). Тот же шаблон у Qixi (45001, баннер 143, «Heartbeat Journey»; награда — Heartbeat Points
// 35065, шкала 20–300 при 315 за все задания) — строка в ACTS, магазин — TaskShopPacks.ts.
//
// Что ждёт клиент (lua-код клиента 0.2.2):
//   - activity.staskshopact { activityId, leftTime мс, award: награда -> 1 получена / 0 нет } — без него баннер
//     пишет «событие не идёт» (GetIsOpen); пришёл с leftTime <= 0 — окно закрывается. Клиент держит только одно
//     такое событие (каждый пакет стирает прежнее);
//   - вкладка «Autumn Harvest» (задания): список — task.sactivitytasks с activityID 10 (TASK_SHOP); окно его само
//     не просит — сервер шлёт при входе. Задания — mission.cactivemissionmod (activeID события), refreshType 2 —
//     на всё событие, без ежедневного сброса; награда — Plump Wheat (35073). Сдать — task.ccommitactivitytask;
//   - шкала наград mission.cactivemissionmodreward: «набери needNum Plump Wheat» — activity.creceivetaskshop
//     { activityId, rewardID } -> sreceivetaskshop { activityId, rewardID }. Пшеница не тратится (клиент сравнивает
//     needNum с тем, сколько её сейчас), других трат у неё нет. Все задания дают 705 — ровно на всю шкалу (700);
//   - вкладка «Bountiful Granary» — магазин №48 (DataCommon.CommonActivity.Shop.ShopId), наборы ниже.
//
// Сколько нужно сделать — из названия задания (cactivemissionmod.missionname, условия в клиенте только для Qixi):
//   玛那/突破/技能/装备副本 — победы в ресурсных миссиях Mana / Breakthrough / Skill / Equipment (typeID 1/2/3/4),
//   消耗N点精神 — потратить энергию, 探索N次异界之境 — отправить исследование зеркала, 时空裂隙 — бои
//   Chronospace Breach (中获胜 — победы).
//
// Хранится в PlayerInfo.UserInfo.taskShop[событие] = { key (начало события), counts, done, awards, packs }.
import { CmdID } from '../../CmdID';
import AddItem from '../Item/AddItem';
import { IsEventOpen, LeftMs, GetEvents } from './Events';

export const TASKS = 10; // CActivityTasks.TASK_SHOP
export const SHOP = 48;
const TS = { COMMITED: 1, FINISHED: 3, PROCESSING: 4 };

interface Act { actId: number; banner: number; name: string; settings: string }
export const ACTS: Act[] = [
    { actId: 45002, banner: 168, name: 'Autumn Harvest', settings: 'autumnHarvest' },
    // Qixi (七夕, «Heartbeat Journey»): в английской версии не шло — английские тексты в tools/clienttext
    { actId: 45001, banner: 143, name: 'Qixi', settings: 'qixi' },
];

// таблицы клиента EN (client_task_shop.json, tools/export_task_shop.py)
const Data: any = require('./client_task_shop.json');
const MissionsOf = (actId: number): any[] => Data.missions.filter((m: any) => Number(m.activeID) === actId);
const AwardsOf = (actId: number): any[] => Data.awards.filter((a: any) => Number(a.activeID) === actId);

// дело задания и сколько нужно — по названию
export const EV = { RES1: 'res1', RES2: 'res2', RES3: 'res3', RES4: 'res4', SPIRIT: 'spirit', MIRROR: 'mirror', ARENA: 'arena', ARENA_WIN: 'arenaWin' };
const KINDS: [RegExp, string][] = [
    [/时空裂隙中获胜(\d+)次/, EV.ARENA_WIN], [/进行(\d+)次时空裂隙/, EV.ARENA],
    [/进行(\d+)次玛那副本/, EV.RES1], [/进行(\d+)次突破副本/, EV.RES2], [/进行(\d+)次技能副本/, EV.RES3], [/进行(\d+)次装备副本/, EV.RES4],
    [/消耗(\d+)点精神/, EV.SPIRIT], [/探索(\d+)次异界之境/, EV.MIRROR],
];
export function Goal(m: any): { ev: string; need: number } | null {
    for (const [re, ev] of KINDS) { const r = re.exec(String(m.missionname || '')); if (r) return { ev, need: Number(r[1]) }; }
    return null;
}

// настройки идущего события: settings/events.json → autumnHarvest / qixi
export function Settings(): any { const a = Current(); return (a && (GetEvents() as any)[a.settings]) || {}; }

// идущее событие (клиент держит одно)
export function Current(): Act | undefined { return ACTS.find(a => IsEventOpen(a.banner)); }
export const ActOf = (actId: number) => ACTS.find(a => a.actId === actId);

export interface TaskShopState { key: number; counts: Record<string, number>; done: number[]; awards: number[]; packs: any }
const EventKey = (a: Act) => Number(GetEvents().events?.[a.banner]?.start) || 0;
export function GetState(user: any, a: Act): TaskShopState {
    const info = user.PlayerInfo.UserInfo;
    if (!info.taskShop || typeof info.taskShop !== 'object') info.taskShop = {};
    const key = EventKey(a);
    let s = info.taskShop[a.actId];
    if (!s || typeof s !== 'object' || s.key !== key) s = info.taskShop[a.actId] = { key };
    if (!s.counts || typeof s.counts !== 'object') s.counts = {};
    for (const k of ['done', 'awards']) if (!Array.isArray(s[k])) s[k] = [];
    if (!s.packs || typeof s.packs !== 'object') s.packs = {};
    return s;
}

// ---------- шкала наград и состояние события ----------
export function Send(socket: any) {
    const a = Current();
    if (!a) return;
    const s = GetState(socket.userData, a);
    const P = require('../../def/activity/staskshopact').default;
    P.DefaultData.award = [];
    socket.send(CmdID.activity.staskshopact, P.Marshal({
        activityId: a.actId, leftTime: BigInt(LeftMs(a.banner)),
        award: AwardsOf(a.actId).map(r => [Number(r.id), s.awards.includes(Number(r.id)) ? 1 : 0]),
    }));
}

export async function ReceiveAward(socket: any, actId: number, rewardId: number) {
    const a = Current();
    const r = a && a.actId === actId ? AwardsOf(actId).find(x => Number(x.id) === rewardId) : undefined;
    const s = a && GetState(socket.userData, a);
    const { GetItemCount } = require('../Shop/ShopConfig');
    if (!a || !r || !s || s.awards.includes(rewardId) || GetItemCount(socket.userData, Number(r.needItem)) < Number(r.needNum)) {
        console.log(`[${a?.name || 'Задания + магазин'}] награда ${rewardId} события ${actId} отклонена`);
        Send(socket);
        return;
    }
    s.awards.push(rewardId);
    await AddItem(socket, [[Number(r.rewardItem), Number(r.rewardNum) || 1]]);
    socket.send(CmdID.activity.sreceivetaskshop, require('../../def/activity/sreceivetaskshop').default.Marshal({ activityId: actId, rewardID: rewardId }));
    console.log(`[${a.name}] награда ${rewardId} (${r.needNum} ${r.needItem}): ${r.rewardItem} ×${r.rewardNum}`);
}

// ---------- задания ----------
function Info(s: TaskShopState, m: any) {
    const g = Goal(m) || { ev: '', need: 1 };
    const have = Number(s.counts[g.ev]) || 0;
    const status = s.done.includes(m.id) ? TS.COMMITED : have >= g.need ? TS.FINISHED : TS.PROCESSING;
    return { taskid: m.id, taskstatus: status, conditions: [{ conditionIndex: 0, value: Math.min(have, g.need), destValue: g.need }], acceptTime: 0n, visitable: 0 };
}
export function SendTasks(socket: any) {
    const a = Current();
    const s = a && GetState(socket.userData, a);
    const list = a && s ? MissionsOf(a.actId).map(m => Info(s, m)) : [];
    socket.taskShopSent = Object.fromEntries(list.map(i => [i.taskid, `${i.taskstatus}:${i.conditions[0].value}`]));
    const P = require('../../def/task/sactivitytasks').default;
    P.DefaultData.activityTasks = [];
    socket.send(CmdID.task.sactivitytasks, P.Marshal({ activityID: TASKS, activityTasks: list, refresh: 1 }));
}
// прислать изменившиеся задания (после дела в игре)
export function Sync(socket: any) {
    const a = Current();
    if (!a || !socket || socket.offline || !socket.taskShopSent) return;
    const s = GetState(socket.userData, a);
    const P = require('../../def/task/srefreshactivitytask').default;
    for (const m of MissionsOf(a.actId)) {
        const i = Info(s, m), k = `${i.taskstatus}:${i.conditions[0].value}`;
        if (socket.taskShopSent[m.id] !== k) { socket.taskShopSent[m.id] = k; socket.send(CmdID.task.srefreshactivitytask, P.Marshal({ activityID: TASKS, taskinfo: i })); }
    }
}
async function Commit(socket: any, taskId: number) {
    const a = Current();
    const s = a && GetState(socket.userData, a);
    const m = a && MissionsOf(a.actId).find(x => x.id === Number(taskId));
    if (!a || !s || !m || Info(s, m).taskstatus !== TS.FINISHED) { SendTasks(socket); return; }
    s.done.push(m.id);
    const items = (m.rewarditem || []).map((id: number, i: number) => [Number(id), Number(m.rewardquantity?.[i]) || 0]).filter(([id, n]: any) => id && n > 0);
    if (items.length) await AddItem(socket, items);
    console.log(`[${a.name}] задание ${m.id} сдано: ${JSON.stringify(items)}`);
    Sync(socket);
}
export const TaskHandlers = { [TASKS]: { send: SendTasks, commit: Commit } };

// дело в игре: n раз (энергия — количеством)
export function OnUser(user: any, ev: string, n = 1) {
    const a = Current();
    if (!a || !(n > 0) || !user?.PlayerInfo?.UserInfo) return;
    const s = GetState(user, a);
    s.counts[ev] = (Number(s.counts[ev]) || 0) + n;
}
export function On(socket: any, ev: string, n = 1) {
    try { OnUser(socket?.userData, ev, n); Sync(socket); } catch (e) { console.error(e); }
}
// ресурсная миссия выиграна: этап -> тип миссии (cresourcedungeoninfo.typeID)
const rows = (p: string): any[] => { const d = require(p).Data; return (Array.isArray(d) ? d : Object.values(d)) as any[]; };
export function OnResourceWin(socket: any, stageId: number) {
    if (!Current()) return;
    const stage = rows('../../excel/dungeonselect/cresourcedungeonstage.json').find(r => Number(r.id) === Number(stageId));
    const info = stage && rows('../../excel/dungeonselect/cresourcedungeoninfo.json').find(r => Number(r.id) === Number(stage.dungeonID));
    const type = Number(info?.typeID);
    if (type >= 1 && type <= 4) On(socket, `res${type}`);
}
export function OnArena(socket: any, won: boolean) {
    if (!Current()) return;
    OnUser(socket?.userData, EV.ARENA);
    if (won) OnUser(socket?.userData, EV.ARENA_WIN);
    Sync(socket);
}

// ---------- вход в игру и изменения в панели ----------
export function OnLogin(socket: any) {
    try {
        if (!Current()) return;
        Send(socket);
        SendTasks(socket);
    } catch (e) { console.log('[Задания + магазин] ошибка при входе:', e); }
}
