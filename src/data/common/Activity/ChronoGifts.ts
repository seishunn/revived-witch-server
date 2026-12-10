// Событие «Chrono Gifts» (时之赠礼; баннеры с bannerfunction 18: 124, 140, 144, 158, 159, 162, 163, 171–179 —
// периоды 1–16, пасс 39001–39016; клиент: dialog/activity/giftoftime, менеджеры 18 / 19 / 20).
//
// Как устроено в игре (справка 702091, lua-код клиента EN 0.2.2):
//   - событие идёт 21 день: «пасс» (Chrono Gifts / Dream) на все 21 день, магазин наборов (№43) и три
//     «альтернативных режима» по 7 дней: 1-я неделя — Chrono Crusade, 2-я — Chrono Puzzle, 3-я — Chrono Maze;
//   - Chrono Crystal (35058) — опыт пасса: уровень растёт, когда набрано clittlebattlepassreward.CoinNum
//     (20 на уровень, после 30-го — строки −1/−2/−3 по кругу, до cvarconfig 120 = 70-го уровня).
//     За уровень — обычная награда (ItemID) и улучшенная (PayItemID, после «разблокировки» за алмазы);
//     slittlebattlepass { actId, deadline, highUnlocked, commonCollection / highCollection { level, state 0/1/2 },
//     tasks, chargeMoneyType, chargePrice, level, chipNum, needChipNum, leftTime, weeklyLeftTime };
//     clittlebattlepassreceivecollection { CollectionType 1/2, level }, clittlebattlepassreceiveall,
//     clittlebattlepassunlockhigh (клиент сам проверяет алмазы ≥ chargePrice);
//   - задания недели (mission.cbpdailytaskconfig, typeID = номер недели): ежедневные (сброс 04:00), награда —
//     валюта режима: Mana Coin 35060 (Crusade), Witch Stamp 35059 (Puzzle), Magic Coupon 35061 (Maze).
//     Задания приходят в slittlebattlepass.tasks, обновления — task.sbpcointasks, сдача — task.ccommittask;
//   - Chrono Crusade: 20 противников (activity.cbpbosshitboss по bpID = пасс) по порядку; бой пошаговый — ведьма
//     (cbpbosshitrole по уровню) бьёт первой; клиент проигрывает бой сам и сверяет исход с сервером.
//     cstartagainstbossbattle -> sendagainstbossbattle { bossInfo { bossID, result, bassPassExpRewards } } +
//     sreturnagainstbossinfo { againstBossInfo { weeklyAwardsList, witchInfo, bossInfoList }, bossId };
//     уровень ведьмы — cwitchinagainstbossuplv (Mana Coin ×num) -> switchinagainstbossuplv { witchLv };
//     награды за число побед (activity.cweeklybonus) — cagainstbossgetweeklyawards { id | −1 = все };
//   - Chrono Puzzle: 16 кусочков за Witch Stamp (activity.cbpjigsaw.moneyNum), 9 наград за собранные ряд/столбец/всё
//     (cbpjigsawreward.unlockJigsaw); собран весь пазл и всё получено — новый пазл (следующая группа наград).
//     sopenbppuzzle { Id, leftTime, unlockedPuzzle, receivedAward }, cunlockbppuzzle -> sunlockbppuzzle,
//     creceivedbpaward -> sreceivedbpaward;
//   - Chrono Maze: 18 клеток по кругу, 3 карты-шага (1–6); ход стоит 1 Magic Coupon. Клетка даёт награду;
//     вернулся на старт — особая награда (cbplabyrinthstartreward) и лабиринт заново.
//     sopenlabyrinth { blocks, cards, currentPos, leftTime }, cchoosemazecard { card } -> srefreshmazecards +
//     srefreshmazeblock { blocks, pos, itemInfo };
//   - магазин №43 (вкладка Shop): recharge.cpackage — у каждого периода 3 недели × 16 строк: бесплатный «Daily
//     Giftbox» и «Value Giftbox» за 6 алмазов (каждый день свой), «Advanced» (30) и «Deluxe» (98) на неделю;
//     номер товара = строка cpackage, покупка — shop.cbuyshopgood.
//
// Чего нет в клиенте (было только на сервере) — выбрано здесь, меняется в settings/events.json → chronoGifts:
//   unlockPrice — цена улучшенных наград (алмазы, по умолчанию 680);
//   packs { free, value, advanced, deluxe } — содержимое наборов магазина ([[предмет, число], …]; к ним добавляется
//     валюта режима недели: modeBonus { value, advanced, deluxe });
//   mazeRewards { normal, special } — награды клеток лабиринта (клетки со «стоимостью» 2 в cbplabyrinth — особые,
//     скрытые до прихода);
//   заданий в день — все задания недели (unlockcondition клиента ссылается на открытие функций, не проверяется).
// Сроки: от начала события в настройках (start), иначе — по расписанию оригинала (первый период начался
// 2022-06-14 04:00, дальше каждые 21 день).
//
// Хранится в PlayerInfo.UserInfo.chronoGifts (всё заново с новым периодом).
import { CmdID } from '../../CmdID';
import AddItem from '../Item/AddItem';
import UseItem from '../Item/UseItem';
import { IsEventOpen, LeftMs, GetEvents } from './Events';

const D: any = require('./client_gift_of_time.json'); // tools/export_gift_of_time.py

export const CRYSTAL = 35058, STAMP = 35059, MANA_COIN = 35060, COUPON = 35061;
const DIAMOND = 35001, MANA = 35002;
export const SHOP_ID = 43;
const DAY = 86400000, RESET_HOUR = 4, PERIOD_DAYS = 21, WEEK_DAYS = 7;
const MODE = { CRUSADE: 0, PUZZLE: 1, MAZE: 2 };
const COLL = { LOCK: 0, UN_RECEIVE: 1, RECEIVE: 2 };
const TS = { COMMITED: 1, FINISHED: 3, PROCESSING: 4 };
const MAZE_SIZE = 18;
const FIRST_PASS = 39001;

// баннер -> пасс (по порядку периодов)
const BANNER_ORDER = [124, 140, 144, 158, 159, 162, 163, 171, 172, 173, 174, 175, 176, 177, 178, 179];
export const BANNERS: Record<number, number> = Object.fromEntries(BANNER_ORDER.map((b, i) => [b, FIRST_PASS + i]));
export const IsChronoBanner = (id: number) => BANNERS[Number(id)] !== undefined;

const MaxLevel = Number(D.maxLevel) || 70;
const Rewards: any[] = D.rewards;
const Bosses: any[] = D.bosses;
const Witch = new Map<number, any>(D.witch.map((r: any) => [Number(r.id), r]));
const MaxWitch = Math.max(...D.witch.map((r: any) => Number(r.id)));
const Jigsaw: any[] = D.jigsaw;
const JigsawReward: any[] = D.jigsawReward;
const MazeCost: number[] = (D.maze[0]?.moneyNum || []).map(Number);
const MazeStart: [number, number][] = (D.mazeStart[0]?.itemID || []).map((id: number, i: number) => [Number(id), Number(D.mazeStart[0].itemNum[i]) || 0]);
const Weekly: any[] = D.weekly;
const Tasks: any[] = D.tasks;
const Packages: any[] = D.packages;
const TASK_NEED: Record<number, number> = { 25: 60 }; // «Consume 60 Stamina»; остальные — 1 раз

// ---------- настройки ----------
const DEFAULTS = {
    unlockPrice: 680,
    packs: {
        free: [[CRYSTAL, 10], [MANA, 20000]],
        value: [[CRYSTAL, 30], [MANA, 50000]],
        advanced: [[CRYSTAL, 100], [74002, 5], [35008, 30]],
        deluxe: [[CRYSTAL, 300], [79002, 10], [35008, 100]],
    } as Record<string, [number, number][]>,
    // валюта режима недели в наборах: Crusade — Mana Coin, Puzzle — Witch Stamp, Maze — Magic Coupon
    modeBonus: { value: [20, 4, 1], advanced: [60, 12, 3], deluxe: [120, 24, 6] } as Record<string, number[]>,
    mazeRewards: {
        normal: [[CRYSTAL, 10], [MANA, 30000], [74001, 3], [CRYSTAL, 10], [35008, 10], [74002, 2]],
        special: [[CRYSTAL, 30], [79002, 3], [35008, 30]],
    } as Record<string, [number, number][]>,
};
export function Settings(): any { return (GetEvents() as any).chronoGifts || {}; }
const Pairs = (v: any, def: [number, number][]) => Array.isArray(v) && v.length && v.every((p: any) => Array.isArray(p) && p.length === 2)
    ? v.map((p: any) => [Number(p[0]), Number(p[1])] as [number, number]).filter(([id, n]) => id > 0 && n > 0) : def;
const UnlockPrice = () => { const n = Number(Settings().unlockPrice); return Number.isInteger(n) && n >= 0 ? n : DEFAULTS.unlockPrice; };
const PackItems = (kind: string) => Pairs(Settings().packs?.[kind], DEFAULTS.packs[kind]);
const ModeBonus = (kind: string, mode: number) => {
    const v = Settings().modeBonus?.[kind];
    const n = Array.isArray(v) ? Number(v[mode]) : DEFAULTS.modeBonus[kind]?.[mode];
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};
const MazePool = (kind: string) => Pairs(Settings().mazeRewards?.[kind], DEFAULTS.mazeRewards[kind]);

// ---------- время ----------
const TzMs = (t: number) => -new Date(t).getTimezoneOffset() * 60000;
const DayKey = (t: number) => Math.floor((t + TzMs(t) - RESET_HOUR * 3600000) / DAY);
const DayStart = (key: number) => { const t = key * DAY + RESET_HOUR * 3600000; return t - TzMs(t); };
const ORIGIN_KEY = DayKey(new Date(2022, 5, 14, 12).getTime()); // 2022-06-14: начало первого периода

// идущий пасс: [баннер, пасс]
export function OpenBanner(): [number, number] | null {
    for (const b of BANNER_ORDER) if (IsEventOpen(b)) return [b, BANNERS[b]];
    return null;
}
interface Period { banner: number; actId: number; cycleKey: number; day: number; mode: number; passEnd: number; weekEnd: number }
export function CurrentPeriod(now = Date.now()): Period | null {
    const o = OpenBanner();
    if (!o) return null;
    const [banner, actId] = o;
    const e: any = GetEvents().events?.[banner] || {};
    const startKey = Number(e.start) > 0 ? DayKey(Number(e.start) * 1000) : ORIGIN_KEY;
    const today = DayKey(now);
    const cycleKey = startKey + Math.floor((today - startKey) / PERIOD_DAYS) * PERIOD_DAYS;
    const day = today - cycleKey;
    const mode = Math.min(2, Math.floor(day / WEEK_DAYS));
    const left = LeftMs(banner, now);
    const eventEnd = left > 0 ? now + left : now;
    return {
        banner, actId, cycleKey, day, mode,
        passEnd: Math.min(DayStart(cycleKey + PERIOD_DAYS), eventEnd),
        weekEnd: Math.min(DayStart(cycleKey + (mode + 1) * WEEK_DAYS), eventEnd),
    };
}

// ---------- состояние ----------
interface MazeBlock { blockType: number; status: number; itemId: number; itemNum: number }
export interface ChronoState {
    key: string;
    level: number; chips: number; high: number; gotCommon: number[]; gotHigh: number[];
    day: number; counts: Record<string, number>; done: number[];
    witchLv: number; beaten: number; weeklyGot: number[];
    puzzle: { group: number; pieces: number[]; awards: number[] };
    maze: { pos: number; cards: number[]; blocks: MazeBlock[]; lap: number; seed?: number };
    bought: Record<string, number>;
}
function Fresh(key: string, actId: number): ChronoState {
    return {
        key, level: 0, chips: 0, high: 0, gotCommon: [], gotHigh: [],
        day: 0, counts: {}, done: [],
        witchLv: 1, beaten: 0, weeklyGot: [],
        puzzle: { group: ((actId - FIRST_PASS) % Math.max(1, Jigsaw.length)) + 1, pieces: [], awards: [] },
        maze: { pos: 1, cards: [], blocks: [], lap: 0 },
        bought: {},
    };
}
export function GetState(user: any, p: Period): ChronoState {
    const info = user.PlayerInfo.UserInfo;
    const key = `${p.actId}:${p.cycleKey}`;
    if (!info.chronoGifts || typeof info.chronoGifts !== 'object' || info.chronoGifts.key !== key) info.chronoGifts = Fresh(key, p.actId);
    const s: ChronoState = info.chronoGifts;
    const today = DayKey(Date.now());
    if (s.day !== today) { s.day = today; s.counts = {}; s.done = []; }
    if (!Number.isInteger(s.maze.seed)) s.maze.seed = (Number(info.userid) || 1) % 2147483647 || 1;
    if (!s.maze.cards.length) s.maze.cards = Cards(s);
    if (s.maze.blocks.length !== MAZE_SIZE) s.maze.blocks = MazeBlocks(s.maze.lap);
    return s;
}
const Ctx = (user: any) => { const p = CurrentPeriod(); return p ? { p, s: GetState(user, p) } : null; };
const UserId = (socket: any) => socket.userData?.PlayerInfo?.UserInfo?.userid;
const Msg = (socket: any, msgId: number) => socket.send(CmdID.notify.ssendmsgnotify, require('../../def/notify/ssendmsgnotify').default.Marshal({ msgId, parameters: [] }));

// ---------- пасс ----------
function RewardRow(actId: number, level: number) {
    const idx = level <= 30 ? level : [-3, -1, -2][level % 3];
    return Rewards.find(r => Number(r.ShopType) === actId && Number(r.level) === idx);
}
const NeedChips = (actId: number, level: number) => Number(RewardRow(actId, Math.min(level + 1, MaxLevel))?.CoinNum) || 20;
// сколько строк показывает клиент (BM_GiftOfTime:GetColltion)
function RowCount(level: number) {
    let n = 30;
    if (level >= 25) n = 3 * Math.ceil((level - 24) / 3) + 30;
    return Math.min(MaxLevel, n);
}
function AddChips(s: ChronoState, actId: number, n: number) {
    s.chips += n;
    while (s.level < MaxLevel && s.chips >= NeedChips(actId, s.level)) { s.chips -= NeedChips(actId, s.level); s.level++; }
}
function Collections(s: ChronoState, actId: number) {
    const common: any[] = [], high: any[] = [];
    for (let lv = 1; lv <= RowCount(s.level); lv++) {
        const r = RewardRow(actId, lv) || {};
        const reached = lv <= s.level;
        common.push({ level: lv, state: !reached ? COLL.LOCK : s.gotCommon.includes(lv) ? COLL.RECEIVE : COLL.UN_RECEIVE,
            itemId: Number(r.ItemID) || 0, itemNum: Number(r.ItemNum) || 0 });
        high.push({ level: lv, state: !reached || !s.high ? COLL.LOCK : s.gotHigh.includes(lv) ? COLL.RECEIVE : COLL.UN_RECEIVE,
            itemId: Number(r.PayItemID) || 0, itemNum: Number(r.PayItemNum) || 0 });
    }
    return { common, high };
}
export function SendPass(socket: any) {
    const P = require('../../def/activity/slittlebattlepass').default;
    const c = Ctx(socket.userData);
    if (!c) {
        socket.send(CmdID.activity.slittlebattlepass, P.Marshal({ actId: 0, deadline: 0n, highUnlocked: 0, commonCollection: [], highCollection: [],
            tasks: [], chargeMoneyType: DIAMOND, chargePrice: 0, level: 0, chipNum: 0, needChipNum: 1, leftTime: 0n, weeklyLeftTime: 0n }));
        return;
    }
    const { p, s } = c, now = Date.now();
    const { common, high } = Collections(s, p.actId);
    const tasks = TodayTasks(p).map(m => [m.id, TaskInfo(s, m)] as [number, any]);
    socket.cgTasks = Object.fromEntries(tasks.map(([id, t]) => [id, `${t.taskstatus}:${t.conditions[0].value}`]));
    socket.send(CmdID.activity.slittlebattlepass, P.Marshal({
        actId: p.actId, deadline: BigInt(p.passEnd), highUnlocked: s.high ? 1 : 0,
        commonCollection: common, highCollection: high, tasks,
        chargeMoneyType: DIAMOND, chargePrice: UnlockPrice(),
        level: s.level, chipNum: s.level >= MaxLevel ? NeedChips(p.actId, s.level) : s.chips, needChipNum: NeedChips(p.actId, s.level),
        leftTime: BigInt(Math.max(1000, p.passEnd - now)), weeklyLeftTime: BigInt(Math.max(1000, p.weekEnd - now)),
    }));
}
// Chrono Crystal из любых наград идёт в пасс (вызывается из AddItem): возвращает остальные предметы и сколько кристаллов
export function TakeCrystals(socket: any, items: [number, number][]): { items: [number, number][]; crystals: number } {
    const n = items.filter(([id]) => Number(id) === CRYSTAL).reduce((a, [, k]) => a + (Number(k) || 0), 0);
    if (!(n > 0)) return { items, crystals: 0 };
    const c = Ctx(socket.userData);
    if (!c) return { items, crystals: 0 };
    const before = c.s.level;
    AddChips(c.s, c.p.actId, n);
    console.log(`[Chrono Gifts] ${UserId(socket)}: +${n} Chrono Crystal → уровень ${c.s.level} (${c.s.chips}/${NeedChips(c.p.actId, c.s.level)})${c.s.level > before ? ', новый уровень' : ''}`);
    socket.cgPassDirty = true;
    return { items: items.filter(([id]) => Number(id) !== CRYSTAL), crystals: n };
}
export function FlushPass(socket: any) {
    if (!socket?.cgPassDirty) return;
    socket.cgPassDirty = false;
    SendPass(socket);
}

export async function ReceiveCollection(socket: any, type: number, level: number) {
    const c = Ctx(socket.userData);
    if (!c) return;
    const { p, s } = c;
    const lv = Number(level);
    const r = RewardRow(p.actId, lv);
    const high = Number(type) === 2;
    const got = high ? s.gotHigh : s.gotCommon;
    if (!r || lv < 1 || lv > s.level || got.includes(lv) || (high && !s.high)) { SendPass(socket); return; }
    got.push(lv);
    const item: [number, number] = high ? [Number(r.PayItemID), Number(r.PayItemNum)] : [Number(r.ItemID), Number(r.ItemNum)];
    if (item[0] > 0 && item[1] > 0) await AddItem(socket, [item]);
    console.log(`[Chrono Gifts] ${UserId(socket)}: награда уровня ${lv} (${high ? 'улучшенная' : 'обычная'}): ${item[0]}×${item[1]}`);
    socket.cgPassDirty = false;
    SendPass(socket);
}
export async function ReceiveAll(socket: any) {
    const c = Ctx(socket.userData);
    if (!c) return;
    const { p, s } = c;
    const items: [number, number][] = [];
    for (let lv = 1; lv <= s.level; lv++) {
        const r = RewardRow(p.actId, lv);
        if (!r) continue;
        if (!s.gotCommon.includes(lv)) { s.gotCommon.push(lv); items.push([Number(r.ItemID), Number(r.ItemNum)]); }
        if (s.high && !s.gotHigh.includes(lv)) { s.gotHigh.push(lv); items.push([Number(r.PayItemID), Number(r.PayItemNum)]); }
    }
    const merged = Merge(items);
    if (merged.length) await AddItem(socket, merged);
    console.log(`[Chrono Gifts] ${UserId(socket)}: все награды пасса: ${JSON.stringify(merged)}`);
    socket.cgPassDirty = false;
    SendPass(socket);
}
// клиент ждёт scancelloading (WaitProtocol у clittlebattlepassunlockhigh) — без него вечная загрузка
export async function UnlockHigh(socket: any) {
    try { await DoUnlockHigh(socket); }
    finally { socket.send(CmdID.notify.scancelloading, require('../../def/notify/scancelloading').default.Marshal({ protocolType: CmdID.activity.clittlebattlepassunlockhigh })); }
}
async function DoUnlockHigh(socket: any) {
    const c = Ctx(socket.userData);
    if (!c || c.s.high) { SendPass(socket); return; }
    const price = UnlockPrice();
    const { GetItemCount } = require('../Shop/ShopConfig');
    if (GetItemCount(socket.userData, DIAMOND) < price) { console.log(`[Chrono Gifts] разблокировка: не хватает алмазов`); SendPass(socket); return; }
    if (price > 0) await UseItem(socket, DIAMOND, price);
    const c2 = Ctx(socket.userData)!;
    c2.s.high = 1;
    console.log(`[Chrono Gifts] ${UserId(socket)}: улучшенные награды открыты за ${price} алмазов`);
    SendPass(socket);
}
function Merge(items: [number, number][]): [number, number][] {
    const m = new Map<number, number>();
    for (const [id, n] of items) if (id > 0 && n > 0) m.set(id, (m.get(id) || 0) + n);
    return [...m.entries()];
}

// ---------- задания ----------
const TodayTasks = (p: Period) => Tasks.filter(m => Number(m.typeID) === p.mode + 1).sort((a, b) => a.orderID - b.orderID);
const Need = (m: any) => TASK_NEED[Number(m.endEvent)] || 1;
function TaskInfo(s: ChronoState, m: any) {
    const need = Need(m), have = Number(s.counts[m.endEvent]) || 0;
    const status = s.done.includes(m.id) ? TS.COMMITED : have >= need ? TS.FINISHED : TS.PROCESSING;
    return { taskid: m.id, taskstatus: status, conditions: [{ conditionIndex: 0, value: Math.min(have, need), destValue: need }], acceptTime: 0n, visitable: 0 };
}
export const IsTask = (id: number) => Tasks.some(m => m.id === Number(id));
// дело в игре (endEvent cbpdailytaskconfig): 22 вход, 25 выносливость, 26 усиление куклы, 6 подарок, 7 усиление снаряжения,
// 9 зеркало, 21 заселение в домик, 12 покупка за очки дружбы, 23 бой с помощником, 24 Chronospace Breach
export function OnUser(user: any, ev: number, n = 1) {
    require('../User/DailyTasks').OnUser(user, ev, n); // те же дела в ежедневных заданиях
    try {
        if (!(n > 0) || !user?.PlayerInfo) return;
        const c = Ctx(user);
        if (!c) return;
        c.s.counts[ev] = (Number(c.s.counts[ev]) || 0) + n;
    } catch (e) { console.error(e); }
}
export function Sync(socket: any) {
    require('../User/DailyTasks').Sync(socket);
    try {
        if (!socket || socket.offline || !socket.cgTasks) return;
        const c = Ctx(socket.userData);
        if (!c) return;
        const changed: [number, any][] = [];
        for (const m of TodayTasks(c.p)) {
            const t = TaskInfo(c.s, m), k = `${t.taskstatus}:${t.conditions[0].value}`;
            if (socket.cgTasks[m.id] !== k) { socket.cgTasks[m.id] = k; changed.push([m.id, t]); }
        }
        if (changed.length) socket.send(CmdID.task.sbpcointasks, require('../../def/task/sbpcointasks').default.Marshal({ tasks: changed }));
    } catch (e) { console.error(e); }
}
export function On(socket: any, ev: number, n = 1) { OnUser(socket?.userData, ev, n); Sync(socket); }
export async function CommitTask(socket: any, taskId: number) {
    const c = Ctx(socket.userData);
    const m = c && TodayTasks(c.p).find(x => x.id === Number(taskId));
    if (!c || !m || TaskInfo(c.s, m).taskstatus !== TS.FINISHED) { Sync(socket); return; }
    c.s.done.push(m.id);
    const items = Merge((m.rewarditem || []).map((id: number, i: number) => [Number(id), Number(m.rewardquantity?.[i]) || 0] as [number, number]));
    if (items.length) await AddItem(socket, items);
    console.log(`[Chrono Gifts] ${UserId(socket)}: задание ${m.id} сдано: ${JSON.stringify(items)}`);
    Sync(socket);
    FlushPass(socket);
}

// ---------- Chrono Crusade ----------
const BossesOf = (actId: number) => Bosses.filter(b => Number(b.bpID) === actId).sort((a, b) => a.id - b.id);
function BossInfo(socket: any) {
    const c = Ctx(socket.userData);
    const crusade = !!c && c.p.mode === MODE.CRUSADE;
    const list = crusade ? BossesOf(c!.p.actId) : [];
    const s = c?.s;
    const next = list[s?.beaten || 0];
    const nextNeed = s && s.witchLv < MaxWitch ? Number(Witch.get(s.witchLv + 1)?.num) || 0 : 0;
    const { GetItemCount } = require('../Shop/ShopConfig');
    return {
        againstBossInfo: {
            weeklyAwardsList: crusade ? Weekly.map(w => ({ id: w.id, awardStatus: s!.weeklyGot.includes(w.id) ? 2 : s!.beaten >= Number(w.neededNum) ? 1 : 0 })) : [],
            witchInfo: { witchLv: s?.witchLv || 1, upLvAble: s && nextNeed > 0 && GetItemCount(socket.userData, MANA_COIN) >= nextNeed ? 1 : 0 },
            bossInfoList: list.map((b, i) => ({ bossID: b.id, result: i < s!.beaten ? 1 : 0, bassPassExpRewards: 0 })),
        },
        bossId: next ? next.id : -1,
    };
}
export function SendBossInfo(socket: any) {
    socket.send(CmdID.activity.sreturnagainstbossinfo, require('../../def/activity/sreturnagainstbossinfo').default.Marshal(BossInfo(socket)));
}
// бой как у клиента (SmallBattleDialog:MakeBattleOpList): ведьма бьёт первой
function Fight(witchLv: number, boss: any) {
    const w = Witch.get(witchLv) || Witch.get(1);
    let bossHp = Number(boss.enemyHP), hp = Number(w.basicHealth);
    const atk = Number(w.basicAttack), bossAtk = Number(boss.enemyATK);
    if (!(atk > 0)) return 0;
    for (;;) {
        bossHp -= atk;
        if (bossHp <= 0) return 1;
        hp -= bossAtk;
        if (hp <= 0) return 0;
    }
}
export async function StartBossBattle(socket: any) {
    const c = Ctx(socket.userData);
    if (!c || c.p.mode !== MODE.CRUSADE) { SendBossInfo(socket); return; }
    const boss = BossesOf(c.p.actId)[c.s.beaten];
    if (!boss) { SendBossInfo(socket); return; }
    const result = Fight(c.s.witchLv, boss);
    const crystals = result ? Number(boss.itemNum) || 0 : 0;
    if (result) {
        c.s.beaten++;
        if (Number(boss.itemID) > 0 && crystals > 0) await AddItem(socket, [[Number(boss.itemID), crystals]], true); // окно победы само пишет награду
    }
    console.log(`[Chrono Gifts] ${UserId(socket)}: Chrono Crusade, противник ${boss.id} (ведьма ${c.s.witchLv} ур.) — ${result ? 'победа' : 'поражение'}`);
    socket.send(CmdID.activity.sendagainstbossbattle, require('../../def/activity/sendagainstbossbattle').default.Marshal({
        bossInfo: { bossID: boss.id, result, bassPassExpRewards: crystals },
    }));
    SendBossInfo(socket);
    FlushPass(socket);
}
export async function WitchLevelUp(socket: any) {
    const c = Ctx(socket.userData);
    if (!c || c.p.mode !== MODE.CRUSADE || c.s.witchLv >= MaxWitch) { SendBossInfo(socket); return; }
    const need = Number(Witch.get(c.s.witchLv + 1)?.num) || 0;
    const { GetItemCount } = require('../Shop/ShopConfig');
    if (need > 0 && GetItemCount(socket.userData, MANA_COIN) < need) { SendBossInfo(socket); return; }
    if (need > 0) await UseItem(socket, MANA_COIN, need);
    const c2 = Ctx(socket.userData)!;
    c2.s.witchLv++;
    console.log(`[Chrono Gifts] ${UserId(socket)}: ведьма — ${c2.s.witchLv} ур. (−${need} Mana Coin)`);
    socket.send(CmdID.activity.switchinagainstbossuplv, require('../../def/activity/switchinagainstbossuplv').default.Marshal({ witchLv: c2.s.witchLv }));
    SendBossInfo(socket);
}
export async function GetWeeklyAwards(socket: any, id: number) {
    const c = Ctx(socket.userData);
    if (!c || c.p.mode !== MODE.CRUSADE) { SendBossInfo(socket); return; }
    const list = Weekly.filter(w => (Number(id) === -1 || w.id === Number(id)) && !c.s.weeklyGot.includes(w.id) && c.s.beaten >= Number(w.neededNum));
    for (const w of list) c.s.weeklyGot.push(w.id);
    const items = Merge(list.map(w => [Number(w.rewardID), Number(w.rewardNum)] as [number, number]));
    if (items.length) await AddItem(socket, items);
    console.log(`[Chrono Gifts] ${UserId(socket)}: награды за победы ${list.map(w => w.id).join(', ') || '—'}`);
    SendBossInfo(socket);
    FlushPass(socket);
}

// ---------- Chrono Puzzle ----------
const JigsawOf = (group: number) => Jigsaw.find(r => Number(r.id) === group);
const JigsawRewardOf = (group: number) => JigsawReward.find(r => Number(r.id) === group);
const Lines = (group: number): number[][] => (JigsawRewardOf(group)?.unlockJigsaw || []).map((l: string) => String(l).split(',').map(Number));
export function SendPuzzle(socket: any) {
    const c = Ctx(socket.userData);
    const open = !!c && c.p.mode === MODE.PUZZLE;
    const z = c?.s.puzzle;
    socket.send(CmdID.activity.sopenbppuzzle, require('../../def/activity/sopenbppuzzle').default.Marshal({
        Id: open ? z!.group : 0, leftTime: open ? BigInt(Math.max(1000, c!.p.weekEnd - Date.now())) : 0n,
        unlockedPuzzle: open ? z!.pieces : [], receivedAward: open ? z!.awards : [],
    }));
}
export async function UnlockPuzzle(socket: any, puzzleId: number) {
    const c = Ctx(socket.userData);
    if (!c || c.p.mode !== MODE.PUZZLE) return;
    const id = Number(puzzleId), cost = Number(JigsawOf(c.s.puzzle.group)?.moneyNum?.[id - 1]);
    if (!(id >= 1 && id <= 16) || !Number.isFinite(cost) || c.s.puzzle.pieces.includes(id)) { SendPuzzle(socket); return; }
    const { GetItemCount } = require('../Shop/ShopConfig');
    if (GetItemCount(socket.userData, STAMP) < cost) { Msg(socket, 100482); return; }
    if (cost > 0) await UseItem(socket, STAMP, cost);
    const c2 = Ctx(socket.userData)!;
    c2.s.puzzle.pieces.push(id);
    console.log(`[Chrono Gifts] ${UserId(socket)}: Chrono Puzzle, кусочек ${id} за ${cost} Witch Stamp (${c2.s.puzzle.pieces.length}/16)`);
    socket.send(CmdID.activity.sunlockbppuzzle, require('../../def/activity/sunlockbppuzzle').default.Marshal({ puzzleId: id }));
}
export async function ReceivePuzzleAward(socket: any, awardId: number) {
    const c = Ctx(socket.userData);
    if (!c || c.p.mode !== MODE.PUZZLE) return;
    const z = c.s.puzzle, idx = Number(awardId), row = JigsawRewardOf(z.group), line = Lines(z.group)[idx - 1];
    if (!row || !line || z.awards.includes(idx) || !line.every(n => z.pieces.includes(n))) { SendPuzzle(socket); return; }
    z.awards.push(idx);
    const items: [number, number][] = [[Number(row.itemID[idx - 1]), Number(row.itemNum[idx - 1])]];
    // весь пазл собран и всё получено — новый пазл (справка: «the puzzle refreshes and the rewards are reset»)
    const all = Lines(z.group).length;
    const done = z.pieces.length >= 16 && z.awards.length >= all;
    await AddItem(socket, Merge(items));
    console.log(`[Chrono Gifts] ${UserId(socket)}: Chrono Puzzle, награда ${idx}: ${JSON.stringify(items)}`);
    socket.send(CmdID.activity.sreceivedbpaward, require('../../def/activity/sreceivedbpaward').default.Marshal({ awardId: idx }));
    if (done) {
        const c2 = Ctx(socket.userData)!;
        c2.s.puzzle = { group: (c2.s.puzzle.group % Math.max(1, Jigsaw.length)) + 1, pieces: [], awards: [] };
        console.log(`[Chrono Gifts] ${UserId(socket)}: пазл собран — новый (группа ${c2.s.puzzle.group})`);
        SendPuzzle(socket);
    }
    FlushPass(socket);
}

// ---------- Chrono Maze ----------
// свой генератор (состояние в maze.seed): общий Math.random не трогаем
function Rnd(s: ChronoState) { s.maze.seed = (Number(s.maze.seed) * 48271) % 2147483647 || 1; return s.maze.seed / 2147483647; }
function Cards(s: ChronoState): number[] { return [0, 0, 0].map(() => 1 + Math.floor(Rnd(s) * 6)); }
function MazeBlocks(lap: number): MazeBlock[] {
    const normal = MazePool('normal'), special = MazePool('special');
    let ni = lap * 5, si = lap;
    return Array.from({ length: MAZE_SIZE }, (_, i) => {
        if (i === 0) return { blockType: 0, status: 0, itemId: 0, itemNum: 0 };       // старт
        const tier = Number(MazeCost[i]) || 1;
        const [itemId, itemNum] = tier >= 2 ? special[si++ % special.length] : normal[ni++ % normal.length];
        return { blockType: tier >= 2 ? 1 : 2, status: 0, itemId, itemNum };          // 1 — скрытая до прихода, 2 — видна
    });
}
const BlockMap = (m: ChronoState['maze']): [number, MazeBlock][] => m.blocks.map((b, i) => [i + 1, b]);
export function SendMaze(socket: any) {
    const c = Ctx(socket.userData);
    const open = !!c && c.p.mode === MODE.MAZE;
    const m = c?.s.maze;
    socket.send(CmdID.activity.sopenlabyrinth, require('../../def/activity/sopenlabyrinth').default.Marshal({
        blocks: open ? BlockMap(m!) : [], cards: open ? m!.cards : [], currentPos: open ? m!.pos : 1,
        leftTime: open ? BigInt(Math.max(1000, c!.p.weekEnd - Date.now())) : 0n,
    }));
}
export async function ChooseCard(socket: any, card: number) {
    const c = Ctx(socket.userData);
    if (!c || c.p.mode !== MODE.MAZE) return;
    const step = Number(card);
    const { GetItemCount } = require('../Shop/ShopConfig');
    if (!c.s.maze.cards.includes(step) || GetItemCount(socket.userData, COUPON) < 1) { SendMaze(socket); return; }
    await UseItem(socket, COUPON, 1);
    const st = Ctx(socket.userData)!.s, m = st.maze;
    const items: [number, number][] = [];
    let pos = m.pos + step;
    if (pos > MAZE_SIZE) {                       // прошёл старт: особая награда, лабиринт заново
        pos -= MAZE_SIZE;
        items.push(...MazeStart);
        m.lap++;
        m.blocks = MazeBlocks(m.lap);
    }
    const b = m.blocks[pos - 1];
    if (b && b.blockType !== 0 && b.status === 0 && b.itemId > 0) { b.status = 1; items.push([b.itemId, b.itemNum]); }
    m.pos = pos;
    m.cards = Cards(st);
    const got = Merge(items);
    if (got.length) await AddItem(socket, got, true); // окно лабиринта само показывает награду (itemInfo)
    const m2 = Ctx(socket.userData)!.s.maze;
    console.log(`[Chrono Gifts] ${UserId(socket)}: Chrono Maze, шаг ${step} → клетка ${m2.pos}${got.length ? `: ${JSON.stringify(got)}` : ''}`);
    socket.send(CmdID.activity.srefreshmazecards, require('../../def/activity/srefreshmazecards').default.Marshal({ cards: m2.cards }));
    socket.send(CmdID.activity.srefreshmazeblock, require('../../def/activity/srefreshmazeblock').default.Marshal({
        blocks: BlockMap(m2), pos: m2.pos,
        itemInfo: got.map(([id, n]) => ({ gain: 0, id, itemtype: 1, bagtype: 0, number: n, delTime: [] })),
    }));
    FlushPass(socket);
}

// ---------- магазин №43 ----------
interface Good { row: any; kind: string; daily: boolean }
function Goods(p: Period): Good[] {
    const base = (p.actId - FIRST_PASS) * 48;
    const week = Packages.slice(base, base + 48).filter(r => Number(r.playTypeID) === p.mode + 1).sort((a, b) => a.id - b.id);
    const d = p.day % WEEK_DAYS;
    const byOrder = (o: number) => week.filter(r => Number(r.orderID) === o);
    const out: Good[] = [];
    const free = byOrder(1)[d], value = byOrder(2)[d], adv = byOrder(3)[0], dlx = byOrder(4)[0];
    if (free) out.push({ row: free, kind: 'free', daily: true });
    if (value) out.push({ row: value, kind: 'value', daily: true });
    if (adv) out.push({ row: adv, kind: 'advanced', daily: false });
    if (dlx) out.push({ row: dlx, kind: 'deluxe', daily: false });
    return out;
}
// товар — mixgoodinfo (rmtGoods): окно покупки (giftoftime/shopbuydialog) показывает «Includes» по itemId[] / itemSum[]
function GoodInfo(s: ChronoState, p: Period, g: Good, sortId: number) {
    const r = g.row, now = Date.now();
    const end = g.daily ? DayStart(DayKey(now) + 1) : p.weekEnd;
    const stock = Number(r.stock) || 1;
    const items = Contents(g, p.mode);
    return {
        goodId: r.id, sortId, goodType: 11, diamondSum: 0, freeDiamondSum: 0, giftId: Number(r.propertyID),
        itemId: items.map(i => i[0]), itemSum: items.map(i => i[1]),
        goodRemain: Math.max(0, stock - (Number(s.bought[r.id]) || 0)),
        moneyType: Number(r.moneyType) || DIAMOND, price: Number(r.price) || 0, discount: Number(r.discount), discountPrice: Number(r.discountPrice) || 0,
        pictureId: 0, goodName: 0, visiualEffect: 0, condition: 0,
        beginTime: 1n, endTime: BigInt(Math.max(1000, Math.min(end, p.weekEnd) - now)), optionId: 0,
    };
}
function Contents(g: Good, mode: number): [number, number][] {
    const items = PackItems(g.kind).slice();
    const bonus = g.kind === 'free' ? 0 : ModeBonus(g.kind, mode);
    if (bonus > 0) items.push([[MANA_COIN, STAMP, COUPON][mode], bonus]);
    return Merge(items);
}
export const IsPackShop = (shopId: number) => Number(shopId) === SHOP_ID;
export function SendShop(socket: any) {
    const c = Ctx(socket.userData);
    const goods = c ? Goods(c.p).map((g, i) => GoodInfo(c.s, c.p, g, i + 1)) : [];
    socket.send(CmdID.shop.sgetshopinfo, require('../../def/shop/sgetshopinfo').default.Marshal({ shopId: SHOP_ID, goods: [], rmtGoods: goods }));
}
export async function Buy(socket: any, goods: [number, number][]) {
    const c = Ctx(socket.userData);
    const [goodId, count] = goods[0] || [0, 0];
    const g = c && goods.length === 1 && Number(count) === 1 ? Goods(c.p).find(x => x.row.id === Number(goodId)) : undefined;
    const reply = (result: number, refresh: any[]) => {
        socket.send(CmdID.shop.sbuyshopgood, require('../../def/shop/sbuyshopgood').default.Marshal({ result, shopId: SHOP_ID, refresh }));
        socket.send(CmdID.notify.scancelloading, require('../../def/notify/scancelloading').default.Marshal({ protocolType: CmdID.shop.cbuyshopgood }));
    };
    if (!c || !g || GoodInfo(c.s, c.p, g, 0).goodRemain <= 0) { console.log(`[Chrono Gifts] покупка отклонена: ${JSON.stringify(goods)}`); reply(0, []); return; }
    const price = Number(g.row.discountPrice) || 0;
    const { GetItemCount } = require('../Shop/ShopConfig');
    if (price > 0 && GetItemCount(socket.userData, DIAMOND) < price) { console.log(`[Chrono Gifts] покупка: не хватает алмазов`); reply(0, []); return; }
    if (price > 0) await UseItem(socket, DIAMOND, price);
    const c2 = Ctx(socket.userData)!;
    c2.s.bought[g.row.id] = (Number(c2.s.bought[g.row.id]) || 0) + 1;
    const items = Contents(g, c2.p.mode);
    if (items.length) await AddItem(socket, items);
    console.log(`[Chrono Gifts] ${UserId(socket)}: набор ${g.row.id} (${g.kind}, ${price} алмазов) → ${JSON.stringify(items)}`);
    reply(1, []);
    SendShop(socket); // список заново: refresh в sbuyshopgood — goodinfo без состава набора
    FlushPass(socket);
}

// ---------- вход ----------
export function OnLogin(socket: any) {
    try {
        const c = Ctx(socket.userData);
        if (c) OnUser(socket.userData, 22, Number(c.s.counts[22]) ? 0 : 1); // задание «войти в игру»
        SendPass(socket);
        if (c && c.p.mode === MODE.CRUSADE) SendBossInfo(socket);
        if (c && c.p.mode === MODE.PUZZLE) SendPuzzle(socket);
        if (c && c.p.mode === MODE.MAZE) SendMaze(socket);
    } catch (e) { console.log('[Chrono Gifts] ошибка при входе:', e); }
}
export function ResetPlayer(user: any) { delete user.PlayerInfo.UserInfo.chronoGifts; }
