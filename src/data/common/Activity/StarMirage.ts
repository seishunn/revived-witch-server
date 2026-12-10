// Событие «Phantom Mirror of Stars» (星辰幻境). В клиенте EN 0.2.2 два варианта:
//   6001  — первый запуск (EN 2021-11-23 – 12-14), баннер 1, окна starmirage, бой cbattlestart STARRY (8);
//   47001 — повтор (EN 2022-09-13 – 10-04), баннер 157, окна starmirage1 + starmirage1package, бой STARRY_MIRROR (16).
// Этапы, сценки и боссы — тот же движок, что у Halloween Carnival (DM_CopyBase), таблицы общие (cstarrymirror*).
//
// Что ждёт клиент (lua-код клиента 0.2.2):
//   - sgetactivitybattlelist { activityId, time2NextPeriod — мс до открытия Hard, battleNodes } — сервер шлёт сам;
//   - этап: UNCLEAR → (47001: сценка до боя, cactivitydramapassed BEFORE → BEFORE_CLEAR) → бой → победа: CLEAR
//     (есть сценка после боя; статус должен прийти до sbattleend) → cactivitydramapassed AFTER → PASSED.
//     6001 (старые окна): сценку до боя клиент показывает сам и сразу идёт в бой из UNCLEAR, без пакета;
//   - 6001: кнопка боя шлёт battleType ACTIVITY, которого в клиенте 0.2.2 уже нет (уходит 0) — сервер узнаёт этап
//     по номеру и отвечает как STARRY, тогда игра показывает сценку после боя;
//   - накопительные награды: sgetpointscollection { activityID, tasks: [{id, status 0/1/2}], points: валюта -> собрано }
//     (cstarrymirrorcollect), забирают creceivepointsaward / creceiveallpointsaward;
//   - 47001: ежедневные припасы sactivitydailysupply / cfetchactivitysupply (cmirrorspirit, 2 раза в день по 30 энергии);
//   - время 47001 (srefreshacttime) — без него главное окно повтора пишет, что событие кончилось;
//   - рейтинг босса (cactivitychallengeranking { activity, id — этап босса }): лучшая ступень «повтора» и время боя.
//
// Выбрано здесь (на оригинальном сервере не сохранилось), как у Halloween Carnival:
//   - дни считаются от начала баннера в панели (без даты — от первого входа игрока);
//   - Hard: 6001 — сразу (открывается прохождением 10006), 47001 — через неделю (cstarrymirrordiffculty: 09-13 и 09-20);
//     settings.events.starMirage.hardAfterDays — своё число дней для обоих;
//   - ежедневный босс 10039: урон за день копится, сброс в 04:00; «повтор» босса: каждая победа — ступень выше;
//   - собранная валюта для накопительных наград — сколько её выпало в боях (покупки в магазине не уменьшают);
//   - случайная добыча этапа — по 50%; энергия — в начале боя.
import { CmdID } from '../../CmdID';
import AddItem from '../Item/AddItem';
import Data from './client_star_mirage.json';
import { IsEventOpen, LeftMs, GetEvents } from './Events';

export const STARRY = 8, STARRY_MIRROR = 16;
const SPIRIT = 35003;
const ST = { LOCK: 0, UNSTART: 1, UNCLEAR: 2, CLEAR: 3, PASSED: 4, BEFORE_CLEAR: 5 };
const AW = { LOCKED: 0, UNLOCKED: 1, FETCHED: 2 };
const DAY = 86400000, RESET_HOUR = 4;
const D: any = Data;

interface Variant {
    id: number; banner: number; battleType: number; name: string;
    coins: [number, number];       // валюта Easy / Hard
    hardDays: number;              // через сколько дней открывается Hard (по таблице сложностей)
    oldClient: boolean;            // 6001: старые окна (без пакета сценки до боя)
    supply: boolean;
}
export const VARIANTS: Record<number, Variant> = {
    6001: { id: 6001, banner: 1, battleType: STARRY, name: 'Phantom Mirror', coins: [35024, 35025], hardDays: 0, oldClient: true, supply: false },
    47001: { id: 47001, banner: 157, battleType: STARRY_MIRROR, name: 'Phantom Mirror (повтор)', coins: [35069, 35070], hardDays: 7, oldClient: false, supply: true },
};
export const SHOPS: Record<number, number[]> = { 6001: [21, 22], 47001: [54, 55, 56] };

const Levels = new Map<number, any>(D.levels.map((l: any) => [l.id, l]));
const LevelsOf = (v: Variant) => D.levels.filter((l: any) => l.eventid === v.id).map((l: any) => l.id as number).sort((a: number, b: number) => a - b);
const Boost = new Map<number, any>(D.bossBoost.map((b: any) => [b.id, b]));
const Pairs = (ids: number[] = [], nums: number[] = []): [number, number][] =>
    ids.map((id, i) => [Number(id), Number(nums[i]) || 0] as [number, number]).filter(([id, n]) => id && n > 0);
const IsDailyBoss = (l: any) => Number(l?.bosslevelornot) === 1;
const IsMemoryBoss = (l: any) => Number(l?.bosslevelornot) === 2;
const Uid = (user: any) => Number(user?.PlayerInfo?.UserInfo?.userid) || 0;

// этап -> вариант события
export function VariantOfLevel(id: number): Variant | undefined { const l = Levels.get(Number(id)); return l ? VARIANTS[l.eventid] : undefined; }
export function VariantOf(activityId: number): Variant | undefined { return VARIANTS[Number(activityId)]; }

export function Settings(): any { return (GetEvents() as any).starMirage || {}; }
function HardAfterDays(v: Variant): number {
    const n = Number(Settings().hardAfterDays);
    return Number.isFinite(n) && n >= 0 ? n : v.hardDays;
}

// ---------- состояние игрока: PlayerInfo.UserInfo.starMirage[событие] ----------
interface Rec { difficulty: number; passTime: number; time: number; roleIdList: number[]; roleLvList: number[]; roleBreakList: number[]; roleSkinList: number[]; runeLevelList: number[] }
export interface StarMirageState {
    key: number; since: number;
    levels: Record<string, number>;
    first: number[];
    bossLv: Record<string, number>;
    day: number;
    bossHp: Record<string, number>;
    collected: Record<string, number>; // валюта -> собрано в боях
    points: number[];                  // полученные накопительные награды
    supplyGot: string[];
    lastLineup: number;
    best: Record<string, Rec>;         // босс -> лучший бой (рейтинг)
}
const EventKey = (v: Variant) => Number(GetEvents().events?.[v.banner]?.start) || 0;

export function GetState(user: any, v: Variant): StarMirageState {
    const info = user.PlayerInfo.UserInfo;
    if (!info.starMirage || typeof info.starMirage !== 'object') info.starMirage = {};
    const key = EventKey(v);
    if (!info.starMirage[v.id] || info.starMirage[v.id].key !== key) info.starMirage[v.id] = { key, since: Date.now() };
    const s = info.starMirage[v.id];
    for (const k of ['levels', 'bossLv', 'bossHp', 'collected', 'best']) if (!s[k] || typeof s[k] !== 'object') s[k] = {};
    for (const k of ['first', 'points', 'supplyGot']) if (!Array.isArray(s[k])) s[k] = [];
    for (const k of ['day', 'lastLineup']) if (!Number.isFinite(s[k])) s[k] = 0;
    if (!Number.isFinite(s.since)) s.since = Date.now();
    const today = DayKey(Date.now());
    if (s.day !== today) { s.day = today; s.bossHp = {}; }
    return s;
}

// ---------- время ----------
const TzMs = (t: number) => -new Date(t).getTimezoneOffset() * 60000;
export function DayKey(t: number) { return Math.floor((t + TzMs(t) - RESET_HOUR * 3600000) / DAY); }
function DayStart(key: number) { const t = key * DAY + RESET_HOUR * 3600000; return t - TzMs(t); }
const StartMs = (v: Variant, s: StarMirageState) => EventKey(v) ? EventKey(v) * 1000 : s.since;
export function DayIndex(v: Variant, s: StarMirageState, now = Date.now()) { return Math.max(0, DayKey(now) - DayKey(StartMs(v, s))); }
function NextReset(now = Date.now()) { return DayStart(DayKey(now) + 1) - now; }
function HardOpenAt(v: Variant, s: StarMirageState) { return DayStart(DayKey(StartMs(v, s)) + HardAfterDays(v)); }

// ---------- этапы ----------
const Status = (s: StarMirageState, id: number) => Number(s.levels[id]) || ST.UNCLEAR;
function Available(v: Variant, s: StarMirageState, id: number, now = Date.now()) {
    const l = Levels.get(id);
    if (!l || l.eventid !== v.id) return false;
    if (Number(l.difficulty) === 2 && now < HardOpenAt(v, s)) return false;
    const c = Number(l.unlockCondition) || 0;
    return c === 0 || Status(s, c) === ST.PASSED;
}
export function OpenLevels(v: Variant, s: StarMirageState, now = Date.now()) { return LevelsOf(v).filter((id: number) => Available(v, s, id, now)); }
const ItemInfos = (items: [number, number][]) => items.map(([id, n]) => ({ gain: 0, id, itemtype: 1, bagtype: 1, number: n, delTime: [] as bigint[] }));
const BossHp = (s: StarMirageState, id: number) => { const x = s.bossHp[id]; return x === undefined ? 100 : Math.max(0, Math.min(100, Number(x) || 0)); };
const BossStage = (s: StarMirageState, id: number) => Math.max(1, Number(s.bossLv[id]) || 1);
function Node(s: StarMirageState, id: number, now = Date.now()) {
    const l = Levels.get(id);
    return {
        id, status: Status(s, id), level: Number(l.suggestlevel) || 1, battletype: Number(l.difficulty), spirit: Number(l.spirit) || 0,
        firstItems: ItemInfos(Pairs(l.firstItems, l.firstItemNums)),
        normalItems: ItemInfos(Pairs(l.sureDropItems, l.sureDropItemsNums)),
        randItems: ItemInfos(Pairs(l.mayDropItems, l.mayDropItemsNums)),
        first: s.first.includes(id) ? 1 : 0,
        bossLevel: IsMemoryBoss(l) ? BossStage(s, id) : 0,
        lefttime: BigInt(IsDailyBoss(l) ? NextReset(now) : 0),
        lefthp: BigInt(IsDailyBoss(l) ? BossHp(s, id) : 0),
    };
}
export function SendBattleList(socket: any, v: Variant) {
    const s = GetState(socket.userData, v);
    const now = Date.now();
    const SGet = require('../../def/battle/sgetactivitybattlelist').default;
    SGet.DefaultData.battleNodes = [];
    socket.send(CmdID.battle.sgetactivitybattlelist, SGet.Marshal({
        activityId: v.id,
        time2NextPeriod: BigInt(Math.max(0, HardOpenAt(v, s) - now)),
        battleNodes: OpenLevels(v, s, now).map((id: number) => Node(s, id, now)),
    }));
}
function SendNodes(socket: any, v: Variant, ids: number[]) {
    if (!ids.length) return;
    const s = GetState(socket.userData, v);
    const SUpd = require('../../def/battle/supdateactivitybattlelist').default;
    SUpd.DefaultData.battleNodes = [];
    socket.send(CmdID.battle.supdateactivitybattlelist, SUpd.Marshal({ activityId: v.id, battleNodes: ids.map(id => Node(s, id)) }));
}
function SetStatus(v: Variant, s: StarMirageState, id: number, st: number): number[] {
    const before = new Set(OpenLevels(v, s));
    s.levels[id] = st;
    return [id, ...OpenLevels(v, s).filter((x: number) => !before.has(x))];
}

// ---------- бой ----------
// battleType, с которым игра на самом деле ведёт бой этого этапа (6001 шлёт 0 — см. начало файла)
export function BattleTypeOf(id: number, battleType: number): number {
    const v = VariantOfLevel(id);
    if (!v) return battleType;
    if (battleType === v.battleType) return battleType;
    if (!battleType && v.id === 6001) return STARRY;
    return battleType;
}
export function BattleOf(id: number) {
    const l = Levels.get(Number(id));
    return l ? { battleId: Number(l.battleid), sceneId: Number(l.battlesceneid) } : null;
}
// начало боя (cbattlestart 8 / 16): проверки и энергия. null — бой нельзя начать
export async function BattleStart(socket: any, id: number, lineupId: number): Promise<{ battleId: number; sceneId: number } | null> {
    const v = VariantOfLevel(id);
    const l = Levels.get(Number(id));
    const deny = (why: string) => { console.log(`[Phantom Mirror] бой ${id} отклонён: ${why}`); return null; };
    if (!v || !l) return deny('нет такого этапа');
    const s = GetState(socket.userData, v);
    if (!IsEventOpen(v.banner)) return deny(`событие ${v.id} сейчас не идёт (панель → События, баннер ${v.banner})`);
    if (!Available(v, s, l.id)) return deny('этап ещё закрыт');
    if (!v.oldClient && Status(s, l.id) === ST.UNCLEAR && Number(l.forebattleplot) !== -1) return deny('сначала сценка перед боем');
    if (IsDailyBoss(l) && BossHp(s, l.id) <= 0) return deny('босс сегодня уже повержен');
    const cost = Number(l.spirit) || 0;
    if (cost > 0) {
        const Spirit = require('../Spirit/Spirit');
        Spirit.UpdateSpirit(socket.userData);
        if ((Number(socket.userData.PlayerInfo.SpiritInfo?.spirit) || 0) < cost) return deny('не хватает энергии');
        Spirit.AddSpirit(socket.userData, -cost);
        await require('../../../server/import/item/sresspirit').default(socket);
    }
    if (lineupId && lineupId !== 5001) s.lastLineup = lineupId; // 5001 — отряд автоисследования
    socket.starMirageBattle = { id: l.id, start: Date.now() };
    return { battleId: Number(l.battleid), sceneId: Number(l.battlesceneid) };
}

// Конец боя: статус этапа, урон ежедневному боссу, ступень «повтора», рекорд для рейтинга, собранная валюта.
// Обновление этапов уходит здесь же — до sbattleend. Возвращает награду для окна итогов.
export function BattleEnd(socket: any, id: number, won: boolean, totalDamage: number, roles?: any): [number, number][] {
    const v = VariantOfLevel(id);
    const l = Levels.get(Number(id));
    const started = Number(socket.starMirageBattle?.start) || 0;
    socket.starMirageBattle = null;
    if (!v || !l) return [];
    const s = GetState(socket.userData, v);
    const changed: number[] = [];
    const items: [number, number][] = [];
    if (IsDailyBoss(l) && !won && totalDamage > 0) {
        const total = BossTotalHp(l);
        if (total > 0) {
            s.bossHp[l.id] = Math.max(1, BossHp(s, l.id) - Math.max(1, Math.round(totalDamage * 100 / total)));
            changed.push(l.id);
        }
    }
    if (won) {
        if (!s.first.includes(l.id)) { s.first.push(l.id); items.push(...Pairs(l.firstItems, l.firstItemNums)); }
        const bonus = BoostPercent(socket.userData, v);
        const boosted = (iid: number, n: number) => v.coins.includes(iid) ? Math.round(n * (100 + bonus) / 100) : n;
        if (IsDailyBoss(l)) {
            s.bossHp[l.id] = 0;
            for (const [iid, n] of Pairs(l.sureDropItems, l.sureDropItemsNums)) items.push([iid, boosted(iid, n)]);
        } else if (IsMemoryBoss(l)) {
            const stage = BossStage(s, l.id);
            if (roles && started) Record(s, l.id, stage, Date.now() - started, roles);
            const max = Number(Boost.get(l.id)?.maxStage) || 7;
            s.bossLv[l.id] = Math.min(max, stage + 1);
        } else {
            for (const [iid, n] of Pairs(l.sureDropItems, l.sureDropItemsNums)) items.push([iid, boosted(iid, n)]);
            for (const p of Pairs(l.mayDropItems, l.mayDropItemsNums)) if (Math.random() < 0.5) items.push(p);
        }
        const st = Status(s, l.id);
        if (st !== ST.PASSED) changed.push(...SetStatus(v, s, l.id, Number(l.afterbattleplot) !== -1 ? ST.CLEAR : ST.PASSED));
        else changed.push(l.id);
        let got = 0;
        for (const [iid, n] of items) if (iid === v.coins[0]) { s.collected[iid] = (Number(s.collected[iid]) || 0) + n; got += n; }
        console.log(`[Phantom Mirror] ${v.id}: бой ${l.id} выигран (статус ${Status(s, l.id)}), награда ${JSON.stringify(items)}`);
        if (got) setImmediate(() => { try { SendPoints(socket, v); } catch (e) { console.error(e); } }); // после sadditem
    }
    SendNodes(socket, v, [...new Set(changed)]);
    return items;
}
function BossTotalHp(l: any) {
    try {
        const battle = Object.values<any>(require('../../excel/battle/cbattleinfo.json').Data).find(b => Number(b.id) === Number(l.battleid));
        const m = battle && Object.values<any>(require('../../excel/npc/cmonsterconfig.json').Data).find(x => Number(x.id) === Number(battle.bossID));
        return m ? String(m.hpConstant).split(';').reduce((a, x) => a + (Number(x) || 0), 0) : 0;
    } catch { return 0; }
}
// куклы события в отряде: +20% / +10% валюты события (окно «Бонус кукол», ceventboostrole)
function BoostPercent(user: any, v: Variant) {
    const lineupId = user.BattleInfo?.DungeonInfo?.lineupId;
    const lineup = (user.PlayerInfo?.Lineups || []).find((x: any) => x.id == lineupId);
    const team = new Set<number>((lineup?.roles || []).map(([, r]: any) => Number(r)).filter(Boolean));
    return D.boostRoles.filter((r: any) => r.eventid === v.id && team.has(Number(r.roleid))).reduce((a: number, r: any) => a + (Number(r.boostpercentage) || 0), 0);
}

// сценка до/после боя просмотрена (cactivitydramapassed)
export function DramaPassed(socket: any, dramaType: number, id: number) {
    const v = VariantOfLevel(id);
    const l = Levels.get(Number(id));
    if (!v || !l) return;
    const s = GetState(socket.userData, v);
    if (!Available(v, s, l.id)) return;
    const st = Status(s, l.id);
    if (dramaType === 1 && st === ST.UNCLEAR) SendNodes(socket, v, SetStatus(v, s, l.id, ST.BEFORE_CLEAR));
    else if (dramaType === 2 && st === ST.CLEAR) SendNodes(socket, v, SetStatus(v, s, l.id, ST.PASSED));
    else return;
    console.log(`[Phantom Mirror] сценка ${dramaType === 1 ? 'до' : 'после'} боя ${l.id} — статус ${Status(s, l.id)}`);
}

// автоисследование: пройденные этапы с полученной наградой первой победы
export function CanAutoExplore(user: any, id: number) {
    const v = VariantOfLevel(id);
    const l = Levels.get(Number(id));
    if (!v || !l || IsDailyBoss(l) || IsMemoryBoss(l) || !IsEventOpen(v.banner)) return false;
    const s = GetState(user, v);
    return s.first.includes(l.id) && Status(s, l.id) === ST.PASSED;
}
export function LastLineup(user: any, id: number) {
    const v = VariantOfLevel(id);
    return v ? GetState(user, v).lastLineup : 0;
}

// ---------- накопительные награды (cstarrymirrorcollect) ----------
const CollectOf = (v: Variant) => D.collect.filter((r: any) => r.eventid === v.id);
function PointStatus(s: StarMirageState, r: any) {
    return s.points.includes(r.id) ? AW.FETCHED : (Number(s.collected[r.collecttype]) || 0) >= Number(r.collectrequirenum) ? AW.UNLOCKED : AW.LOCKED;
}
function WriteTask(w: any, s: StarMirageState, r: any) {
    w.writeInt32(r.id); w.writeInt32(Number(r.collecttype)); w.writeInt32(Number(r.collectrequirenum)); w.writeInt32(PointStatus(s, r));
    const rw = Pairs(r.collectbonus, r.collectbonusnum);
    w.writeCompactInt32(rw.length);
    for (const [id, n] of rw) { w.writeInt32(id); w.writeInt32(n); }
}
export function SendPoints(socket: any, v: Variant) {
    const s = GetState(socket.userData, v);
    const rows = CollectOf(v);
    const W = require('../../../util/buffer/BufferWriter').default;
    const w = new W();
    w.writeInt32(v.id);
    w.writeCompactInt32(rows.length);
    for (const r of rows) WriteTask(w, s, r);
    const coins = [...new Set<number>(rows.map((r: any) => Number(r.collecttype)))];
    w.writeCompactInt32(coins.length);
    for (const c of coins) { w.writeInt32(c); w.writeInt64(BigInt(Number(s.collected[c]) || 0)); }
    socket.send(CmdID.activity.sgetpointscollection, w.getBuffer());
}
function SendPointsRefresh(socket: any, v: Variant, rows: any[]) {
    const s = GetState(socket.userData, v);
    const W = require('../../../util/buffer/BufferWriter').default;
    const w = new W();
    w.writeInt32(v.id);
    w.writeCompactInt32(rows.length);
    for (const r of rows) WriteTask(w, s, r);
    socket.send(CmdID.activity.srefreshpointstasks, w.getBuffer());
}
export async function ReceivePoints(socket: any, activityId: number, taskId: number | null) {
    const v = VariantOf(activityId);
    if (!v) return;
    const s = GetState(socket.userData, v);
    const rows = CollectOf(v).filter((r: any) => (taskId === null || r.id === Number(taskId)) && PointStatus(s, r) === AW.UNLOCKED);
    if (!rows.length || !IsEventOpen(v.banner)) { SendPoints(socket, v); return; }
    const items: [number, number][] = [];
    for (const r of rows) { s.points.push(r.id); items.push(...Pairs(r.collectbonus, r.collectbonusnum)); }
    await AddItem(socket, items);
    console.log(`[Phantom Mirror] ${v.id}: накопительные награды ${rows.map((r: any) => r.id).join(',')}`);
    SendPointsRefresh(socket, v, rows);
}

// ---------- ежедневные припасы (47001, cmirrorspirit) ----------
function SupplyToday(v: Variant, s: StarMirageState, now = Date.now()) {
    const rows = D.supply.filter((r: any) => r.eventid === v.id);
    const days = Math.max(1, Math.ceil(rows.length / 2));
    const day = DayIndex(v, s, now) % days;
    const start = DayStart(DayKey(now));
    return rows.filter((r: any) => r.id === day * 2 + 1 || r.id === day * 2 + 2).map((r: any) => {
        const [h, m] = String(r.missionstart).split(' ')[1].split(':').map(Number);
        const opens = start + ((h - RESET_HOUR + 24) % 24) * 3600000 + (m || 0) * 60000;
        return { r, opens, got: s.supplyGot.includes(`${DayKey(now)}:${r.id}`) };
    });
}
export function SendSupply(socket: any, v: Variant) {
    if (!v.supply) return;
    const s = GetState(socket.userData, v);
    const now = Date.now();
    const list = SupplyToday(v, s, now).map(({ r, opens, got }: any) => {
        const status = got ? AW.FETCHED : now >= opens ? AW.UNLOCKED : AW.LOCKED;
        return [r.id, status, status === AW.LOCKED ? opens - now : NextReset(now)];
    });
    const W = require('../../../util/buffer/BufferWriter').default;
    const w = new W();
    w.writeInt32(v.id);
    w.writeCompactInt32(list.length);
    for (const [id, status, left] of list) { w.writeInt32(id); w.writeInt32(status); w.writeInt64(BigInt(left)); }
    socket.send(CmdID.activity.sactivitydailysupply, w.getBuffer());
}
export async function FetchSupply(socket: any, activityId: number, id: number) {
    const v = VariantOf(activityId);
    if (!v || !v.supply) return;
    const s = GetState(socket.userData, v);
    const it = SupplyToday(v, s).find((x: any) => x.r.id === Number(id));
    if (!it || it.got || Date.now() < it.opens || !IsEventOpen(v.banner)) { SendSupply(socket, v); return; }
    s.supplyGot = s.supplyGot.filter(k => k.startsWith(`${DayKey(Date.now())}:`));
    s.supplyGot.push(`${DayKey(Date.now())}:${it.r.id}`);
    const n = Number(it.r.itemnum) || 0;
    if (Number(it.r.itemid) === SPIRIT) {
        require('../Spirit/Spirit').AddSpirit(socket.userData, n);
        await require('../../../server/import/item/sresspirit').default(socket);
    } else await AddItem(socket, [[Number(it.r.itemid), n]]);
    console.log(`[Phantom Mirror] ${v.id}: припасы ${it.r.id}: ${it.r.itemid} ×${n}`);
    SendSupply(socket, v);
}

// ---------- рейтинг босса ----------
function Record(s: StarMirageState, id: number, stage: number, passTime: number, roles: any) {
    const rec: Rec = {
        difficulty: stage, passTime: Math.max(1, Math.round(passTime)), time: Date.now(),
        roleIdList: [...(roles.roleIdList || [])], roleLvList: [...(roles.roleLvList || [])], roleBreakList: [...(roles.roleBreakList || [])],
        roleSkinList: [...(roles.roleSkinList || [])], runeLevelList: [...(roles.runeLevelList || [])],
    };
    const b = s.best[id];
    if (!b || rec.difficulty > b.difficulty || (rec.difficulty === b.difficulty && rec.passTime < b.passTime)) s.best[id] = rec;
}
const PanelData = (r: Rec | null) => ({
    passTime: BigInt(r?.passTime || 0), power: 0, times: r ? r.difficulty : 0,
    roleIdList: r?.roleIdList || [], roleLvList: r?.roleLvList || [], roleBreakList: r?.roleBreakList || [],
    roleSkinList: r?.roleSkinList || [], runeLevelList: r?.runeLevelList || [],
});
const BaseUser = (user: any) => {
    const u = user.PlayerInfo.UserInfo;
    return { userId: BigInt(u.userid), userName: String(u.username || ''), avatarId: Number(u.avatarId) || 0, frameId: Number(u.frameId) || 0, userLv: Number(u.userlevel) || 1, showBadges: [], spiritvip: 0, iplocaladdr: '' };
};
function AllUsers(self: any): any[] {
    // список аккаунтов — у запущенного сервера (index); без него (проверки офлайн) — только сам игрок
    const loaded = require.cache[require.resolve('../../../index')];
    if (!loaded) return [self];
    const pool = loaded.exports.default.AccountData as Record<string, any>;
    const F = require('../Friends/Friends');
    const out: any[] = [];
    for (const acc of Object.keys(pool || {})) {
        const id = pool[acc]?.PlayerInfo?.UserInfo?.userid;
        if (id !== undefined) out.push(F.FindUser(id) || pool[acc]);
    }
    return out;
}
const BestOf = (user: any, v: Variant, id: number): Rec | null => {
    const s = user.PlayerInfo?.UserInfo?.starMirage?.[v.id];
    return s && s.key === EventKey(v) ? s.best?.[id] || null : null;
};
export function Rank(socket: any, activityId: number, id: number) {
    const v = VariantOf(activityId);
    const P = require('../../def/ranking/sactivitychallengeranking').default;
    P.DefaultData.ranking = [];
    const list = v ? AllUsers(socket.userData).map(user => ({ user, rec: BestOf(user, v, id) })).filter(e => e.rec) as { user: any; rec: Rec }[] : [];
    list.sort((a, b) => b.rec.difficulty - a.rec.difficulty || a.rec.passTime - b.rec.passTime);
    const ranking = list.slice(0, 200).map((e, i) => ({ rank: i + 1, bossPanelData: PanelData(e.rec), baseUserData: BaseUser(e.user) }));
    const mine = ranking.find(r => Number(r.baseUserData.userId) === Uid(socket.userData));
    socket.send(CmdID.ranking.sactivitychallengeranking, P.Marshal({
        activity: activityId, id, ranking,
        personRank: mine || { rank: -1, bossPanelData: PanelData(v ? BestOf(socket.userData, v, id) : null), baseUserData: BaseUser(socket.userData) },
    }));
}
// команда из рейтинга (ranking_cuserlineupdata, rankType 1, rankId — этап босса)
export function LineupFor(user: any, rankId: number): number[] {
    const v = VariantOfLevel(rankId);
    return v ? BestOf(user, v, rankId)?.roleIdList || [] : [];
}

// ---------- вход в игру ----------
export function SendAll(socket: any, v: Variant) {
    if (!IsEventOpen(v.banner)) return;
    SendBattleList(socket, v);
    SendPoints(socket, v);
    SendSupply(socket, v);
}
export function OnLogin(socket: any) {
    for (const v of Object.values(VARIANTS)) {
        try { SendAll(socket, v); } catch (e) { console.log(`[Phantom Mirror] ${v.id}: ошибка при входе:`, e); }
    }
}
