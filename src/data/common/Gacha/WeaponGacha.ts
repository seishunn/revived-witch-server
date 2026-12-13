// Призыв оружия (Recollection Summon). Настройки — в веб-панели -> settings/weapon_gacha.json
//
// Шансы (как в оригинале): уникальное оружие 5%, легендарное снаряжение 3%, золотое 42%, материалы 50%.
// Данные баннеров — из клиента: weapondata.json (tools/export_weapon_data.py).
import WeaponData from './weapondata.json';
import { ReadSettings, WriteSettings } from '../../../admin/SettingsFile';
import { IsEquip, IsUniqueEquip, UniqueEquipOfRole, UniqueEquipOwner } from '../Equip/Equip';
import { HasFeaturedDollBanner, RolesByRarity } from './GachaConfig';

const data = WeaponData as any;
type Tier = 'unique' | 'legendary' | 'gold' | 'material';
export const Tiers: Tier[] = ['unique', 'legendary', 'gold', 'material'];

const details = new Map<number, number[]>(Object.entries<number[]>(data.details).map(([k, v]) => [Number(k), v]));
const uniqueRole = new Map<number, number>(Object.entries<number>(data.unique).map(([k, v]) => [Number(k), v]));
// Оружие Синмары, Грасин и Аурис есть у клиента, но отсутствует в исходных группах Recollection Summon.
const additionalUnique: number[] = [];
for (const roleId of [82, 93, 116]) {
    const itemId = UniqueEquipOfRole(roleId);
    if (!IsUniqueEquip(itemId)) continue;
    uniqueRole.set(itemId, roleId);
    additionalUnique.push(itemId);
}
const pools = new Map<number, any>((data.pools as any[]).map(p => [p.id, p]));
const defaultWeaponRoles = new Set<number>([
    ...RolesByRarity.ur.filter(HasFeaturedDollBanner), ...RolesByRarity.ssr, ...RolesByRarity.sr, ...RolesByRarity.r,
]);

function PoolGroups(poolId: number) {
    const show: number[] = pools.get(poolId)?.show || [];
    // [группа UP, уникальные, легендарные, золотые, материалы] или без группы UP
    const g = show.length >= 5 ? show.slice(1) : show;
    const list = (id: number, ok: (i: number) => boolean) => (details.get(id) || []).filter(ok);
    return {
        unique: details.has(g[0]) ? [...new Set([...list(g[0], IsUniqueEquip), ...additionalUnique])] : [],
        legendary: list(g[1], IsEquip),
        gold: list(g[2], IsEquip),
        material: list(g[3], () => true),
    };
}

export function WeaponUp(poolId: number): number {
    const up = pools.get(poolId)?.up || 0;
    return IsUniqueEquip(up) ? up : 0;
}
export function UniqueRoleOf(itemId: number) { return UniqueEquipOwner(itemId) || uniqueRole.get(itemId) || 0; }

// по умолчанию: баннер оружия Эллы + 9 самых новых, у которых персонаж есть в игре
function DefaultPoolIds(): number[] {
    const good = (data.pools as any[])
        .filter(p => WeaponUp(p.id) && defaultWeaponRoles.has(UniqueRoleOf(p.up)) && PoolGroups(p.id).unique.length)
        .sort((a, b) => b.id - a.id);
    const ella = good.find(p => UniqueRoleOf(p.up) === 17);
    const rest = good.filter(p => p !== ella && !(ella && p.up === ella.up));
    const seen = new Set<number>(), out: number[] = [];
    for (const p of [ella, ...rest]) {
        if (!p || seen.has(p.up)) continue;
        seen.add(p.up); out.push(p.id);
        if (out.length >= 10) break;
    }
    return out;
}

export const DefaultWeaponGacha = {
    money: 35001,
    priceOne: 150,
    priceTen: 1500,
    rates: { unique: 500, legendary: 300, gold: 4200, material: 5000 } as Record<Tier, number>,
    pity: 80,          // гарантированное уникальное оружие, если его не было столько призывов подряд
    upChance: 0.5,     // доля оружия с баннера среди выпавших уникальных
    // сколько даётся за один выпавший материал
    materials: { 35026: 50, 70003: 1, 70002: 2, 79002: 3, 79001: 10 } as Record<string, number>,
    poolIds: DefaultPoolIds(),
};
export type WeaponGachaSettings = typeof DefaultWeaponGacha;
export const WeaponGacha: WeaponGachaSettings = JSON.parse(JSON.stringify(DefaultWeaponGacha));

export function IsWeaponPool(poolId: number) { return pools.has(poolId); }
export function ActiveWeaponPools() { return WeaponGacha.poolIds.filter(id => pools.has(id)); }
export function AllWeaponPools() {
    return (data.pools as any[]).map(p => ({ id: p.id, up: WeaponUp(p.id), role: UniqueRoleOf(WeaponUp(p.id)), time: p.time }));
}

export function RollWeapon(poolId: number, tier: Tier): number {
    const groups = PoolGroups(poolId);
    if (tier === 'unique') {
        const up = WeaponUp(poolId);
        if (up && Math.random() < WeaponGacha.upChance) return up;
        const list = groups.unique.length ? groups.unique : (up ? [up] : []);
        return list[Math.floor(Math.random() * list.length)] || 0;
    }
    const list = groups[tier];
    return list[Math.floor(Math.random() * list.length)] || 0;
}
export function PoolContents(poolId: number) { return { up: WeaponUp(poolId), ...PoolGroups(poolId) }; }

export function ValidateWeaponGacha(g: any): string | null {
    if (!g || typeof g !== 'object') return 'нет данных';
    for (const k of ['money', 'priceOne', 'priceTen', 'pity']) {
        if (!Number.isInteger(g[k]) || g[k] < 0) return `${k}: нужно целое число от 0`;
    }
    if (g.pity < 1) return 'гарант должен быть от 1';
    if (typeof g.upChance !== 'number' || g.upChance < 0 || g.upChance > 1) return 'шанс оружия с баннера: от 0 до 1';
    const r = g.rates || {};
    for (const k of Tiers) if (!Number.isInteger(r[k]) || r[k] < 0) return `шанс ${k}: нужно целое число от 0`;
    if (Tiers.reduce((a, k) => a + r[k], 0) !== 10000) return 'сумма шансов должна быть 100%';
    for (const [id, n] of Object.entries(g.materials || {})) if (!Number.isInteger(n) || (n as number) < 0) return `материал ${id}: нужно целое число`;
    if (!Array.isArray(g.poolIds) || !g.poolIds.length) return 'нужен хотя бы один баннер';
    for (const id of g.poolIds) if (!pools.has(id)) return `баннера ${id} нет в клиенте`;
    if (new Set(g.poolIds).size !== g.poolIds.length) return 'баннеры повторяются';
    return null;
}

function Apply(g: WeaponGachaSettings) {
    Object.assign(WeaponGacha, JSON.parse(JSON.stringify({
        money: g.money, priceOne: g.priceOne, priceTen: g.priceTen, rates: g.rates,
        pity: g.pity, upChance: g.upChance, materials: g.materials, poolIds: g.poolIds,
    })));
}
export function SaveWeaponGacha(g: WeaponGachaSettings) { Apply(g); WriteSettings('weapon_gacha.json', WeaponGacha); }
export function ResetWeaponGacha() { SaveWeaponGacha(DefaultWeaponGacha); }

{
    const saved = ReadSettings<WeaponGachaSettings>('weapon_gacha.json');
    if (saved) {
        const merged = { ...DefaultWeaponGacha, ...saved, rates: { ...DefaultWeaponGacha.rates, ...(saved.rates || {}) }, materials: { ...DefaultWeaponGacha.materials, ...(saved.materials || {}) } };
        const err = ValidateWeaponGacha(merged);
        if (!err) Apply(merged); else console.log('[WeaponGacha] settings/weapon_gacha.json с ошибкой: ' + err);
    }
}
