// Гильдия («集会», протоколы party/*) — как в игре (dialog/guild/*, dm_guild.lua, bm_guild.lua, справка cwordguild 2000021/22).
//
// Вход в гильдию — copenparty:
//   • игрок в гильдии → sopenparty (окно гильдии);
//   • не в гильдии → ssearchparty (поиск гильдий с кнопками «Создать», «Рейтинг», «Вступить»).
// Создание: cgetholdpartyconsume → sgetholdpartyconsume {цена в Soul 35008} → choldparty.
// Вступление: cjoinparty — гильдия «без проверки» (autoAcceptApply 1) принимает сразу, иначе заявка;
//   заявки смотрят от Элиты и выше: ccheckmemberapply / cdealmemberapply (0 отказ, 1 принять).
// Должности (cguildposition): 1 Лидер, 2 Вице-лидер, 3 Элита, 4 Участник; права — столбцы таблицы.
//   Изменения — snotifyposition {userId, position}; -1 — игрок больше не в гильдии.
// После выхода — 12 часов нельзя вступить/создать. Роспуск — через 24 часа, Лидер может отменить.
// Уровень гильдии (cguildattribute): опыт за пожертвования; в 4:00 при полном опыте — новый уровень,
//   ежедневно снимается Guildkeep опыта, при нехватке — понижение (опыт = DemotionExp нижнего уровня).
// Пожертвования (cdonatevalue, cwtichdonate): предмет даёт Guild Quartz (35004, не больше 200 в неделю — cvarconfig 102),
//   опыт гильдии, общий прогресс и недельный вклад; за отметки прогресса — награды. Сброс — понедельник 4:00.
// Магазин гильдии — №24, товары по уровню магазина (cguildshop), платят Guild Quartz.
// Чат — csendpartymsg → ssendpartymsg всем в сети; история — ssendhistorychatmsg при входе/вступлении;
//   системные строки — msgType 2, msg «номер cstringres;параметр1;параметр2».
// Хранение: src/data/Guilds.json (гильдии); у игрока — UserInfo.party {leaveTime, created, coin, coinWeek}.
import fs from 'fs';
import path from 'path';
import { CmdID } from '../../CmdID';
import CGuildAttribute from '../../excel/guild/cguildattribute.json';
import CGuildPosition from '../../excel/guild/cguildposition.json';
import CGuildShop from '../../excel/guild/cguildshop.json';
import CGuildHead from '../../excel/guild/cguildhead.json';
import CDonateValue from '../../excel/guild/cdonatevalue.json';
import CWitchDonate from '../../excel/guild/cwtichdonate.json';
import CCharacterLimit from '../../excel/overseas/ccharacterlimitconfig.json';

const rows = (t: any) => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data)) as any[];
const Attr = new Map<number, any>(rows(CGuildAttribute).map(r => [Number(r.GuildLeve ?? r.id), r]));
const MAX_LV = Math.max(...Attr.keys());
const Pos = new Map<number, any>(rows(CGuildPosition).map(r => [Number(r.id), r]));
const ShopLevels = new Map<number, number[]>(rows(CGuildShop).map(r => [Number(r.id), r.Commodity.map(Number)]));
const Heads = rows(CGuildHead).map(r => Number(r.id));
const DonateValue = new Map<number, any>(rows(CDonateValue).map(r => [Number(r.id), r]));
const Milestones = rows(CWitchDonate).sort((a, b) => a.id - b.id);
const Limit = (id: number) => rows(CCharacterLimit).find(r => Number(r.id) === id) || { en_top: 15, en_floor: 0 };

export const PRESIDENT = 1, VICE = 2, ELITE = 3, MEMBER = 4, GONE = -1;
export const GUILD_SHOP = 24;
export const GUILD_COIN = 35004;          // Guild Quartz
const SOUL = 35008;                       // чем платят за создание (DataCommon.SoulDropID)
const CREATE_COST = [300, 600];           // первая гильдия / каждая следующая (сообщение 100270 «цена выросла»)
const COIN_WEEK_MAX = 200;                // cvarconfig 102
const CHAT_MAX_LEN = 200;                 // cvarconfig 78
const CHAT_HISTORY = 100;
const APPLY_MAX = 50;
const SEARCH_COUNT = 10;
const RANK_COUNT = 50;
const LEAVE_COOLDOWN = 12 * 3600 * 1000;
const DISMISS_DELAY = 24 * 3600 * 1000;
const LEADER_AWAY = 15 * 24 * 3600 * 1000;
const RED = { PARTY: 1, DONATE: 2, CAN_ENTER: 3, APPLY: 4 };
const MSG = {
    applied: 100269, priceUp: 100270, noName: 100271, inGuild: 100272, tooLong: 100274, tooFast: 100275, cooldown: 100276,
    removed: 100281, left: 100282, leaderMustResign: 100283, full: 100284, otherGuild: 100285, alreadyIn: 100286, noRight: 100287,
    targetCooldown: 100288, alreadyApplied: 100290, applyFull: 100291, empty: 100292, allApplied: 100293, guildFull: 100352,
    noCoin: 100356, positionFull: 100309,
};
const NOTE = { joined: 1448, left: 1449, removed: 1450, newLeader: 1451, dismiss: 1452, leaderAway: 1453 };
// Для товаров вне снимка Guild Shop оставлены прежние цены.
const SHOP_PRICE: Record<number, number> = {
    75000: 30, 75003: 30, 75006: 30, 75009: 30, 75012: 30, 75015: 30,
    75010: 60, 75013: 60, 75016: 60,
};
const GUILD_OFFERS = [
    [30076, 500, 5, 'monthly'], [70003, 1000, 2, 'monthly'],
    [70001, 30, 5, 'weekly'], [70002, 80, 5, 'weekly'],
    [74002, 30, 30, 'weekly'], [74001, 20, 40, 'weekly'], [74000, 10, 40, 'weekly'],
    [75001, 20, 10, 'weekly'], [75004, 20, 10, 'weekly'], [75007, 20, 10, 'weekly'],
] as const;

// ---------- хранилище ----------
interface Member { userId: number; position: number; joinTime: number; donate: number; entered?: boolean }
interface Guild {
    id: number; name: string; declaration: string; avatarId: number; lv: number; exp: number; autoAccept: number;
    createTime: number; day: number; week: number; process: number; awards: Record<string, number[]>;
    members: Member[]; applies: { userId: number; time: number }[]; chat: any[]; dismissAt: number;
}
const FILE = process.env.GUILDS_FILE || path.resolve(__dirname, '../../Guilds.json'); // GUILDS_FILE — для проверок
let Store: { nextId: number; guilds: Guild[] } = { nextId: 10001, guilds: [] };
try { if (fs.existsSync(FILE)) Store = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { console.log(`[Гильдия] не удалось прочитать Guilds.json: ${e}`); }
let saveTimer: any = null;
function Save() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
        saveTimer = null;
        try { fs.writeFileSync(FILE + '.tmp', JSON.stringify(Store, null, 1), 'utf8'); fs.renameSync(FILE + '.tmp', FILE); }
        catch (e) { console.log(`[Гильдия] не удалось сохранить: ${e}`); }
    }, 500);
}

// ---------- время (игровой день начинается в 4:00) ----------
function DayStart(t = Date.now()) {
    const d = new Date(t); d.setHours(4, 0, 0, 0);
    if (d.getTime() > t) d.setDate(d.getDate() - 1);
    return d.getTime();
}
function WeekStart(t = Date.now()) {
    const d = new Date(DayStart(t));
    const back = (d.getDay() + 6) % 7; // понедельник
    d.setDate(d.getDate() - back);
    return d.getTime();
}
const NextDay = () => { const d = new Date(DayStart()); d.setDate(d.getDate() + 1); return d.getTime(); };

// ---------- игроки ----------
const F = () => require('../Friends/Friends');
const User = (id: any) => F().FindUser(id);
const Online = (id: any) => F().OnlineSocket(id);
const UidOf = (user: any) => Number(user?.PlayerInfo?.UserInfo?.userid) || 0;
const NameOf = (user: any) => String(user?.PlayerInfo?.UserInfo?.username || '');
function PlayerParty(user: any) {
    const u = user.PlayerInfo.UserInfo;
    if (!u.party || typeof u.party !== 'object') u.party = { leaveTime: 0, created: 0, coin: 0, coinWeek: 0 };
    if (u.party.coinWeek !== WeekStart()) { u.party.coin = 0; u.party.coinWeek = WeekStart(); }
    return u.party;
}

const def = (mod: string, n: string) => require(`../../def/${mod}/${n}`).default;
const Send = (socket: any, mod: string, name: string, data: any) => socket?.send?.((CmdID as any)[mod][name], def(mod, name).Marshal(data));
const Msg = (socket: any, msgId: number, ...params: any[]) => Send(socket, 'notify', 'ssendmsgnotify', { msgId, parameters: params.map(String) });
function Broadcast(g: Guild, fn: (socket: any, m: Member) => void) {
    for (const m of g.members) { const s = Online(m.userId); if (s) fn(s, m); }
}

// ---------- гильдия ----------
const Guilds = () => Store.guilds;
export function GuildOf(userId: any): Guild | undefined {
    const id = Number(userId);
    const g = Guilds().find(x => x.members.some(m => m.userId === id));
    return g && Touch(g) ? g : undefined;
}
const ById = (id: any) => { const g = Guilds().find(x => x.id === Number(id)); return g && Touch(g) ? g : undefined; };
const MemberOf = (g: Guild, userId: any) => g.members.find(m => m.userId === Number(userId));
const Power = (position: number, right: string) => Number(Pos.get(position)?.[right]) === 1;
const Total = (g: Guild) => Number(Attr.get(g.lv)?.GuildTotal) || 50;
const NeedExp = (lv: number) => Number(Attr.get(lv)?.GuildLeveexp) || 0;
const Count = (g: Guild, pos: number) => g.members.filter(m => m.position === pos).length;

// Дни и недели, прошедшие с прошлого обращения; роспуск. false — гильдии больше нет.
function Touch(g: Guild): boolean {
    if (g.dismissAt && Date.now() >= g.dismissAt) { Remove(g, 'распущена'); return false; }
    const today = DayStart();
    let changed = false;
    if (!g.day) g.day = today;
    for (let n = 0; g.day < today && n < 60; n++) {
        const d = new Date(g.day); d.setDate(d.getDate() + 1); g.day = d.getTime();
        NewDay(g); changed = true;
    }
    if (g.week !== WeekStart()) {
        g.week = WeekStart(); g.process = 0; g.awards = {};
        for (const m of g.members) m.donate = 0;
        changed = true;
    }
    if (changed) Save();
    return true;
}
function NewDay(g: Guild) {
    const need = NeedExp(g.lv);
    if (g.lv < MAX_LV && g.exp >= need) { g.lv++; g.exp -= need; console.log(`[Гильдия] ${g.id} «${g.name}»: уровень ${g.lv}`); }
    g.exp -= Number(Attr.get(g.lv)?.Guildkeep) || 0;
    if (g.exp < 0) {
        if (g.lv > 1) { g.lv--; g.exp = Number(Attr.get(g.lv)?.DemotionExp) || 0; console.log(`[Гильдия] ${g.id}: понижена до уровня ${g.lv}`); }
        else g.exp = 0;
    }
    // Лидер не заходил 15 дней — должность переходит самому высокому по должности и вкладу
    const leader = g.members.find(m => m.position === PRESIDENT);
    const away = leader && !Online(leader.userId) && Date.now() - (Number(User(leader.userId)?.AccountInfo?.lastLogoutTime) || Date.now()) > LEADER_AWAY;
    if (leader && away && g.members.length > 1) {
        const next = g.members.filter(m => m !== leader).sort((a, b) => a.position - b.position || b.donate - a.donate)[0];
        leader.position = MEMBER; next.position = PRESIDENT;
        Note(g, NOTE.leaderAway, NameOf(User(leader.userId)), NameOf(User(next.userId)));
    }
}
function Remove(g: Guild, why: string) {
    Store.guilds = Guilds().filter(x => x !== g);
    for (const m of g.members) {
        const s = Online(m.userId);
        if (s) Send(s, 'party', 'snotifyposition', { userId: BigInt(m.userId), position: GONE });
    }
    console.log(`[Гильдия] ${g.id} «${g.name}» ${why}`);
    Save();
}

// ---------- данные для игры ----------
function PartyInfo(g: Guild) {
    return {
        partyId: BigInt(g.id), enterNum: g.members.length, totalNum: Total(g), avatarId: g.avatarId,
        partyName: g.name, partyLv: g.lv, partyExp: g.exp, autoAcceptApply: g.autoAccept,
    };
}
function MemberInfo(me: any, userId: number, position: number, extra: { donate?: number; applyTime?: number } = {}) {
    const u = User(userId);
    const ui = u?.PlayerInfo?.UserInfo || {};
    const online = !!Online(userId);
    const out = Number(u?.AccountInfo?.lastLogoutTime) || 0;
    let identity = 6;
    try { identity = Number(F().SearchInfo(me, u).identity) || 6; } catch { /* нет данных */ }
    return {
        userId: BigInt(userId), username: String(ui.username || ''), userLevel: Number(ui.userlevel) || 1,
        avatarId: Number(ui.avatarId) || 0, frameId: Number(ui.frameId) || 0,
        applyTime: BigInt(extra.applyTime ? Math.max(0, Date.now() - extra.applyTime) : 0),
        lastTime: BigInt(online ? 0 : Math.max(60000, Date.now() - (out || Date.now()))), // 0 — в сети, иначе сколько мс не был
        position, identity, donate: Number(extra.donate) || 0, spiritvip: 1,
    };
}
const Members = (me: any, g: Guild) => g.members.map(m => MemberInfo(me, m.userId, m.position, { donate: m.donate }));
function BaseUser(userId: number) {
    const ui = User(userId)?.PlayerInfo?.UserInfo || {};
    return { userId: BigInt(userId), userName: String(ui.username || ''), avatarId: Number(ui.avatarId) || 0, frameId: Number(ui.frameId) || 0, userLv: Number(ui.userlevel) || 1, showBadges: [] };
}
function ChatOut(g: Guild, c: any) {
    return {
        baseUserData: BaseUser(c.userId), position: c.userId ? (MemberOf(g, c.userId)?.position ?? c.position) : 0,
        sendTime: BigInt(c.time), msgType: c.type, msg: c.msg,
        hyperlinks: (c.hyperlinks || []).map((h: any) => ({ userId: BigInt(h.userId || 0), linkType: Number(h.linkType) || 0, linkText: Number(h.linkText) || 0 })),
    };
}
function AddChat(g: Guild, c: any) {
    g.chat.push(c);
    if (g.chat.length > CHAT_HISTORY) g.chat.splice(0, g.chat.length - CHAT_HISTORY);
    Broadcast(g, s => Send(s, 'chat', 'ssendpartymsg', { msgInfo: ChatOut(g, c) }));
    Save();
}
// Системная строка в чате гильдии (cstringres + параметры)
function Note(g: Guild, stringId: number, ...params: any[]) {
    AddChat(g, { userId: 0, position: 0, time: Date.now(), type: 2, msg: [stringId, ...params].join(';'), hyperlinks: [] });
}
function SendHistory(socket: any, g: Guild) {
    Send(socket, 'chat', 'ssendhistorychatmsg', { msgInfo: g.chat.map(c => ChatOut(g, c)) });
}

// Красные точки: можно забрать награду пожертвований / есть заявки (для тех, кто их смотрит)
function RedPoints(user: any): number[] {
    const g = GuildOf(UidOf(user));
    if (!g) return [];
    const out: number[] = [];
    const got = g.awards[UidOf(user)] || [];
    if (Milestones.some((m, i) => g.process >= m.DonatePoint && !got.includes(i + 1))) out.push(RED.DONATE);
    const me = MemberOf(g, UidOf(user));
    if (me && Power(me.position, 'MembersReview') && g.applies.length) out.push(RED.APPLY);
    return out;
}
const SendRed = (socket: any) => Send(socket, 'party', 'slightpartyredpoint', { redpointType: RedPoints(socket.userData) });

function SendOpen(socket: any, g: Guild) {
    const me = MemberOf(g, UidOf(socket.userData))!;
    const first = !me.entered;
    me.entered = true;
    Send(socket, 'party', 'sopenparty', {
        partyInfo: PartyInfo(g), partyDeclaration: g.declaration, position: me.position,
        hesitationPeriod: g.dismissAt ? 1 : 0, firstEnter: first ? 1 : 0,
        crossdayInterval: BigInt(Math.max(0, NextDay() - Date.now())), // мс до 4:00 — когда гильдия получит новый уровень
    });
    Save();
}
function SendSearch(socket: any, list: Guild[]) {
    Send(socket, 'party', 'ssearchparty', { allParty: list.map(PartyInfo) });
}

// ---------- вход в игру ----------
export function OnLogin(socket: any) {
    const g = GuildOf(UidOf(socket.userData));
    if (!g) return;
    SendHistory(socket, g);
    SendRed(socket);
}

// ---------- окно гильдии / поиск ----------
export function Open(socket: any) {
    const g = GuildOf(UidOf(socket.userData));
    if (g) { SendOpen(socket, g); SendRed(socket); return; }
    Search(socket, 0, []);
}
export function Search(socket: any, partyId: number, exclude: number[]) {
    if (partyId) { const g = ById(partyId); SendSearch(socket, g ? [g] : []); return; }
    const all = Guilds().filter(g => Touch(g));
    const ex = new Set(exclude.map(Number));
    let list = all.filter(g => !ex.has(g.id));
    if (!list.length) list = all;
    list = list.sort((a, b) => Number(a.members.length >= Total(a)) - Number(b.members.length >= Total(b)) || Math.random() - 0.5).slice(0, SEARCH_COUNT);
    SendSearch(socket, list);
}
export function Rank(socket: any) {
    const list = Guilds().filter(g => Touch(g)).sort((a, b) => b.lv - a.lv || b.exp - a.exp).slice(0, RANK_COUNT);
    Send(socket, 'party', 'srequestpartyrank', { allParty: list.map(PartyInfo) });
}
export function CheckInfo(socket: any, partyId: number) {
    const g = ById(partyId);
    if (!g) return Msg(socket, 100268);
    Send(socket, 'party', 'scheckpartyinfo', { partyInfo: PartyInfo(g), partyDeclaration: g.declaration, allMember: Members(socket.userData, g) });
}

// ---------- создание ----------
const CreateCost = (user: any) => CREATE_COST[Math.min(PlayerParty(user).created, CREATE_COST.length - 1)];
export function HoldConsume(socket: any) {
    if (PlayerParty(socket.userData).created) Msg(socket, MSG.priceUp);
    Send(socket, 'party', 'sgetholdpartyconsume', { number: CreateCost(socket.userData) });
}
function CooldownLeft(user: any) { return Math.max(0, (Number(PlayerParty(user).leaveTime) || 0) + LEAVE_COOLDOWN - Date.now()); }
const Hms = (ms: number) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const Len = (s: string) => [...s].length;

export async function Create(socket: any, name: string, declaration: string, autoAccept: number, avatarId: number) {
    const user = socket.userData, uid = UidOf(user);
    name = String(name || '').trim(); declaration = String(declaration || '');
    const nl = Limit(3), dl = Limit(7);
    if (GuildOf(uid)) return Msg(socket, MSG.inGuild);
    if (CooldownLeft(user)) return Msg(socket, MSG.cooldown, Hms(CooldownLeft(user)));
    if (!name) return Msg(socket, MSG.noName);
    if (Len(name) > Number(nl.en_top) || Len(name) < Number(nl.en_floor) || Len(declaration) > Number(dl.en_top)) return Msg(socket, MSG.tooLong);
    const cost = CreateCost(user);
    const { GetItemCount } = require('../Shop/ShopConfig');
    if (GetItemCount(user, SOUL) < cost) { console.log(`[Гильдия] ${uid}: не хватает Soul (${cost})`); return; }
    await require('../Item/UseItem').default(socket, SOUL, cost);
    const g: Guild = {
        id: Store.nextId++, name, declaration, avatarId: Heads.includes(Number(avatarId)) ? Number(avatarId) : Heads[0],
        lv: 1, exp: 0, autoAccept: autoAccept ? 1 : 0, createTime: Date.now(), day: DayStart(), week: WeekStart(),
        process: 0, awards: {}, members: [{ userId: uid, position: PRESIDENT, joinTime: Date.now(), donate: 0 }],
        applies: [], chat: [], dismissAt: 0,
    };
    Guilds().push(g);
    PlayerParty(socket.userData).created++;
    DropApplies(uid);
    console.log(`[Гильдия] ${uid} создал гильдию ${g.id} «${name}» за ${cost} Soul`);
    Save();
    SendHistory(socket, g);
    SendOpen(socket, g);
    SendRed(socket);
}

// ---------- вступление и заявки ----------
function DropApplies(uid: number) { for (const g of Guilds()) g.applies = g.applies.filter(a => a.userId !== uid); }
function AddMember(g: Guild, uid: number) {
    DropApplies(uid);
    g.members.push({ userId: uid, position: MEMBER, joinTime: Date.now(), donate: 0 });
    Note(g, NOTE.joined, NameOf(User(uid)));
    console.log(`[Гильдия] ${uid} вступил в ${g.id} «${g.name}»`);
    Save();
}
export function Join(socket: any, ids: number[]) {
    const user = socket.userData, uid = UidOf(user);
    if (GuildOf(uid)) return Msg(socket, MSG.inGuild);
    if (CooldownLeft(user)) return Msg(socket, MSG.cooldown, Hms(CooldownLeft(user)));
    const list = ids.map(ById).filter(Boolean) as Guild[];
    if (!list.length) return Msg(socket, 100344);
    // сначала гильдии без проверки, где есть место — вступаем сразу
    const open = list.find(g => g.autoAccept === 1 && g.members.length < Total(g));
    if (open) {
        AddMember(open, uid);
        SendHistory(socket, open);
        SendOpen(socket, open);
        SendRed(socket);
        return;
    }
    let sent = 0, already = 0, full = 0;
    for (const g of list) {
        if (g.members.length >= Total(g)) { full++; continue; }
        if (g.applies.some(a => a.userId === uid)) { already++; continue; }
        if (g.applies.length >= APPLY_MAX) continue;
        g.applies.push({ userId: uid, time: Date.now() });
        sent++;
        Broadcast(g, (s, m) => { if (Power(m.position, 'MembersReview')) SendRed(s); });
    }
    Save();
    if (sent) return Msg(socket, MSG.applied);
    if (list.length === 1) return Msg(socket, already ? MSG.alreadyApplied : full ? MSG.guildFull : MSG.applyFull);
    Msg(socket, already ? MSG.allApplied : MSG.guildFull);
}
function Mine(socket: any, partyId?: number): { g: Guild; me: Member } | null {
    const uid = UidOf(socket.userData);
    const g = GuildOf(uid);
    if (!g || (partyId && g.id !== Number(partyId))) return null;
    return { g, me: MemberOf(g, uid)! };
}
function SendApplies(socket: any, g: Guild) {
    Send(socket, 'party', 'scheckmemberapply', {
        applyMembers: g.applies.filter(a => User(a.userId)).map(a => MemberInfo(socket.userData, a.userId, MEMBER, { applyTime: a.time })),
    });
}
export function CheckApplies(socket: any, partyId: number) {
    const x = Mine(socket, partyId);
    if (!x) return;
    if (!Power(x.me.position, 'MembersReview')) return Msg(socket, MSG.noRight);
    SendApplies(socket, x.g);
}
export function DealApply(socket: any, partyId: number, userId: number, accept: boolean) {
    const x = Mine(socket, partyId);
    if (!x) return;
    const { g, me } = x;
    if (!Power(me.position, 'MembersReview')) return Msg(socket, MSG.noRight);
    const uid = Number(userId);
    const apply = g.applies.find(a => a.userId === uid);
    if (apply) {
        g.applies = g.applies.filter(a => a !== apply);
        if (accept) {
            const other = User(uid);
            if (GuildOf(uid)) Msg(socket, MSG.otherGuild);
            else if (other && CooldownLeft(other)) Msg(socket, MSG.targetCooldown);
            else if (g.members.length >= Total(g)) { Msg(socket, MSG.full); g.applies.push(apply); }
            else {
                AddMember(g, uid);
                const s = Online(uid);
                if (s) { SendHistory(s, g); Send(s, 'party', 'slightpartyredpoint', { redpointType: [RED.CAN_ENTER] }); }
            }
        }
        Save();
    }
    SendApplies(socket, g);
    Broadcast(g, (s, m) => { if (Power(m.position, 'MembersReview')) SendRed(s); });
}

// ---------- участники и должности ----------
export function CheckMembers(socket: any, partyId: number) {
    const x = Mine(socket, partyId);
    if (!x) return;
    Send(socket, 'party', 'scheckpartymemberinfo', { allMember: Members(socket.userData, x.g) });
}
export function PositionRemain(socket: any, partyId: number) {
    const x = Mine(socket, partyId);
    if (!x) return;
    Send(socket, 'party', 'scheckpositionremain', { positionNumber: [[VICE, Count(x.g, VICE)], [ELITE, Count(x.g, ELITE)]] });
}
function SetPosition(g: Guild, m: Member, position: number) {
    m.position = position;
    Broadcast(g, s => Send(s, 'party', 'snotifyposition', { userId: BigInt(m.userId), position }));
    Save();
}
export function Appoint(socket: any, partyId: number, userId: number, position: number, appoint: boolean) {
    const x = Mine(socket, partyId);
    if (!x) return;
    const { g, me } = x;
    const right = position === VICE ? 'AppointVicePresident' : 'AppointElite';
    const target = MemberOf(g, userId);
    if (!target) return Msg(socket, 100279);
    if (!Power(me.position, right) || target.position <= me.position) return Msg(socket, MSG.noRight);
    if (appoint) {
        if (target.position === position) return;
        const max = Number(Attr.get(g.lv)?.[position === VICE ? 'VicePresidentTotal' : 'EliteTotal']) || 0;
        if (Count(g, position) >= max) return Msg(socket, MSG.positionFull);
        SetPosition(g, target, position);
    } else if (target.position === position) SetPosition(g, target, MEMBER);
    console.log(`[Гильдия] ${g.id}: ${target.userId} → должность ${target.position}`);
}
export function TurnPresident(socket: any, partyId: number, userId: number) {
    const x = Mine(socket, partyId);
    if (!x) return;
    const { g, me } = x;
    const target = MemberOf(g, userId);
    if (!target) return Msg(socket, 100279);
    if (!Power(me.position, 'ChangePresident') || target === me) return Msg(socket, MSG.noRight);
    SetPosition(g, target, PRESIDENT);
    SetPosition(g, me, MEMBER);
    Note(g, NOTE.newLeader, NameOf(socket.userData), NameOf(User(target.userId)));
}
function Leave(g: Guild, m: Member, note: number) {
    g.members = g.members.filter(x => x !== m);
    const user = User(m.userId);
    if (user) PlayerParty(user).leaveTime = Date.now();
    const s = Online(m.userId);
    if (s) Send(s, 'party', 'snotifyposition', { userId: BigInt(m.userId), position: GONE });
    Broadcast(g, s2 => Send(s2, 'party', 'snotifyposition', { userId: BigInt(m.userId), position: GONE }));
    Note(g, note, NameOf(user));
    Save();
}
export function LeaveParty(socket: any, partyId: number) {
    const x = Mine(socket, partyId);
    if (!x) return;
    const { g, me } = x;
    if (me.position === PRESIDENT) {
        if (g.members.length > 1) return Msg(socket, MSG.leaderMustResign);
        PlayerParty(socket.userData).leaveTime = Date.now();
        Remove(g, 'распущена: Лидер вышел последним');
        return Msg(socket, MSG.left, g.name);
    }
    Leave(g, me, NOTE.left);
    Msg(socket, MSG.left, g.name);
    console.log(`[Гильдия] ${me.userId} вышел из ${g.id}`);
}
export function RemoveMember(socket: any, partyId: number, userId: number) {
    const x = Mine(socket, partyId);
    if (!x) return;
    const { g, me } = x;
    const target = MemberOf(g, userId);
    if (!target) return Msg(socket, 100279);
    if (!Power(me.position, 'RemoveMembers') || target.position <= me.position) return Msg(socket, MSG.noRight);
    const name = NameOf(User(target.userId));
    Leave(g, target, NOTE.removed);
    const s = Online(target.userId);
    if (s) Msg(s, MSG.left, g.name);
    Msg(socket, MSG.removed, name);
    console.log(`[Гильдия] ${g.id}: ${me.userId} исключил ${target.userId}`);
}
export function Dismiss(socket: any, partyId: number, start: boolean) {
    const x = Mine(socket, partyId);
    if (!x) return;
    const { g, me } = x;
    if (!Power(me.position, 'DissolveGuild')) return Msg(socket, MSG.noRight);
    g.dismissAt = start ? Date.now() + DISMISS_DELAY : 0;
    Broadcast(g, s => Send(s, 'party', 'sdismissparty', { result: start ? 1 : 0 }));
    if (start) Note(g, NOTE.dismiss);
    console.log(`[Гильдия] ${g.id}: ${start ? 'роспуск через 24 часа' : 'роспуск отменён'}`);
    Save();
}
export function ModifyAutoAccept(socket: any, partyId: number, value: number) {
    const x = Mine(socket, partyId);
    if (!x) return;
    if (!Power(x.me.position, 'ChangeJoinType')) return Msg(socket, 100310);
    x.g.autoAccept = value ? 1 : 0;
    Broadcast(x.g, s => Send(s, 'party', 'smodifyautoaccept', { partyId: BigInt(x.g.id), autoAcceptApply: x.g.autoAccept }));
    Save();
}
export function ModifyDeclaration(socket: any, partyId: number, text: string) {
    const x = Mine(socket, partyId);
    if (!x) return;
    if (!Power(x.me.position, 'ChangeDeclaration')) return Msg(socket, MSG.noRight);
    text = String(text || '');
    if (Len(text) > Number(Limit(7).en_top)) return Msg(socket, MSG.tooLong);
    x.g.declaration = text;
    Broadcast(x.g, s => Send(s, 'party', 'smodifypartydeclaration', { partyDeclaration: text }));
    Save();
}

// ---------- чат ----------
const lastMsg = new Map<number, number>();
export function Chat(socket: any, partyId: number, msg: string, hyperlinks: any[]) {
    const x = Mine(socket, partyId);
    if (!x) return Msg(socket, 100279);
    const uid = x.me.userId;
    msg = String(msg || '');
    if (!msg.trim() && !hyperlinks.length) return Msg(socket, MSG.empty);
    if (Len(msg) > CHAT_MAX_LEN) return Msg(socket, MSG.tooLong);
    if (Date.now() - (lastMsg.get(uid) || 0) < 1000) return Msg(socket, MSG.tooFast);
    lastMsg.set(uid, Date.now());
    AddChat(x.g, {
        userId: uid, position: x.me.position, time: Date.now(), type: 1, msg,
        hyperlinks: hyperlinks.map(h => ({ userId: Number(h.userId) || 0, linkType: Number(h.linkType) || 0, linkText: Number(h.linkText) || 0 })),
    });
}

// ---------- пожертвования ----------
function SendDonate(socket: any, g: Guild) {
    Send(socket, 'party', 'sshowpartydonateprocess', {
        partyId: BigInt(g.id), process: g.process, receiveAwards: g.awards[UidOf(socket.userData)] || [], partyCoin: PlayerParty(socket.userData).coin,
    });
}
export function ShowDonate(socket: any) {
    const x = Mine(socket);
    if (x) SendDonate(socket, x.g);
}
export async function Donate(socket: any, partyId: number, items: [number, number][]) {
    const x = Mine(socket, partyId);
    if (!x) return;
    const { g, me } = x;
    const { GetItemCount } = require('../Shop/ShopConfig');
    const list = items.map(([id, n]) => [Number(id), Number(n)] as [number, number]).filter(([id, n]) => n > 0 && DonateValue.has(id));
    if (!list.length || list.some(([id, n]) => GetItemCount(socket.userData, id) < n)) {
        console.log(`[Гильдия] пожертвование отклонено: ${JSON.stringify(items)}`);
        return;
    }
    let coin = 0, exp = 0, process = 0, contribution = 0;
    for (const [id, n] of list) {
        const v = DonateValue.get(id);
        coin += v.Awardnumicon * n; exp += v.GuildExpnum * n; process += v.Donatenum * n; contribution += v.weekcontribution * n;
        await require('../Item/UseItem').default(socket, id, n);
    }
    const party = PlayerParty(socket.userData);
    const gain = Math.max(0, Math.min(coin, COIN_WEEK_MAX - party.coin));
    party.coin += gain;
    g.exp = Math.min(g.exp + exp, NeedExp(g.lv)); // сверх нужного для уровня опыт не копится
    g.process += process;
    me.donate += contribution;
    if (gain) await require('../Item/AddItem').default(socket, [[GUILD_COIN, gain]]);
    console.log(`[Гильдия] ${me.userId} пожертвовал ${JSON.stringify(list)}: +${gain} Guild Quartz, опыт ${g.exp}, прогресс ${g.process}`);
    Save();
    Send(socket, 'party', 'spartydonate', { partyId: BigInt(g.id), process: g.process, partyCoin: party.coin, partyExp: g.exp });
    Broadcast(g, s => SendRed(s));
}
export async function ReceiveDonateAward(socket: any, partyId: number, awardId: number) {
    const x = Mine(socket, partyId);
    if (!x) return;
    const { g, me } = x;
    const m = Milestones[awardId - 1];
    const got = g.awards[me.userId] || (g.awards[me.userId] = []);
    if (!m || g.process < m.DonatePoint || got.includes(awardId)) return;
    got.push(awardId);
    Save();
    await require('../Item/AddItem').default(socket, [[Number(m.GuildAward), Number(m.Awardnum)]]);
    Send(socket, 'party', 'sreceivedonateaward', { partyId: BigInt(g.id), awardId });
    if (!RedPoints(socket.userData).includes(RED.DONATE)) Send(socket, 'party', 'slightpartycancelredpoint', { redpointType: RED.DONATE });
}

// ---------- магазин гильдии (№24) ----------
export function ShopLevel(user: any): number {
    const g = GuildOf(UidOf(user));
    return g ? Number(Attr.get(g.lv)?.shoplevel) || 1 : 0;
}
// Товары из таблицы открываются по уровню, добавленные через панель доступны с первого уровня.
export function ShopRequiredLevel(itemId: number): number {
    for (const [level, ids] of ShopLevels) if (ids.includes(itemId)) return level;
    return 1;
}
export function ShopGoods() {
    const ids: number[] = [];
    for (const [, list] of [...ShopLevels].sort((a, b) => a[0] - b[0])) for (const i of list) if (!ids.includes(i)) ids.push(i);
    const defaults = ids.map((itemId, i) => ({ goodId: 2401 + i, itemId, itemSum: 1, moneyType: GUILD_COIN, price: SHOP_PRICE[itemId] || 60, limit: -1 }));
    const offers = GUILD_OFFERS.map(([itemId, price, limit, reset]) => ({ ...defaults[ids.indexOf(itemId)], price, limit, reset }));
    return [...offers, ...defaults.filter(g => !offers.some(offer => offer.itemId === g.itemId))];
}

// Роспуск по таймеру, даже если к гильдии никто не обращается
setInterval(() => { for (const g of [...Guilds()]) Touch(g); }, 60000).unref?.();
