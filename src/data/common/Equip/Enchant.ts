// Аффиксы снаряжения (случайные свойства) и зачарование (Enchant) в кузнице.
//
// Аффиксы: у каждого снаряжения столько аффиксов, сколько библиотек в item/cequipitem.randomAbility.
// Аффикс берётся из библиотеки equip/crandomabilitylib → equip/crandomability (attrID — эффект 21/31/551…,
// rank 1..7 = D..SSS), значение — между двумя уровнями attrRange из equip/crandomabilitylevel.
// В характеристики снаряжения (finalAttr) аффикс входит как свойство id эффекта − 1 (31 → атака 30;
// 551 → 550 «процент базовой атаки», ‰ — как в формулах клиента equipchangenewdialog).
//
// Зачарование (клиент: equipforge/enchantequiptabcell.lua, equipfmresultdialog.lua):
//   cenchantequip {equipKey, stuff} → тратит 1 руну (equip/cequipenchantitem) и ману nextEnchantCost
//   → spreenchantequip {новые аффиксы, удача, цена следующего}; клиент показывает «было / стало».
//   csureenchantequip {kind 1 заменить | 2 отказаться} → senchantequip. Неподтверждённый результат
//   хранится в preRandomEntry: после перезахода клиент сам снова покажет окно выбора.
//   Руна задаёт ранги: Basic C–A, Average B–S, Advanced и Random Blue Gift S–SSS.
//   Удача: +Luck руны за попытку, предел 20 (cequipspecialcfg 2). При полной удаче — минимум один
//   аффикс высшего ранга руны (окно подтверждения 86), после этого удача обнуляется.
//   Advanced Runestone может открыть дополнительный слот (finalAttrRandomEntry) — его потом не перебросить.
//   Цена в мане — equip/cenchantmoney по номеру попытки за день для этой вещи; попыток в день 999
//   (cequipspecialcfg 4, сообщение 100266).
import CRandomAbility from '../../excel/equip/crandomability.json';
import CRandomAbilityLevel from '../../excel/equip/crandomabilitylevel.json';
import CRandomAbilityLib from '../../excel/equip/crandomabilitylib.json';
import CEquipEnchantItem from '../../excel/equip/cequipenchantitem.json';
import CEquipSpecialCfg from '../../excel/equip/cequipspecialcfg.json';
import CEnchantMoney from '../../excel/equip/cenchantmoney.json';
import CEquipItem from '../../excel/item/cequipitem.json';
import { CmdID } from '../../CmdID';
import SPreEnchantEquip from '../../def/item/spreenchantequip';
import SEnchantEquip from '../../def/item/senchantequip';
import { EquipBag, EquipStats } from './Equip';

const values = (t: any) => Object.values(t.Data ?? t) as any[];
const abilities = new Map<number, any>(values(CRandomAbility).map(r => [r.id, r]));
const levels = new Map<number, any>(values(CRandomAbilityLevel).map(r => [r.id, r]));
const libs = new Map<number, number[]>(values(CRandomAbilityLib).map(r => [r.id, r.abilityID || []]));
const stones = new Map<number, any>(values(CEquipEnchantItem).map(r => [r.id, r]));
const special = new Map<number, number>(values(CEquipSpecialCfg).map(r => [r.id, Number(r.parameter)]));
const money = values(CEnchantMoney).sort((a, b) => a.id - b.id).map(r => Number(r.money) || 0);
const equipCfg = new Map<number, any>(values(CEquipItem).map(r => [r.id, r]));

export const MANA = 35002;
export const MAX_LUCK = special.get(2) || 20;
export const DAY_LIMIT = special.get(4) || 999;
const NEW_SLOT_CHANCE = 0.1; // шанс открыть доп. слот рунной Advanced
// ранги аффиксов, которые даёт руна (тексты 1500063–1500065, 1500082)
const STONE_RANKS: Record<number, number[]> = { 70001: [2, 3, 4], 70002: [3, 4, 5], 70003: [5, 6, 7], 70004: [5, 6, 7] };
const RANK_WEIGHTS = [60, 30, 10]; // ниже ранг — чаще
const NEW_SLOT_STONES = new Set([70003]);

let rng: () => number = Math.random;
export function SetRandom(f: () => number) { rng = f; } // для тестов
const pick = <T>(list: T[]) => list[Math.floor(rng() * list.length)];

const EmptyEntry = () => ({ index: 0, randomId: 0, kind: 0, attr: 0, attrValue: 0, skill: 0 });
export const IsStone = (id: number) => stones.has(Number(id));

// Значение аффикса: между двумя уровнями attrRange
function MakeEntry(randomId: number, index: number, kind = 1) {
    const ab = abilities.get(randomId);
    if (!ab || Number(ab.type) !== 1 || !ab.attrID) return null;
    const [lo, hi] = String(ab.attrRange || '').split(';').map(x => Number(levels.get(Number(x))?.attrNum) || 0);
    const min = Math.min(lo, hi), max = Math.max(lo, hi);
    return { index, randomId, kind, attr: Number(ab.attrID), attrValue: min + Math.floor(rng() * (max - min + 1)), skill: 0 };
}
const RankOf = (randomId: number) => Number(abilities.get(randomId)?.rank) || 0;

// Какие эффекты вообще бывают у этой вещи (по её библиотекам)
function AttrPool(itemId: number): number[] {
    const set = new Set<number>();
    for (const lib of equipCfg.get(itemId)?.randomAbility || [])
        for (const id of libs.get(lib) || []) { const a = abilities.get(id); if (a?.type === 1 && a.attrID) set.add(Number(a.attrID)); }
    return [...set];
}
function AbilityOf(attr: number, rank: number): number {
    for (const a of abilities.values()) if (a.type === 1 && Number(a.attrID) === attr && Number(a.rank) === rank) return a.id;
    return 0;
}

// Аффиксы новой вещи
export function RollInitial(itemId: number) {
    const out: any[] = [];
    (equipCfg.get(itemId)?.randomAbility || []).forEach((lib: number) => {
        const ids = (libs.get(lib) || []).filter(id => abilities.get(id)?.type === 1 && abilities.get(id)?.attrID);
        const e = ids.length ? MakeEntry(pick(ids), out.length + 1) : null;
        if (e) out.push(e);
    });
    return out;
}

// Новый аффикс рунной: ранг по весам (или высший — при полной удаче)
function RollByStone(itemId: number, stone: number, index: number, top = false, kind = 1) {
    const ranks = STONE_RANKS[stone] || [2, 3, 4];
    let rank = ranks[ranks.length - 1];
    if (!top) {
        let r = rng() * RANK_WEIGHTS.reduce((a, b) => a + b, 0);
        rank = ranks.find((_, i) => (r -= RANK_WEIGHTS[i] || 0) < 0) ?? ranks[0];
    }
    const pool = AttrPool(itemId).filter(a => AbilityOf(a, rank));
    return pool.length ? MakeEntry(AbilityOf(pick(pool), rank), index, kind) : null;
}

// Свойства аффиксов: эффект 31 → свойство 30 (атака 30 идёт и в маг. атаку 40, как у эмблем)
export function AffixAttrs(extra: any): [number, number][] {
    const out = new Map<number, number>();
    const add = (k: number, v: number) => out.set(k, (out.get(k) || 0) + v);
    const list = [...(extra?.randomEntry || [])];
    if (Number(extra?.finalAttrRandomEntry?.attr)) list.push(extra.finalAttrRandomEntry);
    for (const e of list) {
        const attr = Number(e?.attr), v = Number(e?.attrValue) || 0;
        if (!attr || !v) continue;
        const prop = attr - (attr % 10);
        add(prop, v);
        if (prop === 30) add(40, v);
    }
    return [...out.entries()];
}

// finalAttr = характеристики усиления + аффиксы
export function FinalAttr(eq: any, stats?: [number, number][]): [number, number][] {
    const base = (stats || EquipStats(eq.id, Number(eq.extra?.level) || 1, Number(eq.extra?.stage) || 0)).map(([k, v]) => [k, v] as [number, number]);
    for (const [k, v] of AffixAttrs(eq.extra)) {
        const row = base.find(([kk]) => kk === k);
        if (row) row[1] += v; else base.push([k, v]);
    }
    return base;
}

// Вещи без аффиксов (созданные раньше) получают их при входе
export function FixAffixes(user: any) {
    let fixed = 0;
    for (const eq of EquipBag(user).items) {
        if (!eq?.extra) continue;
        const want = (equipCfg.get(Number(eq.id))?.randomAbility || []).length;
        if (!want || (eq.extra.randomEntry || []).length) continue;
        eq.extra.randomEntry = RollInitial(Number(eq.id));
        eq.extra.finalAttr = FinalAttr(eq);
        fixed++;
    }
    if (fixed) console.log(`[Снаряжение] аффиксы выданы старым вещам: ${fixed} шт.`);
    return fixed;
}

// ---------- попытки за день ----------
function DayKey() { return require('../User/DailyTasks').DayKey(Date.now()); }
function StateOf(user: any) {
    const info = user.PlayerInfo.UserInfo;
    const day = DayKey();
    if (!info.enchant || info.enchant.day !== day) info.enchant = { day, total: 0, per: {} };
    return info.enchant as { day: number, total: number, per: Record<string, number> };
}
const CostOf = (n: number) => money[Math.min(n, money.length - 1)] || 0; // n — уже сделано попыток
export function NextCost(user: any, key: number) { return CostOf(StateOf(user).per[key] || 0); }

// Цена следующей попытки у всех вещей (при входе — с учётом нового дня)
export function RefreshCosts(user: any) {
    for (const eq of EquipBag(user).items) if (eq?.extra && (eq.extra.randomEntry || []).length) eq.extra.nextEnchantCost = NextCost(user, Number(eq.key));
}

const Find = (socket: any, key: number) => EquipBag(socket.userData).items.find((i: any) => Number(i.key) === Number(key));
function Count(socket: any, id: number) { return require('../Shop/ShopConfig').GetItemCount(socket.userData, id); }

export async function Enchant(socket: any, equipKey: number, stuff: number) {
    const user = socket.userData;
    const eq = Find(socket, equipKey);
    const st = StateOf(user);
    const reply = (extra: any) => socket.send(CmdID.item.spreenchantequip, SPreEnchantEquip.Marshal({
        equipKey, stuff, leftEnchant: DAY_LIMIT - st.total, luck: 0, nextCostMaNa: 0, entries: [], finalAttr: EmptyEntry(), ...extra,
    }));
    if (!eq || !(eq.extra?.randomEntry || []).length) return console.log(`[Зачарование] ${equipKey}: нет вещи или аффиксов`);
    if (!stones.has(Number(stuff))) return console.log(`[Зачарование] ${equipKey}: ${stuff} — не руна`);
    if (st.total >= DAY_LIMIT) return reply({ leftEnchant: -1 });
    const cost = NextCost(user, equipKey);
    if (Count(socket, stuff) < 1 || Count(socket, MANA) < cost) return console.log(`[Зачарование] ${equipKey}: не хватает руны ${stuff} или маны ${cost}`);

    const UseItem = require('../Item/UseItem').default;
    await UseItem(socket, Number(stuff), 1);
    if (cost > 0) await UseItem(socket, MANA, cost);
    const target = Find(socket, equipKey) || eq; // UseItem подменяет socket.userData
    const x = target.extra;

    const fullLuck = (Number(x.luck) || 0) >= MAX_LUCK;
    const n = x.randomEntry.length;
    const topAt = fullLuck ? Math.floor(rng() * n) : -1;
    const entries = x.randomEntry.map((_: any, i: number) => RollByStone(Number(target.id), Number(stuff), i + 1, i === topAt) || { ...x.randomEntry[i] });
    let extraSlot = EmptyEntry();
    if (NEW_SLOT_STONES.has(Number(stuff)) && !Number(x.finalAttrRandomEntry?.attr) && rng() < NEW_SLOT_CHANCE)
        extraSlot = RollByStone(Number(target.id), Number(stuff), n + 1, false, 3) || EmptyEntry();

    x.luck = fullLuck ? 0 : Math.min(MAX_LUCK, (Number(x.luck) || 0) + (Number(stones.get(Number(stuff))?.Luck) || 0));
    x.preRandomEntry = entries;
    x.preFinalAttrRandomEntry = extraSlot;
    st.total++; st.per[equipKey] = (st.per[equipKey] || 0) + 1;
    x.nextEnchantCost = NextCost(user, equipKey);

    reply({ luck: x.luck, nextCostMaNa: x.nextEnchantCost, entries, finalAttr: extraSlot });
    console.log(`[Зачарование] ${equipKey} (${target.id}) руна ${stuff}, мана ${cost}: ${entries.map((e: any) => `${e.attr}:${RankOf(e.randomId)}=${e.attrValue}`).join(' ')}${extraSlot.attr ? ` + слот ${extraSlot.attr}` : ''}, удача ${x.luck}`);
}

// kind 1 — заменить аффиксы, 2 — оставить прежние
export function Sure(socket: any, equipKey: number, kind: number) {
    const eq = Find(socket, equipKey);
    if (!eq?.extra) return;
    const x = eq.extra;
    if (kind === 1 && (x.preRandomEntry || []).length) {
        x.randomEntry = x.preRandomEntry.map((e: any, i: number) => ({ ...e, index: i + 1, kind: 1 }));
        if (Number(x.preFinalAttrRandomEntry?.attr) && !Number(x.finalAttrRandomEntry?.attr)) x.finalAttrRandomEntry = { ...x.preFinalAttrRandomEntry, kind: 3 };
        x.enchant = 1;
        x.finalAttr = FinalAttr(eq);
    }
    const changed = kind === 1 && (x.preRandomEntry || []).length;
    x.preRandomEntry = [];
    x.preFinalAttrRandomEntry = EmptyEntry();
    socket.send(CmdID.item.senchantequip, SEnchantEquip.Marshal({
        equipKey, kind, luck: Number(x.luck) || 0, randomEntry: x.randomEntry || [], finalAttrEntry: x.finalAttrRandomEntry || EmptyEntry(),
        power: Number(x.power) || 0, finalAttr: x.finalAttr || [],
    } as any));
    if (changed && Number(x.roleId)) {
        const role = socket.userData.PlayerInfo.Roles.find((r: any) => r.equips?.some(([, k]: any) => Number(k) === Number(equipKey)));
        if (role) require('./SpecialWeapon').RefreshRoleProperties(socket, role);
    }
    console.log(`[Зачарование] ${equipKey}: ${kind === 1 ? 'заменено' : 'отказ'}`);
}
