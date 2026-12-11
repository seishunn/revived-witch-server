// Intangible Barrier («Неосязаемый барьер», в клиенте towerv2 / «лестница» cstair*): недельный режим-рогалик.
// Открывается после 3-5 (функция Tower). Вход — Dimensional Trials → Intangible Barrier.
//
// Что ждёт клиент (разобрано по lua-коду клиента 0.2.2: bm_towerv2 / dm_towerv2 / towerv2controller и окна towerv2):
//   карточка режима: srougetoweropenornot / srequestrougetoweropen {openornot, leftTime мс до закрытия};
//   нажатие на карточку — cpreviewtowerfloorstatue → supdatetowerlineupstatue {здоровье кукол} (клиент открывает отряд);
//   «Начать» в окне отряда — cgettowerfloorinfo → sgettowerfloorinfo (клиент грузит сцену 30014):
//     points — 9 точек текущего участка (cstairlevelcfg x01..x09, последняя typeID 4 — босс участка),
//     у точки события pointEventsType/ID (тип из EventList уровня: 1 бой, 2 элитный бой, 3 сундук, 5 золотой сундук,
//     6 история cstairstorycfg, 7 босс, 8 алтарь), pointBuff — 3 благословения на выбор после боя,
//     enterType: 0 новый старт, 1 продолжение, 2 после поражения, 3 новая неделя (выбор точки старта), 4 выбор благословений;
//   «Старт» — cwarp2newpoint 0 (энергия за первую точку), «Вперёд» после участка / «Отступить» после поражения —
//     cwarp2newpoint 1 → новый sgettowerfloorinfo (enterType 1);
//   выбор события — cchoosepointevent {точка, номер события, вариант истории} → schoosepointevent
//     {EventID: -1 поражение, иначе id события/исхода истории (cstairstoryoptioncfg), items, updateBuff, rolesState};
//     бой клиент не начинает сам: сервер отвечает sbattlestart (battleType 1, id — точка), после боя —
//     schoosepointevent; конец участка — spassfloorendpoint (награда в окне участка);
//   благословение — crougetowerchoicebuff → srougetowerchoicebuff; новая неделя — crougetowerresettype
//     (1 — с начала, с выбором благословений за прошлую неделю srougetowerinitialbuffchoose, 2 — с участка,
//     до которого дошли); награды недели — cpreviewpassedpointsreward / creceivetoweraward (cstairweekaward);
//   автоисследование — cchangerougetowerautoexplore (открывается с точки 209, cstairvarcfg 9).
//   Бой: здоровье кукол в % (cbattleend.statuses leftHp — % для battleType 1), благословения — sbattlestart.battleBuffs.
//
// Чего нет в клиенте и выбрано здесь (серверные таблицы режима не сохранились):
//   - режим открыт всегда, неделя — с понедельника 04:00 (в оригинале открывался на неделю раз в месяц, cstairopenconfig);
//   - бои обычных и элитных точек — из наборов боёв башни 61xx–62xx (по миру и участку: мир 1 — Chrono Tower,
//     2 — лес, 3 — снег); босс участка — бой из EventList точки 4 (6117, 6286, 6120…);
//   - сундуки и награда участка — Intangible Core (35026, валюта магазина) и мана; настройки — events.json tower.*;
//   - исходы историй: у каждого варианта два исхода по 50%, действие — по тексту исхода (−50% / +10% здоровья,
//     воскрешение, благословение, находка); алтарь — +50% здоровья (текст 700498);
//   - благословения на выбор: элитная точка — в основном синие, босс — фиолетовые; не больше MaxBuffCard;
//   - после поражения «Отступить» — участок заново, отряд здоров (энергия за первую точку участка).
import { CmdID } from '../../CmdID';
import { GetEvents } from './Events';

const D = require('./client_tower.json');
const Levels: any[] = D.cstairlevelcfg;
const LevelById = new Map<number, any>(Levels.map((l: any) => [l.id, l]));
const LevelIds: number[] = Levels.map((l: any) => l.id);
const Blessings = new Map<number, any>(D.cstairblessingdeploy.map((b: any) => [b.id, b]));
const WeekAwards: any[] = D.cstairweekaward;
const WeekBlessings: any[] = D.cstairweekblessingaward;
const Var = (id: number) => (D.cstairvarcfg.find((v: any) => v.id === id) || {}).value;
const StoryIds: number[] = D.cstairstorycfg.map((s: any) => s.id);

export const SCENE_ID = 30014;
const TOWER_LINEUP = 1001;           // отряд режима (окно поражения клиента берёт 1001)
const GROUP_SIZE = 9;
const GROUPS = Math.ceil(LevelIds.length / GROUP_SIZE);
const ENTER = { FRESH: 0, CONTINUE: 1, RETREAT: 2, RESET: 3, BUFFCHOOSE: 4 };
const EV = { NORMAL: 1, ELITE: 2, CHEST: 3, GOLD_CHEST: 5, STORY: 6, BOSS: 7, SHRINE: 8, BUFF: 9 };
const PASSED = 2;

// ---------- время: неделя с понедельника 04:00 ----------
const DAY = 86400000, RESET_HOUR = 4;
const TzMs = (t: number) => -new Date(t).getTimezoneOffset() * 60000;
const DayKey = (t: number) => Math.floor((t + TzMs(t) - RESET_HOUR * 3600000) / DAY);
const DayStart = (key: number) => { const t = key * DAY + RESET_HOUR * 3600000; return t - TzMs(t); };
// день 0 (1970-01-01) — четверг: +3 → неделя начинается в понедельник
export const WeekKey = (t = Date.now()) => Math.floor((DayKey(t) + 3) / 7);
const WeekStart = (w: number) => DayStart(w * 7 - 3);
export const MsToReset = (t = Date.now()) => Math.max(0, WeekStart(WeekKey(t) + 1) - t);

// ---------- настройки (settings/events.json → tower) ----------
export function Settings(): any { return (GetEvents() as any).tower || {}; }
const Reward = (key: string, def: [number, number][]): [number, number][] => {
    const v = Settings()[key];
    return Array.isArray(v) ? v.map((x: any) => [Number(x[0]), Number(x[1])] as [number, number]).filter(([i, n]) => i > 0 && n > 0) : def;
};
const CORE = 35026, MANA = 35002;
const ChestReward = (world: number) => Reward('chest', [[CORE, 10], [MANA, 5000]]).map(([i, n]) => [i, i === MANA ? n * world : n] as [number, number]);
const GoldChestReward = (world: number) => Reward('goldChest', [[CORE, 25], [MANA, 10000]]).map(([i, n]) => [i, i === MANA ? n * world : n] as [number, number]);
const GroupReward = (world: number) => Reward('groupEnd', [[CORE, 30], [MANA, 20000]]).map(([i, n]) => [i, i === MANA ? n * world : n] as [number, number]);
const StoryFind = (world: number) => Reward('storyFind', [[CORE, 15], [MANA, 8000]]).map(([i, n]) => [i, i === MANA ? n * world : n] as [number, number]);

// ---------- бои ----------
// Наборы боёв башни (cbattleinfo 61xx–62xx): по миру (1–3) — 4 набора по возрастанию уровня; участок мира берёт свой набор
const NORMAL: Record<number, number[][]> = {
    1: [[6101, 6102, 6103, 6104, 6105], [6124, 6125, 6126, 6127, 6128], [6147, 6148, 6149, 6150, 6151], [6193, 6194, 6195, 6196, 6197]],
    2: [[6106, 6107, 6108, 6109, 6110], [6129, 6130, 6131, 6132, 6133], [6152, 6153, 6154, 6155, 6156], [6198, 6199, 6200, 6201, 6202]],
    3: [[6111, 6112, 6113, 6114, 6115], [6134, 6135, 6136, 6137, 6138], [6157, 6158, 6159, 6160, 6161], [6203, 6204, 6205, 6206, 6207]],
};
const ELITE: Record<number, number[][]> = {
    1: [[6116], [6139], [6162], [6185]],
    2: [[6118, 6119], [6141, 6142], [6164, 6165], [6187, 6188]],
    3: [[6121, 6122], [6144, 6145], [6167, 6168], [6190, 6191]],
};
const pick = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
function GroupIndexInWorld(group: number) {
    const first = Levels[group * GROUP_SIZE], world = Number(first?.world) || 1;
    const groupsOfWorld = [...new Set(Levels.filter(l => Number(l.world) === world).map(l => Math.floor(LevelIds.indexOf(l.id) / GROUP_SIZE)))].sort((a, b) => a - b);
    return { world, index: Math.max(0, groupsOfWorld.indexOf(group)) };
}

// ---------- состояние игрока: PlayerInfo.UserInfo.tower ----------
interface Point { id: number; types: number[]; ids: number[]; buff: number[]; state: number }
interface TowerState {
    week: number;
    group: number;                       // участок (0..11)
    points: Point[];
    phase: 'fresh' | 'run' | 'retreat' | 'finished' | 'complete' | 'reset';
    hp: Record<string, number>;          // кукла -> здоровье, % (нет записи — 100)
    buffs: Record<string, number>;       // благословение -> сколько раз взято
    highest: number;                     // дальняя пройденная точка недели
    passed: number;                      // пройдено точек за неделю (по порядку таблицы)
    maxEver: number;                     // дальняя точка за всё время (автоисследование)
    got: number[];                       // полученные награды недели (cstairweekaward id)
    lastRewards: [number, number][];     // награда последнего участка (окно после босса)
    battle: { point: number; index: number; battleId: number; roles?: [number, number][] } | null;
    initial: number[][];                 // благословения на выбор в начале недели (по 3)
    initialDone: number;
    last: { passed: number; group: number } | null;  // прошлая неделя — для выбора точки старта
    resetAward: [number, number][];      // не забранные награды прошлой недели — выдаются при входе
    auto: number;
}

function NewPoints(group: number): Point[] {
    const { world, index } = GroupIndexInWorld(group);
    const normals = NORMAL[world]?.[index] || NORMAL[1][0], elites = ELITE[world]?.[index] || ELITE[1][0];
    return Levels.slice(group * GROUP_SIZE, group * GROUP_SIZE + GROUP_SIZE).map((l: any) => {
        const types: number[] = [], ids: number[] = [];
        for (const e of l.EventList as number[]) {
            if (Number(l.typeID) === 4) { types.push(EV.BOSS); ids.push(e); continue; } // точка босса: в EventList — сам бой
            types.push(e);
            ids.push(e === EV.NORMAL ? pick(normals) : e === EV.ELITE ? pick(elites) : e === EV.STORY ? pick(StoryIds) : e);
        }
        return { id: l.id, types, ids, buff: Number(l.BlessingPoolid) ? BuffCandidates(Number(l.BlessingPoolid) % 2 === 0, {}) : [], state: 0 };
    });
}

// 3 благословения на выбор: boss — в основном фиолетовые (QualityTyp 2), иначе — синие (1)
function BuffCandidates(boss: boolean, have: Record<string, number>, epicChance?: number): number[] {
    const free = [...Blessings.values()].filter(b => (Number(have[b.id]) || 0) < (Number(b.MaxBuffCard) || 1));
    const out: number[] = [];
    const chance = epicChance ?? (boss ? 70 : 20);
    while (out.length < 3 && free.some(b => !out.includes(b.id))) {
        const q = Math.random() * 100 < chance ? 2 : 1;
        const pool = free.filter(b => !out.includes(b.id) && Number(b.QualityTyp) === q);
        const any = free.filter(b => !out.includes(b.id));
        out.push(pick(pool.length ? pool : any).id);
    }
    return out;
}

export function GetState(user: any): TowerState {
    const info = user.PlayerInfo.UserInfo;
    const week = WeekKey();
    if (!info.tower || typeof info.tower !== 'object') info.tower = { week, group: 0, phase: 'fresh', maxEver: 0 };
    const s = info.tower;
    for (const k of ['hp', 'buffs']) if (!s[k] || typeof s[k] !== 'object') s[k] = {};
    for (const k of ['got', 'lastRewards', 'initial', 'resetAward', 'points']) if (!Array.isArray(s[k])) s[k] = [];
    for (const k of ['group', 'highest', 'passed', 'maxEver', 'initialDone', 'auto']) if (!Number.isFinite(s[k])) s[k] = 0;
    if (s.week !== week) NewWeek(s, week);
    if (!s.points.length) s.points = NewPoints(s.group);
    return s;
}
function NewWeek(s: TowerState, week: number) {
    const hadProgress = s.passed > 0;
    // не забранные награды недели — выдаются при следующем входе (sreceivetowerresetaward)
    s.resetAward = WeekAwards.filter(a => a.passedPoints <= s.passed && !s.got.includes(a.id)).map(a => [Number(a.showItem), Number(a.ItemNum)] as [number, number]);
    s.last = hadProgress ? { passed: s.passed, group: Math.min(GROUPS - 1, Math.floor(Math.max(0, LevelIds.indexOf(s.highest)) / GROUP_SIZE)) } : null;
    Object.assign(s, { week, group: 0, phase: hadProgress ? 'reset' : 'fresh', hp: {}, buffs: {}, highest: 0, passed: 0, got: [],
        lastRewards: [], battle: null, initial: [], initialDone: 0, points: NewPoints(0) });
}

// ---------- помощники ----------
const CurrentPoint = (s: TowerState) => s.points.find(p => p.state !== PASSED);
const Hp = (s: TowerState, roleId: number) => { const v = s.hp[roleId]; return v === undefined ? 100 : Math.max(0, Math.min(100, Number(v) || 0)); };
const MapList = (o: Record<string, number>) => Object.entries(o).map(([k, v]) => [Number(k), Number(v)] as [number, number]);
function TeamRoles(user: any): number[] {
    const l = (user.PlayerInfo.Lineups || []).find((x: any) => x.id === TOWER_LINEUP);
    return [...new Set<number>((l?.roles || []).map(([, r]: any) => Number(r)).filter(Boolean))];
}
function RolesState(user: any, s: TowerState): [number, number][] {
    return (user.PlayerInfo.Roles || []).map((r: any) => [Number(r.id), Hp(s, Number(r.id))] as [number, number]);
}
function ChangeTeamHp(user: any, s: TowerState, f: (hp: number) => number) {
    for (const r of TeamRoles(user)) { const v = Math.max(0, Math.min(100, Math.round(f(Hp(s, r))))); if (v >= 100) delete s.hp[r]; else s.hp[r] = v; }
}
function PointIndex(id: number) { return LevelIds.indexOf(id); }
function MarkPassed(s: TowerState, p: Point) {
    p.state = PASSED;
    if (PointIndex(p.id) > PointIndex(s.highest || 0) || !s.highest) { s.highest = p.id; s.passed = PointIndex(p.id) + 1; }
    if (PointIndex(p.id) > PointIndex(s.maxEver || 0) || !s.maxEver) s.maxEver = p.id;
    if (s.points.every(x => x.state === PASSED)) s.phase = s.group >= GROUPS - 1 ? 'complete' : 'finished';
}
function ItemInfos(items: [number, number][]) {
    return items.map(([id, n]) => ({ gain: 0, id, itemtype: 1, bagtype: 1, number: n, delTime: [] as bigint[] }));
}
async function Give(socket: any, items: [number, number][]) {
    if (!items.length) return [];
    const { AddItemInfos } = await require('../Item/AddItem').default(socket, items, true);
    return AddItemInfos && AddItemInfos.length ? AddItemInfos : ItemInfos(items);
}
function PaySpirit(socket: any, cost: number) {
    if (cost <= 0) return true;
    const Spirit = require('../Spirit/Spirit');
    Spirit.UpdateSpirit(socket.userData);
    if ((Number(socket.userData.PlayerInfo.SpiritInfo?.spirit) || 0) < cost) return false;
    Spirit.AddSpirit(socket.userData, -cost);
    try { require('./Halloween').OnSpiritSpent(socket.userData, cost); } catch {}
    require('../../../server/import/item/sresspirit').default(socket);
    return true;
}
const FirstCost = (s: TowerState) => Number(LevelById.get(s.points[0]?.id)?.apCost) || 0;
const World = (s: TowerState) => Number(LevelById.get(s.points[0]?.id)?.world) || 1;

// ---------- открытие режима ----------
export function IsOpen() { return Settings().open !== false; }
export function SendOpen(socket: any, cmd: 'srougetoweropenornot' | 'srequestrougetoweropen') {
    const Def = require('../../def/activity/' + cmd).default;
    socket.send((CmdID.activity as any)[cmd], Def.Marshal({ openornot: IsOpen() ? 1 : 0, leftTime: BigInt(MsToReset()) }));
}

// ---------- вход ----------
// нажатие на карточку: здоровье кукол → клиент открывает окно отряда
export function SendLineupState(socket: any) {
    const s = GetState(socket.userData);
    const Def = require('../../def/activity/supdatetowerlineupstatue').default;
    Def.DefaultData.rolesState = [];
    socket.send(CmdID.activity.supdatetowerlineupstatue, Def.Marshal({ lineupID: TOWER_LINEUP, rolesState: RolesState(socket.userData, s) }));
}

function EnterType(s: TowerState) {
    if (s.phase === 'reset') return ENTER.RESET;
    if (s.initial.length && s.initialDone < s.initial.length) return ENTER.BUFFCHOOSE;
    if (s.phase === 'fresh') return ENTER.FRESH;
    if (s.phase === 'retreat') return ENTER.RETREAT;
    return ENTER.CONTINUE;
}
export async function SendFloorInfo(socket: any, enterType = -1) {
    const user = socket.userData, s = GetState(user);
    if (s.resetAward.length) await SendResetAward(socket, s);
    if ((s.phase === 'finished' || s.phase === 'complete') && s.lastRewards.length) SendPassEnd(socket, s.lastRewards);
    const Def = require('../../def/activity/sgettowerfloorinfo').default;
    Object.assign(Def.DefaultData, { points: [], buffList: [], rolesState: [], buff4Choice: [] });
    const type = enterType >= 0 ? enterType : EnterType(s);
    const pending = type === ENTER.BUFFCHOOSE ? s.initial.slice(s.initialDone).flat() : [];
    socket.send(CmdID.activity.sgettowerfloorinfo, Def.Marshal({
        enterType: type,
        points: s.points.map(p => ({ pointID: p.id, pointEventsType: p.types, pointEventsID: p.ids, pointBuff: p.buff, pointState: p.state })),
        passedPoints: s.passed,
        highestPointID: s.highest,
        time2reset: BigInt(MsToReset()),
        buffList: MapList(s.buffs),
        rolesState: RolesState(user, s),
        autoExploreUnlock: PointIndex(s.maxEver) >= PointIndex(Number(Var(9)) || 209) && s.maxEver ? 1 : 0,
        autoExploreState: s.auto ? 1 : 0,
        rewardRedPoint: WeekAwards.some(a => a.passedPoints <= s.passed && !s.got.includes(a.id)) ? 1 : 0,
        buffNum4Reset: s.phase === 'reset' ? InitialChances(s) : 0,
        buff4Choice: pending,
    }));
    console.log(`[Tower] вход: участок ${s.group + 1}, этап ${s.phase}, enterType ${type}, пройдено за неделю ${s.passed}`);
}
async function SendResetAward(socket: any, s: TowerState) {
    const items = s.resetAward; s.resetAward = [];
    const infos = await Give(socket, items);
    const Def = require('../../def/activity/sreceivetowerresetaward').default;
    Def.DefaultData.items = [];
    socket.send(CmdID.activity.sreceivetowerresetaward, Def.Marshal({ passedPoints: s.last?.passed || 0, items: infos }));
    console.log(`[Tower] награды прошлой недели: ${JSON.stringify(items)}`);
}
function SendPassEnd(socket: any, items: [number, number][]) {
    const Def = require('../../def/activity/spassfloorendpoint').default;
    Def.DefaultData.receiveItems = [];
    socket.send(CmdID.activity.spassfloorendpoint, Def.Marshal({ receiveItems: ItemInfos(items) }));
}

// ---------- новая неделя: точка старта ----------
function InitialChances(s: TowerState) { return s.last ? WeekBlessings.filter(w => w.passedPoints <= s.last!.passed).length : 0; }
export async function Reset(socket: any, type: number) {
    const s = GetState(socket.userData);
    if (s.phase !== 'reset') { console.log('[Tower] выбор точки старта не ждали'); return SendFloorInfo(socket); }
    const chances = type === 1 ? InitialChances(s) : 0;
    s.group = type === 2 && s.last ? s.last.group : 0;
    s.points = NewPoints(s.group);
    s.phase = 'fresh';
    s.initial = [];
    for (let i = 0; i < chances; i++) {
        const w = WeekBlessings[i];
        s.initial.push(BuffCandidates(false, s.buffs, Number(w?.EpicProbability) || 2));
    }
    s.initialDone = 0;
    console.log(`[Tower] новая неделя: ${type === 2 ? 'с участка ' + (s.group + 1) : 'с начала'}, благословений на выбор ${chances}`);
    await SendFloorInfo(socket, ENTER.FRESH);
    if (s.initial.length) {
        const Def = require('../../def/activity/srougetowerinitialbuffchoose').default;
        Def.DefaultData.buff = [];
        socket.send(CmdID.activity.srougetowerinitialbuffchoose, Def.Marshal({ buff: s.initial.flat() }));
    }
}

// ---------- «Старт» / «Вперёд» / «Отступить» ----------
export async function Warp(socket: any, toNext: number) {
    const s = GetState(socket.userData);
    if (!toNext) {
        // «Старт» нового прохода: энергия за первую точку, клиент уже бежит по лестнице
        if (s.phase !== 'fresh') { console.log(`[Tower] старт в этапе ${s.phase} — пропущен`); return; }
        if (!PaySpirit(socket, FirstCost(s))) { console.log('[Tower] старт: не хватает энергии'); return SendFloorInfo(socket); }
        s.phase = 'run';
        console.log(`[Tower] старт участка ${s.group + 1}`);
        return;
    }
    if (s.phase === 'finished') {
        s.group++;
        s.points = NewPoints(s.group);
        s.lastRewards = [];
    } else if (s.phase === 'retreat') {
        for (const p of s.points) p.state = 0;
        s.hp = {};
    } else if (s.phase !== 'fresh') { console.log(`[Tower] переход в этапе ${s.phase} — пропущен`); return SendFloorInfo(socket); }
    if (!PaySpirit(socket, FirstCost(s))) { console.log('[Tower] переход: не хватает энергии'); return SendFloorInfo(socket); }
    s.phase = 'run';
    s.battle = null;
    console.log(`[Tower] участок ${s.group + 1}: ${s.points.map(p => p.id + ':' + p.types.join('/')).join(' ')}`);
    await SendFloorInfo(socket, ENTER.CONTINUE);
}

// ---------- события точки ----------
// исходы историй: вариант 1 → два исхода, вариант 2 → два исхода (cstairstoryoptioncfg)
const STORY_OUTCOMES: Record<number, [number[], number[]]> = {
    10001: [[10034, 10035], [10036, 10037]], // Benevolent Treant
    10002: [[10006, 10008], [10007, 10009]], // Sunflower Singer
    10003: [[10010, 10011], [10012, 10013]], // Snowy Plain Wolf Pack
    10004: [[10014, 10015], [10016, 10017]], // Wounded Mercenary
    10005: [[10018, 10019], [10020, 10021]], // Snow Shack
    10006: [[10022, 10023], [10024, 10025]], // Mysterious Ritual
    10007: [[10026, 10027], [10028, 10029]], // Mysterious Door
    10008: [[10031, 10033], [10030, 10032]], // Bizarre Statue
    10009: [[10001, 10002], [10003, 10004]], // Treetop Squirrel
    10010: [[10039, 10040, 10041], [10038]], // Secret Cave
    10011: [[10044, 10045], [10042, 10043]], // Snow Shack (магический круг)
    10012: [[10046, 10047], [10048, 10005]], // Snowy Plain Wolf Pack (костёр)
};
const HURT = new Set([10002, 10004, 10005, 10007, 10011, 10015, 10021, 10023, 10025, 10026, 10031, 10033, 10035, 10037, 10040, 10042, 10045, 10048]);
const HEAL = new Set([10018, 10032, 10034, 10044]);
const FIND = new Set([10012, 10014, 10022, 10028, 10041, 10047]);
const BLESS = new Set([10006]);
const REVIVE = new Set([10001]);

export async function ChooseEvent(socket: any, pointId: number, index: number, choice: number) {
    const user = socket.userData, s = GetState(user);
    const p = CurrentPoint(s);
    const deny = (why: string) => { console.log(`[Tower] событие ${pointId}/${index} отклонено: ${why}`); };
    if (s.phase !== 'run') return deny(`этап ${s.phase}`);
    if (!p || p.id !== Number(pointId)) return deny(`сейчас точка ${p?.id}`);
    const type = p.types[index], id = p.ids[index];
    if (type === undefined) return deny('нет такого события');
    if (s.battle && (s.battle.point !== p.id || s.battle.index !== index)) return deny('бой уже начат');
    const world = World(s);
    if (type === EV.NORMAL || type === EV.ELITE || type === EV.BOSS) {
        if (!TeamRoles(user).some(role => Hp(s, role) > 0)) {
            s.battle = null;
            s.phase = 'retreat';
            return SendChoose(socket, s, index, p.id, -1, []);
        }
        s.battle = { point: p.id, index, battleId: id };
        console.log(`[Tower] точка ${p.id}: бой ${id}`);
        const CBattleStart = require('../../def/battle/cbattlestart').default;
        CBattleStart.DefaultData.lineup = [];
        const buf = CBattleStart.Marshal({ battleType: 1, id: p.id, battleSceneId: 0, lineupID: TOWER_LINEUP, lineup: [] });
        await require('../../../server/packet/battle/battle_cbattlestart').default(socket, buf);
        return;
    }
    let items: [number, number][] = [];
    let eventId = id || type;
    if (type === EV.CHEST) items = ChestReward(world);
    else if (type === EV.GOLD_CHEST) items = GoldChestReward(world);
    else if (type === EV.SHRINE) ChangeTeamHp(user, s, hp => hp + 50);
    else if (type === EV.BUFF) { const b = pick(BuffCandidates(false, s.buffs)); if (b) s.buffs[b] = (Number(s.buffs[b]) || 0) + 1; }
    else if (type === EV.STORY) {
        const opts = STORY_OUTCOMES[id]?.[choice === 2 ? 1 : 0] || [10009];
        eventId = pick(opts);
        if (HURT.has(eventId)) ChangeTeamHp(user, s, hp => hp > 0 ? Math.max(1, hp - 50) : 0);
        if (HEAL.has(eventId)) ChangeTeamHp(user, s, hp => hp > 0 ? hp + 10 : 0);
        if (FIND.has(eventId)) items = StoryFind(world);
        if (BLESS.has(eventId)) { const b = pick(BuffCandidates(false, s.buffs)); if (b) s.buffs[b] = (Number(s.buffs[b]) || 0) + 1; }
        if (REVIVE.has(eventId)) { const dead = TeamRoles(user).filter(r => Hp(s, r) <= 0); if (dead.length) delete s.hp[pick(dead)]; }
    }
    MarkPassed(s, p);
    const infos = await Give(socket, items);
    console.log(`[Tower] точка ${p.id}: событие ${type} → ${eventId}, награда ${JSON.stringify(items)}`);
    SendChoose(socket, s, index, p.id, eventId, infos);
}
function SendChoose(socket: any, s: TowerState, index: number, pointId: number, eventId: number, items: any[]) {
    const Def = require('../../def/activity/schoosepointevent').default;
    Object.assign(Def.DefaultData, { items: [], updateBuff: [], rolesState: [] });
    socket.send(CmdID.activity.schoosepointevent, Def.Marshal({
        pointIndex: index, pointID: pointId, EventID: eventId, items,
        updateBuff: MapList(s.buffs), rolesState: RolesState(socket.userData, s),
    }));
}

// ---------- бой (cbattlestart battleType 1) ----------
export function BattleOf(user: any, pointId: number) {
    const s = GetState(user);
    if (!s.battle || s.battle.point !== Number(pointId)) return null;
    return { battleId: s.battle.battleId, sceneId: Number(LevelById.get(s.battle.point)?.battleScene) || 20007 };
}
// здоровье кукол в бою — % из режима
export function ApplyHp(user: any, left: [number, any][]) {
    const s = GetState(user);
    const alive = new Map(left.filter(([, fighter]) => Hp(s, Number(fighter.id)) > 0));
    for (const slot of [1, 2, 3]) {
        const reserve = alive.get(slot + 3);
        if (!alive.has(slot) && reserve) {
            alive.set(slot, reserve);
            alive.delete(slot + 3);
        }
    }
    const roster = [...alive].sort(([a], [b]) => a - b);
    if (s.battle) s.battle.roles = roster.map(([slot, fighter]) => [slot, Number(fighter.id)]);
    for (const [, f] of roster) {
        const pct = Hp(s, Number(f?.id));
        if (!Array.isArray(f?.attrs)) continue;
        const attrs = f.attrs.map((a: any) => [a[0], a[1]]);
        const max = Number(attrs.find((a: any) => Number(a[0]) === 20)?.[1]) || 0;
        const i = attrs.findIndex((a: any) => Number(a[0]) === 10);
        const v = Math.max(1, Math.floor(max * pct / 100));
        if (i >= 0) attrs[i][1] = v; else attrs.push([10, v]);
        f.attrs = attrs;
    }
    return roster;
}
export function BattleBuffs(user: any) {
    const s = GetState(user);
    return Object.entries(s.buffs).map(([id, n]) => ({ id: Number(Blessings.get(Number(id))?.Buffid) || 0, num: Number(n) || 1 })).filter(b => b.id > 0);
}
// конец боя: здоровье (statuses — {место в отряде: leftHp %}), точка пройдена / поражение
export function BattleEnd(socket: any, pointId: number, won: boolean, statuses: [number, any][], lineup: any) {
    const user = socket.userData, s = GetState(user);
    const b = s.battle;
    if (!b || b.point !== Number(pointId)) { console.log(`[Tower] конец боя ${pointId} — боя не ждали`); return; }
    s.battle = null;
    const roles = b.roles ?? lineup?.roles ?? [];
    for (const [key, st] of statuses || []) {
        const roleId = Number(roles.find(([k]: [number, number]) => Number(k) === Number(key))?.[1]) || 0;
        if (!roleId) continue;
        const hp = Math.max(0, Math.min(100, Math.floor(Number(st?.leftHp) || 0)));
        if (hp >= 100) delete s.hp[roleId]; else s.hp[roleId] = hp;
    }
    const p = s.points.find(x => x.id === b.point)!;
    if (!won) {
        s.phase = 'retreat';
        console.log(`[Tower] точка ${p.id}: поражение`);
        return SendChoose(socket, s, b.index, p.id, -1, []);
    }
    MarkPassed(s, p);
    if (Number(LevelById.get(p.id)?.typeID) === 4) {
        const items = GroupReward(World(s));
        s.lastRewards = items;
        require('../Item/AddItem').default(socket, items, true);
        SendPassEnd(socket, items);
        console.log(`[Tower] участок ${s.group + 1} пройден, награда ${JSON.stringify(items)}`);
    }
    console.log(`[Tower] точка ${p.id}: победа, пройдено за неделю ${s.passed}`);
    SendChoose(socket, s, b.index, p.id, b.battleId, []);
}

// ---------- благословения ----------
export function ChooseBuff(socket: any, pointId: number, buffId: number) {
    const s = GetState(socket.userData);
    const Def = require('../../def/activity/srougetowerchoicebuff').default;
    const reply = (pid: number, ok: boolean) => socket.send(CmdID.activity.srougetowerchoicebuff, Def.Marshal({ pointID: pid, choiceBuff: buffId, choiceResult: ok ? 1 : 0 }));
    // начало недели: выборы по порядку, pointID в ответе — номер выбора (1..n)
    if (s.initial.length && s.initialDone < s.initial.length) {
        const ok = s.initial[s.initialDone].includes(Number(buffId));
        if (ok) { s.buffs[buffId] = (Number(s.buffs[buffId]) || 0) + 1; s.initialDone++; }
        console.log(`[Tower] благословение недели ${s.initialDone}/${s.initial.length}: ${buffId}${ok ? '' : ' — не из предложенных'}`);
        return reply(ok ? s.initialDone : 0, ok);
    }
    const p = s.points.find(x => x.id === Number(pointId));
    const ok = !!p && p.state === PASSED && p.buff.includes(Number(buffId));
    if (ok) { s.buffs[buffId] = (Number(s.buffs[buffId]) || 0) + 1; p!.buff = []; }
    console.log(`[Tower] благословение за точку ${pointId}: ${buffId}${ok ? '' : ' — отклонено'}`);
    reply(Number(pointId), ok);
}

// ---------- награды недели ----------
export function SendRewardPreview(socket: any, afterBattle = 0) {
    const s = GetState(socket.userData);
    const Def = require('../../def/activity/spreviewpassedpointsreward').default;
    Def.DefaultData.rewards = [];
    socket.send(CmdID.activity.spreviewpassedpointsreward, Def.Marshal({
        afterBattle,
        rewards: WeekAwards.map(a => [Number(a.id), { passedPointsSum: Number(a.passedPoints), received: s.got.includes(a.id) ? 1 : 0 }]),
    }));
}
export async function ReceiveAward(socket: any, id: number) {
    const s = GetState(socket.userData);
    const a = WeekAwards.find(x => x.id === Number(id));
    const Def = require('../../def/activity/sreceivetoweraward').default;
    Def.DefaultData.items = [];
    if (!a || s.got.includes(a.id) || a.passedPoints > s.passed) {
        console.log(`[Tower] награда недели ${id} отклонена`);
        return socket.send(CmdID.activity.sreceivetoweraward, Def.Marshal({ id: 0, items: [] }));
    }
    s.got.push(a.id);
    const items: [number, number][] = [[Number(a.showItem), Number(a.ItemNum)]];
    const infos = await Give(socket, items);
    console.log(`[Tower] награда недели ${a.id} (${a.passedPoints} точек): ${JSON.stringify(items)}`);
    socket.send(CmdID.activity.sreceivetoweraward, Def.Marshal({ id: a.id, items: infos }));
}

// ---------- автоисследование ----------
export function SetAuto(socket: any, on: number) {
    const s = GetState(socket.userData);
    s.auto = on ? 1 : 0;
    const Def = require('../../def/activity/schangerougetowerautoexplore').default;
    socket.send(CmdID.activity.schangerougetowerautoexplore, Def.Marshal({ result: 1, switchState: s.auto }));
}

// ---------- панель ----------
export function PlayerSummary(user: any) {
    const s = user.PlayerInfo?.UserInfo?.tower;
    return s ? { group: s.group + 1, phase: s.phase, passed: s.passed, buffs: Object.keys(s.buffs || {}).length } : null;
}
export function ResetPlayer(user: any) { delete user.PlayerInfo.UserInfo.tower; }
