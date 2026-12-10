// «Chronospace Breach» (时空裂隙, в коде клиента — offlinepvp / arena) — как в игре:
//  • Сезоны по 14 дней (ctimedactivityswitch, activityLineId 4: с 2021-11-10 04:00 подряд). Оформление сезона —
//    carenaseasonconfig (6 записей, по кругу): два лагеря (factionName1/2), сюжетные диалоги, магазин 17.
//  • Вход: copenarenapanel → sopenarenapanel. Без лагеря — выбор лагеря (campselectiondialog; в первый раз —
//    вступительный диалог startDialog). ccomfirecamp → scomfirecamp + соперники.
//  • Соперники: senemylineupscell — 3 ячейки (ccellbattleinfo: бой 9001…9003, у 2-й и 3-й врагу даётся бафф,
//    награда — 8 / 10 / 15 «Chronospace Essence» 35023 за победу). Соперник — другой игрок, его 3 сильнейшие куклы.
//    crefreshenemylineups — поменять всех (3 раза в день, цена 0 / 5 / 5 Essence — carenarefreshmatchcost).
//  • Бой (cbattlestart, battleType 7) стоит 1 «Chronospace Key» 35022 (carenaapconfig.apCost). Ключи каждый день
//    в 4:00 пополняются до apLimit (5). caddarenaap — купить ключ за Essence: 3 раза в день, 5 / 8 / 10.
//  • Essence копится за сезон (pithy) и за всё время (totalPithy). Отметки сезона — carenareward (1…30),
//    дальше каждые 200 — carenaloopreward. cshowrewardprogress → sshowrewardprogress; copenreward(id, 0 = все) → sgetreward.
//  • Лагерь, собравший за сезон больше Essence, побеждает. При первом входе в новом сезоне — итоги прошлого
//    (sshowarenaresult), кнопка «продолжить» снова шлёт copenarenapanel.
//  • Рейтинг: carenaranking (0 — сезон, 1 — всё время) → sarenaranking.
// Данные игрока — UserInfo.arena (UserInfo сохраняется целиком). Суммы лагерей по сезонам — src/data/Arena.json.
import fs from 'fs';
import path from 'path';
import { CmdID } from '../../CmdID';
import CSeason from '../../excel/dungeonselect/carenaseasonconfig.json';
import CCell from '../../excel/dungeonselect/ccellbattleinfo.json';
import CAp from '../../excel/dungeonselect/carenaapconfig.json';
import CRefresh from '../../excel/dungeonselect/carenarefreshmatchcost.json';
import CReward from '../../excel/dungeonselect/carenareward.json';
import CLoop from '../../excel/dungeonselect/carenaloopreward.json';

const rows = (t: any) => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data)) as any[];
const Seasons = rows(CSeason).sort((a, b) => a.id - b.id);
const Cells = rows(CCell).sort((a, b) => a.id - b.id);
const Ap = rows(CAp)[0] || { apCost: 1, apLimit: 5, exchangeTimes: 3, exchangeScoreCost: [5, 8, 10] };
const Refresh = rows(CRefresh)[0] || { limit: 3, refreshCost: [0, 5, 5] };
const Rewards = rows(CReward).sort((a, b) => a.id - b.id);
const Loop = rows(CLoop).sort((a, b) => a.id - b.id);

export const ARENA = 7;                 // battleType
const KEY = 35022, ESSENCE = 35023;
const DAY = 24 * 3600 * 1000;
const SEASON_LEN = 14 * DAY;
const SEASON_START = new Date(2021, 10, 10, 4).getTime(); // первый сезон (4001)
const RANK_COUNT = 50;

// ---------- хранилище сумм лагерей ----------
const FILE = process.env.ARENA_FILE || path.resolve(__dirname, '../../Arena.json');
let Store: { camps: Record<string, [number, number]> } = { camps: {} };
try { if (fs.existsSync(FILE)) Store = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { console.log(`[Арена] не удалось прочитать Arena.json: ${e}`); }
let saveTimer: any = null;
function Save() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
        saveTimer = null;
        try { fs.writeFileSync(FILE + '.tmp', JSON.stringify(Store), 'utf8'); fs.renameSync(FILE + '.tmp', FILE); }
        catch (e) { console.log(`[Арена] не удалось сохранить: ${e}`); }
    }, 500);
}
const CampTotals = (season: number): [number, number] => Store.camps[season] || [0, 0];

// ---------- время ----------
function DayStart(t = Date.now()) {
    const d = new Date(t); d.setHours(4, 0, 0, 0);
    if (d.getTime() > t) d.setDate(d.getDate() - 1);
    return d.getTime();
}
function SeasonNow(t = Date.now()) {
    const idx = Math.max(0, Math.floor((t - SEASON_START) / SEASON_LEN));
    const end = SEASON_START + (idx + 1) * SEASON_LEN;
    return { seasonId: idx + 1, arenaId: Seasons[idx % Seasons.length].id, end };
}
const ArenaIdOf = (seasonId: number) => Seasons[(seasonId - 1) % Seasons.length].id;

// ---------- игроки ----------
const F = () => require('../Friends/Friends');
const def = (mod: string, n: string) => require(`../../def/${mod}/${n}`).default;
const Send = (socket: any, mod: string, name: string, data: any) => socket.send((CmdID as any)[mod][name], def(mod, name).Marshal(data));
const Msg = (socket: any, msgId: number) => Send(socket, 'notify', 'ssendmsgnotify', { msgId, parameters: [] });
const Count = (user: any, id: number) => require('../Shop/ShopConfig').GetItemCount(user, id);
const Pay = (socket: any, id: number, n: number) => require('../Item/UseItem').default(socket, id, n);
const Give = (socket: any, items: [number, number][], silent = false) => require('../Item/AddItem').default(socket, items, silent);
const Uid = (user: any) => Number(user?.PlayerInfo?.UserInfo?.userid) || 0;

function AllUsers(): any[] {
    const pool = require('../../../index').default.AccountData as Record<string, any>;
    const out: any[] = [];
    for (const acc of Object.keys(pool)) {
        const id = pool[acc]?.PlayerInfo?.UserInfo?.userid;
        if (id === undefined) continue;
        out.push(F().FindUser(id) || pool[acc]);
    }
    return out;
}

interface State {
    season: number; camp: number; entered: number[];   // entered — сезоны, где показан вступительный диалог
    total: number; wins: number; pithy: number; allPithy: number;
    gained: number[]; day: number; exchangeLeft: number; refreshLeft: number;
    enemies: { battleId: number; userId: number }[];
}
function StateOf(user: any): State {
    const u = user.PlayerInfo.UserInfo;
    if (!u.arena || typeof u.arena !== 'object') u.arena = { season: 0, camp: 0, entered: [], total: 0, wins: 0, pithy: 0, allPithy: 0, gained: [], day: 0, exchangeLeft: Ap.exchangeTimes, refreshLeft: Refresh.limit, enemies: [] };
    return u.arena;
}

// Новый день: ключи до предела, обмены и поиски заново
async function NewDay(socket: any, st: State) {
    const today = DayStart();
    if (st.day === today) return;
    st.day = today;
    st.exchangeLeft = Number(Ap.exchangeTimes) || 3;
    st.refreshLeft = Number(Refresh.limit) || 3;
    const need = (Number(Ap.apLimit) || 5) - Count(socket.userData, KEY);
    if (need > 0) await Give(socket, [[KEY, need]], true);
}

// Итоги прошлого сезона (или null), состояние переводится на текущий сезон
function SeasonResult(st: State) {
    const { seasonId } = SeasonNow();
    if (st.season === seasonId) return null;
    const prev = st.season, camp = st.camp;
    let result: any = null;
    if (prev > 0 && camp > 0) {
        const t = CampTotals(prev);
        const mine = t[camp - 1], other = t[2 - camp];
        result = {
            victory: mine >= other ? 1 : 0, arenaId: ArenaIdOf(prev), camp,
            campsResult: [[1, BigInt(t[0])], [2, BigInt(t[1])]] as [number, bigint][],
            totalNum: st.total, victoryNum: st.wins, pithy: BigInt(st.pithy), totalPithy: BigInt(st.allPithy),
            reward: [], open: 1,
        };
    }
    Object.assign(st, { season: seasonId, camp: 0, total: 0, wins: 0, pithy: 0, gained: [], enemies: [] });
    return result;
}

// ---------- соперники ----------
const Power = (r: any) => Number(r.power) || 0;
function TopRoles(user: any) {
    return [...(user?.PlayerInfo?.Roles || [])].sort((a, b) => Power(b) - Power(a)).slice(0, 3);
}
function PickEnemies(me: any, count: number, avoid: number[] = []): number[] {
    const myId = Uid(me);
    const pool = AllUsers().filter(u => Uid(u) !== myId && TopRoles(u).length > 0).map(Uid);
    if (!pool.length) return Array(count).fill(myId); // других игроков нет — «отражение» своей команды
    const out: number[] = [];
    let fresh = pool.filter(id => !avoid.includes(id));
    for (let i = 0; i < count; i++) {
        if (!fresh.length) fresh = pool.filter(id => !out.includes(id));
        if (!fresh.length) fresh = pool.slice();
        const id = fresh.splice(Math.floor(Math.random() * fresh.length), 1)[0];
        out.push(id);
    }
    return out;
}
function EnsureEnemies(me: any, st: State) {
    const valid = st.enemies.length === Cells.length && st.enemies.every(e => F().FindUser(e.userId));
    if (valid) return;
    const ids = PickEnemies(me, Cells.length);
    st.enemies = Cells.map((c, i) => ({ battleId: Number(c.battleId), userId: ids[i] }));
}
function BaseUser(user: any) {
    const ui = user?.PlayerInfo?.UserInfo || {};
    return { userId: BigInt(ui.userid || 0), userName: String(ui.username || ''), avatarId: Number(ui.avatarId) || 0, frameId: Number(ui.frameId) || 0, userLv: Number(ui.userlevel) || 1, showBadges: [] };
}
function SendEnemies(socket: any) {
    const me = socket.userData, st = StateOf(me);
    EnsureEnemies(me, st);
    const RoleForShow = require('../../../server/packet/chat/chat_clookotherinfo').RoleForShow;
    Send(socket, 'battle', 'senemylineupscell', {
        refreshTimes: st.refreshLeft,
        lineupsInfo: st.enemies.map(e => {
            const u = F().FindUser(e.userId);
            return {
                battleId: e.battleId, enemyUserData: BaseUser(u),
                enemyRoleList: TopRoles(u).map((r, i) => [i + 1, RoleForShow(u, r)]),
            };
        }),
    });
}

// ---------- протоколы ----------
export async function Open(socket: any) {
    const st = StateOf(socket.userData);
    const result = SeasonResult(st);
    await NewDay(socket, st);
    if (result) {
        console.log(`[Арена] ${Uid(socket.userData)}: итоги сезона — ${result.victory ? 'победа' : 'поражение'} лагеря ${result.camp}`);
        Send(socket, 'battle', 'sshowarenaresult', result);
        return;
    }
    const { seasonId, arenaId, end } = SeasonNow();
    const first = st.camp === 0 && !st.entered.includes(seasonId) ? 1 : 0;
    if (first) st.entered.push(seasonId);
    Send(socket, 'battle', 'sopenarenapanel', {
        waiting: 0, seasonId, arenaId, camp: st.camp, firstEnter: first,
        apAddTimes: st.exchangeLeft, leftTime: Math.max(1, Math.ceil((end - Date.now()) / DAY)),
    });
    if (st.camp) SendEnemies(socket);
}

export function ChooseCamp(socket: any, camp: number) {
    const st = StateOf(socket.userData);
    if (st.season !== SeasonNow().seasonId) SeasonResult(st);
    if (st.camp || ![1, 2].includes(camp)) return;
    st.camp = camp;
    console.log(`[Арена] ${Uid(socket.userData)}: лагерь ${camp}`);
    Send(socket, 'battle', 'scomfirecamp', { camp });
    SendEnemies(socket);
}

export function GetEnemies(socket: any) { if (StateOf(socket.userData).camp) SendEnemies(socket); }

export async function RefreshEnemies(socket: any) {
    const st = StateOf(socket.userData);
    await NewDay(socket, st);
    if (!st.camp || st.refreshLeft <= 0) return;
    const cost = Number(Refresh.refreshCost?.[Refresh.limit - st.refreshLeft]) || 0;
    if (cost > 0) {
        if (Count(socket.userData, ESSENCE) < cost) return Msg(socket, 100256);
        await Pay(socket, ESSENCE, cost);
    }
    const st2 = StateOf(socket.userData);
    st2.refreshLeft--;
    const ids = PickEnemies(socket.userData, Cells.length, st2.enemies.map(e => e.userId));
    st2.enemies = Cells.map((c, i) => ({ battleId: Number(c.battleId), userId: ids[i] }));
    SendEnemies(socket);
}

export async function AddAp(socket: any) {
    const st = StateOf(socket.userData);
    await NewDay(socket, st);
    if (st.exchangeLeft <= 0) return;
    const cost = Number(Ap.exchangeScoreCost?.[Ap.exchangeTimes - st.exchangeLeft]) || 0;
    if (Count(socket.userData, ESSENCE) < cost) return Msg(socket, 100256);
    await Pay(socket, ESSENCE, cost);
    await Give(socket, [[KEY, Number(Ap.apCost) || 1]]);
    const st2 = StateOf(socket.userData);
    st2.exchangeLeft--;
    Send(socket, 'battle', 'saddarenaap', { apAddTimes: st2.exchangeLeft });
}

// ---------- бой ----------
// Для cbattlestart: сцена, правая сторона (куклы соперника) и бафф ячейки. null — бой невозможен.
export async function BattleStart(socket: any, battleId: number) {
    const st = StateOf(socket.userData);
    const cell = Cells.find(c => Number(c.battleId) === battleId);
    const enemy = st.enemies.find(e => e.battleId === battleId);
    const other = enemy && F().FindUser(enemy.userId);
    if (!cell || !other || !st.camp) return null;
    if (Count(socket.userData, KEY) < (Number(Ap.apCost) || 1)) { Msg(socket, 100243); return null; }
    await Pay(socket, KEY, Number(Ap.apCost) || 1);
    const roles = TopRoles(other);
    const fake = { userData: { ...other, PlayerInfo: { ...other.PlayerInfo, Lineups: [{ id: -7, roles: roles.map((r, i) => [i + 1, Number(r.id)]) }] } } };
    const right = require('../Role/BuildRoleLeft').default(fake, -7);
    socket.arenaFight = { battleId, userId: enemy!.userId };
    console.log(`[Арена] ${Uid(socket.userData)}: бой ${battleId} против ${enemy!.userId}`);
    return {
        sceneId: Number(cell.battleSceneId), right,
        buffs: Number(cell.buff) ? [{ id: Number(cell.buff), num: 1 }] : [],
    };
}

// Для cbattleend: награда (Essence ячейки за победу), соперник в этой ячейке меняется
export function BattleEnd(socket: any, battleId: number, won: boolean): [number, number][] {
    const st = StateOf(socket.userData);
    const fight = socket.arenaFight;
    socket.arenaFight = null;
    if (!fight || fight.battleId !== battleId) return [];
    const cell = Cells.find(c => Number(c.battleId) === battleId);
    st.total++;
    const items: [number, number][] = [];
    if (won && cell) {
        const n = Number(cell.rewardNum) || 0;
        st.wins++; st.pithy += n; st.allPithy += n;
        if (st.camp && st.season === SeasonNow().seasonId) {
            const t = Store.camps[st.season] = CampTotals(st.season).slice() as [number, number];
            t[st.camp - 1] += n; Save();
        }
        items.push([Number(cell.rewardItem) || ESSENCE, n]);
    }
    const idx = st.enemies.findIndex(e => e.battleId === battleId);
    if (idx >= 0) st.enemies[idx].userId = PickEnemies(socket.userData, 1, st.enemies.map(e => e.userId))[0];
    console.log(`[Арена] ${Uid(socket.userData)}: бой ${battleId} — ${won ? 'победа' : 'поражение'}, сезон ${st.pithy} Essence`);
    require('./SummerBreeze').On(socket, 15); // Summer Breeze: бой Chronospace Breach
    require('./TaskShop').OnArena(socket, !!won); // Autumn Harvest: бои и победы Chronospace Breach
    if (won) require('./DreamSpiral').On(socket, 'arenaWin'); // Dream Maelstrom: поручение «победы Chronospace Breach»
    return items;
}

// ---------- награды сезона ----------
// Список отметок: 1…30 из carenareward, дальше — по кругу carenaloopreward (id 31, 32, …)
function Milestone(id: number) {
    if (id <= Rewards.length) {
        const r = Rewards[id - 1];
        return r && { score: Number(r.totalScore), item: Number(r.itemId), num: Number(r.itemNums) };
    }
    let score = Number(Rewards[Rewards.length - 1].totalScore);
    let r: any = null;
    for (let i = 1; i <= id - Rewards.length; i++) { r = Loop[(i - 1) % Loop.length]; score += Number(r.totalScore); }
    return r && { score, item: Number(r.itemId), num: Number(r.itemNums) };
}
function MaxContinue(gained: number[]) { let i = 0; while (gained.includes(i + 1)) i++; return i; }

export function ShowProgress(socket: any) {
    const st = StateOf(socket.userData);
    if (st.season !== SeasonNow().seasonId) SeasonResult(st);
    const max = MaxContinue(st.gained);
    Send(socket, 'battle', 'sshowrewardprogress', { totalPithy: BigInt(st.pithy), rewardList: st.gained.filter(id => id > max), maxContinueId: max });
}

export async function TakeReward(socket: any, process: number) {
    const st = StateOf(socket.userData);
    const ids: number[] = [];
    if (process > 0) ids.push(process);
    else for (let id = 1; ; id++) { const m = Milestone(id); if (!m || m.score > st.pithy) break; ids.push(id); }
    const done: number[] = [];
    const items = new Map<number, number>();
    for (const id of ids) {
        const m = Milestone(id);
        if (!m || m.score > st.pithy || st.gained.includes(id)) continue;
        st.gained.push(id); done.push(id);
        items.set(m.item, (items.get(m.item) || 0) + m.num);
    }
    if (!done.length) return;
    Send(socket, 'battle', 'sgetreward', { process: done });
    await Give(socket, [...items.entries()]);
    console.log(`[Арена] ${Uid(socket.userData)}: награды сезона ${done.join(',')}`);
}

// ---------- рейтинг ----------
export function Ranking(socket: any, index: number) {
    const season = SeasonNow().seasonId;
    const score = (u: any) => {
        const a = u?.PlayerInfo?.UserInfo?.arena;
        if (!a) return 0;
        return index === 1 ? Number(a.allPithy) || 0 : a.season === season ? Number(a.pithy) || 0 : 0;
    };
    const list = AllUsers().map(u => ({ u, s: score(u) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
    const myId = Uid(socket.userData);
    const myPos = list.findIndex(x => Uid(x.u) === myId);
    Send(socket, 'ranking', 'sarenaranking', {
        index,
        ranking: list.slice(0, RANK_COUNT).map((x, i) => ({ baseUserData: BaseUser(x.u), rank: i + 1, pithy: BigInt(x.s) })),
        playerRanking: { baseUserData: BaseUser(socket.userData), rank: myPos >= 0 ? myPos + 1 : 0, pithy: BigInt(score(socket.userData)) },
    });
}
