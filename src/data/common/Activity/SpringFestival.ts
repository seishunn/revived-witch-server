// Событие «Budding Fortune» (春节活动, Новый год 2023): баннер 63, событие 25001 (EN: 17 января – 7 февраля 2023).
// В клиенте — папка springfestival (менеджер 13, BM_/DM_SpringFestival), окно с тремя вкладками.
//
// Что ждёт клиент (lua-код клиента 0.2.2):
//   - activity.sspringactivity { state 1 — идёт, beginTime, endTime, bossReward, rankId, redPackState, shopState }
//     (redPackState / shopState: -1 — ещё не начались, 0 — закончились, 1 — идут). Без state 1 окно не открывается;
//   - вкладка «Red Envelope»: sspringredpacketactivity { state, redPacketState {0 FREE: 0/1, 1 ACTIVE: 0/1}, day } —
//     конверт за вход и конверт за 100 активности (справка 701660: «50–100 Souls», сброс в 04:00). day (1–7) —
//     день конвертов: по нему клиент раз в день показывает сценку csfblessingchat. Получить — cgetspringredpacket
//     { redPacketType } -> sgetspringredpacket { redPacketType }. Конверты идут 7 дней (справка 701676: 22–29 января);
//   - вкладка «Beast Strike» (справка 701661): части босса cbossnianpart 1–3 (Spook) и 4 (Nian). Бой стоит
//     1 «Fortune» (35043, своя энергия события: максимум 3, +1 за 240 мин — cbossnianrankap), длится 60 с; урон всех
//     игроков сбивает общее здоровье части (totalPoint). cspringbossstate -> sspringbossstate { bossList: {bossId,
//     bloodVolume (остаток здоровья ×100 %, 10000 = 100 %), state 0 закрыт / 1 идёт / 2 повержен / 3 награда
//     получена}, score — очки игрока, rank }. Части открываются по датам (17, 21, 25 января и 28-го 00:00), Nian —
//     после трёх Spook. Бой: battle.cbattlestart { battleType 12, id — часть }; после боя — sspringbattleresult
//     { bossId, stage, score } до sbattleend (окно итогов показывает очки и ступень). Очки = урон / 1000; награды
//     cbossnianpointreward — все ступени до достигнутой. Победа над частью — creceivespringbossreward { bossId }
//     (showkillBossReward). «Fortune» — sspringspirit { spirit, lefttime мс }, клиент сам спрашивает cspringspirit,
//     когда отсчёт дошёл до 0; пельмень (31279) — crecoverspringspirit { itemId }: +3 «Fortune» (cdungeonselectstrength клиента);
//   - рейтинг: ranking.csimplerank { rankType 10, rankId } -> ssimplerank; у кого больше 300 000 очков — аватар
//     «Spring Festival» (102) по почте после события (справка 701663);
//   - после события несъеденные пельмени — в Stamina Elixir 1:1 по почте (справка 701661);
//   - вкладка «Gift» — магазин 34, Activity/SpringFestivalPacks.ts.
//
// Выбрано здесь (на сервере оригинала не сохранилось или не подходит частному серверу), settings/events.json →
// springFestival: hpScale (0.1) — доля здоровья частей от оригинала (там его сбивал весь сервер);
// redPacketDay (5) — с какого дня события идут конверты; souls ([50, 100]).
//
// Общее (весь сервер): SpringFestival.json рядом с Arena.json — урон по частям за событие.
// Игрок: PlayerInfo.UserInfo.springFestival = { key, fortune, fortuneAt, score, claimed[], packets {day, free, active},
//   settled (итоги после события выданы) }.
import fs from 'fs';
import path from 'path';
import { CmdID } from '../../CmdID';
import AddItem from '../Item/AddItem';
import { IsEventOpen, EventState, GetEvents, LeftMs } from './Events';

export const BANNER = 63;
export const ACT_ID = 25001;
export const RANK_TYPE = 10; // RankType.SPRING_FESTIVAL
export const FORTUNE = 35043, DUMPLING = 31279, SOULS = 35008, ELIXIR = 31038, AVATAR = 102;
const BS = { UNLOCK: 0, PROCESS: 1, DEFEAT: 2, OPENBOX: 3 };
const FREE = 0, ACTIVE = 1;
const DAY = 86400000, HOUR = 3600000, RESET_HOUR = 4;
const SCENE_SPOOK = 20045, SCENE_NIAN = 20046; // cscene «年兽来袭-祟» / «年兽来袭-年»
// когда открывается часть, от начала события (EN: 17.01 04:00, 21.01, 25.01, 28.01 00:00)
const OPEN_AFTER = [0, 4 * DAY, 8 * DAY, 10 * DAY + 20 * HOUR];

const rows = (p: string): any[] => { const d = require(p).Data; return (Array.isArray(d) ? d : Object.values(d)) as any[]; };
export const Parts: any[] = rows('../../excel/activity/cbossnianpart.json').sort((a, b) => a.id - b.id);
const PointRewards: any[] = rows('../../excel/activity/cbossnianpointreward.json').sort((a, b) => a.id - b.id);
const Conf: any = rows('../../excel/activity/cbossnianrankap.json')[0] || { actPowerLimit: 3, PowerRecoverInterval: 240, rankForReward: 300000 };
const FORTUNE_MAX = Number(Conf.actPowerLimit) || 3;
const RECOVER_MS = (Number(Conf.PowerRecoverInterval) || 240) * 60000;
export const RANK_REWARD = Number(Conf.rankForReward) || 300000;
const BLESSING_DAYS = rows('../../excel/activity/csfblessingchat.json').length || 7;

export function Settings(): any { return (GetEvents() as any).springFestival || {}; }
const HpScale = () => Number(Settings().hpScale) > 0 ? Number(Settings().hpScale) : 0.1;
const RedPacketDay = () => Number(Settings().redPacketDay) >= 0 && Settings().redPacketDay !== undefined ? Number(Settings().redPacketDay) : 5;
function SoulsRange(): [number, number] {
    const r = Settings().souls;
    return Array.isArray(r) && Number(r[0]) > 0 && Number(r[1]) >= Number(r[0]) ? [Number(r[0]), Number(r[1])] : [50, 100];
}
export const MaxHp = (part: any) => Math.max(1, Math.round(Number(part.totalPoint) * HpScale()));

// ---------- время ----------
const StartSec = () => Number(GetEvents().events?.[BANNER]?.start) || 0;
const EndSec = () => Number(GetEvents().events?.[BANNER]?.end) || 0;
const EventKey = () => StartSec();
const TzMs = (t: number) => -new Date(t).getTimezoneOffset() * 60000;
const DayKey = (t: number) => Math.floor((t + TzMs(t) - RESET_HOUR * HOUR) / DAY);
// день события (0 — первый); у события без даты — 0
const EventDay = (now = Date.now()) => StartSec() ? DayKey(now) - DayKey(StartSec() * 1000) : 0;
// конверты: 7 дней с redPacketDay (у события без даты — всё время, день по календарю)
function RedPacketState(now = Date.now()): number {
    if (!IsEventOpen(BANNER)) return EventState(BANNER) === 'wait' ? -1 : 0;
    if (!StartSec()) return 1;
    const d = EventDay(now) - RedPacketDay();
    return d < 0 ? -1 : d < BLESSING_DAYS ? 1 : 0;
}
const RedPacketDayNo = (now = Date.now()) => StartSec() ? Math.min(BLESSING_DAYS, Math.max(1, EventDay(now) - RedPacketDay() + 1)) : ((DayKey(now) % BLESSING_DAYS) + 1);

// ---------- общее здоровье частей (весь сервер) ----------
const FILE = process.env.SPRING_FILE || path.resolve(__dirname, '../../../SpringFestival.json');
let Store: { key: number; damage: Record<string, number> } = { key: 0, damage: {} };
try { if (fs.existsSync(FILE)) Store = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { console.log(`[Budding Fortune] не удалось прочитать SpringFestival.json: ${e}`); }
let saveTimer: any = null;
function Save() {
    if (process.env.SPRING_FILE === '-') return; // проверки (story-check) — без файла
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
        saveTimer = null;
        try { fs.writeFileSync(FILE + '.tmp', JSON.stringify(Store), 'utf8'); fs.renameSync(FILE + '.tmp', FILE); }
        catch (e) { console.log(`[Budding Fortune] не удалось сохранить: ${e}`); }
    }, 500);
}
function World() {
    if (Store.key !== EventKey() || !Store.damage || typeof Store.damage !== 'object') { Store = { key: EventKey(), damage: {} }; Save(); }
    return Store;
}
export const DamageOf = (id: number) => Number(World().damage[id]) || 0;
export const Defeated = (part: any) => DamageOf(part.id) >= MaxHp(part);
// открыта ли часть сейчас (по дате; Nian — после трёх Spook)
export function PartOpen(part: any, now = Date.now()): boolean {
    if (!IsEventOpen(BANNER)) return false;
    const i = Parts.indexOf(part);
    if (StartSec() && now < StartSec() * 1000 + (OPEN_AFTER[i] ?? 0)) return false;
    if (Number(part.ifBigBoss)) return Parts.filter(p => !Number(p.ifBigBoss)).every(Defeated);
    return true;
}

// ---------- игрок ----------
export interface SpringState { key: number; fortune: number; fortuneAt: number; score: number; claimed: number[]; packets: { day: number; free: number; active: number }; settled?: number }
export function GetState(user: any): SpringState {
    const info = user.PlayerInfo.UserInfo;
    const key = EventKey();
    let s = info.springFestival;
    if (!s || typeof s !== 'object' || s.key !== key) s = info.springFestival = { key, fortune: FORTUNE_MAX, fortuneAt: Date.now(), score: 0, claimed: [], packets: {} };
    if (!Number.isFinite(s.fortune)) s.fortune = FORTUNE_MAX;
    if (!Number.isFinite(s.fortuneAt)) s.fortuneAt = Date.now();
    if (!Number.isFinite(s.score)) s.score = 0;
    if (!Array.isArray(s.claimed)) s.claimed = [];
    if (!s.packets || typeof s.packets !== 'object') s.packets = {};
    const today = DayKey(Date.now());
    if (s.packets.day !== today) s.packets = { day: today, free: 0, active: 0 };
    // «Fortune» копится: +1 за 240 мин до максимума
    const now = Date.now();
    if (s.fortune >= FORTUNE_MAX) s.fortuneAt = now;
    else {
        const n = Math.floor((now - s.fortuneAt) / RECOVER_MS);
        if (n > 0) { s.fortune = Math.min(FORTUNE_MAX, s.fortune + n); s.fortuneAt = s.fortune >= FORTUNE_MAX ? now : s.fortuneAt + n * RECOVER_MS; }
    }
    return s;
}
const Uid = (user: any) => Number(user.PlayerInfo.UserInfo.userid);
const RankId = () => Math.max(1, Math.floor(EventKey() / 86400) || 1);

// ---------- пакеты ----------
export function SendActivity(socket: any) {
    const open = IsEventOpen(BANNER);
    const P = require('../../def/activity/sspringactivity').default;
    P.DefaultData.bossReward = [];
    const shop = open ? 1 : EventState(BANNER) === 'wait' ? -1 : 0;
    socket.send(CmdID.activity.sspringactivity, P.Marshal({
        state: open ? 1 : 0, beginTime: BigInt(StartSec() * 1000), endTime: BigInt(EndSec() ? EndSec() * 1000 : Date.now() + LeftMs(BANNER)),
        bossReward: Parts.map(p => p.id), rankId: RankId(), redPackState: RedPacketState(), shopState: shop,
    }));
}
export function SendRedPackets(socket: any) {
    const s = GetState(socket.userData);
    const P = require('../../def/activity/sspringredpacketactivity').default;
    P.DefaultData.redPacketState = [];
    socket.send(CmdID.activity.sspringredpacketactivity, P.Marshal({
        state: RedPacketState() === 1 ? 1 : 0, redPacketState: [[FREE, s.packets.free ? 1 : 0], [ACTIVE, s.packets.active ? 1 : 0]], day: RedPacketState() === 1 ? RedPacketDayNo() : 0,
    }));
}
export function SendSpirit(socket: any) {
    const s = GetState(socket.userData);
    const left = s.fortune >= FORTUNE_MAX ? 0 : Math.max(1000, s.fortuneAt + RECOVER_MS - Date.now());
    socket.send(CmdID.activity.sspringspirit, require('../../def/activity/sspringspirit').default.Marshal({ spirit: s.fortune, lefttime: left }));
}
function PartState(s: SpringState, p: any) {
    if (s.claimed.includes(p.id)) return BS.OPENBOX;
    if (Defeated(p)) return BS.DEFEAT;
    return PartOpen(p) ? BS.PROCESS : BS.UNLOCK;
}
export function SendBossState(socket: any) {
    const user = socket.userData, s = GetState(user);
    const P = require('../../def/activity/sspringbossstate').default;
    P.DefaultData.bossList = [];
    const rank = Ranking(user).findIndex(e => Uid(e.user) === Uid(user)) + 1;
    socket.send(CmdID.activity.sspringbossstate, P.Marshal({
        bossList: Parts.map(p => ({ bossId: p.id, bloodVolume: Math.max(0, Math.round(10000 * (1 - DamageOf(p.id) / MaxHp(p)))), state: PartState(s, p) })),
        score: s.score, rank: rank > 0 ? rank : 0,
    }));
    const red = Parts.some(p => PartState(s, p) === BS.DEFEAT) ? 1 : 0;
    socket.send(CmdID.activity.sspringbossrewardredpoint, require('../../def/activity/sspringbossrewardredpoint').default.Marshal({ show: red }));
}

// ---------- красные конверты ----------
export async function GetRedPacket(socket: any, type: number) {
    const user = socket.userData, s = GetState(user);
    const done = type === FREE ? s.packets.free : type === ACTIVE ? s.packets.active : 1;
    // «100 активности» — дневные задания (Pray Quest); их активность сервер пока не считает
    const active = Number(user.PlayerInfo.UserInfo.dailyActive) || 0;
    if (RedPacketState() !== 1 || done || (type === ACTIVE && active < 100)) {
        console.log(`[Budding Fortune] конверт ${type} отклонён`); SendRedPackets(socket); return;
    }
    if (type === FREE) s.packets.free = 1; else s.packets.active = 1;
    const [a, b] = SoulsRange();
    const n = a + Math.floor(Math.random() * (b - a + 1));
    await AddItem(socket, [[SOULS, n]]);
    socket.send(CmdID.activity.sgetspringredpacket, require('../../def/activity/sgetspringredpacket').default.Marshal({ redPacketType: type }));
    console.log(`[Budding Fortune] ${Uid(user)}: конверт ${type === FREE ? 'за вход' : 'за активность'} — ${n} Souls`);
}

// ---------- «Fortune» и пельмени ----------
export async function Recover(socket: any, itemId: number) {
    const { GetItemCount } = require('../Shop/ShopConfig');
    // cdungeonselectstrength клиента EN: 31279 -> 35043 × 3 (в серверной таблице этой строки нет)
    const add = Number(itemId) === DUMPLING ? 3 : 0;
    if (!IsEventOpen(BANNER) || !add || GetItemCount(socket.userData, itemId) < 1) { console.log(`[Budding Fortune] пельмень ${itemId} не съеден`); SendSpirit(socket); return; }
    await require('../Item/UseItem').default(socket, itemId, 1);
    const s = GetState(socket.userData);
    s.fortune += add;
    if (s.fortune >= FORTUNE_MAX) s.fortuneAt = Date.now();
    SendSpirit(socket);
    console.log(`[Budding Fortune] ${Uid(socket.userData)}: пельмень +${add} Fortune → ${s.fortune}`);
}

// ---------- бой ----------
// cbattlestart (12): часть открыта, есть «Fortune» — списывается сразу (справка: «даже если выйти или проиграть»)
export function BattleOf(id: number) {
    const p = Parts.find(x => x.id === Number(id));
    return p ? { battleId: Number(p.battleId), sceneId: Number(p.ifBigBoss) ? SCENE_NIAN : SCENE_SPOOK } : null;
}
// лимит боя, с. Табло клиента считает от cbossnianpart.countDown, а сам бой кончается по battleDuration из cbattlestart —
// без него табло уходит в минус. По таймауту клиент шлёт «победу», урон засчитывается как обычно.
export function BattleDuration(id: number): number {
    return Number(Parts.find(x => x.id === Number(id))?.countDown) || 0;
}
export function BattleStart(socket: any, id: number): boolean {
    const p = Parts.find(x => x.id === Number(id));
    const s = GetState(socket.userData);
    const cost = Number(p?.battleCost) || 1;
    if (!p || PartState(s, p) !== BS.PROCESS || s.fortune < cost) {
        console.log(`[Budding Fortune] бой с частью ${id} отклонён (Fortune ${s.fortune})`);
        SendBossState(socket); SendSpirit(socket);
        return false;
    }
    if (s.fortune >= FORTUNE_MAX) s.fortuneAt = Date.now();
    s.fortune -= cost;
    socket.springBattle = { id: p.id };
    SendSpirit(socket);
    return true;
}
// ступень по очкам боя: 1 + сколько порогов (damage = урон) пройдено
function StageOf(id: number, damage: number) {
    const list = PointRewards.filter(r => Math.floor(r.id / 1000) === id);
    return { stage: 1 + list.filter(r => Number(r.damage) > 0 && damage >= Number(r.damage)).length, list };
}
// cbattleend (12): урон -> очки, общее здоровье, награды ступеней; sspringbattleresult уходит до sbattleend
export function BattleEnd(socket: any, id: number, damage: number): [number, number][] {
    const b = socket.springBattle;
    socket.springBattle = null;
    const p = Parts.find(x => x.id === Number(id));
    if (!p || !b || b.id !== p.id) return [];
    const dmg = Math.max(0, Math.floor(Number(damage) || 0));
    const s = GetState(socket.userData);
    const points = Math.floor(dmg / 1000);
    s.score += points;
    const w = World();
    const wasDefeated = Defeated(p);
    w.damage[p.id] = Math.min(MaxHp(p), (Number(w.damage[p.id]) || 0) + dmg);
    Save();
    const { stage, list } = StageOf(p.id, dmg);
    const items: [number, number][] = [];
    for (const r of list.slice(0, stage)) (r.battleRewardId || []).forEach((it: number, i: number) => items.push([Number(it), Number(r.battleRewardNum?.[i]) || 0]));
    socket.send(CmdID.activity.sspringbattleresult, require('../../def/activity/sspringbattleresult').default.Marshal({ bossId: p.id, stage, score: points }));
    console.log(`[Budding Fortune] ${Uid(socket.userData)}: часть ${p.id}, урон ${dmg} (${points} очков, ступень ${stage}), всего ${s.score}; здоровье ${MaxHp(p) - w.damage[p.id]}/${MaxHp(p)}${!wasDefeated && Defeated(p) ? ' — ПОВЕРЖЕНА' : ''}`);
    return items.filter(([, n]) => n > 0);
}
export async function ReceiveBossReward(socket: any, id: number) {
    const s = GetState(socket.userData);
    const p = Parts.find(x => x.id === Number(id));
    if (!p || PartState(s, p) !== BS.DEFEAT) { console.log(`[Budding Fortune] награда части ${id} отклонена`); SendBossState(socket); return; }
    s.claimed.push(p.id);
    const items = (p.showkillBossRewardId || []).map((it: number, i: number) => [Number(it), Number(p.showkillBossRewardNum?.[i]) || 0] as [number, number]).filter(([, n]: any) => n > 0);
    await AddItem(socket, items);
    socket.send(CmdID.activity.sreceivespringbossreward, require('../../def/activity/sreceivespringbossreward').default.Marshal({ bossId: p.id }));
    console.log(`[Budding Fortune] ${Uid(socket.userData)}: награда победы над частью ${p.id}`);
}

// ---------- рейтинг ----------
function AllUsers(self: any): any[] {
    const pool = require('../../../index').default?.AccountData as Record<string, any>;
    const F = require('../Friends/Friends');
    const out: any[] = [];
    for (const acc of Object.keys(pool || {})) {
        const id = pool[acc]?.PlayerInfo?.UserInfo?.userid;
        if (id !== undefined && Number(id) !== Uid(self)) out.push(F.FindUser(id) || pool[acc]);
    }
    out.push(self); // сам игрок — по живым данным
    return out;
}
const ScoreOf = (user: any) => { const s = user?.PlayerInfo?.UserInfo?.springFestival; return s && s.key === EventKey() ? Number(s.score) || 0 : 0; };
function Ranking(self: any) {
    return AllUsers(self).map(user => ({ user, score: ScoreOf(user) })).filter(e => e.score > 0).sort((a, b) => b.score - a.score);
}
const BaseUser = (user: any) => {
    const u = user.PlayerInfo.UserInfo;
    return { userId: BigInt(u.userid), userName: String(u.username || ''), avatarId: Number(u.avatarId) || 0, frameId: Number(u.frameId) || 0, userLv: Number(u.userlevel) || 1, showBadges: [], spiritvip: 0, iplocaladdr: '' };
};
export function SendRanking(socket: any, rankId: number) {
    const list = Ranking(socket.userData);
    const ranking = list.slice(0, 100).map((e, i) => ({ baseUserData: BaseUser(e.user), rank: i + 1, score: BigInt(e.score) }));
    const mine = list.findIndex(e => Uid(e.user) === Uid(socket.userData));
    const P = require('../../def/ranking/ssimplerank').default;
    P.DefaultData.ranking = [];
    socket.send(CmdID.ranking.ssimplerank, P.Marshal({
        rankType: RANK_TYPE, rankId: Number(rankId) || RankId(), ranking,
        playerRanking: { baseUserData: BaseUser(socket.userData), rank: mine >= 0 ? mine + 1 : 0, score: BigInt(ScoreOf(socket.userData)) },
    }));
}

// ---------- после события: аватар за очки, пельмени -> Stamina Elixir ----------
function Settle(socket: any) {
    const user = socket.userData;
    const s = user.PlayerInfo.UserInfo.springFestival;
    if (!s || typeof s !== 'object' || s.settled || s.key !== EventKey()) return;
    s.settled = 1;
    const Mail = require('../Mail/Mail');
    if ((Number(s.score) || 0) > RANK_REWARD) {
        require('../User/Heads').GrantAvatar(socket, AVATAR);
        Mail.PutMail(socket, { title: 'Budding Fortune', content: `Beast Strike: ${s.score} points. The Spring Festival Limited Avatar is now yours!`, signature: 'Revived Witch' });
        console.log(`[Budding Fortune] ${Uid(user)}: ${s.score} очков — аватар ${AVATAR}`);
    }
    const { GetItemCount } = require('../Shop/ShopConfig');
    const n = GetItemCount(user, DUMPLING);
    if (n > 0) {
        require('../Item/UseItem').default(socket, DUMPLING, n);
        Mail.PutMail(socket, { title: 'Budding Fortune', content: `${n} unused Dumplings have been converted to Stamina Elixirs.`, signature: 'Revived Witch', items: [[ELIXIR, n]] });
        console.log(`[Budding Fortune] ${Uid(user)}: ${n} пельменей → Stamina Elixir`);
    }
}

// ---------- вход в игру и изменения в панели ----------
export function OnLogin(socket: any) {
    try {
        if (EventState(BANNER) === 'over') { Settle(socket); return; }
        if (!IsEventOpen(BANNER)) return;
        SendActivity(socket);
        SendRedPackets(socket);
        SendSpirit(socket);
        SendBossState(socket);
    } catch (e) { console.log('[Budding Fortune] ошибка при входе:', e); }
}
