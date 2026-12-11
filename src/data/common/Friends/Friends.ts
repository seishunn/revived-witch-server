// Друзья: заявки, принятие/отказ, удаление, чёрный список, рекомендации.
//
// Как это устроено в игре (клиентские bm_friends.lua / dm_friends.lua, протоколы chat):
//   caddfriend        — заявка. Отправителю: srefreshotheruseridentity { userId, ADD } (игра убирает игрока из рекомендаций)
//                       и сообщение «Заявка отправлена». Получателю (если в сети): sadduser { user, APPLICANT } — заявка в «Друзьях».
//   crespondapplicant — ответ на заявку (result 1 — принять, 0 — отклонить).
//                       Принять: обоим sadduser { FRIEND }. Отклонить: тому, кто отвечал, — srefreshotheruseridentity { STRANGER }.
//   cdeletefriend     — удалить из друзей: обоим srefreshotheruseridentity { STRANGER }
//   caddblacklist     — в чёрный список: себе sadduser { BLACK_LIST }; другому, если были друзьями/заявкой, — STRANGER
//   crecoverblacklist — убрать из чёрного списка: себе STRANGER
//   srefreshfriendinfos — при входе и при открытии «Друзей»: друзья, заявки, чёрный список
// Лимиты — excel/friend/cfriendconfig.json. Тексты сообщений — cmessagetip (ssendmsgnotify msgId).
//
// Хранение: у каждого игрока PlayerInfo.Friends = [{ userId, identity, friendTime, message, likeStatus, sparkStatus }].
// identity: 1 друг, 2 чёрный список, 3 заявка ко мне, 5 моя заявка (игре её не шлём — только для «уже отправлено»).
import { CmdID } from '../../CmdID';
import FriendConfig from '../../excel/friend/cfriendconfig.json';

export const Identity = { FRIEND: 1, BLACK_LIST: 2, APPLICANT: 3, SEARCH: 4, ADD: 5, STRANGER: 6 };
const cfg: any = (Array.isArray((FriendConfig as any).Data) ? (FriendConfig as any).Data : Object.values((FriendConfig as any).Data))[0] || {};
const LIMIT = {
    friends: Number(cfg.FriendMax) || 100,
    black: Number(cfg.BlackListMax) || 100,
    receive: Number(cfg.ReceiveMax) || 100,
    send: Number(cfg.SendMax) || 100,
    recommend: Number(cfg.FriendRecommendation) || 8,
};
const MSG = {
    notFound: 100024, sent: 100026, added: 100027, theirFull: 100028, cantAdd: 100029, myFull: 100044,
    alreadyFriend: 100045, alreadySent: 100174, theirInboxFull: 100212, mySendFull: 100213,
    removeBlackFirst: 100303, alreadyBlack: 100304, addSelf: 100345, blackSelf: 100346,
};

// ---------- игроки ----------
const online = new Map<string, any>(); // userId → socket
const LIKE_POINTS = 5;
const FRIEND_POINTS = 35009;
const likeDay = () => require('../Shop/PaidShop').Period('daily', new Date(Date.now()));
const pool = () => require('../../../index').default.AccountData as Record<string, any>;
const idOf = (u: any) => String(u?.PlayerInfo?.UserInfo?.userid ?? u?.AccountInfo?.userid ?? '');
// Данные игрока: того, кто в сети, — из его соединения (там самые свежие), иначе из сохранённых аккаунтов
function UserById(userId: any): any {
    const id = String(userId);
    const s = online.get(id);
    if (s?.userData) return s.userData;
    return Object.values(pool()).find(u => idOf(u) === id);
}
function List(user: any): any[] {
    if (!Array.isArray(user.PlayerInfo.Friends)) user.PlayerInfo.Friends = [];
    return user.PlayerInfo.Friends;
}
const EntryOf = (user: any, otherId: any) => List(user).find(f => String(f.userId) === String(otherId));
const Count = (user: any, identity: number) => List(user).filter(f => Number(f.identity) === identity).length;
function SetEntry(user: any, otherId: any, identity: number) {
    let e = EntryOf(user, otherId);
    if (!e) { e = { userId: Number(otherId), identity, friendTime: 0, message: [], sparkStatus: 0 }; List(user).push(e); }
    e.identity = identity;
    if (identity === Identity.FRIEND) e.friendTime = Date.now();
    return e;
}
function RemoveEntry(user: any, otherId: any) {
    const l = List(user), i = l.findIndex(f => String(f.userId) === String(otherId));
    if (i >= 0) l.splice(i, 1);
}

// Вход: запомнить соединение. Список друзей — общий массив с сохранённым аккаунтом
// (handlers пересоздают socket.userData через new UserData — массив должен остаться тем же, иначе не сохранится)
export function OnLogin(socket: any) {
    const id = idOf(socket.userData);
    if (!id) return;
    const saved = socket.account && pool()[socket.account];
    const list = List(socket.userData);
    if (saved && saved !== socket.userData) saved.PlayerInfo.Friends = list;
    socket.userData.AccountInfo.lastLogoutTime = 0;
    online.set(id, socket);
}
export function OnOffline(socket: any) {
    const id = idOf(socket.userData);
    if (id && online.get(id) === socket) online.delete(id);
    if (socket.userData?.AccountInfo) socket.userData.AccountInfo.lastLogoutTime = Date.now();
}

// ---------- для игры ----------
// Как игрок other выглядит для меня (OtherUserInfo)
export function OtherInfo(other: any, identity: number, entry?: any) {
    const ai = other.AccountInfo || {};
    const isOnline = online.has(idOf(other));
    return {
        baseUserData: BaseUserData(other),
        identity,
        // 0 — в сети (игра пишет «В сети»), иначе время выхода
        lastLogoutTime: BigInt(isOnline ? 0 : (Number(ai.lastLogoutTime) || Date.now() - 1000)),
        friendTime: BigInt(Number(entry?.friendTime) || 0),
        messages: MessagesFor(entry),
        lastOnLineTime: BigInt(Number(ai.lastOnLineTime) || 0),
        likeStatus: Number(!!entry?.likedOn && entry.likedOn === likeDay()),
        sparkStatus: Number(entry?.sparkStatus) || 0,
    };
}
export function BaseUserData(user: any) {
    const ui = user.PlayerInfo.UserInfo;
    return {
        userId: BigInt(ui.userid), userName: String(ui.username || ''), avatarId: Number(ui.avatarId) || 0,
        frameId: Number(ui.frameId) || 0, userLv: Number(ui.userlevel) || 1, showBadges: [], spiritvip: 1,
        iplocaladdr: String(ui.iplocaladdr || ''),
    };
}
const Send = (socket: any, cmd: number, def: string, data: any) => socket?.send?.(cmd, require('../../def/chat/' + def).default.Marshal(data));
const Msg = (socket: any, msgId: number, parameters: string[] = []) => socket?.send?.(CmdID.notify.ssendmsgnotify, require('../../def/notify/ssendmsgnotify').default.Marshal({ msgId, parameters }));
const SendIdentity = (socket: any, otherId: any, identity: number) => Send(socket, CmdID.chat.srefreshotheruseridentity, 'srefreshotheruseridentity', { userId: BigInt(otherId), identity });
const SendAddUser = (socket: any, other: any, identity: number, entry?: any) => Send(socket, CmdID.chat.sadduser, 'sadduser', { user: OtherInfo(other, identity, entry) });

// Друзья, заявки и чёрный список (srefreshfriendinfos)
export function FriendInfos(user: any) {
    const shown = [Identity.FRIEND, Identity.BLACK_LIST, Identity.APPLICANT];
    const out: any[] = [];
    for (const e of List(user)) {
        if (!shown.includes(Number(e.identity))) continue;
        const other = UserById(e.userId);
        if (other) out.push(OtherInfo(other, Number(e.identity), e));
    }
    return out;
}
// Найденный игрок (ssearchuser): кто он для меня
export function SearchInfo(me: any, other: any) {
    const e = EntryOf(me, idOf(other));
    const known = e && [Identity.FRIEND, Identity.BLACK_LIST, Identity.APPLICANT].includes(Number(e.identity));
    return OtherInfo(other, known ? Number(e.identity) : Identity.STRANGER, e);
}
export const FindUser = (key: any) => UserById(key);
// Соединение игрока, если он в сети (гильдия: рассылка сообщений и изменений)
export const OnlineSocket = (userId: any) => online.get(String(userId));
export const OnlinePlayers = () => online.values();
export const Blocks = (user: any, other: any) => Number(EntryOf(user, idOf(other))?.identity) === Identity.BLACK_LIST;

export function NotifyFriendPoints(socket: any) {
    if (socket.userData.PlayerInfo.UserInfo.pendingFriendPoints > 0) {
        Send(socket, CmdID.chat.snotifyfriendspoint, 'snotifyfriendspoint', {});
    }
}

export async function LikeFriends(socket: any, userId: bigint) {
    const me = socket.userData;
    const info = me.PlayerInfo.UserInfo;
    const day = likeDay();
    const likes: { day: string; ids: string[] } = info.friendLikes?.day === day
        ? info.friendLikes : (info.friendLikes = { day, ids: [] });
    const friends = List(me).filter(entry => Number(entry.identity) === Identity.FRIEND);
    const selected = userId === -1n ? friends : friends.filter(entry => String(entry.userId) === String(userId));
    let count = 0;
    for (const entry of selected) {
        const id = String(entry.userId);
        const target = UserById(id);
        if (!target || id === idOf(me) || Number(EntryOf(target, idOf(me))?.identity) !== Identity.FRIEND) continue;
        entry.likedOn = day;
        if (likes.ids.includes(id)) continue;
        likes.ids.push(id);
        const recipient = target.PlayerInfo.UserInfo;
        recipient.pendingFriendPoints = (Number(recipient.pendingFriendPoints) || 0) + LIKE_POINTS;
        const targetSocket = OnlineSocket(id);
        if (targetSocket) {
            Send(targetSocket, CmdID.chat.sshowspark, 'sshowspark', { userId: BigInt(idOf(me)) });
            NotifyFriendPoints(targetSocket);
        }
        count++;
    }
    if (count) {
        await require('../Item/AddItem').default(socket, [[FRIEND_POINTS, count * LIKE_POINTS]], true);
        Msg(socket, 100361, [String(count * LIKE_POINTS)]);
    }
    if (selected.length) Send(socket, CmdID.chat.slikefriends, 'slikefriends', { userId });
}

export async function CollectFriendPoints(socket: any) {
    const info = socket.userData.PlayerInfo.UserInfo;
    const points = Number(info.pendingFriendPoints) || 0;
    if (points <= 0) return Msg(socket, 100362);
    info.pendingFriendPoints = 0;
    await require('../Item/AddItem').default(socket, [[FRIEND_POINTS, points]], true);
    Msg(socket, 100361, [String(points)]);
}
// Рекомендации: другие игроки сервера (сначала те, кто в сети), которые мне не друзья и не в чёрных списках
export function Recommended(me: any) {
    const myId = idOf(me);
    const users = Object.values(pool()).map(u => UserById(idOf(u))).filter(u => u && idOf(u) !== myId)
        .filter(u => !EntryOf(me, idOf(u)) && Number(EntryOf(u, myId)?.identity) !== Identity.BLACK_LIST);
    users.sort((a, b) => Number(online.has(idOf(b))) - Number(online.has(idOf(a))));
    return users.slice(0, LIMIT.recommend).map(u => OtherInfo(u, Identity.STRANGER));
}

// ---------- действия ----------
function BecomeFriends(socket: any, me: any, other: any) {
    const a = SetEntry(me, idOf(other), Identity.FRIEND), b = SetEntry(other, idOf(me), Identity.FRIEND);
    SendAddUser(socket, other, Identity.FRIEND, a);
    SendAddUser(online.get(idOf(other)), me, Identity.FRIEND, b);
    Msg(socket, MSG.added);
    console.log(`[Друзья] ${idOf(me)} и ${idOf(other)} теперь друзья`);
}

export function AddFriend(socket: any, userId: any) {
    const me = socket.userData, myId = idOf(me), otherId = String(userId);
    if (otherId === myId) return Msg(socket, MSG.addSelf);
    const other = UserById(otherId);
    if (!other) return Msg(socket, MSG.notFound);
    const mine = EntryOf(me, otherId), theirs = EntryOf(other, myId);
    const mineId = Number(mine?.identity), theirsId = Number(theirs?.identity);
    if (mineId === Identity.BLACK_LIST) return Msg(socket, MSG.removeBlackFirst);
    if (mineId === Identity.FRIEND) return Msg(socket, MSG.alreadyFriend);
    if (theirsId === Identity.BLACK_LIST) return Msg(socket, MSG.cantAdd);
    if (Count(me, Identity.FRIEND) >= LIMIT.friends) return Msg(socket, MSG.myFull);
    if (Count(other, Identity.FRIEND) >= LIMIT.friends) return Msg(socket, MSG.theirFull);
    // он уже звал меня в друзья — заявка встречная, сразу друзья
    if (mineId === Identity.APPLICANT) return BecomeFriends(socket, me, other);
    if (mineId === Identity.ADD && theirsId === Identity.APPLICANT) return Msg(socket, MSG.alreadySent);
    if (Count(me, Identity.ADD) >= LIMIT.send) return Msg(socket, MSG.mySendFull);
    if (Count(other, Identity.APPLICANT) >= LIMIT.receive) return Msg(socket, MSG.theirInboxFull);
    SetEntry(me, otherId, Identity.ADD);
    const app = SetEntry(other, myId, Identity.APPLICANT);
    SendIdentity(socket, otherId, Identity.ADD);
    Msg(socket, MSG.sent);
    SendAddUser(online.get(otherId), me, Identity.APPLICANT, app);
    console.log(`[Друзья] заявка ${myId} → ${otherId}`);
}

export function RespondApplicant(socket: any, userId: any, accept: boolean) {
    const me = socket.userData, myId = idOf(me), otherId = String(userId);
    const other = UserById(otherId);
    const mine = EntryOf(me, otherId);
    if (!other || Number(mine?.identity) !== Identity.APPLICANT) {
        // заявки уже нет (отозвана, он нас занёс в чёрный список) — убрать её и в игре
        if (mine && Number(mine.identity) === Identity.APPLICANT) RemoveEntry(me, otherId);
        return SendIdentity(socket, otherId, Identity.STRANGER);
    }
    if (accept) {
        if (Count(me, Identity.FRIEND) >= LIMIT.friends) return Msg(socket, MSG.myFull);
        if (Count(other, Identity.FRIEND) >= LIMIT.friends) return Msg(socket, MSG.theirFull);
        return BecomeFriends(socket, me, other);
    }
    RemoveEntry(me, otherId);
    if (Number(EntryOf(other, myId)?.identity) === Identity.ADD) RemoveEntry(other, myId);
    SendIdentity(socket, otherId, Identity.STRANGER);
    console.log(`[Друзья] ${myId} отклонил заявку ${otherId}`);
}

export function DeleteFriend(socket: any, userId: any) {
    const me = socket.userData, myId = idOf(me), otherId = String(userId);
    if (Number(EntryOf(me, otherId)?.identity) !== Identity.FRIEND) return SendIdentity(socket, otherId, Identity.STRANGER);
    RemoveEntry(me, otherId);
    const other = UserById(otherId);
    if (other && Number(EntryOf(other, myId)?.identity) === Identity.FRIEND) {
        RemoveEntry(other, myId);
        SendIdentity(online.get(otherId), myId, Identity.STRANGER);
    }
    SendIdentity(socket, otherId, Identity.STRANGER);
    console.log(`[Друзья] ${myId} удалил из друзей ${otherId}`);
}

export function AddBlackList(socket: any, userId: any) {
    const me = socket.userData, myId = idOf(me), otherId = String(userId);
    if (otherId === myId) return Msg(socket, MSG.blackSelf);
    const other = UserById(otherId);
    if (!other) return Msg(socket, MSG.notFound);
    if (Number(EntryOf(me, otherId)?.identity) === Identity.BLACK_LIST) return Msg(socket, MSG.alreadyBlack);
    if (Count(me, Identity.BLACK_LIST) >= LIMIT.black) return;
    const entry = SetEntry(me, otherId, Identity.BLACK_LIST);
    entry.friendTime = 0;
    // у него я больше не друг и не заявка
    const theirs = Number(EntryOf(other, myId)?.identity);
    if ([Identity.FRIEND, Identity.APPLICANT, Identity.ADD].includes(theirs)) {
        RemoveEntry(other, myId);
        if (theirs !== Identity.ADD) SendIdentity(online.get(otherId), myId, Identity.STRANGER);
    }
    SendAddUser(socket, other, Identity.BLACK_LIST, entry);
    console.log(`[Друзья] ${myId} занёс в чёрный список ${otherId}`);
}

// ---------- чат с другом ----------
// csendfriendmsg { userId, msg, hyperlinks } → ssendfriendmsg { userId: собеседник, spokesman: 0 — моё / 1 — его, msg: FriendChat }.
// Историю хранит сама игра (у себя в базе). Сервер пересылает сообщение, а если друг не в сети — кладёт в его
// запись обо мне (OtherUserInfo.messages, до cfriendconfig.MessageMax штук); игра заберёт их из первого
// srefreshfriendinfos после входа (dm_friendschat OnSAllFriendsChat), после этого сервер их удаляет.
const MESSAGE_MAX = Number(cfg.MessageMax) || 100;
export function SendFriendMsg(socket: any, userId: any, msg: string, hyperlinks: any[] = []) {
    const me = socket.userData, myId = idOf(me), otherId = String(userId);
    const other = UserById(otherId);
    if (!other || Number(EntryOf(me, otherId)?.identity) !== Identity.FRIEND) return Msg(socket, MSG.notFound);
    const text = String(msg || '');
    if (!text.trim() && !hyperlinks.length) return;
    const chat = { msg: text, hyperlinks: hyperlinks.map(h => ({ userId: BigInt(h.userId || 0), linkType: Number(h.linkType) || 0, linkText: Number(h.linkText) || 0 })), time: BigInt(Date.now()) };
    Send(socket, CmdID.chat.ssendfriendmsg, 'ssendfriendmsg', { userId: BigInt(otherId), spokesman: 0, msg: chat });
    const theirs = EntryOf(other, myId);
    if (Number(theirs?.identity) !== Identity.FRIEND) return; // он меня удалил или занёс в чёрный список — не доходит
    const target = online.get(otherId);
    if (target) {
        Send(target, CmdID.chat.ssendfriendmsg, 'ssendfriendmsg', { userId: BigInt(myId), spokesman: 1, msg: chat });
    } else {
        if (!Array.isArray(theirs.message)) theirs.message = [];
        theirs.message.push({ msg: chat.msg, hyperlinks: chat.hyperlinks.map(h => ({ ...h, userId: Number(h.userId) })), time: Date.now() });
        if (theirs.message.length > MESSAGE_MAX) theirs.message.splice(0, theirs.message.length - MESSAGE_MAX);
    }
    console.log(`[Друзья] сообщение ${myId} → ${otherId}${target ? '' : ' (не в сети — доставим при входе)'}`);
}
// Первый srefreshfriendinfos после входа отдал сообщения, пришедшие, пока игрок был не в сети, — убрать их
export function MessagesDelivered(socket: any) {
    if (socket.friendMessagesDelivered) return;
    socket.friendMessagesDelivered = true;
    for (const e of List(socket.userData)) if (Array.isArray(e.message) && e.message.length) e.message = [];
}
// Сообщения для OtherUserInfo: только при первой отправке списка за вход (потом игра их не читает)
function MessagesFor(entry: any) {
    return (Array.isArray(entry?.message) ? entry.message : []).map((m: any) => ({
        msg: String(m.msg || ''),
        hyperlinks: (m.hyperlinks || []).map((h: any) => ({ userId: BigInt(h.userId || 0), linkType: Number(h.linkType) || 0, linkText: Number(h.linkText) || 0 })),
        time: BigInt(Number(m.time) || 0),
    }));
}

export function RecoverBlackList(socket: any, userId: any) {
    const me = socket.userData, otherId = String(userId);
    if (Number(EntryOf(me, otherId)?.identity) === Identity.BLACK_LIST) RemoveEntry(me, otherId);
    SendIdentity(socket, otherId, Identity.STRANGER);
    console.log(`[Друзья] ${idOf(me)} убрал из чёрного списка ${otherId}`);
}
