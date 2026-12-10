// Симпатия кукол (подарки) — как в игре (handbook/favour/givegiftdialog.lua, rolefavourtabcell.lua, types/role.lua):
//  • подарки — предметы типа 75 «好感度道具» в обычной сумке (BAG = 1); окно подарков ищет только там;
//  • cpresent(roleId, itemId, itemNum): опыт = favour (+ exfavour, если тип подарка любимый: roleconfig.favourgift),
//    уровни по cfavourexp (опыт на уровень по редкости), предел — cfavourpresent.lvlmax; ответ srefreshrolegood;
//  • creceiveaward(roleId, level): награда за уровень (cfavourpresent.levelRewardType/levelRewardID):
//    2 — бонус к характеристике (cfavourskill), 3 — история, 4 — реплика (открываются у клиента сами); ответ sreceiveaward.
import { CmdID } from '../../CmdID';
import RoleConfig from '../../excel/role/roleconfig.json';
import CItemAttr from '../../excel/item/citemattr.json';
import CFavourExp from '../../excel/role/cfavourexp.json';
import CFavourPresent from '../../excel/role/cfavourpresent.json';
import CFavourPresentType from '../../excel/role/cfavourpresenttype.json';
import CFavourSkill from '../../excel/role/cfavourskill.json';
import BagTypes from '../../bean/item/beans/bagtypes';

const GIFT_TYPE = 75;
const REWARD_SKILL = 2;
const values = (t: any) => Object.values(t.Data) as any[];
const RoleCfg = (id: number) => values(RoleConfig).find(r => r.id === id);
const PresentCfg = (id: number) => values(CFavourPresent).find(r => r.id === id);
const GiftCfg = (id: number) => values(CFavourPresentType).find(r => r.id === id);
const ExpCfg = (lv: number) => values(CFavourExp).find(r => r.id === lv);
const IsGift = (id: number) => values(CItemAttr).some(i => i.id === id && i.itemtypeid === GIFT_TYPE);
const RARITY_FIELD: Record<number, string> = { 1: 'Rfavourexp', 2: 'SRfavourexp', 3: 'SSRfavourexp', 4: 'URfavourexp', 5: 'EXfavourexp' };

// Опыт до следующего уровня (-1 — уровень последний)
function NeedExp(role: any, lv: number): number {
    const rec = ExpCfg(lv);
    if (!rec) return -1;
    return Number(rec[RARITY_FIELD[Number(RoleCfg(role.id)?.rarity)] || 'SSRfavourexp']);
}

// Бонус к характеристикам от полученных наград «навык» (cfavourskill: «物理防御增加 51» и т.п.)
const ATTR_BY_NAME: [RegExp, number[]][] = [
    [/^物理防御/, [50]],   // физ. защита — DEFEND
    [/^魔法防御/, [60]],   // маг. защита — MAGIC_DEFEND
    [/^攻击/, [30, 40]],   // атака (у кукол физ. и маг. атака одинаковые — как в BuildProperties)
    [/^生命/, [20]],       // здоровье — MAX_HP (WithBonus добавит и к HP)
];
export function FavourBonus(role: any): [number, number][] {
    const pres = PresentCfg(Number(role.id));
    if (!pres) return [];
    const out: [number, number][] = [];
    for (const lv of (role.receiveList || []).map(Number)) {
        if (pres.levelRewardType?.[lv - 1] !== REWARD_SKILL) continue;
        const sk = values(CFavourSkill).find(s => s.id === pres.levelRewardID[lv - 1]);
        const text = String(sk?.skillattribution || '').split(/\s+/)[0];
        const num = Number((String(sk?.skillattribution || '').match(/(\d+)<\/color>/) || [])[1]) || 0;
        const attr = ATTR_BY_NAME.find(([re]) => re.test(text));
        if (attr && num) for (const k of attr[1]) out.push([k, num]);
    }
    return out;
}

// Подарки раньше попадали в «ценную» сумку (5), а игра ищет их в обычной (1) — переносим
export function MoveGiftsToBag(user: any) {
    const bags: any[] = user.PlayerInfo.Bags || [];
    const valuable = bags.find(([t]) => t === BagTypes.VALUABLEBAG)?.[1];
    const bag = bags.find(([t]) => t === BagTypes.BAG)?.[1];
    if (!valuable || !bag) return;
    const gifts = (valuable.items || []).filter((i: any) => IsGift(Number(i.id)));
    if (!gifts.length) return;
    valuable.items = valuable.items.filter((i: any) => !gifts.includes(i));
    for (const g of gifts) {
        const same = bag.items.find((i: any) => i.id === g.id);
        if (same) same.number += g.number; else bag.items.push(g);
    }
    console.log(`[Симпатия] подарки перенесены в обычную сумку: ${gifts.map((g: any) => `${g.id}x${g.number}`).join(' ')}`);
}

function SendRoleGood(socket: any, role: any) {
    socket.send(CmdID.good.srefreshrolegood, require('../../def/good/srefreshrolegood').default.Marshal({
        roleId: role.id, level: Number(role.relationLevel) || 0, progress: Number(role.goodProgress) || 0,
    }));
}

function CountInBag(user: any, itemId: number) {
    let n = 0;
    for (const [, b] of user.PlayerInfo.Bags || []) for (const i of b.items || []) if (i.id === itemId) n += Number(i.number) || 0;
    return n;
}

// Симпатия за бой (итоги боя: sbattleend.roleGoodExp / roleGoodLv / roleGoodCurExp). Возвращает, сколько добавлено
// (0 — кукла уже на последнем уровне симпатии или нет таблицы)
// У куклы есть симпатия (у ведьмы — нет: lvlmax 0, романа с ней нет)
export function HasFavour(roleId: number): boolean {
    return (Number(PresentCfg(Number(roleId))?.lvlmax) || 0) > 0;
}
export function AddFavour(role: any, amount: number): number {
    const pres = PresentCfg(Number(role?.id));
    if (!role || !pres || !(amount > 0)) return 0;
    const maxLv = Number(pres.lvlmax) || 0;
    let lv = Number(role.relationLevel) || 0;
    let progress = Number(role.goodProgress) || 0;
    if (lv >= maxLv) return 0;
    progress += amount;
    while (lv < maxLv) {
        const need = NeedExp(role, lv);
        if (need < 0 || progress < need) break;
        progress -= need; lv++;
    }
    if (lv >= maxLv) progress = 0;
    role.relationLevel = lv;
    role.goodProgress = progress;
    return amount;
}

export async function Present(socket: any, roleId: number, itemId: number, itemNum: number) {
    const user = socket.userData;
    const role = (user.PlayerInfo.Roles || []).find((r: any) => r.id === roleId);
    const gift = GiftCfg(itemId);
    const pres = PresentCfg(roleId);
    if (!role || !gift || !pres || !(itemNum > 0)) return;
    const have = CountInBag(user, itemId);
    if (have < itemNum) { console.log(`[Симпатия] подарка ${itemId} не хватает: есть ${have}, нужно ${itemNum}`); return; }
    const maxLv = Number(pres.lvlmax) || 0;
    let lv = Number(role.relationLevel) || 0;
    let progress = Number(role.goodProgress) || 0;
    if (lv >= maxLv) { SendRoleGood(socket, role); return; }

    const liked = Number(gift.presenttype) === Number(RoleCfg(roleId)?.favourgift);
    progress += (Number(gift.favour) + (liked ? Number(gift.exfavour) : 0)) * itemNum;
    while (lv < maxLv) {
        const need = NeedExp(role, lv);
        if (need < 0 || progress < need) break;
        progress -= need; lv++;
    }
    if (lv >= maxLv) progress = 0;
    role.relationLevel = lv;
    role.goodProgress = progress;
    await require('../Item/UseItem').default(socket, itemId, itemNum);
    console.log(`[Симпатия] кукле ${roleId} подарено ${itemId}x${itemNum}${liked ? ' (любимое)' : ''} → ур. ${lv}, ${progress}`);
    SendRoleGood(socket, role);
    require('../Activity/SummerBreeze').On(socket, 8); // Summer Breeze: подарок кукле
}

export function ReceiveAward(socket: any, roleId: number, level: number) {
    const user = socket.userData;
    const role = (user.PlayerInfo.Roles || []).find((r: any) => r.id === roleId);
    const pres = PresentCfg(roleId);
    if (!role || !pres || level < 1 || level > (pres.levelRewardType || []).length) return;
    if (level > (Number(role.relationLevel) || 0)) return;
    role.receiveList = Array.isArray(role.receiveList) ? role.receiveList : [];
    if (role.receiveList.map(Number).includes(level)) return;
    role.receiveList.push(level);
    if (pres.levelRewardType[level - 1] === REWARD_SKILL) {
        // характеристики куклы пересчитываются с новым бонусом
        const BuildProperties = require('./BuildProperties').default;
        const { RoleBonus, WithBonus } = require('../Equip/Equip');
        const { nowProperties } = BuildProperties(RoleCfg(roleId), role);
        role.properties = WithBonus(nowProperties, RoleBonus(user, role));
        socket.send(CmdID.login.sroleupdateproperties, require('../../def/login/sroleupdateproperties').default.Marshal({ roleId, properties: role.properties }));
    }
    console.log(`[Симпатия] кукла ${roleId}: награда за ур. ${level} получена (тип ${pres.levelRewardType[level - 1]})`);
    socket.send(CmdID.good.sreceiveaward, require('../../def/good/sreceiveaward').default.Marshal({ roleId, level }));
}
