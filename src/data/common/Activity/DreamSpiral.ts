// Dream Maelstrom (梦境螺旋, «铸币活动»): в клиенте — менеджер активностей 2 (BM_AgCoin / DM_AgCoin),
// вкладка окна Gift (shop/dreamspiralpage.lua) и окно поручений (task/delegate, «Commissions»).
//
// Сезоны — recharge.cseasonpassunlock 2001…2008, у каждого своя кукла, фон и надпись
// (ItemID / backImageID / nameImageID). Какой сезон идёт — по включённому в панели баннеру Dream Spiral:
// номера картинок баннера идут сразу за картинкой надписи сезона (71 → 2004 Nasha, 88 → 2005 Hauen,
// 119 → 2006 Curtana, 142 → 2007 Bellavita, 167 → 2008 U·Pollyben). Баннер 7 — общий «梦境螺旋» без куклы,
// самый ранний — первый сезон 2001 (Ella). Сезонов 2002 (Matveiffe) и 2003 (Kamui) в баннерах EN нет.
//
// Что ждёт клиент:
//  • activity.sagcoin { actId — сезон, leftTime (мс; 0 — вкладки нет), highUnlocked, commonCollection /
//    highCollection — 51 строка recharge.cseasonpassreward (state 0 закрыт / 1 можно забрать / 2 забрано;
//    последняя — «∞», её забирают creceivemaxlevel по canReceiveMaxAward), level, chipNum / needChipNum —
//    шкала «Dream Shards Required», tasks — поручения, refreshDailyTime (мс) — когда придут новые,
//    maxTaskNum, chargeMoneyType / chargePrice — открыть Maelstrom, levelPrice — купить уровень }.
//  • Осколки сна (Dream Shards, 35017) лежат в сумке: окно показывает их число вверху, и на скриншоте
//    оригинала оно равно шкале (35 и «35/40»). Переход на уровень тратит осколки (CoinNum следующего уровня;
//    после 50-го — CoinNum строки 51, за каждый такой уровень — награда «∞»). Осколки из любых наград идут в шкалу.
//  • creceivecollection { CollectionType 1 обычная / 2 Maelstrom, level }, creceivemaxlevel,
//    cunlockhigh (алмазы), cpaytobuyagcoinlevel (алмазы — недостающие осколки до следующего уровня).
//  • Поручения: mission.ccoinmissionconfig (87 дел), награда — осколки. task.scointasks { key -> taskinfo }
//    (клиент только добавляет и заменяет, поэтому сданное шлётся со статусом 1 — окно его прячет);
//    сдать — task.ccommittask { taskid: key, agCoinTask: 1 }. Новых в день — var.cvarconfig 56 (3, «New commissions»).
//
// Выбрано здесь (на сервере оригинала, не в клиенте): цены (settings/events.json → dreamSpiral.unlockPrice /
// levelPrice), сколько поручений держать (maxTasks), выбор поручений — случайно из подходящих (дела с куклой —
// только с куклами игрока), сколько нужно — по тексту задания. Обновление поручений — в 04:00.
//
// Хранится: PlayerInfo.UserInfo.dreamSpiral[actId] (всё заново, если сезон начался заново в панели).
import { CmdID } from '../../CmdID';
import AddItem from '../Item/AddItem';
import UseItem from '../Item/UseItem';
import { IsEventOpen, LeftMs, GetEvents } from './Events';

const rows = (p: string): any[] => { const d = require(p).Data; return (Array.isArray(d) ? d : Object.values(d)) as any[]; };

export const SHARD = 35017, DIAMOND = 35001;
const COLL = { LOCK: 0, UN_RECEIVE: 1, RECEIVE: 2 };
const TS = { COMMITED: 1, FINISHED: 3, PROCESSING: 4 };
const DAY = 86400000, RESET_HOUR = 4;
const DEFAULTS = { unlockPrice: 680, levelPrice: 100, maxTasks: 6 };

// баннер Dream Spiral -> сезон
export const BANNERS: Record<number, number> = { 7: 2001, 71: 2004, 88: 2005, 119: 2006, 142: 2007, 167: 2008 };
export const IsDreamBanner = (id: number) => BANNERS[Number(id)] !== undefined;

const Rewards = rows('../../excel/recharge/cseasonpassreward.json');
const RewardsOf = (actId: number) => Rewards.filter(r => Number(r.ShopType) === actId).sort((a, b) => a.level - b.level);
const MAX_ROW = 51; // строка «∞»
const RewardRow = (actId: number, lv: number) => RewardsOf(actId).find(r => Number(r.level) === lv);
// осколков до уровня lv+1
export function NeedChips(actId: number, lv: number) {
    const r = RewardRow(actId, Math.min(lv + 1, MAX_ROW));
    return Math.max(1, Number(r?.CoinNum) || 40);
}

const Var = (id: number, def: number) => { const r = rows('../../excel/var/cvarconfig.json').find(x => Number(x.id) === id); const n = Number(r?.Value); return Number.isFinite(n) && n > 0 ? n : def; };
const NEW_PER_DAY = Var(56, 3);

function Settings(): any { return (GetEvents() as any).dreamSpiral || {}; }
const Num = (k: keyof typeof DEFAULTS) => { const n = Number(Settings()[k]); return Number.isInteger(n) && n >= 0 ? n : DEFAULTS[k]; };
export const UnlockPrice = () => Num('unlockPrice');
export const LevelPrice = () => Num('levelPrice');
export const MaxTasks = () => Math.max(1, Num('maxTasks'));

// идущий сезон
export function Current(): { banner: number; actId: number } | undefined {
    for (const [b, actId] of Object.entries(BANNERS)) if (IsEventOpen(Number(b))) return { banner: Number(b), actId };
    return undefined;
}

// ---------- поручения: дело и сколько нужно — по тексту ----------
const RoleByName = (() => {
    const roleOf = new Map<number, number>(rows('../../excel/item/croleitem.json').map(r => [Number(r.id), Number(r.roleid)]));
    const m = new Map<string, number>();
    for (const it of rows('../../excel/item/citemattr.json')) {
        const id = Number(it.id);
        if (id >= 40000 && id < 41000 && roleOf.has(id) && !m.has(String(it.name))) m.set(String(it.name), roleOf.get(id)!);
    }
    return m;
})();
export interface Goal { kind: string; need: number; role?: number }
const KINDS: [RegExp, (r: RegExpExecArray) => Goal | null][] = [
    [/完成玛那副本(\d+)次/, r => ({ kind: 'res1', need: +r[1] })],
    [/完成突破副本(\d+)次/, r => ({ kind: 'res2', need: +r[1] })],
    [/完成技能副本(\d+)次/, r => ({ kind: 'res3', need: +r[1] })],
    [/完成装备副本(\d+)次/, r => ({ kind: 'res4', need: +r[1] })],
    [/将(.+)提升(\d+)级/, r => RoleByName.has(r[1]) ? { kind: 'roleLv', need: +r[2], role: RoleByName.get(r[1]) } : null],
    [/使用(.+)完成(\d+)次剧情关卡/, r => RoleByName.has(r[1]) ? { kind: `stage:${RoleByName.get(r[1])}`, need: +r[2], role: RoleByName.get(r[1]) } : null],
    [/消耗(\d+)玛娜/, r => ({ kind: 'item:35002', need: +r[1] })],
    [/消耗(\d+)友情点/, r => ({ kind: 'item:35009', need: +r[1] })],
    [/消耗(\d+)公会币/, r => ({ kind: 'item:35004', need: +r[1] })],
    [/消耗(\d+)灵魂/, r => ({ kind: 'item:35008', need: +r[1] })],
    [/时空裂隙胜利(\d+)次/, r => ({ kind: 'arenaWin', need: +r[1] })],
    [/异界之镜探索(\d+)次/, r => ({ kind: 'mirror', need: +r[1] })],
];
function ParseGoal(m: any): Goal | null {
    for (const [re, f] of KINDS) { const r = re.exec(String(m.description || '')); if (r) return f(r); }
    return null;
}
export const Missions = rows('../../excel/mission/ccoinmissionconfig.json')
    .map(m => ({ m, goal: ParseGoal(m) })).filter(x => x.goal) as { m: any; goal: Goal }[];
const MissionById = new Map<number, { m: any; goal: Goal }>(Missions.map(x => [Number(x.m.id), x]));

// ---------- состояние ----------
interface Task { id: number; base: number; count: number; at: number }
export interface DreamState { key: number; level: number; high: number; gotCommon: number[]; gotHigh: number[]; maxGot: number;
    tasks: Record<string, Task>; nextKey: number; day: number }
const TzMs = (t: number) => -new Date(t).getTimezoneOffset() * 60000;
const DayKey = (t: number) => Math.floor((t + TzMs(t) - RESET_HOUR * 3600000) / DAY);
function NextReset(now: number) { const d = new Date(now); d.setHours(RESET_HOUR, 0, 0, 0); if (d.getTime() <= now) d.setDate(d.getDate() + 1); return d.getTime(); }
const SeasonKey = (banner: number) => Number((GetEvents() as any).events?.[banner]?.start) || 0;
const UserId = (socket: any) => socket.userData?.PlayerInfo?.UserInfo?.userid;
const RoleLv = (user: any, roleId: number) => Number((user?.PlayerInfo?.Roles || []).find((r: any) => Number(r.id) === roleId)?.lv) || 0;
const HasRole = (user: any, roleId: number) => (user?.PlayerInfo?.Roles || []).some((r: any) => Number(r.id) === roleId);

let random = Math.random;
export function SetRandom(f: () => number) { random = f; }

export function GetState(user: any, c = Current()): DreamState | undefined {
    if (!c || !user?.PlayerInfo?.UserInfo) return undefined;
    const info = user.PlayerInfo.UserInfo;
    if (!info.dreamSpiral || typeof info.dreamSpiral !== 'object') info.dreamSpiral = {};
    const key = SeasonKey(c.banner);
    let s = info.dreamSpiral[c.actId];
    if (!s || typeof s !== 'object' || s.key !== key)
        s = info.dreamSpiral[c.actId] = { key, level: 0, high: 0, gotCommon: [], gotHigh: [], maxGot: 0, tasks: {}, nextKey: 1, day: -1 };
    for (const k of ['gotCommon', 'gotHigh']) if (!Array.isArray(s[k])) s[k] = [];
    if (!s.tasks || typeof s.tasks !== 'object') s.tasks = {};
    s.level = Number(s.level) || 0; s.maxGot = Number(s.maxGot) || 0; s.nextKey = Number(s.nextKey) || 1;
    // новые поручения: при первом входе в сезоне и каждый день в 04:00
    const today = DayKey(Date.now());
    if (s.day !== today) { s.day = today; AddTasks(user, s, NEW_PER_DAY); }
    return s;
}
function AddTasks(user: any, s: DreamState, n: number) {
    const held = new Set(Object.values(s.tasks).map(t => t.id));
    const pool = Missions.filter(x => !held.has(Number(x.m.id)) && (!x.goal.role || HasRole(user, x.goal.role)));
    for (let i = 0; i < n && Object.keys(s.tasks).length < MaxTasks() && pool.length; i++) {
        const { m, goal } = pool.splice(Math.floor(random() * pool.length), 1)[0];
        s.tasks[s.nextKey++] = { id: Number(m.id), base: goal.kind === 'roleLv' ? RoleLv(user, goal.role!) : 0, count: 0, at: Date.now() };
    }
}
function Progress(user: any, t: Task) {
    const x = MissionById.get(t.id);
    if (!x) return { value: 0, need: 1 };
    const value = x.goal.kind === 'roleLv' ? Math.max(0, RoleLv(user, x.goal.role!) - t.base) : t.count;
    return { value: Math.min(value, x.goal.need), need: x.goal.need };
}
function TaskInfo(user: any, t: Task, status?: number) {
    const p = Progress(user, t);
    return { taskid: t.id, taskstatus: status ?? (p.value >= p.need ? TS.FINISHED : TS.PROCESSING),
        conditions: [{ conditionIndex: 0, value: p.value, destValue: p.need }], acceptTime: BigInt(t.at || 0), visitable: 1 };
}

// ---------- шкала ----------
function Collections(s: DreamState, actId: number) {
    const common: any[] = [], high: any[] = [];
    for (const r of RewardsOf(actId)) {
        const lv = Number(r.level), last = lv >= MAX_ROW, reached = !last && lv <= s.level;
        common.push({ level: lv, state: !reached ? COLL.LOCK : s.gotCommon.includes(lv) ? COLL.RECEIVE : COLL.UN_RECEIVE,
            itemId: Number(r.ItemID) || 0, itemNum: Number(r.ItemNum) || 0 });
        high.push({ level: lv, state: !reached || !s.high ? COLL.LOCK : s.gotHigh.includes(lv) ? COLL.RECEIVE : COLL.UN_RECEIVE,
            itemId: Number(r.PayItemID) || 0, itemNum: Number(r.PayItemNum) || 0 });
    }
    return { common, high };
}
const MaxAwards = (s: DreamState) => Math.max(0, s.level - (MAX_ROW - 1) - s.maxGot);
const Shards = (user: any) => require('../Shop/ShopConfig').GetItemCount(user, SHARD) as number;

export function Send(socket: any) {
    const P = require('../../def/activity/sagcoin').default;
    P.DefaultData.commonCollection = []; P.DefaultData.highCollection = []; P.DefaultData.tasks = [];
    const c = Current(), s = GetState(socket.userData, c);
    if (!c || !s) {
        socket.dsTasks = undefined;
        socket.send(CmdID.activity.sagcoin, P.Marshal({ actId: 0, deadline: 0n, highUnlocked: 0, commonCollection: [], highCollection: [], tasks: [],
            refreshDailyTime: 0n, chargeMoneyType: DIAMOND, chargePrice: 0, levelPrice: 0, level: 0, chipNum: 0, needChipNum: 1,
            canReceiveMaxAward: 0, leftTime: 0n, maxTaskNum: 0 }));
        return;
    }
    const now = Date.now(), left = Math.max(1000, LeftMs(c.banner, now));
    const { common, high } = Collections(s, c.actId);
    const tasks = Object.entries(s.tasks).map(([k, t]) => [Number(k), TaskInfo(socket.userData, t)] as [number, any]);
    socket.dsTasks = Object.fromEntries(tasks.map(([k, t]) => [k, `${t.taskstatus}:${t.conditions[0].value}`]));
    const need = NeedChips(c.actId, s.level);
    socket.send(CmdID.activity.sagcoin, P.Marshal({
        actId: c.actId, deadline: BigInt(now + left), highUnlocked: s.high ? 1 : 0, commonCollection: common, highCollection: high, tasks,
        refreshDailyTime: BigInt(NextReset(now)), chargeMoneyType: DIAMOND, chargePrice: UnlockPrice(), levelPrice: LevelPrice(),
        level: s.level, chipNum: Math.min(Shards(socket.userData), need), needChipNum: need, canReceiveMaxAward: MaxAwards(s),
        leftTime: BigInt(left), maxTaskNum: MaxTasks(),
    }));
}

// осколки в сумке -> уровни
async function LevelUp(socket: any) {
    const c = Current();
    if (!c || !GetState(socket.userData, c)) return false;
    let up = false;
    for (let guard = 0; guard < 1000; guard++) {
        const s = GetState(socket.userData, c)!; // UseItem заменяет socket.userData
        const need = NeedChips(c.actId, s.level);
        if (Shards(socket.userData) < need) break;
        await UseItem(socket, SHARD, need);
        GetState(socket.userData, c)!.level = s.level + 1;
        up = true;
    }
    if (up) console.log(`[Dream Maelstrom] ${UserId(socket)}: уровень ${GetState(socket.userData, c)!.level}`);
    return up;
}
// из AddItem: пришли осколки
export async function OnItemsAdded(socket: any, items: [number, number][]) {
    if (!items.some(([id, n]) => Number(id) === SHARD && n > 0) || !Current()) return;
    await LevelUp(socket);
    Send(socket);
}

export async function ReceiveCollection(socket: any, type: number, level: number) {
    const c = Current(), s = GetState(socket.userData, c);
    if (!c || !s) return;
    const lv = Number(level), high = Number(type) === 2, r = RewardRow(c.actId, lv);
    const got = high ? s.gotHigh : s.gotCommon;
    if (!r || lv < 1 || lv >= MAX_ROW || lv > s.level || got.includes(lv) || (high && !s.high)) { Send(socket); return; }
    got.push(lv);
    const item: [number, number] = high ? [Number(r.PayItemID), Number(r.PayItemNum)] : [Number(r.ItemID), Number(r.ItemNum)];
    console.log(`[Dream Maelstrom] ${UserId(socket)}: награда уровня ${lv} (${high ? 'Maelstrom' : 'обычная'}): ${item[0]}×${item[1]}`);
    if (item[0] > 0 && item[1] > 0) await AddItem(socket, [item]);
    Send(socket);
}
// «∞»: за каждый уровень после 50-го
export async function ReceiveMax(socket: any) {
    const c = Current(), s = GetState(socket.userData, c);
    if (!c || !s) return;
    const n = MaxAwards(s), r = RewardRow(c.actId, MAX_ROW);
    if (!(n > 0) || !r) { Send(socket); return; }
    s.maxGot += n;
    const item: [number, number] = [Number(r.ItemID), Number(r.ItemNum) * n];
    console.log(`[Dream Maelstrom] ${UserId(socket)}: награды «∞» ×${n}: ${item[0]}×${item[1]}`);
    if (item[0] > 0 && item[1] > 0) await AddItem(socket, [item]);
    Send(socket);
}
async function Pay(socket: any, price: number, what: string) {
    const { GetItemCount } = require('../Shop/ShopConfig');
    if (GetItemCount(socket.userData, DIAMOND) < price) { console.log(`[Dream Maelstrom] ${what}: не хватает алмазов`); return false; }
    if (price > 0) await UseItem(socket, DIAMOND, price);
    return true;
}
// клиент ждёт scancelloading (WaitProtocol у cunlockhigh) — без него вечная загрузка
export async function UnlockHigh(socket: any) {
    try { await DoUnlockHigh(socket); }
    finally { socket.send(CmdID.notify.scancelloading, require('../../def/notify/scancelloading').default.Marshal({ protocolType: CmdID.activity.cunlockhigh })); }
}
async function DoUnlockHigh(socket: any) {
    const c = Current(), s = GetState(socket.userData, c);
    if (!c || !s || s.high) { await Refresh(socket); return; }
    if (await Pay(socket, UnlockPrice(), 'Maelstrom')) {
        GetState(socket.userData, c)!.high = 1;
        console.log(`[Dream Maelstrom] ${UserId(socket)}: Maelstrom открыт за ${UnlockPrice()} алмазов`);
    }
    await Refresh(socket);
}
// «Purchase Level»: недостающие осколки до следующего уровня
export async function BuyLevel(socket: any) {
    const c = Current(), s = GetState(socket.userData, c);
    if (!c || !s) return;
    if (await Pay(socket, LevelPrice(), 'покупка уровня')) {
        const s2 = GetState(socket.userData, c)!;
        const have = Math.min(Shards(socket.userData), NeedChips(c.actId, s2.level));
        if (have > 0) await UseItem(socket, SHARD, have);
        GetState(socket.userData, c)!.level = s2.level + 1;
        console.log(`[Dream Maelstrom] ${UserId(socket)}: куплен уровень ${s2.level + 1}`);
        await LevelUp(socket);
    }
    Send(socket);
}

// ---------- поручения ----------
export async function CommitTask(socket: any, key: number) {
    const c = Current(), s = GetState(socket.userData, c);
    if (!c || !s) return;
    const t = s.tasks[key], x = t && MissionById.get(t.id);
    if (!t || !x || TaskInfo(socket.userData, t).taskstatus !== TS.FINISHED) { Sync(socket, true); return; }
    delete s.tasks[key];
    SendTasks(socket, [[Number(key), TaskInfo(socket.userData, t, TS.COMMITED)]]);
    console.log(`[Dream Maelstrom] ${UserId(socket)}: поручение ${t.id} сдано: ${SHARD}×${x.m.itemnum}`);
    const n = Number(x.m.itemnum) || 0;
    if (n > 0) await AddItem(socket, [[SHARD, n]]); // -> OnItemsAdded: уровни и sagcoin
    else Send(socket);
}
function SendTasks(socket: any, tasks: [number, any][]) {
    if (!tasks.length) return;
    const P = require('../../def/task/scointasks').default;
    P.DefaultData.tasks = [];
    socket.send(CmdID.task.scointasks, P.Marshal({ tasks }));
}
// изменившиеся поручения
export function Sync(socket: any, all = false) {
    try {
        if (!socket || socket.offline || !socket.dsTasks) return;
        const s = GetState(socket.userData);
        if (!s) return;
        const out: [number, any][] = [];
        for (const [k, t] of Object.entries(s.tasks)) {
            const i = TaskInfo(socket.userData, t), v = `${i.taskstatus}:${i.conditions[0].value}`;
            if (all || socket.dsTasks[k] !== v) { socket.dsTasks[k] = v; out.push([Number(k), i]); }
        }
        SendTasks(socket, out);
    } catch (e) { console.error(e); }
}
export function OnUser(user: any, kind: string, n = 1) {
    if (!(n > 0)) return;
    const s = GetState(user);
    if (!s) return;
    for (const t of Object.values(s.tasks)) if (MissionById.get(t.id)?.goal.kind === kind) t.count = (Number(t.count) || 0) + n;
}
export function On(socket: any, kind: string, n = 1) {
    try { OnUser(socket?.userData, kind, n); Sync(socket); } catch (e) { console.error(e); }
}
// дела в игре
export function OnResourceWin(socket: any, stageId: number) {
    if (!Current()) return;
    const stage = rows('../../excel/dungeonselect/cresourcedungeonstage.json').find(r => Number(r.id) === Number(stageId));
    const info = stage && rows('../../excel/dungeonselect/cresourcedungeoninfo.json').find(r => Number(r.id) === Number(stage.dungeonID));
    const type = Number(info?.typeID);
    if (type >= 1 && type <= 4) On(socket, `res${type}`);
}
export function OnStoryWin(socket: any, roleIds: number[]) {
    if (!Current()) return;
    try { for (const id of new Set(roleIds.map(Number).filter(x => x > 0))) OnUser(socket?.userData, `stage:${id}`); Sync(socket); } catch (e) { console.error(e); }
}
export function OnItemSpent(socket: any, itemId: number, n: number) {
    if ([35002, 35009, 35004, 35008].includes(Number(itemId)) && Current()) On(socket, `item:${itemId}`, n);
}

// осколки, что уже лежат в сумке (получены до сезона или до этой версии), — в уровни
export async function Refresh(socket: any) {
    await LevelUp(socket);
    Send(socket);
}
export async function OnLogin(socket: any) {
    try { await Refresh(socket); } catch (e) { console.log('[Dream Maelstrom] ошибка при входе:', e); }
}
