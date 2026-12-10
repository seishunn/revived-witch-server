// Ежедневные задания (Daily Quests, окно task/daily/dailytaskdialog, DM_Task) — как ждёт игра 0.2.2:
//  • task.cdailytaskforaccept -> sdailytaskforaccept { dailyRefreshTime — сколько раз можно сменить задание,
//    activeValues {порог активности: 1 — награда получена}, currentActiveValue, dailyTasks }.
//    Клиент заменяет весь список ежедневных (< 80000), поэтому после сдачи задания список шлётся заново:
//    srefreshtask с «сдано» убрал бы задание из окна.
//  • Задания — все 12 строк mission.cdailymissionconfig; ещё закрытые по сюжету (текст unlockid
//    «Unlocks after clearing Main Story 2-2») приходят как ACCEPTED (5) — окно рисует их с замком.
//    Состояние: 4 — идёт (value/destValue), 3 — выполнено («Получить»), 1 — сдано.
//  • ccommittask { taskid } — сдать: награда задания — только активность (activevalue, rewarditem пустые).
//  • cgetactiveaward { value } — награда порога 20/40/60/80/100 (mission.cdailymissionaward) -> sactiveaward
//    (окно наград рисует клиент по itemList).
//  • Ход дела — srefreshtask (без «сдано»): клиент обновляет задание и красную точку.
// Сколько нужно — по тексту задания: 3 этапа сюжета, 60 и 100 выносливости, остальное — 1 раз.
// Сброс в 04:00. Данные — UserInfo.daily.
import { CmdID } from '../../CmdID';
import CMission from '../../excel/mission/cdailymissionconfig.json';
import CAward from '../../excel/mission/cdailymissionaward.json';
import CWordTask from '../../excel/word/cwordtask_en.json';

const rows = (t: any) => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data)) as any[];
export const Missions = rows(CMission).sort((a, b) => a.sortid - b.sortid);
const Awards = rows(CAward).sort((a, b) => a.id - b.id);
export const TS = { COMMITED: 1, FINISHED: 3, PROCESSING: 4, ACCEPTED: 5 };
// дела (endevent) — те же номера, что у заданий Chrono Gifts
export const EV = { MAIN_STAGE: 1, GIFT: 6, EQUIP_UP: 7, MIRROR: 9, STAMINA_100: 10, FRIEND_SHOP: 12, YARD: 21, LOGIN: 22, ASSIST: 23, ARENA: 24, STAMINA: 25, ROLE_UP: 26 };
const NEED: Record<number, number> = { [EV.MAIN_STAGE]: 3, [EV.STAMINA]: 60, [EV.STAMINA_100]: 100 };
const DAY = 86400000, RESET_HOUR = 4;
const TzMs = (t: number) => -new Date(t).getTimezoneOffset() * 60000;
export const DayKey = (t: number) => Math.floor((t + TzMs(t) - RESET_HOUR * 3600000) / DAY);

// когда задание открывается: этаж из текста unlockid -> номер в сюжете
const TaskWords = new Map<number, string>(rows(CWordTask).map(r => [Number(r.id), String(r.text || '')]));
const UnlockSort = new Map<number, number>();
for (const m of Missions) {
    const code = /Main Story (\d+-\d+)/.exec(TaskWords.get(Number(m.unlockid)) || '')?.[1];
    const floor = code && require('../Progress/Progress').Floors.find((f: any) => f.floor === code);
    if (floor) UnlockSort.set(Number(m.id), Number(floor.sort));
}
function IsUnlocked(user: any, m: any) {
    const need = UnlockSort.get(Number(m.id)) || 0;
    if (!need) return true;
    try { return Number(require('../Progress/Progress').GetProgress(user)) >= need; } catch { return true; }
}

interface State { day: number; counts: Record<string, number>; done: number[]; got: number[] }
export function StateOf(user: any): State {
    const u = user.PlayerInfo.UserInfo;
    if (!u.daily || typeof u.daily !== 'object') u.daily = {};
    const s = u.daily;
    const today = DayKey(Date.now());
    if (s.day !== today) { s.day = today; s.counts = {}; s.done = []; s.got = []; }
    if (!s.counts || typeof s.counts !== 'object') s.counts = {};
    for (const k of ['done', 'got']) if (!Array.isArray(s[k])) s[k] = [];
    return s;
}
const Need = (m: any) => NEED[Number(m.endevent)] || 1;
export function Active(user: any) {
    const s = StateOf(user);
    return Missions.filter(m => s.done.includes(m.id)).reduce((a, m) => a + (Number(m.activevalue) || 0), 0);
}
function Bean(user: any, m: any) {
    const s = StateOf(user), need = Need(m), have = Math.min(Number(s.counts[m.endevent]) || 0, need);
    const status = !IsUnlocked(user, m) ? TS.ACCEPTED : s.done.includes(m.id) ? TS.COMMITED : have >= need ? TS.FINISHED : TS.PROCESSING;
    return { taskid: m.id, taskstatus: status, conditions: [{ conditionIndex: 0, value: have, destValue: need }], acceptTime: 0n, visitable: 1 };
}
const Key = (b: any) => `${b.taskstatus}:${b.conditions[0].value}`;

export function SendList(socket: any) {
    const user = socket.userData;
    // игрок в игре с прошлого дня: «вход за день» — при первом запросе в новый день
    if (!(Number(StateOf(user).counts[EV.LOGIN]) > 0)) OnUser(user, EV.LOGIN);
    const s = StateOf(user);
    const beans = Missions.map(m => Bean(user, m));
    socket.dailySent = Object.fromEntries(beans.map(b => [b.taskid, Key(b)]));
    const P = require('../../def/task/sdailytaskforaccept').default;
    socket.send(CmdID.task.sdailytaskforaccept, P.Marshal({
        dailyRefreshTime: 0, totalRefresh: 0,
        activeValues: Awards.map(a => [Number(a.id), s.got.includes(Number(a.id)) ? 1 : 0]),
        currentActiveValue: Active(user),
        dailyTasks: beans,
    }));
}

// дело в игре: n раз (выносливость — количеством)
export function OnUser(user: any, ev: number, n = 1) {
    try {
        if (!(n > 0) || !user?.PlayerInfo?.UserInfo) return;
        const s = StateOf(user);
        const add = (e: number) => { s.counts[e] = (Number(s.counts[e]) || 0) + n; };
        add(ev);
        if (ev === EV.STAMINA) add(EV.STAMINA_100); // «Consume 60» и «Consume 100» — одна выносливость
    } catch (e) { console.error(e); }
}
// прислать изменившиеся задания
export function Sync(socket: any) {
    try {
        if (!socket || socket.offline || !socket.dailySent || !socket.userData) return;
        const P = require('../../def/task/srefreshtask').default;
        for (const m of Missions) {
            const b = Bean(socket.userData, m);
            if (b.taskstatus === TS.COMMITED || socket.dailySent[m.id] === Key(b)) continue;
            socket.dailySent[m.id] = Key(b);
            socket.send(CmdID.task.srefreshtask, P.Marshal({ taskinfo: b }));
        }
    } catch (e) { console.error(e); }
}
export function On(socket: any, ev: number, n = 1) { OnUser(socket?.userData, ev, n); Sync(socket); }

export const IsDailyTask = (id: number) => Missions.some(m => m.id === Number(id));
export async function Commit(socket: any, taskId: number) {
    const user = socket.userData;
    const m = Missions.find(x => x.id === Number(taskId));
    if (m && Bean(user, m).taskstatus === TS.FINISHED) {
        StateOf(user).done.push(m.id);
        console.log(`[Ежедневные] ${user.PlayerInfo.UserInfo.userid}: задание ${m.id} сдано, активность ${Active(user)}`);
        OnActiveChanged(socket);
    }
    SendList(socket);
}

export async function GetActiveAward(socket: any, value: number) {
    const user = socket.userData, s = StateOf(user);
    const a = Awards.find(x => Number(x.id) === Number(value));
    if (!a || s.got.includes(Number(a.id)) || Active(user) < Number(a.id)) { SendList(socket); return; }
    s.got.push(Number(a.id));
    const items: [number, number][] = (a.awardid || []).map((id: any, i: number) => [Number(id), Number(a.num?.[i]) || 0] as [number, number]).filter(([id, n]) => id > 0 && n > 0);
    const { AddItemInfos } = items.length ? await require('../Item/AddItem').default(socket, items, true) : { AddItemInfos: [] };
    socket.send(CmdID.task.sactiveaward, require('../../def/task/sactiveaward').default.Marshal({ activeValue: Number(a.id), gold: 0, itemList: AddItemInfos || [] }));
    console.log(`[Ежедневные] ${user.PlayerInfo.UserInfo.userid}: награда за ${a.id} активности → ${JSON.stringify(items)}`);
}

// активность выросла — задания Answers to Prayers (Activity/DoubleEleven.ts)
function OnActiveChanged(socket: any) {
    try { require('../Activity/DoubleEleven').OnActive(socket); } catch (e) { if ((e as any)?.code !== 'MODULE_NOT_FOUND') console.error(e); }
}
