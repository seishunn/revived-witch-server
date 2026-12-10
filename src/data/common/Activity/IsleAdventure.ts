// Событие «Isle Adventure» (泳装活动, активность 9001, баннер 21; оригинал EN — 10.05–31.05.2022).
//
// Как это устроено в клиенте 0.2.2 (logic/dialog/activity/swimsuit, bm_/dm_summeractivity.lua, hexagonscenecontroller.lua):
//   Баннер -> cgetsummeractivityinfo -> sgetsummeractivityinfo { firstEnter, sunlight, state, missions, constructions,
//   constructionRedpoint, snackRedpoint }. firstEnter = 1 — игра показывает вступление (timeline 2013) и окно «Go»,
//   которое снова шлёт cgetsummeractivityinfo; иначе загружает остров (сцена 30015).
//   Остров — шестиугольные участки (activity.chexagonland). На них события (activity.chexagonfunction), типы
//   (CSummerActivityEvent): 1 сюжет, 2 сюжетный бой, 3 побочная сценка, 4 ресурсный бой, 5 «Beach Stand» (магазин 26),
//   6 «Snack Stand» (ларёк), 7 «Watermelon Smashing» (арбузы на урон), 8 «Display Rack» (маски).
//   День и ночь — ступени activity.cswimsuittimecfg (state 1–18): у каждой свои события (usefulFunction), задания
//   (missionList, activity.cswimdailymission) и постройки на продажу (buyLand). Задание даёт «солнце» (timePoint);
//   набрав timePointMax, игрок жмёт солнце/луну (cchangesummeractivitytime) — следующая ступень.
//   9–10 — ожидание второй части сюжета (игра пишет «Story Expansion Opens…»), 17–18 — после всего сюжета.
//   Постройки 8, 9, 11, 12 покупаются за материалы (cupdatesummerconstruction без уровня), уровни участков —
//   activity.cfunctionlevelup (тот же пакет для уже стоящего участка). Уровень ресурсного участка открывает
//   сложности боёв, уровень арбузов — арбузы, уровень Beach Stand — товары магазина.
//   Бои — cbattlestart 10 (SUMMER) через csummeractivityevent { lineupID }; ресурсные бои после победы — автоисследование.
//   Арбузы — бой на время, рекорд урона (sopenwatermelonbosspanel), награда за порог (creceivewatermelonreward),
//   рейтинг (ranking.cwatermelonchallengeranking, команда — cuserlineupdata rankType 8).
//   Маски на витрине (activity.cframeconfig): coperatemask 1 — открыть за материалы, 2 — надеть, 0 — снять;
//   надетые маски — глобальные усиления боёв события (cgloballbuffconfig system 5: 21340–21351).
//
// Что было только на сервере и сделано по смыслу (меняется в settings/events.json → isleAdventure):
//   - сколько материалов даёт бой: в таблице у всех «1» — даём «стоимость энергии боя» × dropPerSpirit (2: задания просят до 800 материала за ступень),
//     мана (участок 4) — × manaPerSpirit (500); маски «Collection» и куклы события добавляют проценты;
//   - вторая часть сюжета (ступень 10 -> 11): у события с датами — с part2Day-го дня (7), без дат — сразу;
//   - ларёк открыт 12:00–14:00 и 18:00–20:00 (так пишет игра), одна еда за раз, блюдо — из cfoodstallsconfig по кругу;
//   - товары магазина 26 (Shop/ShopConfig.ts) — в клиенте их нет.
//
// Хранится в PlayerInfo.UserInfo.isleAdventure:
//   { entered, state, done: [события], cleared: [выигранные бои], levels: {участок: уровень}, built: [постройки],
//     collected: {предмет: штук за ступень}, masks: {маска: 0/1/2}, snackUsed, melons: {арбуз: {damage, award, rec}}, lastLineup }
import { CmdID } from '../../CmdID';
import AddItem from '../Item/AddItem';
import { IsEventOpen, GetEvents } from './Events';
import Client from './client_isle_adventure.json';

export const BANNER = 21;
export const ACTIVITY_ID = 9001;
export const BATTLE_TYPE = 10; // CBattleStart.SUMMER
export const SHOP_ID = 26;
export const T = { DRAMA: 1, BATTLE: 2, SIDE: 3, FREE: 4, SHOP: 5, SNACK: 6, MELON: 7, DISPLAY: 8 };
export const RANK_TYPE = 8; // RankType.WATERMELON
const WOOD = 35028, SAND = 35029, STONE = 35030, CONCH = 35031, PEARL = 35033, CORAL = 35034, MANA = 35002;
const MATERIALS = [WOOD, SAND, STONE, CONCH, PEARL, CORAL];
const SHOP_LAND = 12, MELON_LAND = 9, SNACK_LAND = 11;
const DAY = 86400000;
// маски: id -> глобальное усиление боя (cgloballbuffconfig, system 5)
const MASK_BUFF: Record<number, number> = { 1: 21340, 2: 21341, 3: 21342, 4: 21343, 5: 21344, 6: 21345, 7: 21346, 8: 21347, 9: 21348, 10: 21350, 11: 21349, 12: 21351 };
const COLLECTION_MASKS = [9, 10, 11, 12]; // «[Event Materials] Drop increased by 5%»

const C: any = Client;
const Funcs = new Map<number, any>(C.functions.map((f: any) => [Number(f.id), f]));
const Times = new Map<number, any>(C.times.map((t: any) => [Number(t.id), t]));
const Missions = new Map<number, any>(C.missions.map((m: any) => [Number(m.id), m]));
const LevelUps = new Map<number, any>(C.levelUp.map((r: any) => [Number(r.id), r]));
const Melons = new Map<number, any>(C.melons.map((m: any) => [Number(m.id), m]));
const Masks = new Map<number, any>(C.masks.map((m: any) => [Number(m.id), m]));
const Battles = new Map<number, any>(C.battles.map((b: any) => [Number(b.id), b]));
const Chats = new Map<number, any>(C.chats.map((c: any) => [Number(c.id), c]));
const Snacks: any[] = C.snacks;
const Boost: any[] = C.boost;
const Shapes = new Map<number, [number, number][]>(C.landShapes.map((s: any) => [Number(s.id), String(s.landCoordinate).split(';').map((p: string) => p.split(',').map(Number) as [number, number])]));
const ids = (s: any) => String(s || '').split(';').filter(Boolean).map(Number);

interface Land { id: number; type: number; x: number; y: number; funcs: number[]; cost: [number, number][]; cells: string[] }
const Lands = new Map<number, Land>(C.lands.map((l: any) => {
    const [x, y] = String(l.landCoordinate).split(',').map(Number);
    const cells = (Shapes.get(Number(l.shapeType)) || [[0, 0]]).map(([dx, dy]) => `${x + dx},${y + dy}`);
    return [Number(l.id), { id: Number(l.id), type: Number(l.type), x, y, funcs: ids(l.functionList).filter(f => Funcs.has(f)),
        cost: (l.itemID || []).map((id: number, i: number) => [Number(id), Number(l.itemAmount?.[i]) || 0]), cells }];
}));
const LandOfFunc = new Map<number, Land>();
for (const l of Lands.values()) for (const f of l.funcs) LandOfFunc.set(f, l);
const START_LANDS: number[] = C.landList.filter((id: number) => Lands.get(id)?.type === 1);
const BUILDINGS = [...Lands.values()].filter(l => l.type === 2).map(l => l.id);
// площадки под постройками (244–251): видны, пока на их месте ничего не построено
const PLACEHOLDERS = [...Lands.values()].filter(l => l.type === 1 && !C.landList.includes(l.id)).map(l => l.id);
const LevelUpOf = (land: number, level: number) => [...LevelUps.values()].find(r => Number(r.landID) === land && Number(r.level) === level);
const MaxState = Math.max(...Times.keys());

export function Settings(): any { return (GetEvents() as any).isleAdventure || {}; }

// ---------- состояние ----------
export interface MelonRec { damage: number; award: number; time: number; roleIdList: number[]; roleLvList: number[]; roleBreakList: number[]; roleSkinList: number[]; runeLevelList: number[] }
export interface IsleState {
    entered: boolean; state: number; done: number[]; cleared: number[]; levels: Record<string, number>; built: number[];
    collected: Record<string, number>; masks: Record<string, number>; snackUsed?: string; melons: Record<string, MelonRec>; lastLineup?: number;
}
export function GetState(user: any): IsleState {
    const info = user.PlayerInfo.UserInfo;
    if (!info.isleAdventure || typeof info.isleAdventure !== 'object') info.isleAdventure = {};
    const s = info.isleAdventure;
    if (typeof s.entered !== 'boolean') s.entered = false;
    if (!Times.has(Number(s.state))) s.state = 1;
    for (const k of ['done', 'cleared', 'built']) if (!Array.isArray(s[k])) s[k] = [];
    for (const k of ['levels', 'collected', 'masks', 'melons']) if (!s[k] || typeof s[k] !== 'object') s[k] = {};
    return s;
}

// ---------- время ----------
const TzMs = (t: number) => -new Date(t).getTimezoneOffset() * 60000;
const DayKey = (t: number) => Math.floor((t + TzMs(t)) / DAY);
const StartSec = () => Number(GetEvents().events?.[BANNER]?.start) || 0;
// вторая часть сюжета (ступень 10 -> 11)
function Part2Open(now = Date.now()) {
    if (!StartSec()) return true;
    const day = Number(Settings().part2Day ?? 7);
    return DayKey(now) - DayKey(StartSec() * 1000) >= day;
}

// ---------- участки ----------
const Useful = (s: IsleState) => new Set(ids(Times.get(s.state)?.usefulFunction));
const CondMet = (s: IsleState, fid: number) => { const c = Number(Funcs.get(fid)?.condition) || 0; return !c || s.done.includes(c); };
const IsBuilt = (s: IsleState, land: number) => Lands.get(land)?.type === 1 || s.built.includes(land);
export const LevelOf = (s: IsleState, land: number) => IsBuilt(s, land) ? Math.max(1, Number(s.levels[land]) || 1) : 0;
const STORY = new Set([T.DRAMA, T.BATTLE, T.SIDE]);

function LandEvents(s: IsleState, l: Land) {
    const out = { event: [] as number[], locked: [] as number[], autoExplore: [] as number[], event2lock: 0, canlvup: 0 };
    if (!IsBuilt(s, l.id)) return out;
    const useful = Useful(s);
    const fs = l.funcs.filter(f => useful.has(f));
    const lvl = LevelOf(s, l.id);
    const story = fs.filter(f => STORY.has(Funcs.get(f).type) && CondMet(s, f) && !s.done.includes(f));
    if (story.length) out.event = story.slice(0, 1); // сюжет участка идёт по шагам
    else {
        for (const f of fs) {
            const fn = Funcs.get(f);
            if (STORY.has(fn.type)) continue;
            if (fn.type === T.FREE) {
                if (Number(fn.level) > lvl) continue;
                (CondMet(s, f) ? out.event : out.locked).push(f);
            } else if (fn.type === T.MELON) {
                if (Number(fn.level) <= lvl) out.event.push(f);
            } else out.event.push(f);
        }
        // ресурсные бои: без открытых боёв значка нет (сюжет ещё не дошёл)
        if (out.event.length && fs.some(f => Funcs.get(f).type === T.FREE)) {
            const next = fs.filter(f => Funcs.get(f).type === T.FREE && Number(Funcs.get(f).level) > lvl)
                .sort((a, b) => Number(Funcs.get(a).difficulty) - Number(Funcs.get(b).difficulty))[0];
            out.event2lock = next || 0;
            out.autoExplore = out.event.filter(f => s.cleared.includes(f));
        }
        if (!out.event.length) out.locked = [];
    }
    // можно повысить уровень: есть следующий уровень, и на нём есть что открыть на этой ступени (у Beach Stand — товары)
    if (LevelUpOf(l.id, lvl + 1) && out.event.length) {
        const nextFuncs = l.funcs.filter(f => Number(Funcs.get(f).level) === lvl + 1);
        out.canlvup = !nextFuncs.length || nextFuncs.some(f => useful.has(f)) ? 1 : 0;
    }
    return out;
}
function Construction(s: IsleState, l: Land) {
    return { ID: l.id, level: LevelOf(s, l.id), vertical: l.y, abscissa: l.x, ...LandEvents(s, l) };
}
function VisibleLands(s: IsleState): Land[] {
    const out: Land[] = START_LANDS.map(id => Lands.get(id)!);
    const covered = new Set<string>();
    for (const id of BUILDINGS) if (s.built.includes(id)) { out.push(Lands.get(id)!); Lands.get(id)!.cells.forEach(c => covered.add(c)); }
    for (const id of PLACEHOLDERS) { const l = Lands.get(id)!; if (!l.cells.some(c => covered.has(c))) out.push(l); }
    return out;
}
export const Constructions = (s: IsleState) => VisibleLands(s).map(l => Construction(s, l));
const ForSale = (s: IsleState) => ids(Times.get(s.state)?.buyLand).filter(id => BUILDINGS.includes(id) && !s.built.includes(id));

// ---------- задания ----------
function MissionValue(s: IsleState, m: any): [number, number] {
    const fid = Number(m.functionID);
    switch (Number(m.type)) {
        case 1: case 2: return s.done.includes(fid) ? [1, 1] : [0, 0];
        case 3: { const need = Number(m.itemNum) || 1, have = Number(s.collected[m.item]) || 0; return [Math.min(have, need), have >= need ? 1 : 0]; }
        case 4: {
            // functionID — уровень участка (cfunctionlevelup) или событие постройки (её надо поставить)
            const lv = LevelUps.get(fid);
            const ok = lv ? LevelOf(s, Number(lv.landID)) >= Number(lv.level) : !!LandOfFunc.get(fid) && IsBuilt(s, LandOfFunc.get(fid)!.id);
            return ok ? [1, 1] : [0, 0];
        }
    }
    return [0, 0];
}
export function MissionList(s: IsleState) {
    return ids(Times.get(s.state)?.missionList).filter(id => Missions.has(id)).map(id => {
        const [value, isFinish] = MissionValue(s, Missions.get(id));
        return { ID: id, value, isFinish };
    });
}
export const Sunlight = (s: IsleState) => MissionList(s).filter(m => m.isFinish).reduce((a, m) => a + (Number(Missions.get(m.ID).timePoint) || 0), 0);

// ---------- отправка ----------
function Send(socket: any, cmd: number, data: Buffer) { if (!socket.offline) socket.send(cmd, data); }
const Def = (name: string, dir = 'activity') => require(`../../def/${dir}/${name}`).default;

export function SendInfo(socket: any) {
    const s = GetState(socket.userData);
    const firstEnter = s.entered ? 0 : 1;
    s.entered = true;
    const D = Def('sgetsummeractivityinfo');
    D.DefaultData.missions = []; D.DefaultData.constructions = [];
    Send(socket, CmdID.activity.sgetsummeractivityinfo, D.Marshal({
        firstEnter, sunlight: Sunlight(s), state: s.state, missions: MissionList(s), constructions: Constructions(s) as any,
        constructionRedpoint: ForSale(s).length ? 1 : 0, snackRedpoint: SnackRedpoint(s) ? 1 : 0,
    }));
    console.log(`[Isle Adventure] ${socket.userData.PlayerInfo.UserInfo.userid}: ${firstEnter ? 'вступление' : `остров, ступень ${s.state}`}`);
}

// Что изменилось на участках (события, автоисследование, уровень можно повысить) и задания
function SendChanges(socket: any, before: any[]) {
    const s = GetState(socket.userData);
    const updates: any[] = [], updateConstructions: any[] = [];
    for (const now of Constructions(s)) {
        const old = before.find(b => b.ID === now.ID);
        if (!old) continue; // новые постройки приходят своим пакетом
        const sameEv = old.event.length === now.event.length && old.event.every((x: number, i: number) => x === now.event[i]);
        const newAuto = now.autoExplore.filter((x: number) => !old.autoExplore.includes(x));
        if (!sameEv || newAuto.length) updates.push({ construction: now.ID, events: now.event, autoExplore: newAuto });
        if (old.canlvup !== now.canlvup || old.event2lock !== now.event2lock) updateConstructions.push({ construction: now.ID, canlvup: now.canlvup, unlockEvent: now.event2lock });
    }
    if (updates.length || updateConstructions.length) {
        const D = Def('supdateconstructionevent');
        D.DefaultData.updates = []; D.DefaultData.updateConstructions = [];
        Send(socket, CmdID.activity.supdateconstructionevent, D.Marshal({ updates, updateConstructions }));
    }
    SendMissions(socket);
}
function SendMissions(socket: any) {
    const s = GetState(socket.userData);
    const D = Def('supdatesummermissions');
    D.DefaultData.missions = [];
    Send(socket, CmdID.activity.supdatesummermissions, D.Marshal({ sunlight: Sunlight(s), missions: MissionList(s) }));
}
function Reply(socket: any, result: number, constructionID: number, eventID: number) {
    Send(socket, CmdID.activity.ssummeractivityevent, Def('ssummeractivityevent').Marshal({ result, constructionID, eventID }));
}
function SendConstruction(socket: any, result: number, s: IsleState, land: number) {
    const l = Lands.get(land);
    const D = Def('supdatesummerconstruction');
    const c = l ? Construction(s, l) : { ID: land, level: 0, vertical: 0, abscissa: 0, event: [], canlvup: 0, event2lock: 0, locked: [], autoExplore: [] };
    Send(socket, CmdID.activity.supdatesummerconstruction, D.Marshal({ result, construction: c }));
}

// ---------- день и ночь ----------
export function ChangeTime(socket: any): string | null {
    const s = GetState(socket.userData);
    const t = Times.get(s.state);
    let err: string | null = null;
    let next = s.state + 1;
    if (!IsEventOpen(BANNER)) err = 'событие сейчас не идёт';
    else if (Sunlight(s) < Number(t.timePointMax)) err = 'задания ступени ещё не выполнены';
    else if (s.state === MaxState) next = s.state - 1; // после всего сюжета день и ночь просто сменяют друг друга
    else if (s.state === 10 && !Part2Open()) next = 9;  // ждём вторую часть сюжета
    if (!err) {
        s.state = next;
        s.collected = {};
        console.log(`[Isle Adventure] ${socket.userData.PlayerInfo.UserInfo.userid}: ступень ${s.state} (${Number(Times.get(s.state).dayOrNight) === 1 ? 'день' : 'ночь'})`);
    } else console.log(`[Isle Adventure] смена времени отклонена: ${err}`);
    SendInfo(socket); // игра перезагружает остров с новой ступенью
    return err;
}

// ---------- постройки ----------
async function Pay(socket: any, cost: [number, number][]): Promise<boolean> {
    const { GetItemCount } = require('../Shop/ShopConfig');
    if (cost.some(([id, n]) => GetItemCount(socket.userData, id) < n)) return false;
    const UseItem = require('../Item/UseItem').default;
    for (const [id, n] of cost) if (n > 0) await UseItem(socket, id, n);
    return true;
}
// Покупка постройки (её ещё нет) или повышение уровня участка
export async function UpdateConstruction(socket: any, land: number): Promise<string | null> {
    const s = GetState(socket.userData);
    const l = Lands.get(land);
    let err: string | null = null;
    const before = Constructions(s);
    if (!IsEventOpen(BANNER)) err = 'событие сейчас не идёт';
    else if (!l) err = `нет участка ${land}`;
    else if (!IsBuilt(s, land)) {
        if (!ForSale(s).includes(land)) err = 'постройку сейчас не продают';
        else if (!(await Pay(socket, l.cost))) err = 'не хватает материалов';
        else { s.built.push(land); s.levels[land] = 1; }
    } else {
        const lvl = LevelOf(s, land);
        const rec = LevelUpOf(land, lvl + 1);
        if (!rec) err = 'уже наибольший уровень';
        else if (!LandEvents(s, l).canlvup) err = 'уровень пока не повысить';
        else if (!(await Pay(socket, (rec.itemID || []).map((id: number, i: number) => [Number(id), Number(rec.itemAmount?.[i]) || 0])))) err = 'не хватает материалов';
        else s.levels[land] = lvl + 1;
    }
    SendConstruction(socket, err ? 0 : 1, s, land);
    if (!err) SendChanges(socket, before);
    console.log(`[Isle Adventure] участок ${land}: ${err || `уровень ${LevelOf(s, land)}`}`);
    return err;
}
export function SendBuildList(socket: any) {
    const s = GetState(socket.userData);
    const D = Def('sgetsummerconstructionupdatelist');
    D.DefaultData.constructionList = []; D.DefaultData.unusedconstruction = [];
    Send(socket, CmdID.activity.sgetsummerconstructionupdatelist, D.Marshal({ constructionList: ForSale(s), unusedconstruction: [] }));
}
// Перестановка построек в игре выключена (кнопка скрыта) — отказ
export function MoveConstruction(socket: any, land: number) {
    const s = GetState(socket.userData);
    const l = Lands.get(land);
    const D = Def('smovesummerconstruction');
    D.DefaultData.event = [];
    Send(socket, CmdID.activity.smovesummerconstruction, D.Marshal({ result: 0, ID: land, level: LevelOf(s, land), vertical: l?.y || 0, abscissa: l?.x || 0, event: [] }));
}

// ---------- ларёк ----------
const SNACK_HOURS: [number, number][] = [[12, 14], [18, 20]];
function SnackWindow(now = Date.now()) {
    const d = new Date(now);
    const h = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
    const at = (hour: number, plusDays = 0) => { const x = new Date(now); x.setHours(hour, 0, 0, 0); return x.getTime() + plusDays * DAY; };
    for (const [a, b] of SNACK_HOURS) if (h >= a && h < b) return { open: true, key: `${DayKey(now)}-${a}`, left: at(b) - now };
    const nextStart = SNACK_HOURS.map(([a]) => at(a)).find(t => t > now) ?? at(SNACK_HOURS[0][0], 1);
    return { open: false, key: '', left: nextStart - now };
}
function SnackOf(now = Date.now()) {
    const base = StartSec() ? DayKey(StartSec() * 1000) : 0;
    const half = (DayKey(now) - base) * 2 + (new Date(now).getHours() >= 12 ? 1 : 0);
    return Snacks[((half % Snacks.length) + Snacks.length) % Snacks.length];
}
const SnackBuilt = (s: IsleState) => IsBuilt(s, SNACK_LAND);
function SnackRedpoint(s: IsleState) { const w = SnackWindow(); return SnackBuilt(s) && w.open && s.snackUsed !== w.key; }
export function SendSnack(socket: any) {
    const s = GetState(socket.userData);
    const w = SnackWindow();
    const on = IsEventOpen(BANNER) && SnackBuilt(s);
    Send(socket, CmdID.activity.sopensnackshop, Def('sopensnackshop').Marshal({
        isOpen: on && w.open ? 1 : 0, leftTime: on ? BigInt(Math.max(1000, w.left)) : -1n, waiter: 0, snack: Number(SnackOf()?.id) || 0,
        used: w.open && s.snackUsed === w.key ? 1 : 0,
    }));
}
export async function HaveSnack(socket: any) {
    const s = GetState(socket.userData);
    const w = SnackWindow();
    let err: string | null = null;
    if (!IsEventOpen(BANNER)) err = 'событие сейчас не идёт';
    else if (!SnackBuilt(s)) err = 'ларёк ещё не построен';
    else if (!w.open) err = 'ларёк сейчас закрыт';
    else if (s.snackUsed === w.key) err = 'уже поели';
    if (!err) {
        const max = Number(socket.userData.PlayerInfo?.UserInfo?.strengthLimit) || 240;
        const n = Number(SnackOf()?.apNums);
        const ap = n === -1 ? max : n === -2 ? Math.ceil(max / 2) : n || 0;
        s.snackUsed = w.key;
        if (ap > 0) {
            require('../Spirit/Spirit').AddSpirit(socket.userData, ap);
            if (!socket.offline) await require('../../../server/import/item/sresspirit').default(socket);
        }
        console.log(`[Isle Adventure] ${socket.userData.PlayerInfo.UserInfo.userid}: еда ${SnackOf()?.id} — энергия +${ap}`);
    } else console.log(`[Isle Adventure] еда отклонена: ${err}`);
    SendSnack(socket);
    return err;
}

// ---------- маски (Display Rack) ----------
const MaskState = (s: IsleState, id: number) => Math.max(0, Math.min(2, Number(s.masks[id]) || 0));
export function SendMasks(socket: any) {
    const s = GetState(socket.userData);
    const D = Def('sgetdisplayroominfo');
    D.DefaultData.masks = [];
    Send(socket, CmdID.activity.sgetdisplayroominfo, D.Marshal({ masks: [...Masks.keys()].map(id => [id, MaskState(s, id)] as [number, number]) }));
}
export async function OperateMask(socket: any, mask: number, operate: number) {
    const s = GetState(socket.userData);
    const m = Masks.get(mask);
    let err: string | null = null;
    const cur = MaskState(s, mask);
    if (!m) err = `нет маски ${mask}`;
    else if (!IsBuilt(s, 8)) err = 'витрины ещё нет';
    else if (operate === 1) {
        if (cur !== 0) err = 'маска уже открыта';
        else if (!(await Pay(socket, (m.itemID || []).map((id: number, i: number) => [Number(id), Number(m.itemNum?.[i]) || 0])))) err = 'не хватает материалов';
        else s.masks[mask] = 1;
    } else if (operate === 2 || operate === 0) {
        if (cur === 0) err = 'маска не открыта';
        else s.masks[mask] = operate === 2 ? 2 : 1;
    } else err = `неизвестное действие ${operate}`;
    Send(socket, CmdID.activity.soperatemask, Def('soperatemask').Marshal({ result: err ? 0 : 1, mask, state: MaskState(s, mask) }));
    console.log(`[Isle Adventure] маска ${mask} (${operate}): ${err || 'состояние ' + MaskState(s, mask)}`);
}
const WornMasks = (s: IsleState) => [...Masks.keys()].filter(id => MaskState(s, id) === 2);

// ---------- бои ----------
export function BattleOf(fid: number) {
    const b = Battles.get(Number(Funcs.get(Number(fid))?.battleID));
    return b && Number(b.battleid) ? { battleId: Number(b.battleid), sceneId: Number(b.battlesceneid), spirit: Number(b.spirit) || 0, cfg: b } : null;
}
export const IsIsleBattle = (fid: number) => !!BattleOf(fid) && Funcs.has(Number(fid));
const LineupRoles = (user: any, lineupId: number): number[] =>
    ((user.PlayerInfo?.Lineups || []).find((l: any) => l.id == lineupId)?.roles || []).map(([, r]: any) => Number(r)).filter((r: number) => r > 0);
// бой открыт на участке сейчас (у арбузов — уровень площадки)
function Available(s: IsleState, fid: number) {
    const l = LandOfFunc.get(fid);
    return !!l && LandEvents(s, l).event.includes(fid);
}
function StartDenied(user: any, fid: number): string | null {
    const s = GetState(user);
    const b = BattleOf(fid);
    if (!b) return 'нет такого боя';
    if (!IsEventOpen(BANNER)) return 'событие сейчас не идёт (панель → События)';
    if (!Available(s, fid)) return 'бой сейчас закрыт';
    if (b.spirit > 0) {
        require('../Spirit/Spirit').UpdateSpirit(user);
        if ((Number(user.PlayerInfo.SpiritInfo?.spirit) || 0) < b.spirit) return 'не хватает энергии';
    }
    return null;
}
// Начало боя (cbattlestart 10). null — нельзя.
export async function BattleStart(socket: any, fid: number, lineupId: number) {
    const s = GetState(socket.userData);
    const why = StartDenied(socket.userData, fid);
    if (why) { console.log(`[Isle Adventure] бой ${fid} отклонён: ${why}`); return null; }
    const b = BattleOf(fid)!;
    if (b.spirit > 0) {
        require('../Spirit/Spirit').AddSpirit(socket.userData, -b.spirit);
        if (!socket.offline) await require('../../../server/import/item/sresspirit').default(socket);
    }
    if (lineupId && lineupId !== 5001) s.lastLineup = lineupId; // 5001 — отряд автоисследования
    socket.isleBattle = { fid, lineupId, started: Date.now() };
    return b;
}
// Надетые маски — усиления всех боёв события
export function BattleBuffs(user: any) { return WornMasks(GetState(user)).map(id => ({ id: MASK_BUFF[id], num: 1 })).filter(b => b.id); }

const Pairs = (a: any[], b: any[]): [number, number][] => (a || []).map((id: any, i: number) => [Number(id), Number(b?.[i]) || 0] as [number, number]).filter(([id, n]) => id > 0 && n > 0);
// Награда за победу: первая победа + материалы (с бонусом масок «Collection» и кукол события) + возможная добыча
export function BattleRewards(user: any, fid: number, lineupId: number): [number, number][] {
    const s = GetState(user);
    const b = BattleOf(fid);
    const f = Funcs.get(Number(fid));
    if (!b || !f || f.type === T.MELON) return [];
    const out: [number, number][] = [];
    if (!s.cleared.includes(fid)) out.push(...Pairs(b.cfg.firstItems, b.cfg.firstItemNums));
    if (f.type !== T.FREE) return out;
    const set = Settings();
    const team = new Set(LineupRoles(user, lineupId));
    const masks = WornMasks(s).filter(id => COLLECTION_MASKS.includes(id)).length * 5;
    for (const [id] of Pairs(b.cfg.sureDropItems, b.cfg.sureDropItemsNums)) {
        let n = b.spirit * (id === MANA ? Number(set.manaPerSpirit ?? 500) : Number(set.dropPerSpirit ?? 2));
        if (MATERIALS.includes(id)) {
            const bonus = masks + Boost.filter(x => team.has(Number(x.roleid)) && (x.boostcoin || []).includes(id)).reduce((a, x) => a + (Number(x.boostpercentage) || 0), 0);
            n = Math.round(n * (100 + bonus) / 100);
        }
        if (n > 0) out.push([id, n]);
    }
    for (const [id, n] of Pairs(b.cfg.mayDropItems, b.cfg.mayDropItemsNums)) if (Math.random() < 0.5) out.push([id, n]);
    return out;
}

// Конец боя (cbattleend 10): отметки, собранное для заданий, рекорд арбуза. Возвращает награду для окна итогов.
// Обновление участков и заданий уходит здесь — до sbattleend.
export function BattleEnd(socket: any, fid: number, won: boolean, damage: number, roles: any): [number, number][] {
    const s = GetState(socket.userData);
    const f = Funcs.get(Number(fid));
    const b = socket.isleBattle;
    socket.isleBattle = null;
    if (!f) return [];
    if (f.type === T.MELON) { MelonEnd(socket, fid, damage, roles); return []; }
    if (!won) return [];
    const lineupId = Number(b?.lineupId) || Number(socket.userData.BattleInfo?.DungeonInfo?.lineupId) || 0;
    const items = BattleRewards(socket.userData, fid, lineupId);
    const before = Constructions(s);
    if (!s.cleared.includes(fid)) s.cleared.push(fid);
    if (!s.done.includes(fid)) s.done.push(fid);
    for (const [id, n] of items) if (MATERIALS.includes(id)) s.collected[id] = (Number(s.collected[id]) || 0) + n;
    SendChanges(socket, before);
    console.log(`[Isle Adventure] бой ${fid} выигран, награда ${JSON.stringify(items)}`);
    return items;
}
// Автоисследование пройденного ресурсного боя (Battle/AutoExplore.ts)
export function CanAutoExplore(user: any, fid: number) {
    const f = Funcs.get(Number(fid));
    const s = GetState(user);
    return !!f && f.type === T.FREE && s.cleared.includes(Number(fid)) && IsEventOpen(BANNER) && Available(s, Number(fid));
}

// ---------- арбузы ----------
const MelonOf = (s: IsleState, id: number): MelonRec | null => s.melons[id] || null;
function MelonEnd(socket: any, fid: number, damage: number, roles: any) {
    const s = GetState(socket.userData);
    const m = Melons.get(fid);
    const old = MelonOf(s, fid);
    const dmg = Math.max(0, Math.round(Number(damage) || 0));
    const rec: MelonRec = {
        damage: Math.max(dmg, old?.damage || 0), award: old?.award || 0, time: Date.now(),
        roleIdList: [...(roles?.roleIdList || [])], roleLvList: [...(roles?.roleLvList || [])], roleBreakList: [...(roles?.roleBreakList || [])],
        roleSkinList: [...(roles?.roleSkinList || [])], runeLevelList: [...(roles?.runeLevelList || [])],
    };
    if (old && dmg <= old.damage) Object.assign(rec, { time: old.time, roleIdList: old.roleIdList, roleLvList: old.roleLvList, roleBreakList: old.roleBreakList, roleSkinList: old.roleSkinList, runeLevelList: old.runeLevelList });
    if (!rec.award && m && rec.damage >= Number(m.targetDamage)) rec.award = 1;
    s.melons[fid] = rec;
    console.log(`[Isle Adventure] арбуз ${fid}: урон ${dmg}, рекорд ${rec.damage}${rec.award === 1 ? ' — награда доступна' : ''}`);
}
const Uid = (user: any) => Number(user.PlayerInfo.UserInfo.userid);
function AllUsers(self: any): any[] {
    const pool = require('../../../index').default?.AccountData as Record<string, any>;
    if (!pool) return [self];
    const F = require('../Friends/Friends');
    const out: any[] = [];
    for (const acc of Object.keys(pool || {})) {
        const id = pool[acc]?.PlayerInfo?.UserInfo?.userid;
        if (id !== undefined) out.push(F.FindUser(id) || pool[acc]);
    }
    return out;
}
function MelonRanking(self: any, id: number) {
    const users = AllUsers(self).filter(u => Uid(u) !== Uid(self)); // сам игрок — по своим живым данным
    users.push(self);
    const list = users.map(user => ({ user, rec: user?.PlayerInfo?.UserInfo?.isleAdventure?.melons?.[id] as MelonRec })).filter(e => e.rec && e.rec.damage > 0);
    list.sort((a, b) => b.rec.damage - a.rec.damage || a.rec.time - b.rec.time);
    return list;
}
export function SendMelons(socket: any) {
    const s = GetState(socket.userData);
    const D = Def('sopenwatermelonbosspanel', 'battle');
    D.DefaultData.bosses = [];
    const bosses = [...Melons.keys()].map(id => {
        const r = MelonOf(s, id);
        const rank = r ? MelonRanking(socket.userData, id).findIndex(e => Uid(e.user) === Uid(socket.userData)) + 1 : 0;
        return { id, status: r ? 1 : 0, damage: BigInt(r?.damage || 0), rank: rank > 0 ? rank : -1, awardStatue: r?.award || 0 };
    });
    Send(socket, CmdID.battle.sopenwatermelonbosspanel, D.Marshal({ bosses }));
}
export async function ReceiveMelonReward(socket: any, id: number) {
    const s = GetState(socket.userData);
    const m = Melons.get(id), r = MelonOf(s, id);
    const items: [number, number][] = [];
    if (m && r && r.award === 1) { r.award = 2; items.push([Number(m.itemId), Number(m.itemNum)]); }
    const infos = items.length ? (await AddItem(socket, items, true)).AddItemInfos : [];
    const D = Def('sreceivewatermelonreward', 'ranking');
    D.DefaultData.items = [];
    Send(socket, CmdID.ranking.sreceivewatermelonreward, D.Marshal({ id, items: infos }));
    console.log(`[Isle Adventure] награда арбуза ${id}: ${items.length ? JSON.stringify(items) : 'нечего получать'}`);
}
const BaseUser = (user: any) => {
    const u = user.PlayerInfo.UserInfo;
    return { userId: BigInt(u.userid), userName: String(u.username || ''), avatarId: Number(u.avatarId) || 0, frameId: Number(u.frameId) || 0, userLv: Number(u.userlevel) || 1, showBadges: [], spiritvip: 0, iplocaladdr: '' };
};
const Panel = (r: MelonRec | null) => ({
    damage: Math.min(2147483647, r?.damage || 0), power: 0, roleIdList: r?.roleIdList || [], roleLvList: r?.roleLvList || [],
    roleBreakList: r?.roleBreakList || [], roleSkinList: r?.roleSkinList || [], runeLevelList: r?.runeLevelList || [],
});
export function SendRanking(socket: any, id: number) {
    const list = MelonRanking(socket.userData, id);
    const ranking = list.slice(0, 200).map((e, i) => ({ rank: i + 1, watermelonPanelData: Panel(e.rec), baseUserData: BaseUser(e.user) }));
    const mine = ranking.find(r => Number(r.baseUserData.userId) === Uid(socket.userData));
    const own = MelonOf(GetState(socket.userData), id);
    const D = Def('swatermelonchallengeranking', 'ranking');
    D.DefaultData.ranking = [];
    Send(socket, CmdID.ranking.swatermelonchallengeranking, D.Marshal({
        id, ranking, personRank: mine || { rank: own ? -1 : -2, watermelonPanelData: Panel(own), baseUserData: BaseUser(socket.userData) },
    }));
}
// команда из рейтинга (ranking_cuserlineupdata, rankType 8, rankId — арбуз)
export function LineupFor(user: any, rankId: number): number[] { return user?.PlayerInfo?.UserInfo?.isleAdventure?.melons?.[rankId]?.roleIdList || []; }

// ---------- магазин Beach Stand (26) ----------
export const ShopLevel = (user: any) => LevelOf(GetState(user), SHOP_LAND);

// ---------- запрос игры: событие на участке ----------
export async function OnEvent(socket: any, constructionID: number, eventID: number, lineupID: number): Promise<string | null> {
    const s = GetState(socket.userData);
    const f = Funcs.get(eventID);
    if (!f) { Reply(socket, 0, constructionID, eventID); return `нет события ${eventID}`; }
    if (!IsEventOpen(BANNER)) { Reply(socket, 0, constructionID, eventID); return 'событие сейчас не идёт (панель → События)'; }
    if (f.type === T.BATTLE || f.type === T.FREE || f.type === T.MELON) {
        const b = BattleOf(eventID);
        const why = StartDenied(socket.userData, eventID);
        if (!b || why) { Reply(socket, 0, constructionID, eventID); return `бой ${eventID}: ${why || 'нет боя'}`; }
        const CBattleStart = require('../../def/battle/cbattlestart').default;
        CBattleStart.DefaultData.lineup = [];
        const raw = CBattleStart.Marshal({ battleType: BATTLE_TYPE, id: eventID, battleSceneId: b.sceneId, lineupID, lineup: [] });
        await require('../../../server/packet/battle/battle_cbattlestart').default(socket, raw);
        return null;
    }
    if (!Available(s, eventID)) { Reply(socket, 0, constructionID, eventID); return `событие ${eventID} сейчас закрыто`; }
    const before = Constructions(s);
    switch (f.type) {
        case T.DRAMA: case T.SIDE: {
            if (!s.done.includes(eventID)) {
                s.done.push(eventID);
                const chat = Chats.get(Number(f.sectionID));
                const items = Pairs(chat?.itemID, chat?.itemNum);
                if (items.length) await AddItem(socket, items);
            }
            break;
        }
        case T.SHOP: {
            Reply(socket, 1, constructionID, eventID);
            const CGet = require('../../def/shop/cgetshopinfo').default;
            await require('../../../server/packet/shop/shop_cgetshopinfo').default(socket, CGet.Marshal({ shopId: SHOP_ID }));
            return null;
        }
        case T.DISPLAY:
            Reply(socket, 1, constructionID, eventID);
            SendMasks(socket);
            return null;
        default: break;
    }
    Reply(socket, 1, constructionID, eventID);
    SendChanges(socket, before);
    console.log(`[Isle Adventure] событие ${eventID} (тип ${f.type})`);
    return null;
}

// ---------- для панели ----------
export function ResetPlayer(user: any) {
    delete user.PlayerInfo.UserInfo.isleAdventure;
    const bought = user.PlayerInfo.UserInfo.shopBought;
    if (bought) delete bought[SHOP_ID];
    GetState(user);
}
