// Отзывы о куклах (кнопка с пером в окне куклы → roleevaluation/roleevaluationmaindialog.lua) — как в игре:
//  • cgetcomments(roleId, commentType, lastIndex): 1 — «популярные» (по лайкам), 2 — «новые» (по времени).
//    lastIndex = 0 → sgetinitcomments (мой отзыв отдельно + первая порция), иначе sgetmorecomments (firstIndex = lastIndex + 1).
//    Мой отзыв тоже входит в общий список: игра пропускает его при показе, но считает в номерах.
//  • cnewcomment(roleId, comment): у игрока один отзыв на куклу (новый заменяет старый), не длиннее 35 символов.
//  • cdelatecomment — удалить свой; clikecomment(key, roleId, operate 1 — лайк, 2 — снять).
// Хранятся в settings/comments.json: { [roleId]: [{ key, userId, comment, time, likes: [userId...] }] }.
import { CmdID } from '../../CmdID';
import { ReadSettings, WriteSettings } from '../../../admin/SettingsFile';

const FILE = 'comments.json';
const PAGE = 20;
const MAX_LEN = 35;

type Comment = { key: number; userId: number; comment: string; time: number; likes: number[] };
let store: Record<string, Comment[]> = ReadSettings<any>(FILE) || {};
const Save = () => WriteSettings(FILE, store);
const List = (roleId: number) => (store[String(roleId)] ||= []);
const myId = (socket: any) => Number(socket.userData?.PlayerInfo?.UserInfo?.userid) || 0;
const def = (name: string) => require('../../def/card/' + name).default;

function NextKey(): number {
    let max = 0;
    for (const list of Object.values(store)) for (const c of list) max = Math.max(max, Number(c.key) || 0);
    return Math.max(max + 1, Date.now() % 1e9); // уникальный и не повторяется после удаления
}

function Info(c: Comment | undefined, viewer: number) {
    const u = c ? require('../Friends/Friends').FindUser(c.userId) : null;
    const ui = u?.PlayerInfo?.UserInfo || {};
    return {
        baseInfo: {
            userId: BigInt(c ? c.userId : 0), userName: String(ui.username ?? (c ? `#${c.userId}` : '')),
            userAvatarId: Number(ui.avatarId) || 0, userFrameId: Number(ui.frameId) || 0,
            key: BigInt(c ? c.key : 0), page: 0, likes: c ? c.likes.length : 0,
            time: BigInt(c ? c.time : 0), comment: c ? c.comment : '',
        },
        selfLike: c && c.likes.includes(viewer) ? 1 : 0,
    };
}

function Sorted(roleId: number, type: number): Comment[] {
    const list = [...List(roleId)];
    if (type === 1) list.sort((a, b) => b.likes.length - a.likes.length || b.time - a.time); // популярные
    else list.sort((a, b) => b.time - a.time);                                               // новые
    return list;
}

export function GetComments(socket: any, roleId: number, type: number, lastIndex: number) {
    const me = myId(socket);
    type = type === 2 ? 2 : 1;
    const all = Sorted(roleId, type);
    const from = Math.max(0, lastIndex | 0);
    const page = all.slice(from, from + PAGE).map(c => Info(c, me));
    if (from === 0) {
        const mine = List(roleId).find(c => c.userId === me);
        socket.send(CmdID.card.sgetinitcomments, def('sgetinitcomments').Marshal({ commentType: type, roleId, userComment: Info(mine, me), comments: page }));
    } else {
        // больше нет — ничего не шлём: игра сама разрешит следующий запрос при новой прокрутке
        if (!page.length) return;
        socket.send(CmdID.card.sgetmorecomments, def('sgetmorecomments').Marshal({ commentType: type, roleId, firstIndex: from + 1, comments: page }));
    }
}

export function NewComment(socket: any, roleId: number, text: string) {
    const me = myId(socket);
    text = String(text || '').trim();
    const len = [...text].length;
    if (!me || !len || len > MAX_LEN) {
        socket.send(CmdID.card.snewcomment, def('snewcomment').Marshal({ result: 0, userComment: Info(undefined, me) }));
        return;
    }
    const list = List(roleId);
    const old = list.findIndex(c => c.userId === me);
    if (old >= 0) list.splice(old, 1);
    const c: Comment = { key: NextKey(), userId: me, comment: text, time: Date.now(), likes: [] };
    list.push(c);
    Save();
    console.log(`[Отзывы] ${me} о кукле ${roleId}: ${text}`);
    socket.send(CmdID.card.snewcomment, def('snewcomment').Marshal({ result: 1, userComment: Info(c, me) }));
}

export function DeleteComment(socket: any, key: number, roleId: number) {
    const me = myId(socket);
    const list = List(roleId);
    const i = list.findIndex(c => Number(c.key) === Number(key) && c.userId === me);
    if (i >= 0) { list.splice(i, 1); Save(); console.log(`[Отзывы] ${me} удалил отзыв о кукле ${roleId}`); }
    socket.send(CmdID.card.sdelatecomment, def('sdelatecomment').Marshal({ result: i >= 0 ? 1 : 0 }));
}

export function LikeComment(socket: any, key: number, roleId: number, operate: number) {
    const me = myId(socket);
    const c = List(roleId).find(x => Number(x.key) === Number(key));
    if (!c || !me) { socket.send(CmdID.card.slikecomment, def('slikecomment').Marshal({ key: BigInt(key || 0), reply: 0, likes: 0 })); return; }
    const has = c.likes.includes(me);
    if (operate === 1 && !has) c.likes.push(me);
    if (operate === 2 && has) c.likes = c.likes.filter(id => id !== me);
    Save();
    socket.send(CmdID.card.slikecomment, def('slikecomment').Marshal({ key: BigInt(c.key), reply: 1, likes: c.likes.length }));
}
