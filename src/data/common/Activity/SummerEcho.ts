// Событие «Summer Echo» (активность 46001, баннер 161; оригинал EN — 27.09–18.10.2022).
//
// Как это устроено в клиенте 0.2.2 (logic/dialog/activity/swimsuitechoes, bm_/dm_summerechoesactivity.lua,
// summerechoesscenecontroller.lua):
//   Баннер -> cgetsummerechoinfo -> sgetsummerechoinfo { firstEnter, constructions, snackRedpoint, activityLeftTime }.
//   firstEnter = 1 — игра показывает вступление (timeline 2044), потом окно события; иначе сразу окно события.
//   Кнопка «Go» загружает карту-остров (сцена 30017): 252 участка (activity.csrland), у каждого — номер, координаты,
//   события на нём (event — доступные, locked — закрытые бои, autoExplore — пройденные бои), туман (fog: 0 — есть,
//   1 — нет) и unlockTime (мс до открытия: на участке часы).
//   Типы событий (activity.csrfunction, CSummerEchoEvent):
//     1 сюжет — игра показывает сценку и шлёт csummerechoevent; сюжет пройден, на карте следующий шаг;
//     2 сюжетный бой и 3 ресурсный бой — csummerechoevent { lineupID } начинает бой (cbattlestart 17 SUMMER_ECHO);
//       ресурсные бои можно повторять, у пройденных — автоисследование (cstartautoexplore, ceventlist 46001);
//     4 «Souvenir Shop» — магазины 52 (Shell Coin) и 53 (Grilled Fish, со 2-й недели);
//     5 «Cold Drink Stall» — раз в день энергия (activity.csrap, 14 напитков по кругу): copenechosnack / chavingechosnack;
//     6 «Challenge Mode» — 5 боёв подряд (csrchallengebattle 11118–11122, отряды 9000/9001): выбор усилений
//       (cconfirmsummerentries), после каждой победы — выбор события (sbattleevent / cchoosebattleevent),
//       очки за бои и события (sbattlescore), общий счёт открывает усиления и награды (copensummerreward /
//       creceivesummerreward), лучший заход — в рейтинг (ranking.csummerchallengeranking).
//   Вкладка «Event Shop» окна события — магазин 51 (наборы, Activity/SummerEchoPacks.ts).
//
// Что было только на сервере и сделано по смыслу (меняется в settings/events.json → summerEcho):
//   - туман: участок открывается, когда открыт ближайший к нему участок с событием (или событие на нём самом);
//   - 2-я неделя (участки 15 и 18 с timeCondition, магазин 53): у события с датами — с 8-го дня, без дат — сразу;
//   - очки испытаний: победа — pointNum боя, выбранное событие — его pointNum; общий счёт копится по всем заходам;
//   - товары магазинов 52/53 (Shop/ShopConfig.ts, ExtraShops) — в таблицах клиента их нет.
//
// Хранится в PlayerInfo.UserInfo.summerEcho:
//   { entered, done: [события 1/2 типа], cleared: [выигранные бои], snackDay, lastLineup,
//     challenge: { total, received: [награды], best: {score, passTime, роли}, run: {…текущий заход} } }
import { CmdID } from '../../CmdID';
import AddItem from '../Item/AddItem';
import { IsEventOpen, GetEvents, LeftMs } from './Events';
import Client from './client_summer_echo.json';

export const BANNER = 161;
export const ACTIVITY_ID = 46001;
export const BATTLE_TYPE = 17; // CBattleStart.SUMMER_ECHO
export const SHELL = 35066, FISH = 35067;
export const SHOP_LOW = 52, SHOP_HIGH = 53;
const SPIRIT = 35003;
const SNACK_LAND = 12;
export const T = { DRAMA: 1, BATTLE: 2, FREE: 3, SHOP: 4, SNACK: 5, CHALLENGE: 6 };
const DAY = 86400000, RESET_HOUR = 4, WEEK2_DAY = 7;

const C: any = Client;
export const Funcs = new Map<number, any>(C.functions.map((f: any) => [Number(f.id), f]));
const Stages = new Map<number, any>(C.stages.map((s: any) => [Number(s.id), s]));
const ChallengeBattles: any[] = C.challengeBattles;
const ChallengeFuncs = [...Funcs.values()].filter(f => f.type === T.CHALLENGE).map(f => Number(f.id)).sort((a, b) => a - b);
const Buffs = new Map<number, any>(C.challengeBuffs.map((b: any) => [Number(b.id), b]));
const ChEvents = new Map<number, any>(C.challengeEvents.map((e: any) => [Number(e.id), e]));
const Rewards: any[] = C.challengeRewards;
const Snacks: any[] = C.snacks;
const Boost: any[] = C.boost;

interface Land { id: number; x: number; y: number; funcs: number[]; timed: boolean; fog: boolean }
const Lands: Land[] = C.lands.map((l: any) => {
    const [x, y] = String(l.landCoordinate).split(',').map(Number);
    return { id: Number(l.id), x, y, funcs: String(l.functionList || '').split(',').map(Number).filter(n => Funcs.has(n)),
        timed: !!l.timeCondition, fog: !!l.fogPrefabName };
});
const LandOfFunc = new Map<number, Land>();
for (const l of Lands) for (const f of l.funcs) LandOfFunc.set(f, l);
// туман: ближайшие участки с событиями (шестиугольная сетка, осевые координаты)
const HexDist = (a: Land, b: Land) => { const dq = a.x - b.x, dr = a.y - b.y; return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2; };
const EventLands = Lands.filter(l => l.funcs.length);
const FogKeys = new Map<number, Land[]>();
for (const l of Lands.filter(x => x.fog)) {
    if (l.funcs.length) { FogKeys.set(l.id, [l]); continue; }
    const min = Math.min(...EventLands.map(e => HexDist(l, e)));
    FogKeys.set(l.id, EventLands.filter(e => HexDist(l, e) === min));
}

export function Settings(): any { return (GetEvents() as any).summerEcho || {}; }

// ---------- состояние ----------
export interface Rec { score: number; passTime: number; time: number; roleIdList: number[]; roleLvList: number[]; roleBreakList: number[]; roleSkinList: number[]; runeLevelList: number[] }
export interface Run { entries: number[]; stage: number; score: number; events: number[]; offered: number[]; next: number; started: number; passTime: number }
export interface EchoState {
    entered: boolean; done: number[]; cleared: number[]; snackDay?: number; lastLineup?: number;
    challenge: { total: number; received: number[]; best?: Rec | null; run?: Run | null };
    packs?: any;
}
export function GetState(user: any): EchoState {
    const info = user.PlayerInfo.UserInfo;
    if (!info.summerEcho || typeof info.summerEcho !== 'object') info.summerEcho = {};
    const s = info.summerEcho;
    if (typeof s.entered !== 'boolean') s.entered = false;
    for (const k of ['done', 'cleared']) if (!Array.isArray(s[k])) s[k] = [];
    if (!s.challenge || typeof s.challenge !== 'object') s.challenge = {};
    if (!Number.isFinite(s.challenge.total)) s.challenge.total = 0;
    if (!Array.isArray(s.challenge.received)) s.challenge.received = [];
    return s;
}

// ---------- время: день с 04:00, 2-я неделя ----------
const TzMs = (t: number) => -new Date(t).getTimezoneOffset() * 60000;
export const DayKey = (t: number) => Math.floor((t + TzMs(t) - RESET_HOUR * 3600000) / DAY);
const DayStart = (key: number) => { const t = key * DAY + RESET_HOUR * 3600000; return t - TzMs(t); };
const StartSec = () => Number(GetEvents().events?.[BANNER]?.start) || 0;
// день события (0 — первый); у события без даты — календарный
export const DayIndex = (now = Date.now()) => StartSec() ? Math.max(0, DayKey(now) - DayKey(StartSec() * 1000)) : DayKey(now);
export const LeftToday = (now = Date.now()) => Math.max(1000, DayStart(DayKey(now) + 1) - now);
// сколько мс до 2-й недели (0 — уже)
function Week2Left(now = Date.now()) {
    if (!StartSec()) return 0;
    const at = DayStart(DayKey(StartSec() * 1000) + WEEK2_DAY);
    return Math.max(0, at - now);
}

// ---------- карта ----------
const CondMet = (s: EchoState, fid: number) => { const c = Number(Funcs.get(fid)?.condition) || 0; return !c || s.done.includes(c); };
const Reached = (s: EchoState, l: Land) => l.funcs.length > 0 && CondMet(s, l.funcs[0]);
function FogOf(s: EchoState, l: Land) {
    if (!l.fog) return 1;
    return (FogKeys.get(l.id) || []).some(k => Reached(s, k)) ? 1 : 0;
}
function Construction(s: EchoState, l: Land) {
    const base = { ID: l.id, vertical: l.y, abscissa: l.x, event: [] as number[], locked: [] as number[], autoExplore: [] as number[], fog: FogOf(s, l), unlockTime: 0n };
    if (!l.funcs.length) return base;
    const type = Funcs.get(l.funcs[0]).type;
    const wait = l.timed ? Week2Left() : 0;
    if (wait > 0) { if (Reached(s, l)) base.unlockTime = BigInt(wait); return base; }
    switch (type) {
        case T.DRAMA: case T.BATTLE:
            base.event = l.funcs.filter(f => CondMet(s, f) && !s.done.includes(f));
            break;
        case T.FREE:
            if (!Reached(s, l)) break;
            base.event = l.funcs.filter(f => CondMet(s, f));
            base.locked = l.funcs.filter(f => !CondMet(s, f));
            base.autoExplore = l.funcs.filter(f => s.cleared.includes(f));
            break;
        case T.SHOP:
            // второй магазин (53) — со 2-й недели
            base.event = l.funcs.filter((f, i) => CondMet(s, f) && (i === 0 || Week2Left() === 0));
            break;
        default: // ларёк с напитками, испытания
            base.event = l.funcs.filter(f => CondMet(s, f));
    }
    return base;
}
export function Constructions(s: EchoState) { return Lands.map(l => Construction(s, l)); }

// ---------- отправка ----------
function Send(socket: any, cmd: number, data: Buffer) { if (!socket.offline) socket.send(cmd, data); }
const Def = (name: string) => require('../../def/activity/' + name).default;

export function SnackAvailable(s: EchoState) { return CondMet(s, 46001501); }
function SnackOf(now = Date.now()) { return Snacks[((DayIndex(now) % Snacks.length) + Snacks.length) % Snacks.length]; }

export function SendInfo(socket: any) {
    const s = GetState(socket.userData);
    const firstEnter = s.entered ? 0 : 1;
    s.entered = true;
    const D = Def('sgetsummerechoinfo');
    D.DefaultData.constructions = [];
    Send(socket, CmdID.activity.sgetsummerechoinfo, D.Marshal({
        firstEnter, constructions: Constructions(s) as any,
        snackRedpoint: SnackAvailable(s) && s.snackDay !== DayKey(Date.now()) ? 1 : 0,
        activityLeftTime: BigInt(LeftMs(BANNER)),
    }));
    // ларёк — сразу: без него вкладка «Event Shop» окна события закрыта (BlockHasEvent(12))
    if (SnackAvailable(s)) SendSnack(socket);
    SendChallenge(socket);
    if (require('./SummerEchoPacks').FreeAvailable(socket.userData)) Send(socket, CmdID.activity.sechoshopredpoint, Def('sechoshopredpoint').Marshal({}));
}

// Сообщить игре, какие участки изменились (события, автоисследование, туман, часы)
function SendChanges(socket: any, before: any[] | null) {
    const s = GetState(socket.userData);
    const updates: any[] = [];
    for (const now of Constructions(s)) {
        const old = before?.find(b => b.ID === now.ID);
        const same = old && old.event.length === now.event.length && old.event.every((x: number, i: number) => x === now.event[i])
            && old.fog === now.fog && old.unlockTime === now.unlockTime && now.autoExplore.every((x: number) => old.autoExplore.includes(x));
        if (same) continue;
        // без «до» (cupdateechoevent) — все участки с событиями и туманом
        const l = Lands.find(x => x.id === now.ID);
        if (!before && !l?.funcs.length && !l?.fog) continue;
        updates.push({ construction: now.ID, events: now.event, autoExplore: now.autoExplore, fog: now.fog, unlockTime: now.unlockTime });
    }
    if (!updates.length) return;
    const D = Def('supdateechoevent');
    D.DefaultData.updates = [];
    Send(socket, CmdID.activity.supdateechoevent, D.Marshal({ updates }));
}
// cupdateechoevent — игра спрашивает, когда истекли часы на участке
export function SendUpdate(socket: any) { SendChanges(socket, null); }

function Reply(socket: any, result: number, constructionID: number, eventID: number) {
    Send(socket, CmdID.activity.ssummerechoevent, Def('ssummerechoevent').Marshal({ result, constructionID, eventID }));
}

// ---------- ларёк с напитками ----------
export function SendSnack(socket: any) {
    const s = GetState(socket.userData);
    const open = IsEventOpen(BANNER) && SnackAvailable(s);
    const snack = SnackOf();
    Send(socket, CmdID.activity.sopenechosnack, Def('sopenechosnack').Marshal({
        isOpen: open ? 1 : 0, leftTime: open ? BigInt(LeftToday()) : -1n, waiter: 0, snack: Number(snack?.id) || 0,
        used: s.snackDay === DayKey(Date.now()) ? 1 : 0,
    }));
}
export async function HaveSnack(socket: any) {
    const s = GetState(socket.userData);
    const snack = SnackOf();
    let err: string | null = null;
    if (!IsEventOpen(BANNER)) err = 'событие сейчас не идёт';
    else if (!SnackAvailable(s)) err = 'ларёк ещё закрыт';
    else if (s.snackDay === DayKey(Date.now())) err = 'напиток сегодня уже выпит';
    if (!err) {
        const max = Number(socket.userData.PlayerInfo?.UserInfo?.strengthLimit) || 240;
        const n = Number(snack.apNums);
        const ap = n === -1 ? max : n === -2 ? Math.ceil(max / 2) : n || 0;
        s.snackDay = DayKey(Date.now());
        if (ap > 0) {
            require('../Spirit/Spirit').AddSpirit(socket.userData, ap);
            if (!socket.offline) await require('../../../server/import/item/sresspirit').default(socket);
        }
        console.log(`[Summer Echo] ${socket.userData.PlayerInfo.UserInfo.userid}: напиток ${snack.id} — энергия +${ap}`);
    } else console.log(`[Summer Echo] напиток отклонён: ${err}`);
    SendSnack(socket);
    return err;
}

// ---------- бои ----------
const LevelOf = (fid: number) => Stages.get(Number(Funcs.get(fid)?.levelID));
export function BattleOf(fid: number) {
    const st = LevelOf(fid);
    return st && Number(st.battleID) ? { battleId: Number(st.battleID), sceneId: Number(st.sceneID) } : null;
}
export const IsEchoBattle = (fid: number) => !!BattleOf(fid);
// Места врагов (1–4) — как в cbattleinfo.enemyPositions с пустыми местами «0»; общий BuildMonsterRight
// ставит врагов подряд с 1-го места, и в боях события («0 X 0 Y») они стояли вплотную друг к другу.
export function PlaceEnemies(battleId: number, right: [number, any][]): [number, any][] {
    const pos: string[] = require('../../excel/battle/cbattleinfo.json').Data[battleId]?.enemyPositions || [];
    const slots = pos.map((p, i) => p !== '0' ? i + 1 : 0).filter(Boolean);
    if (slots.length !== right.length) return right;
    return right.map(([, f], i) => [slots[i], f] as [number, any]);
}
const Pairs = (ids: any, nums: any): [number, number][] => {
    const a = Array.isArray(ids) ? ids : [ids], b = Array.isArray(nums) ? nums : [nums];
    return a.map((id: any, i: number) => [Number(id), Number(b[i]) || 0] as [number, number]).filter(([id, n]) => id > 0 && n > 0);
};
const LineupRoles = (user: any, lineupId: number): number[] =>
    ((user.PlayerInfo?.Lineups || []).find((l: any) => l.id == lineupId)?.roles || []).map(([, r]: any) => Number(r)).filter((r: number) => r > 0);

// Можно ли начать бой: null — можно, иначе причина
function StartDenied(user: any, fid: number): string | null {
    const s = GetState(user);
    const f = Funcs.get(Number(fid));
    if (!f || !BattleOf(fid)) return 'нет такого боя';
    if (!IsEventOpen(BANNER)) return 'событие сейчас не идёт (панель → События)';
    if (f.type === T.CHALLENGE) {
        const run = s.challenge.run;
        if (!run || run.next !== fid) return 'этот бой испытаний сейчас не ждали';
    } else {
        const l = LandOfFunc.get(fid);
        if (!l || !Construction(s, l).event.includes(fid)) return 'бой ещё закрыт';
    }
    const cost = Number(LevelOf(fid)?.spirit) || 0;
    if (cost > 0) {
        require('../Spirit/Spirit').UpdateSpirit(user);
        if ((Number(user.PlayerInfo.SpiritInfo?.spirit) || 0) < cost) return 'не хватает энергии';
    }
    return null;
}
// Начало боя (cbattlestart 17). null — нельзя.
export async function BattleStart(socket: any, fid: number, lineupId: number) {
    const s = GetState(socket.userData);
    const f = Funcs.get(Number(fid));
    const why = StartDenied(socket.userData, fid);
    if (why) { console.log(`[Summer Echo] бой ${fid} отклонён: ${why}`); return null; }
    const cost = Number(LevelOf(fid)?.spirit) || 0;
    if (cost > 0) {
        require('../Spirit/Spirit').AddSpirit(socket.userData, -cost);
        if (!socket.offline) await require('../../../server/import/item/sresspirit').default(socket);
    }
    if (lineupId && lineupId !== 5001 && f!.type !== T.CHALLENGE) s.lastLineup = lineupId; // 5001 — отряд автоисследования
    socket.summerEchoBattle = { fid, lineupId, started: Date.now() };
    return BattleOf(fid);
}

// Усиления боя испытаний (выбранные перед заходом и события между боями) — глобальные баффы боя
export function BattleBuffs(user: any, fid: number) {
    const run = GetState(user).challenge.run;
    if (Funcs.get(Number(fid))?.type !== T.CHALLENGE || !run) return [];
    return [...run.entries.map(id => Buffs.get(id)?.buffID), ...run.events.map(id => ChEvents.get(id)?.buffID)]
        .filter(Boolean).map((id: any) => ({ id: Number(id), num: 1 }));
}

// Награда за победу: первая победа + обычная добыча (валюта события — с бонусом кукол события в отряде)
export function BattleRewards(user: any, fid: number, lineupId: number): [number, number][] {
    const s = GetState(user);
    const st = LevelOf(fid);
    if (!st || Funcs.get(fid)?.type === T.CHALLENGE) return [];
    const out: [number, number][] = [];
    if (!s.cleared.includes(fid)) out.push(...Pairs(st.firstItems, st.firstItemNums));
    const team = new Set(LineupRoles(user, lineupId));
    for (const [id, n] of Pairs(st.sureDropItems, st.sureItemNums)) {
        const bonus = Boost.filter(b => team.has(Number(b.roleid)) && (b.boostcoin || []).includes(id)).reduce((a, b) => a + (Number(b.boostpercentage) || 0), 0);
        out.push([id, Math.round(n * (100 + bonus) / 100)]);
    }
    return out;
}

// Конец боя (cbattleend 17): отметки, очки испытаний. Возвращает награду для окна итогов.
// Всё, что нужно игре сразу после боя (обновление карты, sbattlescore, sbattleevent), уходит здесь — до sbattleend.
export function BattleEnd(socket: any, fid: number, won: boolean, roles: any): [number, number][] {
    const s = GetState(socket.userData);
    const f = Funcs.get(Number(fid));
    const b = socket.summerEchoBattle;
    socket.summerEchoBattle = null;
    if (!f) return [];
    if (f.type === T.CHALLENGE) { ChallengeBattleEnd(socket, fid, won, Date.now() - (Number(b?.started) || Date.now()), roles); return []; }
    if (!won) return [];
    const lineupId = Number(b?.lineupId) || Number(socket.userData.BattleInfo?.DungeonInfo?.lineupId) || 0;
    const items = BattleRewards(socket.userData, fid, lineupId);
    const before = Constructions(s);
    if (!s.cleared.includes(fid)) s.cleared.push(fid);
    if (!s.done.includes(fid)) s.done.push(fid);
    SendChanges(socket, before);
    console.log(`[Summer Echo] бой ${fid} выигран, награда ${JSON.stringify(items)}`);
    return items;
}

// Автоисследование пройденного ресурсного боя (Battle/AutoExplore.ts)
export function CanAutoExplore(user: any, fid: number) {
    const f = Funcs.get(Number(fid));
    return !!f && f.type === T.FREE && GetState(user).cleared.includes(Number(fid)) && IsEventOpen(BANNER);
}

// ---------- испытания ----------
const BattleIdOf = (fid: number) => Number(BattleOf(fid)?.battleId) || 0;
const PointsOfBattle = (fid: number) => Number(ChallengeBattles.find(c => Number(c.id) === BattleIdOf(fid))?.pointNum) || 0;
const BestOf = (s: EchoState) => s.challenge.best || null;
function Rank(user: any) {
    const me = String(user.PlayerInfo.UserInfo.userid);
    const i = RankingEntries().findIndex(e => String(e.user.PlayerInfo.UserInfo.userid) === me);
    return i >= 0 ? i + 1 : -1;
}
export function SendChallenge(socket: any) {
    const s = GetState(socket.userData);
    const best = BestOf(s);
    Send(socket, CmdID.activity.sopenchallengemode, Def('sopenchallengemode').Marshal({
        totalScore: s.challenge.total, curScore: best?.score || 0, passTime: BigInt(Math.round(best?.passTime || 0)), rank: best ? Rank(socket.userData) : -1,
    }));
}
// Усиления перед заходом: открыты общим счётом, не больше одного каждого вида
export function ConfirmEntries(socket: any, entries: number[]) {
    const s = GetState(socket.userData);
    const list = [...new Set((entries || []).map(Number))];
    let err: string | null = null;
    if (!IsEventOpen(BANNER)) err = 'событие сейчас не идёт';
    else if (!CondMet(s, ChallengeFuncs[0]) || Week2Left() > 0) err = 'испытания ещё закрыты';
    else if (list.some(id => !Buffs.has(id))) err = 'нет такого усиления';
    else if (list.some(id => Number(Buffs.get(id).unlockCondition) > s.challenge.total)) err = 'усиление ещё не открыто';
    else if (new Set(list.map(id => Buffs.get(id).typeID)).size !== list.length) err = 'два усиления одного вида';
    if (!err) s.challenge.run = { entries: list, stage: 0, score: 0, events: [], offered: [], next: ChallengeFuncs[0], started: Date.now(), passTime: 0 };
    Send(socket, CmdID.activity.sconfirmsummerentries, Def('sconfirmsummerentries').Marshal({ result: err ? 0 : 1 }));
    console.log(`[Summer Echo] испытания: усиления ${JSON.stringify(list)} — ${err || 'заход начат'}`);
    return err;
}
// Три события на выбор после победы — по одному каждого вида (0 / 500 / 1000 очков), без случайности: от номера захода
function Offer(user: any, run: Run): number[] {
    const out: number[] = [];
    for (const type of [1, 2, 3]) {
        const pool = [...ChEvents.values()].filter(e => Number(e.typeID) === type && !run.events.includes(Number(e.id))).map(e => Number(e.id));
        if (!pool.length) continue;
        const h = Math.abs(Math.imul((Number(user.PlayerInfo.UserInfo.userid) || 0) ^ (run.started % 1000003), 2654435761) + run.stage * 7919 + type * 104729);
        out.push(pool[h % pool.length]);
    }
    return out;
}
function ChallengeBattleEnd(socket: any, fid: number, won: boolean, passTime: number, roles: any) {
    const s = GetState(socket.userData);
    const run = s.challenge.run;
    if (!run || run.next !== fid) return;
    run.passTime += Math.max(0, passTime);
    if (won) {
        const pts = PointsOfBattle(fid);
        run.score += pts;
        s.challenge.total += pts;
    }
    Send(socket, CmdID.activity.sbattlescore, Def('sbattlescore').Marshal({ score: run.score, totalScore: s.challenge.total }));
    const last = fid === ChallengeFuncs[ChallengeFuncs.length - 1];
    if (won && !last) {
        run.stage += 1;
        run.next = ChallengeFuncs[run.stage];
        run.offered = Offer(socket.userData, run);
        const D = Def('sbattleevent');
        D.DefaultData.eventId = [];
        Send(socket, CmdID.activity.sbattleevent, D.Marshal({ curEvent: run.next, eventId: run.offered }));
        console.log(`[Summer Echo] испытания: бой ${fid} выигран (+${PointsOfBattle(fid)}), заход ${run.score}, всего ${s.challenge.total}; события ${JSON.stringify(run.offered)}`);
        return;
    }
    // заход окончен: победа в последнем бою или поражение — лучший результат в рейтинг
    const rec: Rec = {
        score: run.score, passTime: run.passTime, time: Date.now(),
        roleIdList: [...(roles?.roleIdList || [])], roleLvList: [...(roles?.roleLvList || [])], roleBreakList: [...(roles?.roleBreakList || [])],
        roleSkinList: [...(roles?.roleSkinList || [])], runeLevelList: [...(roles?.runeLevelList || [])],
    };
    const best = BestOf(s);
    if (rec.score > 0 && (!best || rec.score > best.score || (rec.score === best.score && rec.passTime < best.passTime))) s.challenge.best = rec;
    s.challenge.run = null;
    console.log(`[Summer Echo] испытания: заход окончен (${won ? 'все бои' : 'поражение'}) — ${rec.score} очков за ${(rec.passTime / 1000).toFixed(1)} с, всего ${s.challenge.total}`);
}
// Событие между боями
export function ChooseEvent(socket: any, eventId: number) {
    const s = GetState(socket.userData);
    const run = s.challenge.run;
    const ok = !!run && run.offered.includes(Number(eventId));
    if (ok) {
        const pts = Number(ChEvents.get(Number(eventId))?.pointNum) || 0;
        run!.events.push(Number(eventId));
        run!.offered = [];
        run!.score += pts;
        s.challenge.total += pts;
    }
    Send(socket, CmdID.activity.schoosebattleevent, Def('schoosebattleevent').Marshal({ eventId: ok ? Number(eventId) : 0 }));
    console.log(`[Summer Echo] испытания: событие ${eventId} ${ok ? 'выбрано' : 'отклонено'}`);
}
// Награды за общий счёт
export function SendRewards(socket: any) {
    const s = GetState(socket.userData);
    const D = Def('sopensummerreward');
    D.DefaultData.receiveAward = [];
    Send(socket, CmdID.activity.sopensummerreward, D.Marshal({ receiveAward: [...s.challenge.received], score: s.challenge.total }));
}
export async function ReceiveReward(socket: any, rewardId: number) {
    const s = GetState(socket.userData);
    const list = Rewards.filter(r => (rewardId <= 0 || Number(r.id) === rewardId) && s.challenge.total >= Number(r.neededPoint) && !s.challenge.received.includes(Number(r.id)));
    const items: [number, number][] = [];
    for (const r of list) { s.challenge.received.push(Number(r.id)); items.push([Number(r.itemID), Number(r.itemNum)]); }
    if (items.length) await AddItem(socket, items);
    SendRewards(socket);
    return list.length;
}
// Рейтинг: лучший заход каждого игрока (очки, потом время)
export function RankingEntries() {
    const pool = require('../../../index').default.AccountData as Record<string, any>;
    const F = require('../Friends/Friends');
    const out: { user: any; rec: Rec }[] = [];
    for (const acc of Object.keys(pool || {})) {
        const id = pool[acc]?.PlayerInfo?.UserInfo?.userid;
        if (id === undefined) continue;
        const user = F.FindUser(id) || pool[acc];
        const best = user?.PlayerInfo?.UserInfo?.summerEcho?.challenge?.best;
        if (best && best.score > 0) out.push({ user, rec: best });
    }
    out.sort((a, b) => b.rec.score - a.rec.score || a.rec.passTime - b.rec.passTime);
    return out;
}
export function BestLineup(user: any): number[] { return user?.PlayerInfo?.UserInfo?.summerEcho?.challenge?.best?.roleIdList || []; }

// ---------- запрос игры: событие на участке ----------
export async function OnEvent(socket: any, constructionID: number, eventID: number, lineupID: number): Promise<string | null> {
    const s = GetState(socket.userData);
    const f = Funcs.get(eventID);
    if (!f) { Reply(socket, 0, constructionID, eventID); return `нет события ${eventID}`; }
    if (!IsEventOpen(BANNER)) { Reply(socket, 0, constructionID, eventID); return 'событие сейчас не идёт (панель → События)'; }
    // бои: начинает сам бой (sbattlestart). Испытания игра шлёт с участком 21 — номер участка не проверяем
    if (f.type === T.BATTLE || f.type === T.FREE || f.type === T.CHALLENGE) {
        const b = BattleOf(eventID);
        const why = StartDenied(socket.userData, eventID);
        if (!b || why) { Reply(socket, 0, constructionID, eventID); return `бой ${eventID}: ${why || 'нет боя'}`; }
        const CBattleStart = require('../../def/battle/cbattlestart').default;
        CBattleStart.DefaultData.lineup = [];
        const raw = CBattleStart.Marshal({ battleType: BATTLE_TYPE, id: eventID, battleSceneId: b.sceneId, lineupID, lineup: [] });
        await require('../../../server/packet/battle/battle_cbattlestart').default(socket, raw);
        return null;
    }
    const l = LandOfFunc.get(eventID);
    if (!l || !Construction(s, l).event.includes(eventID)) { Reply(socket, 0, constructionID, eventID); return `событие ${eventID} ещё закрыто`; }
    const before = Constructions(s);
    switch (f.type) {
        case T.DRAMA:
            if (!s.done.includes(eventID)) s.done.push(eventID);
            break;
        case T.SHOP: {
            // 46001401 — магазин 52, 46001402 — 53 (levelID)
            Reply(socket, 1, constructionID, eventID);
            const CGet = require('../../def/shop/cgetshopinfo').default;
            await require('../../../server/packet/shop/shop_cgetshopinfo').default(socket, CGet.Marshal({ shopId: Number(f.levelID) }));
            return null;
        }
        default: break;
    }
    Reply(socket, 1, constructionID, eventID);
    SendChanges(socket, before);
    console.log(`[Summer Echo] событие ${eventID} (тип ${f.type})`);
    return null;
}

// ---------- для панели ----------
export function ResetPlayer(user: any) {
    delete user.PlayerInfo.UserInfo.summerEcho;
    const bought = user.PlayerInfo.UserInfo.shopBought;
    if (bought) for (const id of [SHOP_LOW, SHOP_HIGH]) delete bought[id];
    GetState(user);
}
