// Событие «Fool's Garden» (愚人节活动, 1 апреля 2022): баннер 85, событие 31001, вход на главном экране — тип 15.
// В клиенте — папка activity/aprilfoolsday (менеджер 15, BM_/DM_AprilFoolsDay), главное окно с тремя вкладками.
//
// Что ждёт клиент (lua-код клиента 0.2.2):
//   Вкладка «Clown's Gift» (beatjokerpage): игрок сам считает удары по клоуну (PlayerPrefs). После 20 ударов (cclowncfg 1)
//     появляется сундук — creceivebeatclownreward { times = полученных + 1 } -> sreceivebeatclownreward { times }; потом
//     ещё 50 ударов (cclowncfg 2) — вторая награда. Не больше двух в день (справка 701823).
//     ssendbeatclownactivity { state 1 — идёт, receiveTimes — получено сегодня }; sbeatclowncrossday — новый день.
//   Вкладка «Garden Party» -> окно башни (aprilfoolstowermaindialog): копия Chrono Tower, 150 этажей (ctowerfloorcfg):
//     тип 1 — сундук (copenfloorbox), 2 — сюжет (сценка cclownchatconfig, потом ccompletefloor), 3 — бой,
//     4 — босс 150 (сценка, потом бой). Кнопка «Advance» — centernextfloor -> senternextfloor { floorId } (этаж «идёт»).
//     Пройден — scompletefloor { floorId }. Предметы этажа — sreceiveactivtyitem { activityLineId 33, itemlist }
//     (клиент показывает окно, когда пришли и scompletefloor, и предметы, а у боя — ещё и конец анимации боя).
//     Бой: cstartfoolsdaybattle { battleType 2 FLOOR / 1 COPY_BATTLE, battleId } -> sendfoolsdaybattle { battleType, result }.
//     Клиент сам проигрывает бой по тем же правилам (aprilfoolstowerbattledialog.MakeBattleOpList: герои по battlesort
//     бьют по очереди, враг бьёт первого живого) и закрывает окно, если его итог не совпал с нашим — поэтому
//     итог считается здесь точно так же.
//   Герои (cclownrole): Ведьма (1), Phrygia (2, присоединяется на сюжете 2 — этаж 5), Eddine (3, сюжет 4 — этаж 25)
//     — srefreshfoolsdaysinglerole { role } + saddnewfoolsdayrole { Id }. srefreshfoolsdayroles — весь список.
//     Прокачка cupgradefoolsdayrole { Id, upgradeType 1 LEVEL / 2 WEAPON }: уровень — Mana Coin 35049
//     (cclownrolelevelup[уровень].neednum, 0 — максимум 15), оружие — талоны 35052/35053/35054 (cclownequip.itemnum).
//     Характеристики: окно героя пишет «рост за уровень growATK/growHP» и у оружия «+ addATK %» (строка 701851), значит
//     ATK = growATK × уровень × (100 + addATK) / 100, так же HP. С такими числами башня проходится ровно: этаж 150 —
//     примерно на 13 уровне героев и 9 уровне оружия.
//   Открытия (sunlockfoolsdaysfunction): этаж 10 — «Resource Stage» (COPY_BATTLE 1), этаж 15 — магазины Red Clown (2)
//     и Blue Clown (3) (справка 701934).
//   «Resource Stage» (aprilfoolstowerdungeondialog): copenfoolscopybattle -> sopenfoolscopybattle { battleInfo: bossId
//     (1 Mana Coin, 2 Red Clown Coin, 3 Blue Clown Coin), leftTimes, difficult[] } (cclowndungeo), 5 попыток в день
//     (cclownspecialcfg 2). Вернуть попытки за алмазы — cresetbattlestimes { bossId } -> srefreshbattlestimes { bossId,
//     resetConfigId — номер следующего сброса за день (цена cclowndungeonrefresh), leftTimes }.
//   sopenfoolsdayactivity { state, endTime, floorId, floorState 0 идёт / 1 пройден, functionId[], resetConfigId,
//     closeOthers 0 — башня и подземелье открыты }.
//   Магазины: 38 «Boutique» (наборы, ниже), 39 — за Red Clown Coin (cclownshopred), 40 — за Blue Clown Coin (cclownshopblue),
//     обычные магазины (Shop/ShopConfig.ts ExtraShops). ssendfoolsshopactivity { state }, ssendfoolsredpoint { [1] } —
//     красная точка, пока не взят бесплатный набор.
//   «Boutique» (shopmainpage, то же окно, что у Summer Breeze): по справке 701825 — Basic Prank Box бесплатно раз в день
//     (csugarshopopen 62–75, картинка — предметы 31338–31344), Advanced Prank Box — раз в день (topup 1700054, подарок
//     31345), Deluxe Prank Box — раз за событие, «Large Soul Cryolite и много материалов» (1700055, подарок 31349).
//
// Чего в клиенте нет (было только на сервере) — выбрано здесь, меняется в settings/events.json → foolsGarden:
//   box ([[35052,30],[35053,30],[35054,30]] — 45 сундуков дают ровно столько талонов, сколько нужно на всё оружие),
//   battle ([[35049,50]] — за победу на этаже), boss ([[35049,200],[35001,100]]),
//   dungeon { 1: [40,80,120] Mana Coin, 2: Red, 3: Blue по сложностям }, clown ([[[35049,50],[35002,10000]], [[35049,100],[35001,20]]]),
//   packs { free, advanced, deluxe, priceAdvanced, priceDeluxe }.
// Игрок: PlayerInfo.UserInfo.foolsGarden = { key, floor, floorState, roles {Id: [уровень, оружие]}, functions[], day,
//   clown, left {bossId: попыток}, resets, packs {day, free, advanced, deluxe} }.
import { CmdID } from '../../CmdID';
import AddItem from '../Item/AddItem';
import UseItem from '../Item/UseItem';
import { GetItemCount } from '../Shop/ShopConfig';
import { IsEventOpen, GetEvents, LeftMs } from './Events';

export const BANNER = 85;
export const SHOP = 38, RED_SHOP = 39, BLUE_SHOP = 40;
export const MANA = 35049, RED = 35050, BLUE = 35051;
const DIAMOND = 35001, GOLD = 35002, SOULS = 30077, USD = 5;
const FOOLSDAY_LINE = 33;
export const FN = { COPY: 1, RED: 2, BLUE: 3 };
export const BT = { COPY: 1, FLOOR: 2 };
export const FT = { BOX: 1, STORY: 2, BATTLE: 3, BOSS: 4 };
const DAY = 86400000, RESET_HOUR = 4;

const rows = (p: string): any[] => { const d = require(p).Data; return ((Array.isArray(d) ? d : Object.values(d)) as any[]).sort((a, b) => a.id - b.id); };
export const Floors: any[] = rows('../../excel/activity/ctowerfloorcfg.json');
const RoleRows: any[] = rows('../../excel/activity/cclownrole.json');
const LevelRows: any[] = rows('../../excel/activity/cclownrolelevelup.json');
const EquipRows: any[] = rows('../../excel/activity/cclownequip.json');
const DungeonRows: any[] = rows('../../excel/activity/cclowndungeo.json');
const RefreshRows: any[] = rows('../../excel/activity/cclowndungeonrefresh.json');
const ClownRows: any[] = rows('../../excel/activity/cclowncfg.json');
const Special = (id: number) => String(rows('../../excel/activity/cclownspecialcfg.json').find(r => r.id === id)?.Value ?? '');
export const MAX_TIMES = Number(Special(2)) || 5;
const LAST_FLOOR = Floors[Floors.length - 1]?.id || 150;
// кто присоединяется после сюжета (номер сценки — parameter этажа) и что открывается после этажа
const JOIN_AFTER_STORY: Record<number, number> = { 2: 2, 4: 3 };
const UNLOCK_AFTER_FLOOR: Record<number, number[]> = { 10: [FN.COPY], 15: [FN.RED, FN.BLUE] };

// ---------- настройки ----------
export function Settings(): any { return (GetEvents() as any).foolsGarden || {}; }
type Items = [number, number][];
const Pairs = (v: any, def: Items): Items => Array.isArray(v) && v.length && v.every(p => Array.isArray(p) && p.length === 2)
    ? v.map((p: any) => [Number(p[0]), Number(p[1])] as [number, number]).filter(([id, n]) => id > 0 && n > 0) : def;
const DEFAULTS = {
    box: [[35052, 30], [35053, 30], [35054, 30]] as Items,
    battle: [[MANA, 50]] as Items,
    boss: [[MANA, 200], [DIAMOND, 100]] as Items,
    dungeon: { 1: [40, 80, 120], 2: [40, 80, 120], 3: [40, 80, 120] } as Record<number, number[]>,
    clown: [[[MANA, 50], [GOLD, 10000]], [[MANA, 100], [DIAMOND, 20]]] as Items[],
    free: [[MANA, 30], [GOLD, 10000]] as Items,
    advanced: [[DIAMOND, 60], [MANA, 100], [GOLD, 30000]] as Items,
    deluxe: [[SOULS, 1], [MANA, 500], [35052, 100], [35053, 100], [35054, 100], [GOLD, 100000]] as Items,
};
const DUNGEON_COIN: Record<number, number> = { 1: MANA, 2: RED, 3: BLUE };
export function BoxItems() { return Pairs(Settings().box, DEFAULTS.box); }
export function BattleItems(floor: number) { return floor === LAST_FLOOR ? Pairs(Settings().boss, DEFAULTS.boss) : Pairs(Settings().battle, DEFAULTS.battle); }
export function DungeonItems(row: any): Items {
    const d = Settings().dungeon?.[row.dungeontype];
    const list = Array.isArray(d) && d.length === 3 && d.every((n: any) => Number(n) >= 0) ? d.map(Number) : DEFAULTS.dungeon[row.dungeontype] || [0, 0, 0];
    const n = list[row.dungeondifficulty - 1] || 0;
    return n > 0 ? [[DUNGEON_COIN[row.dungeontype], n]] : [];
}
export function ClownItems(times: number): Items {
    const c = Settings().clown;
    return Pairs(Array.isArray(c) ? c[times - 1] : undefined, DEFAULTS.clown[times - 1] || []);
}
function PackConf() {
    const p = Settings().packs || {};
    return {
        free: Pairs(p.free, DEFAULTS.free), advanced: Pairs(p.advanced, DEFAULTS.advanced), deluxe: Pairs(p.deluxe, DEFAULTS.deluxe),
        priceAdvanced: Number(p.priceAdvanced) > 0 ? Number(p.priceAdvanced) : 99,
        priceDeluxe: Number(p.priceDeluxe) > 0 ? Number(p.priceDeluxe) : 1999,
    };
}

// ---------- время ----------
const TzMs = (t: number) => -new Date(t).getTimezoneOffset() * 60000;
const DayKey = (t: number) => Math.floor((t + TzMs(t) - RESET_HOUR * 3600000) / DAY);
const DayStart = (key: number) => { const t = key * DAY + RESET_HOUR * 3600000; return t - TzMs(t); };
const StartSec = () => Number(GetEvents().events?.[BANNER]?.start) || 0;
// день события (у события без даты — по календарю): номер бесплатного набора дня
const DayIndex = (now = Date.now()) => StartSec() ? Math.max(0, DayKey(now) - DayKey(StartSec() * 1000)) : DayKey(now);
const LeftToday = (now = Date.now()) => BigInt(Math.max(1000, DayStart(DayKey(now) + 1) - now));
export const IsOpen = () => IsEventOpen(BANNER);

// ---------- игрок ----------
export interface FoolsState {
    key: number; floor: number; floorState: number; roles: Record<string, [number, number]>; functions: number[];
    day: number; clown: number; left: Record<string, number>; resets: number;
    packs: { day: number; free: number; advanced: number; deluxe: number };
}
function Fresh(key: number): FoolsState {
    return { key, floor: 1, floorState: 0, roles: { 1: [1, 1] }, functions: [], day: 0, clown: 0, left: {}, resets: 0,
        packs: { day: 0, free: 0, advanced: 0, deluxe: 0 } };
}
export function GetState(user: any): FoolsState {
    const info = user.PlayerInfo.UserInfo;
    const key = StartSec();
    if (!info.foolsGarden || typeof info.foolsGarden !== 'object' || info.foolsGarden.key !== key) info.foolsGarden = Fresh(key);
    const s: FoolsState = info.foolsGarden;
    const today = DayKey(Date.now());
    if (s.day !== today) { s.day = today; s.clown = 0; s.left = {}; s.resets = 0; }
    if (s.packs.day !== today) { s.packs.day = today; s.packs.free = 0; s.packs.advanced = 0; }
    return s;
}
export function ResetPlayer(user: any) { delete user.PlayerInfo.UserInfo.foolsGarden; }
const UserId = (socket: any) => socket.userData?.PlayerInfo?.UserInfo?.userid;
const Send = (socket: any, name: string, data: any) =>
    socket.send((CmdID as any).activity[name], require(`../../def/activity/${name}`).default.Marshal(data));

// ---------- герои ----------
const EquipRow = (equipid: number, lv: number) => EquipRows.find(r => r.equipid === equipid && r.level === lv);
export function RoleInfo(id: number, lv: number, weapon: number) {
    const r = RoleRows.find(x => x.id === id);
    const e = EquipRow(r?.equipid, weapon);
    const stat = (grow: number, add: number) => Math.floor(grow * lv * (100 + (Number(add) || 0)) / 100);
    return { Id: id, roleLv: lv, weaponLv: weapon, attack: stat(Number(r?.growATK) || 0, e?.addATK), blood: stat(Number(r?.growHP) || 0, e?.addHP) };
}
export const Roles = (s: FoolsState) => Object.entries(s.roles).map(([id, [lv, w]]) => RoleInfo(Number(id), lv, w)).sort((a, b) => a.Id - b.Id);

// бой как в клиенте (aprilfoolstowerbattledialog.MakeBattleOpList): 1 — победа, 0 — поражение
export function Fight(s: FoolsState, enemyHP: number, enemyATK: number): number {
    let q = Roles(s).map(r => ({ attack: r.attack, blood: r.blood, sort: Number(RoleRows.find(x => x.id === r.Id)?.battlesort) || 0 }))
        .sort((a, b) => a.sort - b.sort);
    if (!q.length) return 0;
    let hp = enemyHP;
    for (let round = 0; round < 100000; round++) {
        for (const v of q) { hp -= v.attack; if (hp <= 0) return 1; }
        q[0].blood -= enemyATK;
        q = q.filter(v => v.blood > 0);
        if (!q.length) return 0;
    }
    return 0;
}

// ---------- отправка состояния ----------
function DungeonList(s: FoolsState) {
    const types = [...new Set(DungeonRows.map(r => r.dungeontype))].sort((a, b) => a - b);
    return types.map(t => ({
        bossId: t, leftTimes: Left(s, t),
        difficult: DungeonRows.filter(r => r.dungeontype === t).map(r => r.dungeondifficulty).sort((a, b) => a - b),
    }));
}
const Left = (s: FoolsState, bossId: number) => s.left[bossId] ?? MAX_TIMES;
const ResetConfigId = (s: FoolsState) => Math.min(RefreshRows.length || 1, s.resets + 1);
export function SendActivity(socket: any) {
    const open = IsOpen();
    const s = GetState(socket.userData);
    const left = LeftMs(BANNER);
    Send(socket, 'sopenfoolsdayactivity', {
        state: open ? 1 : 0, endTime: BigInt(open && left > 0 ? Date.now() + left : 0),
        floorId: s.floor, floorState: s.floorState, functionId: s.functions.slice(), resetConfigId: ResetConfigId(s),
        closeOthers: open ? 0 : 1,
    });
    Send(socket, 'srefreshfoolsdayroles', { roles: Roles(s) });
}
export function OnLogin(socket: any) {
    try {
        const open = IsOpen();
        const s = GetState(socket.userData);
        Send(socket, 'ssendbeatclownactivity', { state: open ? 1 : 0, receiveTimes: s.clown });
        Send(socket, 'ssendfoolsshopactivity', { state: open ? 1 : 0 });
        if (open && !s.packs.free) Send(socket, 'ssendfoolsredpoint', { redpoint: [1] });
        SendActivity(socket);
    } catch (e) { console.log("[Fool's Garden] ошибка при входе:", e); }
}

// ---------- «Clown's Gift» ----------
export async function ReceiveClown(socket: any, times: number) {
    const s = GetState(socket.userData);
    if (!IsOpen() || times !== s.clown + 1 || times > ClownRows.length) {
        console.log(`[Fool's Garden] награда клоуна ${times} отклонена (получено ${s.clown})`);
        Send(socket, 'ssendbeatclownactivity', { state: IsOpen() ? 1 : 0, receiveTimes: s.clown });
        return;
    }
    s.clown = times;
    const items = ClownItems(times);
    if (items.length) await AddItem(socket, items);
    Send(socket, 'sreceivebeatclownreward', { times });
    console.log(`[Fool's Garden] ${UserId(socket)}: награда клоуна ${times} → ${JSON.stringify(items)}`);
}

// ---------- башня ----------
const FloorRow = (id: number) => Floors.find(f => f.id === id);
async function GiveFloorItems(socket: any, items: Items) {
    if (!items.length) return;
    await AddItem(socket, items, true);
    Send(socket, 'sreceiveactivtyitem', { activityLineId: FOOLSDAY_LINE,
        itemlist: items.map(([id, n]) => ({ gain: 0, id, itemtype: 1, bagtype: 0, number: n, delTime: [] as bigint[] })) });
}
// этаж пройден: scompletefloor, предметы, новые герои и открытия
async function CompleteFloor(socket: any, f: any, items: Items) {
    const s = GetState(socket.userData);
    s.floorState = 1;
    Send(socket, 'scompletefloor', { floorId: f.id });
    await GiveFloorItems(socket, items);
    const st = GetState(socket.userData);
    if (f.type === FT.STORY && JOIN_AFTER_STORY[f.parameter] && !st.roles[JOIN_AFTER_STORY[f.parameter]]) {
        const id = JOIN_AFTER_STORY[f.parameter];
        st.roles[id] = [1, 1];
        Send(socket, 'srefreshfoolsdaysinglerole', { role: RoleInfo(id, 1, 1) });
        Send(socket, 'saddnewfoolsdayrole', { Id: id });
    }
    for (const fn of UNLOCK_AFTER_FLOOR[f.id] || []) {
        if (st.functions.includes(fn)) continue;
        st.functions.push(fn);
        Send(socket, 'sunlockfoolsdaysfunction', { functionId: fn });
    }
    console.log(`[Fool's Garden] ${UserId(socket)}: этаж ${f.id} пройден${items.length ? ' → ' + JSON.stringify(items) : ''}`);
}
const TowerOpen = () => IsOpen();
export function EnterNext(socket: any) {
    const s = GetState(socket.userData);
    if (!TowerOpen() || s.floorState !== 1 || s.floor >= LAST_FLOOR) {
        console.log(`[Fool's Garden] переход на следующий этаж отклонён (этаж ${s.floor}, состояние ${s.floorState})`);
        return;
    }
    s.floor += 1; s.floorState = 0;
    Send(socket, 'senternextfloor', { floorId: s.floor });
}
// сундук (copenfloorbox) и сюжет (ccompletefloor)
export async function FinishEvent(socket: any, floorId: number, type: number) {
    const s = GetState(socket.userData);
    const f = FloorRow(floorId);
    if (!TowerOpen() || !f || floorId !== s.floor || s.floorState !== 0 || f.type !== type) {
        console.log(`[Fool's Garden] этаж ${floorId} (тип ${type}) отклонён: сейчас ${s.floor}/${s.floorState}`);
        return;
    }
    await CompleteFloor(socket, f, type === FT.BOX ? BoxItems() : []);
}
export async function StartBattle(socket: any, battleType: number, battleId: number) {
    const s = GetState(socket.userData);
    if (!TowerOpen()) return;
    if (battleType === BT.FLOOR) {
        const f = FloorRow(battleId);
        if (!f || battleId !== s.floor || s.floorState !== 0 || (f.type !== FT.BATTLE && f.type !== FT.BOSS)) {
            console.log(`[Fool's Garden] бой на этаже ${battleId} отклонён: сейчас ${s.floor}/${s.floorState}`);
            return;
        }
        const result = Fight(s, Number(f.enemyHP), Number(f.enemyATK));
        Send(socket, 'sendfoolsdaybattle', { battleType, result });
        if (result) await CompleteFloor(socket, f, BattleItems(f.id));
        else console.log(`[Fool's Garden] ${UserId(socket)}: бой на этаже ${f.id} проигран`);
        return;
    }
    if (battleType === BT.COPY) {
        const row = DungeonRows.find(r => r.id === battleId);
        if (!row || !s.functions.includes(FN.COPY) || Left(s, row.dungeontype) <= 0) {
            console.log(`[Fool's Garden] бой подземелья ${battleId} отклонён`);
            return;
        }
        s.left[row.dungeontype] = Left(s, row.dungeontype) - 1;
        const result = Fight(s, Number(row.enemyHP), Number(row.enemyATK));
        Send(socket, 'sendfoolsdaybattle', { battleType, result });
        Send(socket, 'srefreshbattlestimes', { bossId: row.dungeontype, resetConfigId: ResetConfigId(s), leftTimes: Left(s, row.dungeontype) });
        const items = result ? DungeonItems(row) : [];
        await GiveFloorItems(socket, items);
        console.log(`[Fool's Garden] ${UserId(socket)}: подземелье ${row.id} — ${result ? 'победа ' + JSON.stringify(items) : 'поражение'}`);
    }
}

// ---------- герои: прокачка ----------
export async function Upgrade(socket: any, id: number, type: number) {
    const s = GetState(socket.userData);
    const cur = s.roles[id];
    const r = RoleRows.find(x => x.id === id);
    let cost: [number, number] | null = null;
    if (cur && r && TowerOpen()) {
        if (type === 1) { const n = Number(LevelRows.find(x => x.id === cur[0])?.neednum) || 0; if (n > 0) cost = [Number(Special(3)) || MANA, n]; }
        else if (type === 2) { const e = EquipRow(r.equipid, cur[1]); if (e && Number(e.itemnum) > 0) cost = [Number(e.itemid), Number(e.itemnum)]; }
    }
    if (!cost || GetItemCount(socket.userData, cost[0]) < cost[1]) {
        console.log(`[Fool's Garden] прокачка героя ${id} (${type}) отклонена`);
        if (cur) Send(socket, 'srefreshfoolsdaysinglerole', { role: RoleInfo(id, cur[0], cur[1]) }); // клиент ждёт ответа, чтобы снова дать нажать
        return;
    }
    await UseItem(socket, cost[0], cost[1]);
    const st = GetState(socket.userData);
    const c = st.roles[id];
    if (type === 1) c[0] += 1; else c[1] += 1;
    Send(socket, 'srefreshfoolsdaysinglerole', { role: RoleInfo(id, c[0], c[1]) });
    console.log(`[Fool's Garden] ${UserId(socket)}: герой ${id} ${type === 1 ? 'уровень' : 'оружие'} → ${type === 1 ? c[0] : c[1]}`);
}

// ---------- «Resource Stage» ----------
export function OpenDungeon(socket: any) {
    const s = GetState(socket.userData);
    if (!TowerOpen() || !s.functions.includes(FN.COPY)) return;
    Send(socket, 'sopenfoolscopybattle', { battleInfo: DungeonList(s) });
}
export async function ResetTimes(socket: any, bossId: number) {
    const s = GetState(socket.userData);
    const row = RefreshRows.find(r => r.id === ResetConfigId(s));
    const ok = TowerOpen() && s.functions.includes(FN.COPY) && DungeonRows.some(r => r.dungeontype === bossId)
        && Left(s, bossId) < MAX_TIMES && row && GetItemCount(socket.userData, Number(row.item)) >= Number(row.itemnum);
    if (!ok) {
        console.log(`[Fool's Garden] сброс попыток ${bossId} отклонён`);
        if (TowerOpen()) Send(socket, 'srefreshbattlestimes', { bossId, resetConfigId: ResetConfigId(s), leftTimes: Left(s, bossId) });
        return;
    }
    await UseItem(socket, Number(row.item), Number(row.itemnum));
    const st = GetState(socket.userData);
    st.resets += 1;
    st.left[bossId] = MAX_TIMES;
    Send(socket, 'srefreshbattlestimes', { bossId, resetConfigId: ResetConfigId(st), leftTimes: MAX_TIMES });
    console.log(`[Fool's Garden] ${UserId(socket)}: попытки подземелья ${bossId} восстановлены за ${row.itemnum} × ${row.item}`);
}

// ---------- «Boutique» (магазин 38) ----------
const FREE_FIRST = 62, FREE_DAYS = 14; // csugarshopopen 62–75
const ADVANCED_GOOD = 38100, DELUXE_GOOD = 38200;
interface Pack { goodId: number; gift: number; name: number; picture: number; daily: boolean }
const ADVANCED: Pack = { goodId: ADVANCED_GOOD, gift: 31345, name: 1700054, picture: 14287, daily: true };
const DELUXE: Pack = { goodId: DELUXE_GOOD, gift: 31349, name: 1700055, picture: 14286, daily: false };
const Packs = [ADVANCED, DELUXE];
const PackItems = (p: Pack) => p.daily ? PackConf().advanced : PackConf().deluxe;
const PackPrice = (p: Pack) => p.daily ? PackConf().priceAdvanced : PackConf().priceDeluxe;
const Remain = (s: FoolsState, p: Pack) => (p.daily ? s.packs.advanced : s.packs.deluxe) ? 0 : 1;
function MixInfo(user: any, p: Pack, sortId: number) {
    const items = PackItems(p), price = PackPrice(p);
    const left = LeftMs(BANNER);
    const end = p.daily ? LeftToday() : left > 0 && left < 365 * DAY ? BigInt(left) : 0n;
    return {
        goodId: p.goodId, sortId, goodType: 11, diamondSum: 0, freeDiamondSum: 0, giftId: p.gift,
        itemId: items.map(i => i[0]), itemSum: items.map(i => i[1]), goodRemain: Remain(GetState(user), p),
        moneyType: USD, price, discount: -1, discountPrice: price, pictureId: p.picture, goodName: p.name,
        visiualEffect: 0, condition: 0, beginTime: end > 0n ? 1n : 0n, endTime: end, optionId: 0,
    };
}
function FreeInfo(user: any) {
    const items = PackConf().free;
    return {
        goodId: FREE_FIRST + DayIndex() % FREE_DAYS, sortId: 1, itemId: items[0]?.[0] || GOLD, itemSum: items[0]?.[1] || 1,
        goodRemain: GetState(user).packs.free ? 0 : 1, maxRemain: 1,
        moneyType: DIAMOND, price: 0, discount: -1, discountPrice: 0, beginTime: 1n, endTime: LeftToday(), status: 0,
    };
}
export function IsPackShop(shopId: number) { return shopId === SHOP; }
export function IsPackGood(goodId: number) { return goodId === ADVANCED_GOOD || goodId === DELUXE_GOOD; }
export function SendShop(socket: any) {
    const user = socket.userData, open = IsOpen();
    socket.send(CmdID.shop.sgetshopinfo, require('../../def/shop/sgetshopinfo').default.Marshal({
        shopId: SHOP, goods: open ? [FreeInfo(user)] : [], rmtGoods: open ? Packs.map((p, i) => MixInfo(user, p, i + 2)) : [],
    }));
}
// бесплатный Basic Prank Box: cbuyshopgood { 62+день: 1 }
export async function BuyFree(socket: any, goods: [number, number][]) {
    const s = GetState(socket.userData);
    const [goodId, count] = goods[0] || [0, 0];
    const ok = IsOpen() && goods.length === 1 && count === 1 && goodId === FREE_FIRST + DayIndex() % FREE_DAYS && !s.packs.free;
    if (ok) {
        s.packs.free = 1;
        await AddItem(socket, PackConf().free);
        console.log(`[Fool's Garden] ${UserId(socket)}: Basic Prank Box получен`);
    } else console.log(`[Fool's Garden] бесплатный набор отклонён: ${JSON.stringify(goods)}`);
    socket.send(CmdID.shop.sbuyshopgood, require('../../def/shop/sbuyshopgood').default.Marshal({
        result: ok ? 1 : 0, shopId: SHOP, refresh: ok ? [FreeInfo(socket.userData)] : [],
    }));
    socket.send(CmdID.notify.scancelloading, require('../../def/notify/scancelloading').default.Marshal({ protocolType: CmdID.shop.cbuyshopgood }));
}
// платный набор: charge.cbuydiamond (scancelloading шлёт обработчик). Как и весь платный магазин — выдаётся сразу.
export async function BuyPack(socket: any, goodId: number) {
    const p = IsOpen() ? Packs.find(x => x.goodId === goodId) : undefined;
    const reply = (result: number, info: any) => socket.send(CmdID.shop.sbuydiamondgood,
        require('../../def/shop/sbuydiamondgood').default.Marshal({ result, shopId: SHOP, refresh: info }));
    const s = GetState(socket.userData);
    if (!p || !Remain(s, p)) {
        console.log(`[Fool's Garden] набор ${goodId} отклонён`);
        reply(0, MixInfo(socket.userData, p || ADVANCED, 0));
        return;
    }
    if (p.daily) s.packs.advanced = 1; else s.packs.deluxe = 1;
    const items = PackItems(p).slice();
    await require('../Shop/PaidShop').GiveItems(socket, items);
    console.log(`[Fool's Garden] ${UserId(socket)}: набор ${p.goodId} ($${(PackPrice(p) / 100).toFixed(2)}) → ${JSON.stringify(items)}`);
    reply(1, MixInfo(socket.userData, p, Packs.indexOf(p) + 2));
}
