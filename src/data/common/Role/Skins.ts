// Наряды (скины) кукол — как в игре. Откуда берётся наряд, написано у него в таблице (cskin.getwayID):
//  • «Original Model» (…01, а у куклы 1 ещё 900102 — живая версия) — есть всегда;
//  • «Unlock at Ascension 2/3/4» — открывается, когда кукла достигает этого вознесения (role.breakLv);
//    при самом вознесении игра показывает наряд сама (sroleupdatebreaklv.gainSkin);
//  • остальные (магазин, события, награда за первое пополнение, вход 30 дней) — через предмет-наряд (cskinitem):
//    получив такой предмет, игрок получает наряд (sreceiveroleskin — окно «получен наряд», saddoverviewskin — в «коллекцию»).
//    Купленные/полученные наряды — PlayerInfo.Skins [[roleId, skinId], ...].
//  • «коллекция нарядов» (sgetskinoverview): наряды с годом выпуска (cskin.year), 1 — есть, 0 — нет;
//    награды за коллекцию (cskinbonus: собрать 1/5/10/15/20) — srefreshskincollecttask, cfetchskincollectaward.
import { CmdID } from '../../CmdID';
import CSkin from '../../excel/role/cskin.json';
import CRoleSkin from '../../excel/role/croleskin.json';
import CSkinItem from '../../excel/item/cskinitem.json';
import CSkinBonus from '../../excel/recharge/cskinbonus.json';

const SkinCfg = new Map<number, any>((Object.values((CSkin as any).Data) as any[]).map(r => [Number(r.id), r]));
const RoleSkins = new Map<number, number[]>((Object.values((CRoleSkin as any).Data) as any[]).map(r => [Number(r.id), r.skinID]));
export const SkinByItem = new Map<number, number>((Object.values((CSkinItem as any).Data) as any[]).map(r => [Number(r.id), Number(r.Skinid)]));
const Bonus = Object.values((CSkinBonus as any).Data) as { id: number; itemsId: number[]; itemsNums: number[]; conditions: number }[];
const ASCENSION: Record<number, number> = { 502785: 2, 502786: 3, 502633: 4 }; // getwayID → нужное вознесение
const TASK_TO_FINISH = 0, TASK_TO_FETCH = 1, TASK_FETCHED = 2;
const def = (n: string) => require('../../def/item/' + n).default;

function Stored(user: any): [number, number][] {
    const p = user.PlayerInfo;
    if (!Array.isArray(p.Skins)) p.Skins = [];
    return p.Skins;
}
const RoleOf = (user: any, roleId: number) => (user.PlayerInfo.Roles || []).find((r: any) => Number(r.id) === roleId);

export function IsDefault(skinId: number) {
    const s = SkinCfg.get(skinId);
    return !!s && !s.getwayID;
}

// Есть ли у игрока наряд
export function HasSkin(user: any, skinId: number): boolean {
    const s = SkinCfg.get(skinId);
    if (!s) return false;
    if (!s.getwayID) return true;
    const need = ASCENSION[s.getwayID];
    // наряд вознесения бывает и предметом (90031 и др.) — тогда он есть и без вознесения
    if (need && (Number(RoleOf(user, Number(s.roleid))?.breakLv) || 0) >= need) return true;
    return Stored(user).some(([, id]) => Number(id) === skinId);
}

export function AllSkinsUnlocked(user: any): boolean {
    return user.PlayerInfo.UserInfo.unlockAllSkins === true;
}

function IsAvailableSkin(user: any, skinId: number): boolean {
    return HasSkin(user, skinId) ||
        (AllSkinsUnlocked(user) && require('../Shop/PaidShop').ShopSkinList().includes(skinId));
}

export function CanWearSkin(user: any, roleId: number, skinId: number): boolean {
    return (RoleSkins.get(roleId) || []).includes(skinId) && IsAvailableSkin(user, skinId);
}

// Список нарядов куклы для окна нарядов (sgetroleskin)
export function RoleSkinList(user: any, roleId: number) {
    const selling = new Set<number>(require('../Shop/PaidShop').SellingSkins());
    return (RoleSkins.get(roleId) || []).map(id => {
        const available = IsAvailableSkin(user, id);
        return [id, {
            skinID: id, skinStatus: available ? 1 : 0, isInSelling: !available && selling.has(id) ? 1 : 0,
        }] as [number, any];
    });
}

// Коллекция и награды за неё
const OverviewIds = [...SkinCfg.values()].filter(s => Number(s.year)).map(s => Number(s.id));
function Collected(user: any) { return OverviewIds.filter(id => HasSkin(user, id)).length; }
function Fetched(user: any): number[] {
    const u = user.PlayerInfo.UserInfo; // UserInfo сохраняется целиком (PlayerInfo — только известные поля, см. db/UserData.ts)
    if (!Array.isArray(u.skinCollectFetched)) u.skinCollectFetched = [];
    return u.skinCollectFetched;
}
export function SendOverview(socket: any) {
    socket.send(CmdID.item.sgetskinoverview, def('sgetskinoverview').Marshal({
        skins: OverviewIds.map(id => [id, IsAvailableSkin(socket.userData, id) ? 1 : 0] as [number, number]),
    }));
}
export function SendCollectTasks(socket: any) {
    const n = Collected(socket.userData), done = Fetched(socket.userData);
    socket.send(CmdID.item.srefreshskincollecttask, def('srefreshskincollecttask').Marshal({
        tasks: Bonus.map(b => [b.id, done.includes(b.id) ? TASK_FETCHED : n >= b.conditions ? TASK_TO_FETCH : TASK_TO_FINISH] as [number, number]),
    }));
}
export async function FetchCollectAward(socket: any, taskId: number) {
    const b = Bonus.find(x => x.id === taskId);
    if (b && !Fetched(socket.userData).includes(b.id) && Collected(socket.userData) >= b.conditions) {
        Fetched(socket.userData).push(b.id);
        await require('../Item/AddItem').default(socket, b.itemsId.map((id, i) => [id, Number(b.itemsNums[i]) || 1] as [number, number]));
        console.log(`[Наряды] награда за коллекцию ${taskId} получена`);
    }
    SendCollectTasks(socket);
}

// Выдать наряд (покупка, предмет-наряд, панель). true — новый.
export function GiveSkin(socket: any, skinId: number, notify = true): boolean {
    const s = SkinCfg.get(skinId);
    if (!s || HasSkin(socket.userData, skinId)) return false;
    Stored(socket.userData).push([Number(s.roleid), skinId]);
    console.log(`[Наряды] ${socket.userData.PlayerInfo.UserInfo.userid}: получен наряд ${skinId} (кукла ${s.roleid})`);
    if (notify && !socket.offline) {
        socket.send(CmdID.item.sreceiveroleskin, def('sreceiveroleskin').Marshal({
            roleId: Number(s.roleid), skins: { skinID: skinId, skinStatus: 1, isInSelling: 0 },
        }));
        if (OverviewIds.includes(skinId)) socket.send(CmdID.item.saddoverviewskin, def('saddoverviewskin').Marshal({ skinId }));
        SendCollectTasks(socket);
    }
    return true;
}

// Предметы-наряды из AddItem: превращаются в наряды; возвращает остальные предметы
export function TakeSkinItems(socket: any, items: [number, number][]): [number, number][] {
    return items.filter(([id]) => {
        const skin = SkinByItem.get(id);
        if (!skin) return true;
        if (!GiveSkin(socket, skin)) console.log(`[Наряды] наряд ${skin} уже есть — предмет ${id} не нужен`);
        return false;
    });
}

function ResetUnavailableSkins(user: any): [number, number][] {
    const changed: [number, number][] = [];
    for (const role of user.PlayerInfo.Roles || []) {
        const roleId = Number(role.id), skinId = Number(role.skin);
        const base = RoleSkins.get(roleId)?.[0];
        if (base && skinId && !CanWearSkin(user, roleId, skinId)) {
            role.skin = base;
            changed.push([roleId, base]);
        }
    }
    return changed;
}

export function SetAllSkinsUnlocked(socket: any, enabled: boolean) {
    const user = socket.userData;
    user.PlayerInfo.UserInfo.unlockAllSkins = enabled;
    const changed = enabled ? [] : ResetUnavailableSkins(user);
    if (socket.offline) return;
    for (const [roleId, skin2Change] of changed) {
        socket.send(CmdID.item.schangeskin, def('schangeskin').Marshal({ roleId, skin2Change }));
    }
    SendOverview(socket);
}

// При входе: предметы-наряды из сумок → наряды; надетый чужой наряд (раньше были открыты все) → обычный
export function FixOnLogin(user: any) {
    const fake = { userData: user, offline: true, send() {} };
    for (const [, bag] of user.PlayerInfo.Bags || []) {
        const keep: any[] = [];
        for (const it of bag.items || []) {
            const skin = SkinByItem.get(Number(it.id));
            if (skin) GiveSkin(fake, skin, false); else keep.push(it);
        }
        if (bag.items && keep.length !== bag.items.length) bag.items = keep;
    }
    ResetUnavailableSkins(user);
}
