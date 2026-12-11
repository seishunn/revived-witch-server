// Почта игрока: письма из веб-панели с ресурсами, предметами и персонажами.
//
// Письмо хранится в аккаунте (PlayerInfo.Mails) в простом виде:
//   { uniqueId, title, content, signature, appellation, items: [[id, кол-во]], roles: [id персонажа],
//     receiveTime, deleteTime (0 — бессрочно), status: 0 не прочитано / 1 прочитано / 2 подарки получены }
// В игру уходит в формате протокола (ToProto).
import { CmdID } from '../../CmdID';
import SSendNewMail from '../../def/mail/ssendnewmail';
import SReceiveMails from '../../def/mail/sreceivemails';
import SDeleteMails from '../../def/mail/sdeletemails';
import AddItem from '../Item/AddItem';
import { EmptyItemExtra } from '../Equip/Equip';
import { RoleItemId, RolesByRarity, ResolveItems } from '../Gacha/GachaConfig';

export const STATUS = { UNREAD: 0, READ: 1, RECEIVED: 2 };
const MAIL_TYPE = 1;
const CARD_ROLE = 2;
const SPIRIT_ID = 35003;

export interface StoredMail {
    uniqueId: number; title: string; content: string; signature: string; appellation: string;
    items: [number, number][]; roles: number[];
    receiveTime: number; deleteTime: number; status: number;
    questId?: number; surveyAnswer?: string;
}

// Персонажи, которых можно подарить (те же, что выпадают в призыве)
export const GiftRoles: number[] = [...RolesByRarity.ur, ...RolesByRarity.ssr, ...RolesByRarity.sr, ...RolesByRarity.r];
const roleByItem = new Map<number, number>(GiftRoles.map(r => [RoleItemId(r), r]).filter(([i]) => i) as [number, number][]);

let seq = 0;
function NewId() { return Date.now() * 1000 + (seq++ % 1000); }

export function MailBox(user: any): StoredMail[] {
    if (!Array.isArray(user.PlayerInfo.Mails)) user.PlayerInfo.Mails = [];
    // старые письма в формате протокола — переводим в простой вид
    const box = user.PlayerInfo.Mails;
    for (let i = 0; i < box.length; i++) {
        const m = box[i];
        if (m && m.attachment && !m.items) {
            box[i] = {
                uniqueId: Number(m.uniqueId), title: m.title || '', content: m.content || '', signature: m.signature || '', appellation: m.appellation || '',
                items: (m.attachment.items || []).map((it: any) => [it.id, Number(it.number) || 0]), roles: [],
                receiveTime: Number(m.receiveTime) || Date.now(), deleteTime: Number(m.deleteTime) || 0, status: Number(m.status) || 0, questId: Number(m.questId) || undefined,
            };
        }
    }
    return box;
}

export function HasGifts(m: StoredMail) { return (m.items?.length || 0) + (m.roles?.length || 0) > 0; }

function AttachItem(id: number, number: number) {
    return { id, itemtype: 1, flags: 0, key: id, position: 0, number, delTime: [], extra: EmptyItemExtra() };
}

export function ToProto(m: StoredMail) {
    const items = m.status === STATUS.RECEIVED ? [] : [
        ...(m.items || []).map(([id, n]) => AttachItem(id, n)),
        ...(m.roles || []).map(r => AttachItem(RoleItemId(r), 1)),
    ];
    return {
        uniqueId: BigInt(m.uniqueId), id: 0,
        title: m.title, titleParameter: [], appellation: m.appellation || '',
        content: m.content, contentParameter: [], signature: m.signature || '',
        attachment: { items },
        mailType: MAIL_TYPE,
        receiveTime: BigInt(m.receiveTime), deleteTime: BigInt(m.deleteTime || 0),
        status: m.status, questId: m.questId || 0,
    };
}

// Удалить просроченные (на месте — массив общий с сохраняемым аккаунтом)
export function DropExpired(user: any): number[] {
    const box = MailBox(user), now = Date.now(), gone: number[] = [];
    for (let i = box.length - 1; i >= 0; i--) {
        if (box[i].deleteTime && box[i].deleteTime < now) { gone.push(box[i].uniqueId); box.splice(i, 1); }
    }
    return gone;
}

export interface NewMail { title: string; content: string; signature?: string; appellation?: string; items?: [number, number][]; roles?: number[]; days?: number; questId?: number }

// Положить письмо в ящик. Если игрок в игре (socket не offline) — оно сразу появится.
export function PutMail(socket: any, mail: NewMail): StoredMail {
    const now = Date.now();
    const m: StoredMail = {
        uniqueId: NewId(),
        title: String(mail.title || '').slice(0, 100),
        content: String(mail.content || '').slice(0, 5000),
        signature: String(mail.signature || '').slice(0, 100),
        appellation: String(mail.appellation || '').slice(0, 100),
        items: (mail.items || []).filter(([id, n]) => id && n > 0).map(([id, n]) => [Number(id), Math.floor(Number(n))]),
        roles: (mail.roles || []).map(Number).filter(r => GiftRoles.includes(r)),
        receiveTime: now,
        deleteTime: mail.days && mail.days > 0 ? now + mail.days * 86400000 : 0,
        status: STATUS.UNREAD,
        questId: mail.questId,
    };
    MailBox(socket.userData).push(m);
    if (!socket.offline) {
        SSendNewMail.DefaultData.mails = [];
        socket.send(CmdID.mail.ssendnewmail, SSendNewMail.Marshal({ mails: [ToProto(m)] } as any));
    }
    return m;
}

// Забрать подарки из писем. Возвращает, что выдано.
export async function Receive(socket: any, ids: number[]) {
    const box = MailBox(socket.userData);
    const results: any[] = [], items: any[] = [], cards: any[] = [];
    let newRoles = false;
    for (const id of ids) {
        const m = box.find(x => x.uniqueId === id);
        if (!m || (m.questId && !m.surveyAnswer) || (m.deleteTime && m.deleteTime <= Date.now())) {
            results.push({ uniqueId: BigInt(id), result: 0 }); continue;
        }
        if (m.status !== STATUS.RECEIVED && HasGifts(m)) {
            const bagItems = (m.items || []).filter(([iid]) => iid !== SPIRIT_ID && !roleByItem.has(iid));
            if (bagItems.length) {
                const { AddItemInfos } = await AddItem(socket, bagItems, true);
                items.push(...AddItemInfos);
            }
            // энергия хранится отдельно от сумки
            const spirit = (m.items || []).filter(([iid]) => iid === SPIRIT_ID).reduce((s, [, n]) => s + n, 0);
            if (spirit > 0) {
                require('../Spirit/Spirit').AddSpirit(socket.userData, spirit);
                if (!socket.offline) await require('../../../server/import/item/sresspirit').default(socket);
                items.push({ gain: 0, id: SPIRIT_ID, itemtype: 1, bagtype: 1, number: spirit, delTime: [] });
            }
            for (const roleId of m.roles || []) {
                const owned = socket.userData.PlayerInfo.Roles.some((r: any) => r.id === roleId);
                if (!owned) {
                    await require('../Role/AddRole').default(socket, roleId);
                    await require('../Gacha/DrawWeapon').AwakenFromBag(socket, roleId);
                    newRoles = true;
                } else {
                    // повтор — как в призыве: камни души этой куклы
                    const extra = ResolveItems(roleId);
                    if (extra.length) items.push(...(await AddItem(socket, extra, true)).AddItemInfos);
                }
                cards.push({ cardtype: CARD_ROLE, cardId: roleId, item: { gain: 0, id: RoleItemId(roleId), itemtype: 1, bagtype: 5, number: 1, delTime: [] }, isNew: owned ? 0 : 1 });
            }
            m.status = STATUS.RECEIVED;
        } else if (m.status === STATUS.UNREAD) {
            m.status = STATUS.READ;
        }
        results.push({ uniqueId: BigInt(id), result: 1 });
    }
    SReceiveMails.DefaultData.uniqueIds = []; SReceiveMails.DefaultData.items = []; SReceiveMails.DefaultData.role = [];
    socket.send(CmdID.mail.sreceivemails, SReceiveMails.Marshal({ uniqueIds: results, items, role: cards } as any));
    if (newRoles) {
        await require('../../../server/import/login/srolelist').default(socket);
        await require('../../../server/import/login/slineupinfo').default(socket);
    }
    return { items, cards };
}

// Удалить письма (на месте). Письмо с неполученными подарками не удаляется.
export function Delete(socket: any, ids: number[], force = false) {
    const box = MailBox(socket.userData);
    const results: any[] = [];
    for (const id of ids) {
        const i = box.findIndex(x => x.uniqueId === id);
        const m = box[i];
        const ok = !!m && (force || !HasGifts(m) || m.status === STATUS.RECEIVED);
        if (ok) box.splice(i, 1);
        results.push({ uniqueId: BigInt(id), result: ok ? 1 : 0 });
    }
    if (!socket.offline) {
        SDeleteMails.DefaultData.uniqueIds = [];
        socket.send(CmdID.mail.sdeletemails, SDeleteMails.Marshal({ uniqueIds: results } as any));
    }
    return results.filter(r => r.result === 1).length;
}
