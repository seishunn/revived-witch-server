// Снаряжение (оружие, украшения, броня) и уникальное оружие персонажей.
//
// Обычное снаряжение — отдельные предметы в сумке снаряжения (у каждого свой key).
// Характеристики: abilityValue × (initMagnify + (уровень усиления − 1) + множитель прорывов) из item/cequipitem.
// Уровень усиления начинается с 1 (как у клиента: таблица cequipstrengthencfg начинается с уровня 2).
// Уникальное оружие — уровень персонажа role.specialWeaponLevel (0 — не пробуждено),
// характеристики берутся из equip/cuniqueequipcfg для текущего уровня.
import CEquipItem from '../../excel/item/cequipitem.json';
import CItemAttr from '../../excel/item/citemattr.json';
import CUniqueEquipCfg from '../../excel/equip/cuniqueequipcfg.json';
import CEquipBreakCfg from '../../excel/equip/cequipbreakcfg.json';
import RoleConfig from '../../excel/role/roleconfig.json';
import BagTypes from '../../bean/item/beans/bagtypes';
import { CmdID } from '../../CmdID';
import SAddItem from '../../def/item/sadditem';

const values = (t: any) => Object.values(t.Data ?? t) as any[];

export const EquipSlot = { WEAPON: 299, JEWELRY: 555, ARMOR: 811 };
const SLOTS = new Set([EquipSlot.WEAPON, EquipSlot.JEWELRY, EquipSlot.ARMOR]);
export const UNIQUE_EQUIP_TYPE = 107;
const EQUIP_ITEM = 2, BASE_ITEM = 1;
const KEY_START = 1000000;

const equipCfg = new Map<number, any>(values(CEquipItem).map(r => [r.id, r]));
const itemAttr = new Map<number, any>(values(CItemAttr).map(r => [r.id, r]));
const roleCfg = new Map<number, any>(values(RoleConfig).map(r => [r.id, r]));
// уникальное оружие: id предмета -> уровни
const uniqueLevels = new Map<number, Map<number, any>>();
for (const r of values(CUniqueEquipCfg)) {
    if (!uniqueLevels.has(r.UniqueEquipid)) uniqueLevels.set(r.UniqueEquipid, new Map());
    uniqueLevels.get(r.UniqueEquipid)!.set(r.level, r);
}

export function IsEquip(itemId: number) {
    return equipCfg.has(itemId) && SLOTS.has(itemAttr.get(itemId)?.itemtypeid);
}
export function IsUniqueEquip(itemId: number) {
    return itemAttr.get(itemId)?.itemtypeid === UNIQUE_EQUIP_TYPE && uniqueLevels.has(itemId);
}
export function EquipSlotOf(itemId: number): number {
    return itemAttr.get(itemId)?.itemtypeid || 0;
}
// id уникального оружия персонажа (0 — нет)
export function UniqueEquipOfRole(roleId: number): number {
    const id = roleCfg.get(roleId)?.uniqueequipid || 0;
    return uniqueLevels.has(id) ? id : 0;
}
const uniqueOwners = new Map<number, number>();
for (const roleId of roleCfg.keys()) {
    const itemId = UniqueEquipOfRole(roleId);
    if (IsUniqueEquip(itemId)) uniqueOwners.set(itemId, roleId);
}
export function UniqueEquipOwner(itemId: number): number {
    return uniqueOwners.get(itemId) || 0;
}
export function UniqueMaxLevel(itemId: number) {
    return Math.max(0, ...(uniqueLevels.get(itemId)?.keys() || []));
}
export function UniqueLevelCfg(itemId: number, level: number) {
    return uniqueLevels.get(itemId)?.get(level);
}

function Bag(user: any, type: number) {
    let entry = user.PlayerInfo.Bags.find(([t]: any) => t === type);
    if (!entry) {
        entry = [type, { capacity: 0, items: [] }];
        user.PlayerInfo.Bags.push(entry);
    }
    return entry[1];
}
export function EquipBag(user: any) { return Bag(user, BagTypes.EQUIPBAG); }

// Слоты персонажа: оружие 299, украшение 555, броня 811 (protocol.item.equiptype).
// Клиент ждёт все три слота (пустой = 0): без слота окно персонажа падает и не показывает снаряжение.
export const SLOT_TYPES = [299, 555, 811];
function FillSlots(list: any): [number, number][] {
    const src: [number, number][] = Array.isArray(list) ? list : [];
    return SLOT_TYPES.map(t => [t, Number(src.find(([k]) => k === t)?.[1]) || 0] as [number, number]);
}
export function NormalizeSlots(role: any) {
    role.equips = FillSlots(role.equips);
    role.preSetEquips = FillSlots(role.preSetEquips);
}

export function PinJi(itemId: number): number { return Number(itemAttr.get(itemId)?.pinJi) || 1; }
const breakRows = values(CEquipBreakCfg);
// Предел усиления: equip/cequipbreakcfg по качеству и прорыву (как Equip:GetMaxLevel у клиента)
export function MaxLevel(itemId: number, stage = 0): number {
    const row = breakRows.find(r => r.pinJi === PinJi(itemId) && r.breaklv === (Number(stage) || 0));
    return Number(row?.levelmax) || 10;
}
export function BreakMultiple(itemId: number, stage = 0): number {
    if (!stage) return 0;
    return breakRows.filter(r => r.pinJi === PinJi(itemId) && r.breaklv <= stage - 1)
        .reduce((a, r) => a + (Number(r.breakMultiple) || 0), 0);
}
function Magnify(itemId: number, level: number, stage: number) {
    const cfg = equipCfg.get(itemId);
    return (Number(cfg?.initMagnify) || 10) + Math.max(1, Number(level) || 1) - 1 + BreakMultiple(itemId, stage);
}
// Оценка снаряжения растёт так же, как характеристики
export function EquipPower(itemId: number, level = 1, stage = 0): number {
    const cfg = equipCfg.get(itemId);
    return Math.round((Number(cfg?.baseScore) || 0) * Magnify(itemId, level, stage) / (Number(cfg?.initMagnify) || 10));
}
export function EquipStats(itemId: number, level = 1, stage = 0): [number, number][] {
    const cfg = equipCfg.get(itemId);
    if (!cfg) return [];
    const mul = Magnify(itemId, level, stage);
    return (cfg.abilityID || []).map((attr: number, i: number) => [attr, Math.round((Number(cfg.abilityValue?.[i]) || 0) * mul)] as [number, number]);
}

function NextKey(user: any): number {
    const info = user.PlayerInfo.UserInfo;
    const used = Math.max(KEY_START, ...EquipBag(user).items.map((i: any) => Number(i.key) || 0));
    info.equipKeySeq = Math.max(Number(info.equipKeySeq) || KEY_START, used) + 1;
    return info.equipKeySeq;
}

const EmptyEntry = () => ({ index: 0, randomId: 0, kind: 0, attr: 0, attrValue: 0, skill: 0 });
export function MakeEquip(user: any, itemId: number) {
    const cfg = equipCfg.get(itemId);
    const stats = EquipStats(itemId, 1);
    const eq: any = {
        id: itemId, itemtype: EQUIP_ITEM, flags: 0, key: NextKey(user), position: 0, number: 1, delTime: [],
        extra: {
            equipType: EquipSlotOf(itemId), stage: 0, level: 1, exp: 0, power: Number(cfg?.baseScore) || 0,
            baseAttr: stats.map(a => [...a]), finalAttr: stats.map(a => [...a]),
            randomEntry: [], preRandomEntry: [],
            skillRandomEntry: EmptyEntry(), finalAttrRandomEntry: EmptyEntry(), preFinalAttrRandomEntry: EmptyEntry(),
            roleId: 0, lock: 0, viewDetails: 0, range: [], recommend: 0, luck: 0, nextEnchantCost: 0, enchant: 0,
        },
    };
    // случайные аффиксы (Enchant.ts) входят в finalAttr
    const Enchant = require('./Enchant');
    eq.extra.randomEntry = Enchant.RollInitial(itemId);
    eq.extra.finalAttr = Enchant.FinalAttr(eq, stats);
    if (eq.extra.randomEntry.length) eq.extra.nextEnchantCost = Enchant.NextCost(user, eq.key);
    return eq;
}

// Раньше снаряжение создавалось с уровнем 0 — окно усиления от этого падало.
// Характеристики не меняются: прежний 0 считался так же, как теперь 1.
export function FixEquipLevels(user: any) {
    let fixed = 0;
    for (const eq of EquipBag(user).items) {
        if (eq?.extra && !(Number(eq.extra.level) >= 1)) { eq.extra.level = 1; fixed++; }
    }
    if (fixed) console.log(`[Снаряжение] уровень усиления 0 -> 1: ${fixed} шт.`);
}

// Положить снаряжение в сумку (по одному предмету на штуку). Возвращает созданные предметы.
export function AddEquips(socket: any, itemIds: number[]) {
    const user = socket.userData;
    const bag = EquipBag(user);
    const made = itemIds.filter(IsEquip).map(id => MakeEquip(user, id));
    if (!made.length) return made;
    bag.items.push(...made);
    bag.capacity = Math.max(Number(bag.capacity) || 0, bag.items.length);
    socket.send(CmdID.item.sadditem, SAddItem.Marshal({ bagType: BagTypes.EQUIPBAG, data: made } as any));
    require('../User/Handbook').OnEquips(socket, made.map((e: any) => Number(e.id))); // архив: новое снаряжение
    return made;
}

// Пустое поле extra для обычного (не экипируемого) предмета
export function EmptyItemExtra() {
    return {
        equipType: 0, stage: 0, level: 0, exp: 0, power: 0, baseAttr: [], finalAttr: [], randomEntry: [], preRandomEntry: [],
        skillRandomEntry: EmptyEntry(), finalAttrRandomEntry: EmptyEntry(), preFinalAttrRandomEntry: EmptyEntry(),
        roleId: 0, lock: 0, viewDetails: 0, range: [], recommend: 0, luck: 0, nextEnchantCost: 0, enchant: 0,
    };
}

// Уникальное оружие как обычный предмет (лежит в ценной сумке, нужно для прокачки)
export function AddUniqueItems(socket: any, itemId: number, num: number) {
    const bag = Bag(socket.userData, BagTypes.VALUABLEBAG);
    let item = bag.items.find((i: any) => i.id === itemId);
    if (item) item.number = (Number(item.number) || 0) + num;
    else {
        item = {
            id: itemId, itemtype: BASE_ITEM, flags: 0, key: itemId, position: 0, number: num, delTime: [],
            extra: EmptyItemExtra(),
        };
        bag.items.push(item);
        bag.capacity = (Number(bag.capacity) || 0) + 1;
    }
    socket.send(CmdID.item.sadditem, SAddItem.Marshal({ bagType: BagTypes.VALUABLEBAG, data: [item] } as any));
}

// ---------- характеристики персонажа ----------
function addTo(map: Map<number, number>, list: [number, number][] | undefined) {
    for (const [k, v] of list || []) map.set(k, (map.get(k) || 0) + (Number(v) || 0));
}

export function UniqueAttrs(itemId: number, level: number): [number, number][] {
    const cfg = UniqueLevelCfg(itemId, level);
    if (!cfg) return [];
    return (cfg.attrid || []).map((a: number, i: number) => [a, Number(cfg.attrnum?.[i]) || 0] as [number, number]).filter(([, v]: any) => v);
}

// Бонус от надетого снаряжения и уникального оружия
export function RoleBonus(user: any, role: any): [number, number][] {
    const bonus = new Map<number, number>();
    const bag = user.PlayerInfo.Bags.find(([t]: any) => t === BagTypes.EQUIPBAG)?.[1];
    for (const [, key] of role.equips || []) {
        if (!key) continue;
        const eq = bag?.items.find((i: any) => i.key === key);
        if (eq) addTo(bonus, eq.extra?.finalAttr);
    }
    const uid = UniqueEquipOfRole(role.id);
    if (uid && role.specialWeaponLevel > 0) addTo(bonus, UniqueAttrs(uid, role.specialWeaponLevel));
    addTo(bonus, require('../Role/Favour').FavourBonus(role)); // награды симпатии за уровни
    addTo(bonus, require('../Role/Rune').RuneBonus(role)); // эмблемы «Attribute Intensification»
    return [...bonus.entries()];
}

// Базовые характеристики + бонус. HP (10) растёт вместе с MAX_HP (20).
export function WithBonus(base: [number, number][], bonus: [number, number][]): [number, number][] {
    const out = base.map(([k, v]) => [k, v] as [number, number]);
    const add = (k: number, v: number) => {
        const row = out.find(([kk]) => kk === k);
        if (row) row[1] += v; else out.push([k, v]);
    };
    for (const [k, v] of bonus) {
        add(k, v);
        if (k === 20) add(10, v);
    }
    return out;
}

// Может ли персонаж носить предмет (как проверяет клиент)
export function CanWear(roleId: number, itemId: number): boolean {
    const cfg = equipCfg.get(itemId), role = roleCfg.get(roleId);
    if (!cfg || !role) return false;
    const allowed = String(role.roleEquipType || '').split(';').map(Number);
    if (!allowed.includes(Number(cfg.equipAttrib))) return false;
    const limit = String(cfg.roleLimit || '');
    return !limit || limit.split(';').map(Number).includes(roleId);
}

// Вещь исчезла (разобрана / съедена при усилении) — убрать её из предустановок кукол (scancelpresetequip)
export function ClearPresets(socket: any, keys: number[]) {
    const gone = new Set(keys.map(Number));
    const byType = new Map<number, number[]>();
    for (const role of socket.userData.PlayerInfo.Roles || []) {
        for (const slot of role.preSetEquips || []) {
            if (!slot[1] || !gone.has(Number(slot[1]))) continue;
            slot[1] = 0;
            byType.set(slot[0], [...(byType.get(slot[0]) || []), role.id]);
        }
    }
    const SCancelPreSetEquip = require('../../def/item/scancelpresetequip').default;
    for (const [equipType, roleId] of byType) socket.send(CmdID.item.scancelpresetequip, SCancelPreSetEquip.Marshal({ roleId, equipType }));
}
