// Усиление снаряжения (Forge Equipment → Enhance).
//
// Игра (strengthenequiptabcell.lua) шлёт cstrengthenequip { equipKey, costEquip: [ключи снаряжения], stuffs: [[камень, число]] }.
// Опыт: камни усиления — equip/cequipstrengthenitem.Exp; снаряжение-материал — то, что из него получилось бы
// при разборе (citemattr.resolvegetitem + 80% вложенного опыта, Equip:GetResolveItemInfo).
// Цена в мане и уровни — equip/cequipstrengthencfg (needExp / needMana по качеству pinJi), формулы как у клиента (equip.lua),
// чтобы списанная мана совпадала с той, что игра показала.
// Ответ: sequiplevelup (уровень вырос) или sequipexpup (только опыт); съеденное снаряжение — sremoveitem.
import CStrengthenCfg from '../../excel/equip/cequipstrengthencfg.json';
import CStrengthenItem from '../../excel/equip/cequipstrengthenitem.json';
import CEquipSpecialCfg from '../../excel/equip/cequipspecialcfg.json';
import CItemAttr from '../../excel/item/citemattr.json';
import CEquipBreakCfg from '../../excel/equip/cequipbreakcfg.json';
import { PinJi, MaxLevel, EquipStats, EquipPower, EquipBag } from './Equip';

const values = (t: any) => Object.values(t.Data ?? t) as any[];
const strengthenCfg = new Map<number, any>(values(CStrengthenCfg).map(r => [Number(r.id), r]));
const strengthenIds = [...strengthenCfg.keys()].sort((a, b) => a - b);
const stoneExp = new Map<number, any>(values(CStrengthenItem).map(r => [Number(r.id), r]));
const itemAttr = new Map<number, any>(values(CItemAttr).map(r => [Number(r.id), r]));
const RETURN_PERCENT = Number(values(CEquipSpecialCfg).find(r => r.id === 1)?.parameter) || 80;
export const MANA = 35002;

const need = (lv: number, pj: number, field = 'needExp') => Number(strengthenCfg.get(lv)?.[field]?.[pj - 1]) || 0;
const Lv = (eq: any) => Math.max(1, Number(eq.extra?.level) || 1);
const Exp = (eq: any) => Number(eq.extra?.exp) || 0;
const Stage = (eq: any) => Number(eq.extra?.stage) || 0;

// Опыт, нужный, чтобы дойти с 1 до уровня lv
function ExpToLevel(pj: number, lv: number) {
    let e = 0;
    for (let id = 2; id <= lv; id++) e += need(id, pj);
    return e;
}
export function TotalExp(eq: any) { return ExpToLevel(PinJi(eq.id), Lv(eq)) + Exp(eq); }

// Equip:GetLevelByExp
function LevelByExp(pj: number, exp: number) {
    let total = 0, level = 0;
    for (const lv of strengthenIds) {
        const n = need(lv, pj);
        if (n === 0) return lv - 1;
        total += n;
        if (exp < total) return lv - 1;
        if (exp === total) return lv;
        level = lv;
    }
    return level;
}

// Equip:GetTotalManaByExp — мана, вложенная в этот опыт
function TotalManaByExp(eq: any, exp: number) {
    const pj = PinJi(eq.id);
    const lv = LevelByExp(pj, exp);
    const exp1 = ExpToLevel(pj, lv);
    let mana = 0;
    for (let id = 2; id <= lv; id++) mana += need(id, pj, 'needMana');
    if (lv === MaxLevel(eq.id, Stage(eq)) && exp > exp1) exp = exp1;
    if (exp - exp1 > 0 && strengthenCfg.has(lv + 1)) mana += Math.floor((exp - exp1) / need(lv + 1, pj) * need(lv + 1, pj, 'needMana'));
    return mana;
}

// Equip:GetResolveItemInfo — что даёт снаряжение при разборе (камни усиления + мана)
export function ResolveItems(eq: any): Map<number, number> {
    const list = new Map<number, number>();
    const attr = itemAttr.get(Number(eq.id));
    (attr?.resolvegetitem || []).forEach((id: number, i: number) => {
        if (id > 0) list.set(id, Number(attr.resolvegetitemnum?.[i]) || 0);
    });
    if (Lv(eq) === 1 && Exp(eq) === 0) return list;
    const costExp = TotalExp(eq);
    const costMana = TotalManaByExp(eq, costExp);
    let left = Math.floor(costExp * RETURN_PERCENT / 100);
    const stones = [...stoneExp.values()].sort((a, b) => b.id - a.id);
    for (const s of stones) {
        if (s.decomposereturn !== 1) continue;
        const num = Math.floor(left / s.Exp);
        if (num > 0) { list.set(s.id, (list.get(s.id) || 0) + num); left -= s.Exp * num; }
    }
    list.set(MANA, Math.floor(costMana * RETURN_PERCENT / 100));
    return list;
}
function ExpOfItems(items: Iterable<[number, number]>) {
    let e = 0;
    for (const [id, n] of items) e += (Number(stoneExp.get(Number(id))?.Exp) || 0) * (Number(n) || 0);
    return e;
}

// Equip:GetNeedManaByExp — мана за добавленный опыт
export function NeedMana(eq: any, addExp: number) {
    const pj = PinJi(eq.id), max = MaxLevel(eq.id, Stage(eq));
    let curLv = Lv(eq);
    if (curLv >= max || !strengthenCfg.has(curLv + 1)) return 0;
    let mana = 0;
    let needExp = need(curLv + 1, pj) - Exp(eq);
    if (addExp >= needExp) {
        while (addExp >= needExp) {
            const full = need(curLv + 1, pj);
            mana += needExp >= full ? need(curLv + 1, pj, 'needMana') : needExp / full * need(curLv + 1, pj, 'needMana');
            addExp -= needExp;
            curLv += 1;
            if (max <= curLv) { addExp = 0; break; }
            needExp = need(curLv + 1, pj);
        }
        if (addExp !== 0) mana += addExp / needExp * need(curLv + 1, pj, 'needMana');
    } else {
        mana += addExp / need(curLv + 1, pj) * need(curLv + 1, pj, 'needMana');
    }
    return Math.floor(mana);
}

// Характеристики по уровням (spreviewequipattrs): уровень -> итоговые характеристики
export function PreviewAttrs(eq: any): [number, { attrs: [number, number][] }][] {
    const out: [number, { attrs: [number, number][] }][] = [];
    for (let lv = Lv(eq); lv <= MaxLevel(eq.id, Stage(eq)); lv++) out.push([lv, { attrs: EquipStats(eq.id, lv, Stage(eq)) }]);
    return out;
}

export interface StrengthenResult { ok: boolean; why?: string; eq?: any; levelUp?: boolean; mana?: number; addExp?: number; eaten?: any[] }

// Проверить и посчитать (ничего не меняет). costEquip — ключи снаряжения, stuffs — [[камень, число]].
export function Plan(user: any, equipKey: number, costEquip: number[], stuffs: [number, number][], countOf: (id: number) => number): StrengthenResult {
    const bag = EquipBag(user);
    const eq = bag.items.find((i: any) => Number(i.key) === Number(equipKey));
    if (!eq) return { ok: false, why: `нет снаряжения ${equipKey}` };
    const max = MaxLevel(eq.id, Stage(eq));
    if (Lv(eq) >= max) return { ok: false, why: 'уже максимальный уровень' };

    const eaten: any[] = [];
    for (const key of new Set(costEquip.map(Number))) {
        const m = bag.items.find((i: any) => Number(i.key) === key);
        if (!m) return { ok: false, why: `нет материала ${key}` };
        if (key === Number(equipKey)) return { ok: false, why: 'нельзя усилить предмет им самим' };
        if (Number(m.extra?.roleId)) return { ok: false, why: `материал ${key} надет на персонажа` };
        if (Number(m.extra?.lock)) return { ok: false, why: `материал ${key} заблокирован` };
        eaten.push(m);
    }
    const need = new Map<number, number>();
    for (const [id, n] of stuffs) {
        if (!stoneExp.has(Number(id)) || !(n > 0)) return { ok: false, why: `не камень усиления: ${id}` };
        need.set(Number(id), (need.get(Number(id)) || 0) + Number(n));
    }
    for (const [id, n] of need) if (countOf(id) < n) return { ok: false, why: `не хватает ${id} x${n}` };

    let addExp = ExpOfItems(need);
    for (const m of eaten) addExp += ExpOfItems(ResolveItems(m));
    if (addExp <= 0) return { ok: false, why: 'нечем усиливать' };
    const mana = NeedMana(eq, addExp);
    if (countOf(MANA) < mana) return { ok: false, why: `не хватает маны: нужно ${mana}` };
    return { ok: true, eq, mana, addExp, eaten };
}

// ---------- Прорыв (Ascend): поднимает предел уровня ----------
// equip/cequipbreakcfg, строка (качество, текущий прорыв): materialEquipNum предметов качества materialEquipPinji,
// manaCost маны, itemId/itemNum (сейчас везде 0). Предмет должен быть на пределе уровня; следующая строка должна быть.
const breakRows = values(CEquipBreakCfg);
const BreakRow = (pj: number, stage: number) => breakRows.find(r => r.pinJi === pj && r.breaklv === stage);

export interface BreakPlan { ok: boolean; why?: string; eq?: any; eaten?: any[]; mana?: number; items?: [number, number][] }
export function PlanBreak(user: any, equipKey: number, costKeys: number[], countOf: (id: number) => number): BreakPlan {
    const bag = EquipBag(user);
    const eq = bag.items.find((i: any) => Number(i.key) === Number(equipKey));
    if (!eq) return { ok: false, why: `нет снаряжения ${equipKey}` };
    const pj = PinJi(eq.id), stage = Stage(eq);
    const row = BreakRow(pj, stage);
    if (!row || !BreakRow(pj, stage + 1)) return { ok: false, why: 'прорыв уже максимальный' };
    if (Lv(eq) < MaxLevel(eq.id, stage)) return { ok: false, why: `уровень ${Lv(eq)} ниже предела ${MaxLevel(eq.id, stage)}` };

    const keys = [...new Set(costKeys.map(Number).filter(k => k > 0))];
    if (keys.length !== Number(row.materialEquipNum)) return { ok: false, why: `нужно ${row.materialEquipNum} предметов, выбрано ${keys.length}` };
    const eaten: any[] = [];
    for (const key of keys) {
        const m = bag.items.find((i: any) => Number(i.key) === key);
        if (!m) return { ok: false, why: `нет материала ${key}` };
        if (key === Number(equipKey)) return { ok: false, why: 'нельзя использовать сам предмет' };
        if (Number(m.extra?.roleId)) return { ok: false, why: `материал ${key} надет на персонажа` };
        if (Number(m.extra?.lock)) return { ok: false, why: `материал ${key} заблокирован` };
        if (PinJi(m.id) !== Number(row.materialEquipPinji)) return { ok: false, why: `материал ${key} не того качества` };
        eaten.push(m);
    }
    const items: [number, number][] = (row.itemId || []).map((id: number, i: number) => [Number(id), Number(row.itemNum?.[i]) || 0] as [number, number]).filter(([id, n]: any) => id > 0 && n > 0);
    for (const [id, n] of items) if (countOf(id) < n) return { ok: false, why: `не хватает ${id} x${n}` };
    const mana = Number(row.manaCost) || 0;
    if (countOf(MANA) < mana) return { ok: false, why: `не хватает маны: нужно ${mana}` };
    return { ok: true, eq, eaten, mana, items };
}
export function ApplyBreak(eq: any) {
    eq.extra.stage = Stage(eq) + 1;
    const stats = EquipStats(eq.id, Lv(eq), eq.extra.stage);
    eq.extra.baseAttr = stats.map(a => [...a]);
    eq.extra.finalAttr = require('./Enchant').FinalAttr(eq, stats); // + аффиксы
    eq.extra.power = EquipPower(eq.id, Lv(eq), eq.extra.stage);
}

// Применить опыт к снаряжению (с учётом предела уровня). Возвращает, вырос ли уровень.
export function ApplyExp(eq: any, addExp: number): boolean {
    const pj = PinJi(eq.id), max = MaxLevel(eq.id, Stage(eq));
    const before = Lv(eq);
    const total = Math.min(TotalExp(eq) + addExp, ExpToLevel(pj, max));
    const lv = Math.min(max, Math.max(1, LevelByExp(pj, total)));
    eq.extra.level = lv;
    eq.extra.exp = lv >= max ? 0 : total - ExpToLevel(pj, lv);
    if (lv !== before) {
        const stats = EquipStats(eq.id, lv, Stage(eq));
        eq.extra.baseAttr = stats.map(a => [...a]);
        eq.extra.finalAttr = require('./Enchant').FinalAttr(eq, stats); // + аффиксы
        eq.extra.power = EquipPower(eq.id, lv, Stage(eq));
    }
    return lv !== before;
}
