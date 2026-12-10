// Событие «Happy Birthday» (登录互动活动-诞生日快乐, EN: 19 июля – 2 августа 2022): баннер 56, вход на главном экране —
// тип 13. В клиенте — папка activity/birthday (менеджер 11, BM_/DM_BirthDay), окно с двумя вкладками.
//
// Что ждёт клиент (lua-код клиента 0.2.2):
//   - activity.sbirthdayactivity { state 1 — идёт, startDay / endDay (мс), rewardRecord[] — открытые коробки, share
//     0/1, wish (-1 — не выбрано), maxMissionId — до какого задания можно взять, extraItemLeftTime — сколько мс ещё
//     падают конфеты }. На state 1 клиент сам спрашивает задания: task.cactivitytasks { 5 BIRTH_DAY };
//   - 5 заданий «подготовки к празднику» (mission.cloginmission 120001–120005, по одному в день). Статусы: 5 ACCEPTED —
//     можно взять, 4 PROCESSING — взято, 3 FINISHED — выполнено. Взять — task.cacceptactivitytask { 5, taskID } ->
//     task.srefreshactivitytask (PROCESSING): клиент закрывает окно и играет сценку дня (таймлайны 2039–2043).
//     Задание ведёт на этаж (2-2, 2-3, 2-5, 2-7, 2-11): там сервер показывает объект 45–49 (Progress/SceneObjects.ts),
//     кнопка даёт ингредиент 31252–31256 (окно «получен предмет» игра показывает сама) — задание выполнено;
//   - коробки дня (cloginmissionaward 1–5): открыть — activity.copenbirthreward { rewardId } (стоит ингредиент дня) ->
//     sopenbirthreward { rewardId }; в пятой — торт 80186;
//   - после пяти коробок — пожелание (cchangewish { index } -> schangewish, activity.cloginwishcfg 1–3) и «Share»
//     (cbirthshare -> sbirthshare, награда sharesystem.csharereward 5 — 200 Soul Shards, раз за событие);
//   - конфеты 35041 — из ресурсных миссий, пока идёт сбор (activity.cactivitymidautumnretips 20001: до последнего дня
//     события); в списке этапов они видны среди добычи (как яйца Egg Collection);
//   - вкладка «Shop» — магазин 31 за конфеты (товары были только на сервере — Shop/ShopConfig.ts ExtraShops[31]).
//
// Выбрано здесь (на сервере оригинала не сохранилось), settings/events.json → birthday: perSpirit (1) — конфет за
// единицу энергии победного ресурсного боя; dropDaysBeforeEnd (1) — за сколько дней до конца перестают падать конфеты.
// Задания открываются по одному в день, считая от начала события (без даты — от первого входа игрока в событие).
// Игрок: PlayerInfo.UserInfo.birthday = { key, firstDay, tasks {id: статус}, rewards[], share, wish }.
import { CmdID } from '../../CmdID';
import AddItem from '../Item/AddItem';
import UseItem from '../Item/UseItem';
import { GetItemCount } from '../Shop/ShopConfig';
import { IsEventOpen, GetEvents, LeftMs } from './Events';

export const BANNER = 56;
export const TASKS = 5; // CActivityTasks.BIRTH_DAY
export const SHOP = 31;
export const CANDY = 35041;
const SHARE_REWARD = 5;
const TS = { COMMITED: 1, FINISHED: 3, PROCESSING: 4, ACCEPTED: 5 };
const DAY = 86400000, RESET_HOUR = 4;

const rows = (p: string): any[] => { const d = require(p).Data; return ((Array.isArray(d) ? d : Object.values(d)) as any[]).sort((a, b) => a.id - b.id); };
export const Missions: any[] = rows('../../excel/mission/cloginmission.json');
export const Awards: any[] = rows('../../excel/mission/cloginmissionaward.json');
const Wishes: any[] = rows('../../excel/activity/cloginwishcfg.json');
// объект на этаже -> задание (cinteractiveconfig 45–49, условия 6, 8, 10, 12, 14)
export const OBJECT_TASK: Record<number, number> = { 45: 120001, 46: 120002, 47: 120003, 48: 120004, 49: 120005 };

export function Settings(): any { return (GetEvents() as any).birthday || {}; }
const PerSpirit = () => Settings().perSpirit === undefined ? 1 : Math.max(0, Number(Settings().perSpirit) || 0);
const DropDaysBeforeEnd = () => Settings().dropDaysBeforeEnd === undefined ? 1 : Math.max(0, Number(Settings().dropDaysBeforeEnd) || 0);

// ---------- время ----------
const TzMs = (t: number) => -new Date(t).getTimezoneOffset() * 60000;
const DayKey = (t: number) => Math.floor((t + TzMs(t) - RESET_HOUR * 3600000) / DAY);
const StartSec = () => Number(GetEvents().events?.[BANNER]?.start) || 0;
const EndSec = () => Number(GetEvents().events?.[BANNER]?.end) || 0;
export const IsOpen = () => IsEventOpen(BANNER);
// сколько мс ещё падают конфеты
export function DropLeftMs(now = Date.now()): number {
    const left = LeftMs(BANNER, now);
    if (!left || !EndSec()) return left;
    return Math.max(0, left - DropDaysBeforeEnd() * DAY);
}

// ---------- игрок ----------
interface BirthdayState { key: number; firstDay: number; tasks: Record<string, number>; rewards: number[]; share: number; wish: number }
export function GetState(user: any): BirthdayState {
    const info = user.PlayerInfo.UserInfo;
    const key = StartSec();
    if (!info.birthday || typeof info.birthday !== 'object' || info.birthday.key !== key)
        info.birthday = { key, firstDay: DayKey(Date.now()), tasks: {}, rewards: [], share: 0, wish: -1 };
    return info.birthday;
}
export function ResetPlayer(user: any) { delete user.PlayerInfo.UserInfo.birthday; }
const UserId = (socket: any) => socket.userData?.PlayerInfo?.UserInfo?.userid;
// последнее задание, которое уже можно взять: одно в день
export function MaxMissionId(s: BirthdayState, now = Date.now()): number {
    const first = StartSec() ? DayKey(StartSec() * 1000) : s.firstDay;
    const day = Math.max(0, DayKey(now) - first);
    return Missions[Math.min(Missions.length - 1, day)]?.id || 0;
}
const Status = (s: BirthdayState, id: number) => Number(s.tasks[id]) || TS.ACCEPTED;
// задание дня взято и ингредиент ещё не найден — объект на этаже виден
export function ObjectVisible(user: any, task: number): boolean {
    return IsOpen() && Status(GetState(user), task) === TS.PROCESSING;
}

// ---------- отправка ----------
export function SendActivity(socket: any) {
    const open = IsOpen();
    const s = GetState(socket.userData);
    const left = LeftMs(BANNER), now = Date.now();
    const P = require('../../def/activity/sbirthdayactivity').default;
    P.DefaultData.rewardRecord = [];
    socket.send(CmdID.activity.sbirthdayactivity, P.Marshal({
        state: open ? 1 : 0,
        startDay: BigInt(StartSec() ? StartSec() * 1000 : now), endDay: BigInt(open && left > 0 ? now + left : now),
        rewardRecord: s.rewards.slice(), share: s.share, wish: s.wish, maxMissionId: MaxMissionId(s),
        extraItemLeftTime: BigInt(open ? DropLeftMs() : 0),
    }));
}
export function OnLogin(socket: any) {
    try { SendActivity(socket); } catch (e) { console.log('[Happy Birthday] ошибка при входе:', e); }
}
function Info(s: BirthdayState, m: any) {
    const st = Status(s, m.id);
    return { taskid: m.id, taskstatus: st, conditions: [{ conditionIndex: 0, value: st === TS.FINISHED ? 1 : 0, destValue: 1 }], acceptTime: 0n, visitable: 0 };
}
export function SendTasks(socket: any) {
    const s = GetState(socket.userData);
    const list = IsOpen() ? Missions.map(m => Info(s, m)) : [];
    const P = require('../../def/task/sactivitytasks').default;
    P.DefaultData.activityTasks = [];
    socket.send(CmdID.task.sactivitytasks, P.Marshal({ activityID: TASKS, activityTasks: list, refresh: 1 }));
}
function SendTask(socket: any, id: number) {
    const m = Missions.find(x => x.id === id);
    if (!m) return;
    socket.send(CmdID.task.srefreshactivitytask, require('../../def/task/srefreshactivitytask').default.Marshal({ activityID: TASKS, taskinfo: Info(GetState(socket.userData), m) }));
}

// ---------- задания ----------
export function Accept(socket: any, taskId: number) {
    const s = GetState(socket.userData);
    const first = Missions.find(m => Status(s, m.id) === TS.ACCEPTED);
    const busy = Missions.some(m => Status(s, m.id) === TS.PROCESSING);
    if (!IsOpen() || !first || first.id !== Number(taskId) || busy || first.id > MaxMissionId(s)) {
        console.log(`[Happy Birthday] задание ${taskId} не взято`);
        SendTasks(socket);
        return;
    }
    s.tasks[first.id] = TS.PROCESSING;
    SendTask(socket, first.id);
    console.log(`[Happy Birthday] ${UserId(socket)}: взято задание ${first.id}`);
}
// кнопка объекта на этаже (cdungeonoption): ингредиент дня, задание выполнено. true — объект события.
export async function OnOption(socket: any, optionId: number): Promise<boolean> {
    const task = OBJECT_TASK[Number(optionId)];
    if (!task) return false;
    const s = GetState(socket.userData);
    if (!IsOpen() || Status(s, task) !== TS.PROCESSING) return true;
    s.tasks[task] = TS.FINISHED;
    const m = Missions.find(x => x.id === task);
    if (m && Number(m.itemid) > 0) await AddItem(socket, [[Number(m.itemid), Number(m.itemnum) || 1]], true);
    SendTask(socket, task);
    console.log(`[Happy Birthday] ${UserId(socket)}: задание ${task} выполнено (объект ${optionId})`);
    return true;
}

// ---------- коробки, пожелание, «Share» ----------
export async function OpenReward(socket: any, rewardId: number) {
    const s = GetState(socket.userData);
    const a = Awards.find(x => x.id === Number(rewardId));
    const ok = IsOpen() && a && !s.rewards.includes(a.id) && Status(s, Number(a.missionid)) === TS.FINISHED
        && GetItemCount(socket.userData, Number(a.costid)) >= (Number(a.costnum) || 1);
    if (!ok) {
        console.log(`[Happy Birthday] коробка ${rewardId} не открыта`);
        SendActivity(socket);
        return;
    }
    s.rewards.push(a.id);
    await UseItem(socket, Number(a.costid), Number(a.costnum) || 1);
    const items = (a.rewarditem || []).map((id: number, i: number) => [Number(id), Number(a.rewardnum?.[i]) || 0] as [number, number]).filter(([id, n]: [number, number]) => id > 0 && n > 0);
    if (items.length) await AddItem(socket, items);
    socket.send(CmdID.activity.sopenbirthreward, require('../../def/activity/sopenbirthreward').default.Marshal({ rewardId: a.id }));
    console.log(`[Happy Birthday] ${UserId(socket)}: коробка ${a.id} → ${JSON.stringify(items)}`);
}
const AllOpened = (s: BirthdayState) => Awards.every(a => s.rewards.includes(a.id));
export function ChangeWish(socket: any, index: number) {
    const s = GetState(socket.userData);
    if (!IsOpen() || !AllOpened(s) || !Wishes[Number(index) - 1]) {
        console.log(`[Happy Birthday] пожелание ${index} отклонено`);
        SendActivity(socket);
        return;
    }
    s.wish = Number(index);
    socket.send(CmdID.activity.schangewish, require('../../def/activity/schangewish').default.Marshal({ index: s.wish }));
}
export async function Share(socket: any) {
    const s = GetState(socket.userData);
    if (!IsOpen() || !AllOpened(s) || s.wish === -1 || s.share) {
        console.log('[Happy Birthday] «Share» отклонено');
        SendActivity(socket);
        return;
    }
    s.share = 1;
    const r = rows('../../excel/sharesystem/csharereward.json').find(x => x.id === SHARE_REWARD);
    const items = (r?.itemID || []).map((id: number, i: number) => [Number(id), Number(r.itemNum?.[i]) || 0] as [number, number]).filter(([id, n]: [number, number]) => id > 0 && n > 0);
    if (items.length) await AddItem(socket, items);
    socket.send(CmdID.activity.sbirthshare, require('../../def/activity/sbirthshare').default.Marshal({}));
    console.log(`[Happy Birthday] ${UserId(socket)}: «Share» → ${JSON.stringify(items)}`);
}

// ---------- конфеты из ресурсных миссий ----------
export function PanelItems(): any[] {
    return IsOpen() && DropLeftMs() > 0 ? [{ gain: 0, id: CANDY, itemtype: 0, bagtype: 0, number: 0, delTime: [] }] : [];
}
export function BattleDrops(stageId: number): [number, number][] {
    if (!IsOpen() || !(DropLeftMs() > 0) || !stageId) return [];
    const st = rows('../../excel/dungeonselect/cresourcedungeonstage.json').find(r => Number(r.id) === Number(stageId));
    const n = Math.floor((Number(st?.spirit) || 0) * PerSpirit());
    return n > 0 ? [[CANDY, n]] : [];
}

export const TaskHandlers = { [TASKS]: { send: SendTasks, commit: (socket: any) => SendTasks(socket), accept: Accept } };
