// Аватары и рамки аватара игрока (настройки → аватар).
// Игра показывает то, что сервер прислал в ssendheadinfo: {номер: 1 — открыт / 0 — закрыт}.
// Правила (данные — client_heads.json, делается tools/export_heads.py из таблиц клиента):
//   default — открыт всегда;
//   role / skin — кукла есть у игрока («призвать куклу», «облик куклы»);
//   break — кукла прорвана до уровня, на котором игра даёт новый облик;
//   other — награды событий: открыт, если игрок его заработал (PlayerInfo.HeadInfo.earned, GrantAvatar).
// Рамка открыта, если её предмет (item) есть в сумке; item 0 — открыта всегда.
// Уже открытые хранятся в PlayerInfo.HeadInfo, чтобы сообщать игре о новых (SyncHeads).
import HeadData from './client_heads.json';
import { CmdID } from '../../CmdID';
import SRoleConvertToAvatar from '../../def/user/sroleconverttoavatar';
import SItemConvertToFrame from '../../def/user/sitemconverttoframe';

interface AvatarRule { id: number; kind: 'default' | 'role' | 'skin' | 'break' | 'other'; roles?: number[] }
interface FrameRule { id: number; item: number; visible: number }
const Avatars: AvatarRule[] = (HeadData as any).avatars;
const Frames: FrameRule[] = (HeadData as any).frames;
const BreakLv: Record<string, number> = (HeadData as any).breakLv;
const avatarSet = new Set(Avatars.map(a => a.id)), frameSet = new Set(Frames.map(f => f.id));
const frameItems = new Set(Frames.filter(f => f.item > 0).map(f => f.item));

export function IsAvatar(id: number) { return avatarSet.has(Number(id)); }
export function IsFrame(id: number) { return frameSet.has(Number(id)); }
export function IsFrameItem(itemId: number) { return frameItems.has(itemId); }

function HasItem(user: any, itemId: number) {
    for (const [, bag] of user?.PlayerInfo?.Bags || []) for (const it of bag.items || []) if (it.id === itemId && (Number(it.number) || 0) > 0) return true;
    return false;
}

export function UnlockedAvatars(user: any): Set<number> {
    const roles = new Map<number, any>((user?.PlayerInfo?.Roles || []).map((r: any) => [r.id, r]));
    const out = new Set<number>();
    for (const a of Avatars) {
        if (a.kind === 'default') out.add(a.id);
        else if (a.kind === 'role' || a.kind === 'skin') { if (a.roles!.some(r => roles.has(r))) out.add(a.id); }
        else if (a.kind === 'other') { if (Earned(user).includes(a.id)) out.add(a.id); }
        else if (a.kind === 'break') {
            if (a.roles!.some(r => roles.has(r) && (Number(roles.get(r).breakLv) || 0) >= (BreakLv[r] ?? 1))) out.add(a.id);
        }
    }
    return out;
}
// аватары-награды событий (напр. Budding Fortune — 102 за очки), хранятся в PlayerInfo.HeadInfo.earned
function Earned(user: any): number[] {
    const h = user?.PlayerInfo?.HeadInfo;
    return h && Array.isArray(h.earned) ? h.earned : [];
}
export function HasAvatar(user: any, id: number) { return UnlockedAvatars(user).has(Number(id)); }
export function GrantAvatar(socket: any, id: number) {
    const p = socket.userData.PlayerInfo;
    if (!p.HeadInfo || typeof p.HeadInfo !== 'object') p.HeadInfo = {};
    if (!Array.isArray(p.HeadInfo.earned)) p.HeadInfo.earned = [];
    if (!p.HeadInfo.earned.includes(Number(id))) p.HeadInfo.earned.push(Number(id));
    SyncHeads(socket);
}
export function UnlockedFrames(user: any): Set<number> {
    return new Set(Frames.filter(f => !f.item || HasItem(user, f.item)).map(f => f.id));
}

function Stored(user: any) {
    const p = user.PlayerInfo;
    if (!p.HeadInfo || typeof p.HeadInfo !== 'object') p.HeadInfo = {};
    // раньше здесь лежал пустой список в формате протокола — теперь просто номера открытых
    const norm = (l: any) => (Array.isArray(l) ? l : []).map((x: any) => Array.isArray(x) ? (x[1] ? x[0] : null) : x).filter((x: any) => Number.isInteger(x));
    p.HeadInfo.avatars = norm(p.HeadInfo.avatars);
    p.HeadInfo.frames = norm(p.HeadInfo.frames);
    return p.HeadInfo as { avatars: number[]; frames: number[] };
}

// Полный список для ssendheadinfo (при входе); запоминает открытое
export function HeadInfo(user: any) {
    const av = UnlockedAvatars(user), fr = UnlockedFrames(user);
    const st = Stored(user);
    st.avatars = [...av]; st.frames = [...fr];
    return {
        avatars: Avatars.map(a => [a.id, av.has(a.id) ? 1 : 0] as [number, number]),
        frames: Frames.map(f => [f.id, fr.has(f.id) ? 1 : 0] as [number, number]),
    };
}

// Сообщить игре о новых открытых аватарах/рамках (после новой куклы, прорыва, предмета)
export function SyncHeads(socket: any) {
    try {
        const user = socket?.userData;
        if (!user?.PlayerInfo) return;
        const st = Stored(user);
        const had = new Set(st.avatars), hadF = new Set(st.frames);
        for (const id of UnlockedAvatars(user)) if (!had.has(id)) {
            st.avatars.push(id);
            if (!socket.offline) socket.send(CmdID.user.sroleconverttoavatar, SRoleConvertToAvatar.Marshal({ avatarId: id }));
        }
        for (const id of UnlockedFrames(user)) if (!hadF.has(id)) {
            st.frames.push(id);
            if (!socket.offline) socket.send(CmdID.user.sitemconverttoframe, SItemConvertToFrame.Marshal({ frameId: id }));
        }
    } catch (e) { console.error('[аватар]', e); }
}
