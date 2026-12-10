// Событие «Рождество 2022» (активность 18001, баннер 48).
//
// В игре это две карты с «дверями». На каждой двери — постройка (cinterentry) со списком событий
// (cinterfacefunction): сюжетные сцены, бои, выбор ветки, ужин, переход на вторую карту и т.д.
// Событие становится доступным, когда выполнено его условие (condition — номер другого события, 0 — сразу).
// Пройденные одноразовые события (сюжет, сюжетные бои, башня, финал) с карты исчезают, и на той же двери
// появляется следующее. Обычные бои (4 сложности), выбор ветки, ужин, кнопки магазина/сумки/почты остаются.
//
// Хранится в PlayerInfo.UserInfo.christmas:
//   { entered, stage (1|2 — какая карта открыта), done: [события], cleared: [пройденные бои],
//     scores: {35038|35039|35040: очки}, received: {тип очков: [номера наград]}, buffs: {рамка: 1},
//     dinner: номер последнего съеденного угощения }
import { CmdID } from '../../CmdID';
import AddItem from '../Item/AddItem';
import { AddSpirit } from '../Spirit/Spirit';
import FunctionTable from '../../excel/dungeonselect/cinterfacefunction.json';
import EntryTable from '../../excel/dungeonselect/cinterentry.json';
// бои, награды за очки и куклы с бонусом — из таблиц клиента (tools/export_christmas.py):
// в data/excel у боёв устаревшая добыча и нет одной награды за очки
import ClientData from './client_christmas.json';
import { ChristmasSettings, IsEventOpen, CHRISTMAS_BANNER } from './Events';
import FinalTable from '../../excel/dungeonselect/cchrisfinal.json';
import FoodTable from '../../excel/dungeonselect/cchrisfoodstallsconfig.json';
import CorrespondingTable from '../../excel/dungeonselect/cchriscorresponding.json';
import PuppetLimitTable from '../../excel/dungeonselect/cchrispuppetlimit.json';
import FrameTable from '../../excel/dungeonselect/cchrisframeconfig.json';
import SGetChristmasActivityInfo from '../../def/activity/sgetchristmasactivityinfo';
import SUpdateChristmasEvent from '../../def/activity/supdatechristmasevent';
import SChristmasActivityEvent from '../../def/activity/schristmasactivityevent';
import SRefreshScore from '../../def/activity/srefreshscore';
import SGetBuffInfo from '../../def/activity/sgetbuffinfo';
import SOpenChristmasDinner from '../../def/activity/sopenchristmasdinner';

export const ACTIVITY_ID = 18001;
export const BATTLE_TYPE = 11; // CBattleStart.CHRISTMAS
export const SCORE_ITEMS = [35038, 35039, 35040]; // пение, ритм, выразительность
const SPIRIT = 35003;

// типы событий (CChristmasActivityEvent)
export const T = {
    MAINLINE_BATTLE: 1, MAINLINE_PLOT: 2, BRANCH_PLOT: 3, COMMON_BATTLE: 4, CHRISTMAS_DINNER: 5,
    TOP_LEVEL: 6, PACKAGE: 7, SHOP: 8, DAILY_MAIL: 9, COMMON_TOWER: 10, COMMON_BOSS: 11,
    RANKING_BOSS: 12, END_PLOT: 13, PLOT_REVIEW: 14,
};
const ONE_SHOT = new Set([T.MAINLINE_BATTLE, T.MAINLINE_PLOT, T.COMMON_TOWER, T.END_PLOT]);
const BATTLES = new Set([T.MAINLINE_BATTLE, T.COMMON_BATTLE, T.COMMON_TOWER, T.COMMON_BOSS, T.RANKING_BOSS]);

// 1-я карта открывает переход на 2-ю после этого события (условие двери «верхний этаж»)
const SECOND_MAP_KEY = 18001207;

const rows = (t: any): any[] => Object.values(t.Data);
export const Funcs = new Map<number, any>(rows(FunctionTable).map(r => [r.id, r]));
const Battles = new Map<number, any>((ClientData as any).battles.map((r: any) => [r.id, r]));
const Finals = new Map<number, any>(rows(FinalTable).map(r => [r.id, r]));
const Frames = rows(FrameTable);
const DefaultCollects: any[] = (ClientData as any).collects;
const Boost: { roleid: number; boostcoin: number[]; percent: number }[] = (ClientData as any).boost;

// ---------- настройки из панели (settings/events.json → christmas) ----------
//   scorePerDifficulty — очки за бой: в таблице у боя «1 очко», сколько давал настоящий сервер, неизвестно.
//     Даём это число × сложность боя (1–4; у сюжетных боёв и башни — 1), плюс бонус кукол события в отряде.
//   dinner — работает ли ужин;
//   collects — {номер награды: [[id, n]]} награды за очки вместо таблицы игры;
//   battles — {событие: {first, drops, random}} награды боя вместо таблицы (drops — точно, без умножения);
//   plots — {событие: [[id, n]]} награды сюжетных сцен, выбора ветки и финала вместо таблицы.
export const DEFAULT_SCORE_PER_DIFFICULTY = 10;
const Settings = () => ChristmasSettings();
export function ScorePerDifficulty() {
    const n = Number(Settings().scorePerDifficulty);
    return Number.isFinite(n) && n >= 0 ? n : DEFAULT_SCORE_PER_DIFFICULTY;
}
export function DinnerEnabled() { return Settings().dinner !== false; }
// Пороги очков — как в таблице игры (окно наград в игре показывает их из своей таблицы), меняются только награды
function Collects(): any[] {
    const o = Settings().collects;
    if (!o || typeof o !== 'object') return DefaultCollects;
    return DefaultCollects.map(c => Array.isArray(o[c.id])
        ? { ...c, collectbonus: o[c.id].map((x: any) => x[0]), collectbonusnum: o[c.id].map((x: any) => x[1]) } : c);
}
export function DefaultCollectList() {
    return DefaultCollects.map(c => ({ id: c.id, type: c.collecttype, need: c.collectrequirenum, items: Pairs(c.collectbonus, c.collectbonusnum) }));
}
const Foods = rows(FoodTable).sort((a, b) => a.id - b.id);

interface Entry { id: number; map: number; door: number; funcs: number[]; name: number }
const Entries: Entry[] = rows(EntryTable).map(r => ({
    id: r.id, map: r.type, door: r.posId, name: Number(r.name) || 0,
    funcs: String(r.functionList).split(';').map(Number).filter(n => Funcs.has(n)),
})).filter(e => e.funcs.length).sort((a, b) => a.id - b.id);

export interface ChristmasState {
    entered: boolean; stage: number; done: number[]; cleared: number[];
    scores: Record<string, number>; received: Record<string, number[]>; buffs: Record<string, number>; dinner: number;
    lastLineup?: number; // отряд последнего боя — его берёт автоисследование
    trainDay?: number;   // день (с 04:00), когда пройдена «Daily Training» — одна в день (подсказка 701689)
    stamina?: { day: number; used: Record<string, number> }; // выносливость кукол в «Training» (CTN), день с 04:00
}

export function GetState(user: any): ChristmasState {
    const info = user.PlayerInfo.UserInfo;
    if (!info.christmas || typeof info.christmas !== 'object') info.christmas = {};
    const s = info.christmas;
    if (typeof s.entered !== 'boolean') s.entered = false;
    if (s.stage !== 1 && s.stage !== 2) s.stage = 1;
    for (const k of ['done', 'cleared']) if (!Array.isArray(s[k])) s[k] = [];
    for (const k of ['scores', 'received', 'buffs']) if (!s[k] || typeof s[k] !== 'object') s[k] = {};
    if (!Number.isInteger(s.dinner)) s.dinner = 0;
    return s;
}

// «Daily Training»: «You can clear 1 Training Story per day» (701689) — день с 04:00
const TzMs = (t: number) => -new Date(t).getTimezoneOffset() * 60000;
const TrainDayKey = (t = Date.now()) => Math.floor((t + TzMs(t) - 4 * 3600000) / 86400000);
const TrainedToday = (s: ChristmasState) => s.trainDay === TrainDayKey();
// финальные истории CF-1/2/3: нужно 3000 очков своего вида (cchriscorresponding: постройка -> очки)
const Corresponding = new Map<number, any>(rows(CorrespondingTable).map(r => [Number(r.id), r]));
function ScoreEnough(s: ChristmasState, entryId: number) {
    const c = Corresponding.get(entryId);
    return !c || (Number(s.scores[c.itemId]) || 0) >= Number(c.itemNum);
}

// ---------- выносливость кукол (этапы CTN, справка 1901377) ----------
// «Each Doll has 5 stamina. 1 stamina point is consumed for every stage cleared. Dolls with 0 stamina cannot be deployed.
//  Doll stamina is refreshed at 04:00 daily.» Числа — cchrispuppetlimit (puppetAllphy 5, puppetphy 1).
// Игра ждёт supdaterolesstatus { кукла -> сколько осталось } для всех кукол: без него окна отряда CTN ломаются.
const Puppet: any = (Object.values((PuppetLimitTable as any).Data) as any[])[0] || {};
const STAMINA_MAX = Number(Puppet.puppetAllphy) || 5, STAMINA_COST = Number(Puppet.puppetphy) || 1;
function Stamina(s: ChristmasState) {
    const today = TrainDayKey();
    if (!s.stamina || s.stamina.day !== today || typeof s.stamina.used !== 'object') s.stamina = { day: today, used: {} };
    return s.stamina;
}
const StaminaLeft = (s: ChristmasState, roleId: number) => Math.max(0, STAMINA_MAX - (Number(Stamina(s).used[roleId]) || 0));
const LineupRoles = (user: any, lineupID: number): number[] =>
    ((user.PlayerInfo.Lineups.find((l: any) => l.id === Number(lineupID))?.roles || []) as any[]).map(([, r]) => Number(r)).filter(r => r > 0);
export function SendRolesStatus(socket: any) {
    const s = GetState(socket.userData);
    const SUpdate = require('../../def/activity/supdaterolesstatus').default;
    SUpdate.DefaultData.roleStatus = [];
    const roles = (socket.userData.PlayerInfo.Roles || []).map((r: any) => Number(r.id)).filter((id: number) => id > 0);
    Send(socket, CmdID.activity.supdaterolesstatus, SUpdate.Marshal({ roleStatus: roles.map((id: number) => [id, StaminaLeft(s, id)]) }));
}

function Unlocked(s: ChristmasState, fid: number) {
    const c = Number(Funcs.get(fid)?.condition) || 0;
    return c === 0 || s.done.includes(c);
}
export function CanEnterSecond(s: ChristmasState) { return s.done.includes(SECOND_MAP_KEY) ? 1 : 0; }

// Состояние одной постройки для игры
function Construction(s: ChristmasState, e: Entry) {
    const type = Funcs.get(e.funcs[0]).type;
    let event = e.funcs.filter(f => Unlocked(s, f) && !(ONE_SHOT.has(type) && s.done.includes(f)));
    // переход на 2-ю карту — только когда он открыт
    if (type === T.TOP_LEVEL && e.map === 1 && !CanEnterSecond(s)) event = [];
    // тренировка уже пройдена сегодня — дверь пустая до 04:00
    if (type === T.BRANCH_PLOT && TrainedToday(s)) event = [];
    return {
        ID: e.id, doorID: e.door, event,
        locked: e.funcs.filter(f => !Unlocked(s, f)),
        autoExplore: e.funcs.filter(f => s.cleared.includes(f)),
    };
}
// Постройки текущей карты + кнопки (магазин, сумка, почта, воспоминания)
export function Constructions(s: ChristmasState) {
    return Entries.filter(e => e.map === s.stage || e.map === 3).map(e => Construction(s, e));
}
function EntryOf(fid: number) { return Entries.find(e => e.funcs.includes(fid)); }

// ---------- отправка ----------
function Send(socket: any, cmd: number, data: Buffer) { if (!socket.offline) socket.send(cmd, data); }

export function SendInfo(socket: any) {
    const s = GetState(socket.userData);
    const firstEnter = s.entered ? 0 : 1;
    s.entered = true;
    SGetChristmasActivityInfo.DefaultData.constructions = [];
    Send(socket, CmdID.activity.sgetchristmasactivityinfo, SGetChristmasActivityInfo.Marshal({
        firstEnter, constructions: Constructions(s) as any, stage: s.stage, canEnterSecond: CanEnterSecond(s),
    }));
    SendScore(socket);
    SendBuffs(socket);
    SendRolesStatus(socket);
}

export function ScoreBean(user: any) {
    const s = GetState(user);
    return SCORE_ITEMS.map(t => [t, { score: Number(s.scores[t]) || 0, receiveAward: [...(s.received[t] || [])] }] as [number, any]);
}
export function SendScore(socket: any) {
    SRefreshScore.DefaultData.scoreRewards = [];
    Send(socket, CmdID.activity.srefreshscore, SRefreshScore.Marshal({ scoreRewards: ScoreBean(socket.userData) }));
}
function SendBuffs(socket: any) {
    const s = GetState(socket.userData);
    SGetBuffInfo.DefaultData.buffIds = [];
    Send(socket, CmdID.activity.sgetbuffinfo, SGetBuffInfo.Marshal({ buffIds: Frames.map(f => [f.id, s.buffs[f.id] ? 1 : 0]) } as any));
}

// Сообщить игре, какие постройки изменились
function SendChanges(socket: any, before: any[]) {
    const s = GetState(socket.userData);
    const updates: any[] = [];
    for (const now of Constructions(s)) {
        const old = before.find(b => b.ID === now.ID);
        const sameEvents = old && old.event.length === now.event.length && old.event.every((x: number, i: number) => x === now.event[i]);
        const newAuto = now.autoExplore.filter(x => !old?.autoExplore.includes(x));
        if (sameEvents && !newAuto.length) continue;
        updates.push({ construction: now.ID, events: now.event, autoExplore: newAuto });
    }
    if (!updates.length) return;
    SUpdateChristmasEvent.DefaultData.updates = [];
    Send(socket, CmdID.activity.supdatechristmasevent, SUpdateChristmasEvent.Marshal({ updates }));
}

function Reply(socket: any, result: number, constructionID: number, eventID: number) {
    Send(socket, CmdID.activity.schristmasactivityevent, SChristmasActivityEvent.Marshal({ result, constructionID, eventID }));
}

// ---------- награды ----------
function Pairs(ids: number[] = [], nums: number[] = []) {
    const out: [number, number][] = [];
    ids.forEach((id, i) => { const n = Number(nums[i]) || 0; if (id && n > 0) out.push([id, n]); });
    return out;
}
function AddScores(s: ChristmasState, items: [number, number][]) {
    let changed = false;
    for (const [id, n] of items) if (SCORE_ITEMS.includes(id)) { s.scores[id] = (Number(s.scores[id]) || 0) + n; changed = true; }
    return changed;
}
// Выдать предметы (энергию — отдельно, она не в сумке). Возвращает сведения для окна наград.
async function Give(socket: any, items: [number, number][], silent = false) {
    const s = GetState(socket.userData);
    const spirit = items.filter(([id]) => id === SPIRIT).reduce((a, [, n]) => a + n, 0);
    const bag = items.filter(([id]) => id !== SPIRIT);
    const infos: any[] = [];
    if (bag.length) infos.push(...(await AddItem(socket, bag, silent)).AddItemInfos);
    if (spirit > 0) {
        AddSpirit(socket.userData, spirit);
        if (!socket.offline) await require('../../../server/import/item/sresspirit').default(socket);
    }
    if (AddScores(s, items)) SendScore(socket);
    return infos;
}

// Награда за победу в бою события (первая победа + обычная добыча)
type Items = [number, number][];
export interface BattleRewardSet { first: Items; drops: Items; random: Items }
// Награды боя по таблице игры (очки события в добыче уже умножены на сложность × scorePerDifficulty)
export function DefaultBattleRewards(fid: number): BattleRewardSet | null {
    const b = Battles.get(Number(Funcs.get(fid)?.battleID));
    if (!b) return null;
    const level = Math.max(1, Number(Funcs.get(fid)?.difficulty) || 0);
    return {
        first: Pairs(b.firstItems, b.firstItemNums),
        drops: Pairs(b.sureDropItems, b.sureDropItemsNums).map(([id, n]) => [id, SCORE_ITEMS.includes(id) ? n * ScorePerDifficulty() * level : n] as [number, number]),
        random: Pairs(b.mayDropItems, b.mayDropItemsNums),
    };
}
// С учётом изменений из панели
export function BattleRewardSetOf(fid: number): BattleRewardSet | null {
    const o = Settings().battles?.[fid];
    const d = DefaultBattleRewards(fid);
    if (!d) return null;
    return o ? { first: o.first ?? d.first, drops: o.drops ?? d.drops, random: o.random ?? d.random } : d;
}
// Награды сюжетной сцены, выбора ветки или финала
export function DefaultPlotRewards(fid: number): Items {
    const fin = Finals.get(fid), f = Funcs.get(fid);
    return fin ? Pairs(fin.collectbonus, fin.collectbonusnum) : f ? Pairs(f.itemID, f.itemNum) : [];
}
function PlotRewards(fid: number): Items { return Settings().plots?.[fid] ?? DefaultPlotRewards(fid); }

// ---------- игрушки на ёлке (рамки cchrisframeconfig, сумка события) ----------
// Даёт «Daily Training» по одной за прохождение, в ветке — по уровням 1 → 2 → 3 (sort).
// Эффекты (описания предметов 31227–31235, «только в Dazzling Stage»); игра в бою их не применяет — это делает сервер:
//   тип 1 «Attack Level 1/2/3» — базовая атака всех кукол +10/20/30 % (действует высший полученный уровень);
//   тип 2 «Health Level 1/2/3» — здоровье +10/20/30 % (так же);
//   тип 3 «Collection» — выпадение жетонов события (очки 35038–35040) +5 % за каждую; Attack 3 и Health 3 — ещё по +5 %.
const FramesByType = (type: number) => Frames.filter(f => Number(f.type) === type).sort((a, b) => Number(a.sort) - Number(b.sort)).map(f => Number(f.id));
const Level = (s: ChristmasState, type: number) => FramesByType(type).reduce((lv, id, i) => s.buffs[id] ? Math.max(lv, i + 1) : lv, 0);
export function OrnamentBonus(user: any) {
    const s = GetState(user);
    const atk = Level(s, 1) * 10, hp = Level(s, 2) * 10;
    const tokens = 5 * (FramesByType(3).filter(id => s.buffs[id]).length + (Level(s, 1) >= 3 ? 1 : 0) + (Level(s, 2) >= 3 ? 1 : 0));
    return { atk, hp, tokens };
}
// начало боя события: усилить кукол слева (атака 30/40, здоровье 10/20)
export function ApplyOrnaments(user: any, left: [number, any][]) {
    const { atk, hp } = OrnamentBonus(user);
    if (!atk && !hp) return left;
    for (const [, f] of left) {
        if (!Array.isArray(f?.attrs)) continue;
        f.attrs = f.attrs.map(([k, v]: any) => {
            const n = Number(k), pct = (n === 30 || n === 40) ? atk : (n === 10 || n === 20) ? hp : 0;
            return [k, pct ? Math.round(Number(v) * (100 + pct) / 100) : v];
        });
    }
    return left;
}

// Награда за победу в бою события: первая победа + обычная добыча + случайная (50%)
export function BattleRewards(user: any, fid: number): [number, number][] {
    const s = GetState(user);
    const set = BattleRewardSetOf(fid);
    if (!set) return [];
    const out: [number, number][] = [];
    if (!s.cleared.includes(fid)) out.push(...set.first);
    // куклы события в отряде дают больше очков (+20% / +10%, как пишет игра)
    const lineupId = user.BattleInfo?.DungeonInfo?.lineupId;
    const lineup = (user.PlayerInfo?.Lineups || []).find((l: any) => l.id == lineupId);
    const inTeam = new Set<number>((lineup?.roles || []).map(([, r]: any) => Number(r)).filter(Boolean));
    for (const [id, n] of set.drops) {
        if (!SCORE_ITEMS.includes(id)) { out.push([id, n]); continue; }
        const bonus = Boost.filter(x => inTeam.has(x.roleid) && x.boostcoin.includes(id)).reduce((a, x) => a + (Number(x.percent) || 0), 0)
            + OrnamentBonus(user).tokens; // игрушки «Collection» и 3-и уровни
        out.push([id, Math.round(n * (100 + bonus) / 100)]);
    }
    for (const [id, n] of set.random) if (Math.random() < 0.5) out.push([id, n]);
    return out.filter(([, n]) => n > 0);
}

// Победа в бою события: отметить пройденным. Награды выдаёт конец боя (они в окне итогов).
export function BattleWon(socket: any, fid: number, rewards: [number, number][]) {
    const s = GetState(socket.userData);
    const f = Funcs.get(fid);
    if (!f || !BATTLES.has(f.type)) return;
    const before = Constructions(s);
    if (!s.cleared.includes(fid)) s.cleared.push(fid);
    if (!s.done.includes(fid)) s.done.push(fid);
    if (AddScores(s, rewards)) SendScore(socket);
    // этап CTN: каждая кукла отряда теряет 1 выносливость
    if (f.type === T.COMMON_TOWER) {
        const used = Stamina(s).used;
        for (const id of LineupRoles(socket.userData, socket.christmasBattle?.lineupID || socket.userData.BattleInfo?.DungeonInfo?.lineupId))
            used[id] = (Number(used[id]) || 0) + STAMINA_COST;
        SendRolesStatus(socket);
    }
    SendChanges(socket, before);
    console.log(`[Рождество] бой ${fid} пройден`);
}

// Автоисследование (кнопка Auto у пройденного боя; Battle/AutoExplore.ts): zoneId = id события-боя
export function CanAutoExplore(user: any, fid: number) {
    const f = Funcs.get(Number(fid));
    return !!f && BATTLES.has(f.type) && GetState(user).cleared.includes(Number(fid)) && IsEventOpen(CHRISTMAS_BANNER);
}
export function RememberLineup(user: any, lineupId: number) {
    if (lineupId && lineupId !== 5001) GetState(user).lastLineup = lineupId; // 5001 — отряд автоисследования
}

// Данные боя для начала боя: id события -> бой и сцена
export function BattleOf(fid: number) {
    const b = Battles.get(Number(Funcs.get(fid)?.battleID));
    return b ? { battleId: Number(b.battleid), sceneId: Number(b.battlesceneid) } : null;
}

// ---------- ужин ----------
// Угощение меняется каждые 12 часов (по кругу из таблицы), съесть можно одно за полдня
function DinnerNow(now = Date.now()) {
    const d = new Date(now);
    const half = d.getHours() < 12 ? 0 : 1;
    const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), half ? 12 : 0).getTime();
    const period = Math.floor(start / 43200000);
    const food = Foods[((period % Foods.length) + Foods.length) % Foods.length];
    return { food, period, leftMs: start + 43200000 - now };
}
export function SendDinner(socket: any) {
    const s = GetState(socket.userData);
    const { food, period, leftMs } = DinnerNow();
    Send(socket, CmdID.activity.sopenchristmasdinner, SOpenChristmasDinner.Marshal({
        isOpen: DinnerEnabled() ? 1 : 0, leftTime: BigInt(Math.max(1000, leftMs)), waiter: 0, snack: food?.id || 0, used: s.dinner === period ? 1 : 0,
    }));
}
async function EatDinner(socket: any) {
    const s = GetState(socket.userData);
    const { food, period } = DinnerNow();
    if (!DinnerEnabled()) return 'ужин выключен в панели';
    if (!food || s.dinner === period) return 'угощение уже съедено';
    const max = Number(socket.userData.PlayerInfo?.UserInfo?.strengthLimit) || 240;
    const ap = food.apNums === -1 ? max : food.apNums === -2 ? Math.ceil(max / 2) : Number(food.apNums) || 0;
    s.dinner = period;
    if (ap > 0) await Give(socket, [[SPIRIT, ap]]);
    SendDinner(socket);
    return null;
}

// ---------- награды за очки ----------
export async function ReceiveScoreReward(socket: any, type: number, rewardId: number) {
    const s = GetState(socket.userData);
    const got = s.received[type] || (s.received[type] = []);
    const score = Number(s.scores[type]) || 0;
    const list = Collects().filter(c => c.collecttype === type && (rewardId === 0 || c.id === rewardId)
        && score >= c.collectrequirenum && !got.includes(c.id));
    const items: [number, number][] = [];
    for (const c of list) { got.push(c.id); items.push(...Pairs(c.collectbonus, c.collectbonusnum)); }
    if (items.length) await Give(socket, items);
    SendScore(socket);
    return list.length;
}

// ---------- запрос игры: событие на двери ----------
// lineupID != 0 — начать бой этим отрядом (отвечает сам бой)
export async function OnEvent(socket: any, constructionID: number, eventID: number, lineupID: number): Promise<string | null> {
    const s = GetState(socket.userData);
    const f = Funcs.get(eventID);
    if (!f) { Reply(socket, 0, constructionID, eventID); return `нет события ${eventID}`; }
    if (!IsEventOpen(CHRISTMAS_BANNER)) { Reply(socket, 0, constructionID, eventID); return 'событие сейчас не идёт (панель → События)'; }
    const before = Constructions(s);
    const entry = EntryOf(eventID);
    const available = entry ? (before.find(c => c.ID === entry.id)?.event.includes(eventID) ?? (entry.map === 3)) : false;
    // ужин и почта присылаются без номера постройки
    if (!available && ![T.CHRISTMAS_DINNER, T.DAILY_MAIL, T.PACKAGE, T.SHOP, T.PLOT_REVIEW].includes(f.type)) {
        Reply(socket, 0, constructionID, eventID);
        return `событие ${eventID} ещё закрыто`;
    }

    if (BATTLES.has(f.type)) {
        const b = BattleOf(eventID);
        if (!b) { Reply(socket, 0, constructionID, eventID); return `нет боя для ${eventID}`; }
        // этап CTN: куклы с 0 выносливости не выходят (игра проверяет сама, сообщение 100415)
        if (f.type === T.COMMON_TOWER && LineupRoles(socket.userData, lineupID).some(id => StaminaLeft(s, id) < STAMINA_COST)) {
            Reply(socket, 0, constructionID, eventID); SendRolesStatus(socket); return `в отряде ${lineupID} есть уставшие куклы`;
        }
        socket.christmasBattle = { constructionID, eventID, lineupID };
        const CBattleStart = require('../../def/battle/cbattlestart').default;
        CBattleStart.DefaultData.lineup = [];
        const raw = CBattleStart.Marshal({ battleType: BATTLE_TYPE, id: eventID, battleSceneId: b.sceneId, lineupID, lineup: [] });
        await require('../../../server/packet/battle/battle_cbattlestart').default(socket, raw);
        return null;
    }

    let err: string | null = null;
    switch (f.type) {
        case T.MAINLINE_PLOT:
        case T.END_PLOT: {
            if (f.type === T.END_PLOT && entry && !ScoreEnough(s, entry.id)) { err = `финал ${eventID}: мало очков`; break; }
            if (!s.done.includes(eventID)) {
                s.done.push(eventID);
                const items = PlotRewards(eventID);
                if (items.length) await Give(socket, items);
            }
            break;
        }
        case T.BRANCH_PLOT: {
            // выбор ветки: награда + одна из ещё не полученных рамок этой ветки; одна тренировка в день
            if (TrainedToday(s)) { err = 'тренировка сегодня уже пройдена'; break; }
            s.trainDay = TrainDayKey();
            if (!s.done.includes(eventID)) s.done.push(eventID);
            const items = PlotRewards(eventID);
            if (items.length) await Give(socket, items);
            // следующая по уровню игрушка ветки (sort в cchrisframeconfig)
            const order = new Map(Frames.map(fr => [Number(fr.id), Number(fr.sort)]));
            const next = String(f.buffID).split(';').map(Number).filter(b => b && !s.buffs[b]).sort((a, b) => (order.get(a) || 0) - (order.get(b) || 0))[0];
            if (next) { s.buffs[next] = 1; SendBuffs(socket); }
            break;
        }
        case T.TOP_LEVEL:
            // переход между картами
            if (s.stage === 1 && !CanEnterSecond(s)) { err = 'вторая карта ещё закрыта'; break; }
            s.stage = s.stage === 1 ? 2 : 1;
            Reply(socket, 1, constructionID, eventID);
            SendInfo(socket);
            return null;
        case T.CHRISTMAS_DINNER:
            err = await EatDinner(socket);
            break;
        default:
            break; // сумка, магазин, почта, воспоминания — открываются у игры сами
    }
    Reply(socket, err ? 0 : 1, constructionID, eventID);
    SendChanges(socket, before);
    if (!err) console.log(`[Рождество] событие ${eventID} (тип ${f.type})`);
    return err;
}

// ---------- для панели ----------
// Этапы события по порядку карт: бои и сцены с наградами по таблице игры
export function EditorSteps() {
    const out: any[] = [];
    for (const e of [...Entries].sort((a, b) => (a.map % 3) - (b.map % 3) || a.id - b.id)) {
        for (const fid of e.funcs) {
            const f = Funcs.get(fid);
            const battle = BATTLES.has(f.type);
            if (!battle && ![T.MAINLINE_PLOT, T.BRANCH_PLOT, T.END_PLOT].includes(f.type)) continue;
            out.push({ fid, type: f.type, map: e.map, order: Depth(fid), entryName: e.name, tagName: Number(f.tagName) || 0, difficulty: Number(f.difficulty) || 0,
                kind: battle ? 'battle' : 'plot', defaults: battle ? DefaultBattleRewards(fid) : DefaultPlotRewards(fid) });
        }
    }
    return out.sort((a, b) => a.order - b.order || a.fid - b.fid);
}
// Насколько далеко этап от начала события (по цепочке условий) — для порядка в панели
function Depth(fid: number, seen = new Set<number>()): number {
    const c = Number(Funcs.get(fid)?.condition) || 0;
    if (!c || seen.has(fid)) return 0;
    seen.add(fid);
    return Depth(c, seen) + 1;
}
// Сбросить прогресс игрока в событии (купленное в магазинах события тоже)
export function ResetPlayer(user: any) {
    delete user.PlayerInfo.UserInfo.christmas;
    const bought = user.PlayerInfo.UserInfo.shopBought;
    if (bought) for (const id of [28, 29, 30]) delete bought[id];
    GetState(user);
}
// Сколько у игрока очков и что пройдено (для панели)
export function PlayerSummary(user: any) {
    const s = GetState(user);
    return { stage: s.stage, done: s.done.length, scores: Object.fromEntries(SCORE_ITEMS.map(t => [t, Number(s.scores[t]) || 0])), entered: s.entered };
}
export function SetScore(user: any, type: number, value: number) {
    if (!SCORE_ITEMS.includes(type)) return;
    GetState(user).scores[type] = Math.max(0, Math.floor(value));
}
