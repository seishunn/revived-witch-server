// Приглашения: «Witch's Invitation» (баннер 9) и «Invited gift pack» (баннер 8), окна dialog/invite — как ждёт игра 0.2.2.
//  • Баннер 9 -> copeninviteshare -> sopeninviteshare { invitationCode, weekshare (-1 награды нет / 0 не получена /
//    1 получена), inviteeNum, limitNum } — окно «пригласить»: свой код, «поделиться», список игроков, награды.
//  • «Поделиться» (картинка через системное меню телефона) -> cinviteweekshare: раз в неделю награда
//    sharesystem.csharereward 4 (80 Soul), ответ sinviteweekshare.
//  • copeninviteelist -> sopeninviteelist { users (OtherUserInfo, identity 1 друг / 6 можно добавить / 5 заявка), limitNum };
//    пустой список клиент не открывает (сообщение 100409).
//  • cgetinvitationrewardslist -> sgetinvitationrewardslist { rewardsList: {rewardID, rewardState 0/1/2, progress} } —
//    activity.cinviterrewards: «N приглашённых достигли уровня L». preID — следующая награда цепочки (1 -> 6 -> 11);
//    в списке — первая неполученная из каждой цепочки. creceiveinvitationreward { rewardID } ->
//    sreceiveinvitationreward { rewardID, nextReward, result } — клиент сам добавляет nextReward в список.
//  • Баннер 8 -> окно «ввести код» -> cuseinvitationcode { invitationCode } -> suseinvitationcode { result, code };
//    награда activity.cinviteerewards (200 Soul). Код — один раз на аккаунт; после этого баннер 8 игроку не показывается.
//    Ошибки: 100333 «код недействителен», 100334 «лимит кода» (справка 701121: код — 20 игроков).
//  • slightinvitationredpoint { redpoint: 1 — не получена недельная награда, 2 — есть награда за приглашённых }.
// Код — номер игрока в 36-ричной записи. Данные — UserInfo.invite.
import { CmdID } from '../../CmdID';

const rows = (p: string): any[] => { const d = require(p).Data; return (Array.isArray(d) ? d : Object.values(d)) as any[]; };
const InviterRewards = rows('../../excel/activity/cinviterrewards.json').sort((a, b) => a.id - b.id);
const InviteeReward = rows('../../excel/activity/cinviteerewards.json')[0];
const ShareReward = () => rows('../../excel/sharesystem/csharereward.json').find(r => Number(r.id) === 4);
export const LIMIT = 20;
const MSG = { INVALID: 100333, LIMIT: 100334 };
const STATE = { NOT: 0, GET: 1, GOTTEN: 2 };
const IDENTITY = { FRIEND: 1, APPLIED: 5, CAN_ADD: 6 };
const DAY = 86400000, RESET_HOUR = 4;
const TzMs = (t: number) => -new Date(t).getTimezoneOffset() * 60000;
const DayKey = (t: number) => Math.floor((t + TzMs(t) - RESET_HOUR * 3600000) / DAY);
const WeekKey = (t = Date.now()) => Math.floor((DayKey(t) + 3) / 7); // неделя — с понедельника 04:00

const Uid = (user: any) => String(user?.PlayerInfo?.UserInfo?.userid ?? '');
const Level = (user: any) => Number(user?.PlayerInfo?.UserInfo?.userlevel) || 1;
const Settings = (): any => (require('../Activity/Events').GetEvents() as any).invite || {};
const ShareOn = () => Settings().weekShare !== false;

interface State { used: string; inviter: string; invitees: string[]; claimed: number[]; shareWeek: number }
export function StateOf(user: any): State {
    const u = user.PlayerInfo.UserInfo;
    if (!u.invite || typeof u.invite !== 'object') u.invite = {};
    const s = u.invite;
    if (typeof s.used !== 'string') s.used = '';
    if (typeof s.inviter !== 'string') s.inviter = '';
    if (!Array.isArray(s.invitees)) s.invitees = [];
    if (!Array.isArray(s.claimed)) s.claimed = [];
    s.shareWeek = Number(s.shareWeek) || 0;
    return s;
}
export const CodeOf = (user: any) => { const id = Uid(user); return /^\d+$/.test(id) ? BigInt(id).toString(36).toUpperCase() : ''; };
export const UsedCode = (user: any) => !!StateOf(user).used;

const F = () => require('../Friends/Friends');
function AllUsers(): any[] {
    const pool = require('../../../index').default.AccountData as Record<string, any>;
    return Object.values(pool).map(u => F().FindUser(Uid(u)) || u);
}
function FindByCode(code: string): any {
    const c = String(code || '').trim().toUpperCase();
    if (!/^[0-9A-Z]{1,13}$/.test(c)) return undefined;
    let id: string;
    try { id = [...c].reduce((a, ch) => a * 36n + BigInt(parseInt(ch, 36)), 0n).toString(); } catch { return undefined; }
    return AllUsers().find(u => Uid(u) === id);
}
const Invitees = (user: any) => StateOf(user).invitees.map(id => F().FindUser(id)).filter(Boolean);

// ---------- награды за приглашённых ----------
const Row = (id: number) => InviterRewards.find(r => Number(r.id) === Number(id));
// цепочки: начало — награда, которая ничья не следующая
const Starts = InviterRewards.filter(r => !InviterRewards.some(x => Number(x.preID) === Number(r.id)));
const Progress = (user: any, r: any) => Invitees(user).filter(u => Level(u) >= Number(r.level)).length;
function StateOfReward(user: any, r: any) {
    if (StateOf(user).claimed.includes(Number(r.id))) return STATE.GOTTEN;
    return Progress(user, r) >= Number(r.playerAmount) ? STATE.GET : STATE.NOT;
}
const Bean = (user: any, r: any) => ({ rewardID: Number(r.id), rewardState: StateOfReward(user, r), progress: Progress(user, r) });
function Current(user: any): any[] {
    const s = StateOf(user);
    return Starts.map(r0 => {
        let r = r0;
        while (s.claimed.includes(Number(r.id)) && Row(r.preID)) r = Row(r.preID);
        return r;
    });
}
function RedPoints(user: any): number[] {
    const out: number[] = [];
    if (ShareOn() && StateOf(user).shareWeek !== WeekKey()) out.push(1);
    if (Current(user).some(r => StateOfReward(user, r) === STATE.GET)) out.push(2);
    return out;
}
export function SendRedPoint(socket: any) {
    if (!socket?.userData) return;
    const redpoint = RedPoints(socket.userData);
    if (!redpoint.length) return; // клиент только зажигает точки; гасит сам
    socket.send(CmdID.activity.slightinvitationredpoint, require('../../def/activity/slightinvitationredpoint').default.Marshal({ redpoint }));
}
export function OnLogin(socket: any) { try { SendRedPoint(socket); } catch (e) { console.error('[Приглашения]', e); } }
// уровень игрока вырос — у пригласившего могла открыться награда
export function OnLevelUp(user: any) {
    try {
        const inviter = StateOf(user).inviter;
        if (inviter) SendRedPoint(F().OnlineSocket(inviter));
    } catch (e) { console.error('[Приглашения]', e); }
}

// ---------- окна ----------
export function OpenShare(socket: any) {
    const user = socket.userData, s = StateOf(user);
    socket.send(CmdID.activity.sopeninviteshare, require('../../def/activity/sopeninviteshare').default.Marshal({
        invitationCode: CodeOf(user), weekshare: !ShareOn() ? -1 : s.shareWeek === WeekKey() ? 1 : 0,
        inviteeNum: s.invitees.length, limitNum: LIMIT,
    }));
}
export async function WeekShare(socket: any) {
    const user = socket.userData, s = StateOf(user);
    if (!ShareOn() || s.shareWeek === WeekKey()) { console.log(`[Приглашения] ${Uid(user)}: недельная награда уже получена`); return; }
    s.shareWeek = WeekKey();
    const r = ShareReward();
    const items: [number, number][] = (r?.itemID || []).map((id: any, i: number) => [Number(id), Number(r.itemNum?.[i]) || 0] as [number, number]).filter(([id, n]) => id > 0 && n > 0);
    if (items.length) await require('../Item/AddItem').default(socket, items);
    socket.send(CmdID.activity.sinviteweekshare, require('../../def/activity/sinviteweekshare').default.Marshal({}));
    console.log(`[Приглашения] ${Uid(user)}: награда за «поделиться» → ${JSON.stringify(items)}`);
}
export function OpenInviteeList(socket: any) {
    const user = socket.userData;
    const users = Invitees(user).map(o => {
        const e = (user.PlayerInfo.Friends || []).find((f: any) => String(f.userId) === Uid(o));
        const identity = Number(e?.identity) === IDENTITY.FRIEND ? IDENTITY.FRIEND : Number(e?.identity) === IDENTITY.APPLIED ? IDENTITY.APPLIED : IDENTITY.CAN_ADD;
        return F().OtherInfo(o, identity, e);
    });
    const P = require('../../def/activity/sopeninviteelist').default;
    P.DefaultData.users = [];
    socket.send(CmdID.activity.sopeninviteelist, P.Marshal({ users, limitNum: LIMIT }));
}
export function SendRewards(socket: any) {
    const user = socket.userData;
    const P = require('../../def/activity/sgetinvitationrewardslist').default;
    P.DefaultData.rewardsList = [];
    socket.send(CmdID.activity.sgetinvitationrewardslist, P.Marshal({ rewardsList: Current(user).map(r => Bean(user, r)) }));
}
export async function ReceiveReward(socket: any, rewardID: number) {
    const user = socket.userData, s = StateOf(user);
    const r = Current(user).find(x => Number(x.id) === Number(rewardID));
    const reply = (result: number, next: any) => socket.send(CmdID.activity.sreceiveinvitationreward,
        require('../../def/activity/sreceiveinvitationreward').default.Marshal({ rewardID: Number(rewardID), nextReward: next, result }));
    if (!r || StateOfReward(user, r) !== STATE.GET) {
        console.log(`[Приглашения] ${Uid(user)}: награда ${rewardID} недоступна`);
        reply(0, { rewardID: 0, rewardState: 0, progress: 0 });
        return;
    }
    s.claimed.push(Number(r.id));
    const items: [number, number][] = (r.itemID || []).map((id: any, i: number) => [Number(id), Number(r.itemAmount?.[i]) || 0] as [number, number]).filter(([id, n]) => id > 0 && n > 0);
    if (items.length) await require('../Item/AddItem').default(socket, items);
    // клиент всегда добавляет nextReward в список: у последней награды цепочки — она же (уже полученная)
    const next = Row(r.preID) || r;
    reply(1, Bean(user, next));
    console.log(`[Приглашения] ${Uid(user)}: награда ${r.id} (${r.playerAmount} игроков до ${r.level} уровня) → ${JSON.stringify(items)}`);
}

// ---------- ввести код ----------
export async function UseCode(socket: any, code: string) {
    const user = socket.userData, s = StateOf(user);
    const reply = (result: number) => socket.send(CmdID.activity.suseinvitationcode,
        require('../../def/activity/suseinvitationcode').default.Marshal({ result, invitationCode: String(code || '') }));
    const msg = (msgId: number) => socket.send(CmdID.notify.ssendmsgnotify, require('../../def/notify/ssendmsgnotify').default.Marshal({ msgId, parameters: [] }));
    const inviter = FindByCode(code);
    if (s.used || !inviter || Uid(inviter) === Uid(user)) {
        console.log(`[Приглашения] ${Uid(user)}: код «${code}» не принят`);
        msg(MSG.INVALID); reply(0); return;
    }
    const is = StateOf(inviter);
    if (is.invitees.length >= LIMIT) { msg(MSG.LIMIT); reply(0); return; }
    s.used = CodeOf(inviter); s.inviter = Uid(inviter);
    if (!is.invitees.includes(Uid(user))) is.invitees.push(Uid(user));
    const items: [number, number][] = (InviteeReward?.itemID || []).map((id: any, i: number) => [Number(id), Number(InviteeReward.itemAmount?.[i]) || 0] as [number, number]).filter(([id, n]) => id > 0 && n > 0);
    if (items.length) await require('../Item/AddItem').default(socket, items);
    reply(1);
    SendRedPoint(F().OnlineSocket(Uid(inviter)));
    console.log(`[Приглашения] ${Uid(user)} ввёл код ${s.used} игрока ${Uid(inviter)} → ${JSON.stringify(items)}`);
}
