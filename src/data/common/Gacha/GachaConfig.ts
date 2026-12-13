// Призыв (гача). Настройки можно менять здесь — сервер перезапустится сам.
//
// Баннеры и куклы берутся из таблиц самого клиента (EN 0.2.2): clientdata.json сделан скриптом
// tools/export_gacha_data.py. Таблицы сервера — от китайской версии, номера баннеров там другие.
import ClientData from './clientdata.json';
import ServerRoleConfig from '../../excel/role/roleconfig.json';
import ServerRoleSkin from '../../excel/role/croleskin.json';
import { ReadSettings, WriteSettings } from '../../../admin/SettingsFile';

// Значения по умолчанию. Меняются в веб-панели (http://localhost:5000/admin) -> settings/gacha.json
export const DefaultGacha = {
    money: 35008,          // Soul
    priceOne: 200,
    priceTen: 2000,
    // шансы в десятитысячных долях (сумма 10000): UR 3%, SSR 12%, SR 35%, R 50%
    rates: { ur: 300, ssr: 1200, sr: 3500, r: 5000 },
    // Гарантии — как в описании баннеров игры (ccardpool describetitle/detaileddescribe, cworditem 1802478/1802480):
    // «A UR Doll is guaranteed … within 80 summons», «A Rate-up Doll is guaranteed … within 160 summons»;
    // «The guarantee count for each pool carries over from the previous pool of the same type» — счётчики общие
    // для баннеров одного типа (Awakening / Dreamland / Exclusive / Element / Soul Summon)
    pity: 80,              // гарантированный UR: не позже чем через столько призывов
    upPity: 160,           // гарантированная кукла баннера: не позже чем через столько призывов
    upChance: 0.5,         // доля UP-куклы среди выпавших UR в баннере с UP (точной доли в игре не записано)
    // какие баннеры показывать (id из клиентской таблицы item/ccardpool). 110000 — обычный призыв.
    poolIds: [
        400012, // Ella — Dragon Lass (девочка-дракон)
        400053, // Princess Amanami
        400052, // Нинса (凝莎)
        400051, // Snowshine
        400049, // Curtana
        400048, // Сиинь (夕音)
        400047, // Хао (灏)
        400045, // Амморэ (阿墨莱)
        400044, // Шано (莎诺)
        400043, // Корал (柯莱尔)
        400042, // Найцзе (奈解)
        110000, // обычный призыв
    ],
};
export type GachaSettings = typeof DefaultGacha;

// Текущие настройки (один и тот же объект, меняется на месте)
export const Gacha: GachaSettings = JSON.parse(JSON.stringify(DefaultGacha));

export function DollSummonCosts() {
    return {
        itemid: 30076, itemnum: 1,       // Soul Cryolite
        itemidTen: 30077, itemnumTen: 1, // Large Soul Cryolite
        moneyId: Gacha.money, moneyNum: Gacha.priceOne,
        moneyIdTen: Gacha.money, moneyNumTen: Gacha.priceTen,
    };
}

// ---------- дальше расчёты, менять не нужно ----------

const values = (t: any) => Object.values(t.Data ?? t) as any[];
const data = ClientData as any;

const roleItemByRole = new Map<number, number>(data.roleItems.map((r: any) => [r.roleid, r.id]));
const clientSkins = new Set<number>(data.skins);
const serverRoles = new Set<number>(values(ServerRoleConfig).map(r => r.id));
const serverSkins = new Set<number>(values(ServerRoleSkin).map(r => r.id));
const pools = new Map<number, any>(data.pools.map((p: any) => [p.id, p]));

// Клиент помечает баннеры с предложением «Once only: 50% off» через ccardpool.discountText.
export function DollSummonDiscount(user: any, poolId: number): { itemId: number; price: number } | null {
    const pool = pools.get(poolId);
    if (pool?.type !== 1 || !pool.halfPriceTen || Gacha.money <= 0 || Gacha.priceTen < 2) return null;
    if (user.PlayerInfo.UserInfo.gachaDiscounts?.[poolId]) return null;
    return { itemId: Gacha.money, price: Math.ceil(Gacha.priceTen / 2) };
}

export function MarkDollSummonDiscountUsed(user: any, poolId: number) {
    const info = user.PlayerInfo.UserInfo;
    (info.gachaDiscounts ??= {})[poolId] = true;
}

// В общий пул входят UR из баннеров клиента и куклы, ресурсы которых проверены отдельно.
const releasedUR = new Set<number>(
    data.pools.filter((p: any) => p.type === 1 && p.up > 0 && p.up < 1000).map((p: any) => p.up)
);
const additionalUR = new Set([12, 82, 85, 93, 98, 101, 104, 116, 117, 124]);
export const HasFeaturedDollBanner = (roleId: number) => releasedUR.has(roleId);

const candidates = (data.roles as any[]).filter(r =>
    r.id !== 1 && r.id !== 62 &&
    !String(r.name).includes('废弃') &&
    roleItemByRole.has(r.id) && clientSkins.has(r.id) &&
    serverRoles.has(r.id) && serverSkins.has(r.id) &&   // сервер должен уметь создать куклу
    r.rarity >= 1 && r.rarity <= 4
);

export const RolesByRarity: Record<'ur' | 'ssr' | 'sr' | 'r', number[]> = {
    ur:  candidates.filter(r => r.rarity === 4 && (releasedUR.has(r.id) || additionalUR.has(r.id))).map(r => r.id),
    ssr: candidates.filter(r => r.rarity === 3).map(r => r.id),
    sr:  candidates.filter(r => r.rarity === 2).map(r => r.id),
    r:   candidates.filter(r => r.rarity === 1).map(r => r.id),
};

export const RarityOfRole = new Map<number, number>((data.roles as any[]).map(r => [r.id, r.rarity]));
export const RoleItemId = (roleId: number) => roleItemByRole.get(roleId) || 0;
export const CardGetItem = new Map<number, any>((data.cardGetItem as any[]).map(r => [r.id, r]));
// Что даётся за повтор куклы (камни души): [[itemId, num], ...]
export function ResolveItems(roleId: number): [number, number][] {
    const r = data.resolve[String(RoleItemId(roleId))];
    if (!r) return [];
    return r.items.map((id: number, i: number) => [id, r.nums[i] || 0] as [number, number]).filter(([id, n]: [number, number]) => id && n);
}

// UP-кукла баннера (или 0)
export function UpRole(poolId: number): number {
    const id = pools.get(poolId)?.up;
    return id && id > 0 && id < 1000 && RolesByRarity.ur.includes(id) ? id : 0;
}

// Тип баннера и его гарантии (clientdata.json: kind — poolNameTextID, urGuarantee — waterLevelType 2, upGuarantee — waterLevelType2 1)
export function PoolInfo(poolId: number): { kind: number; urGuarantee: boolean; upGuarantee: boolean } {
    const p = pools.get(poolId) || {};
    return { kind: Number(p.kind) || poolId, urGuarantee: p.urGuarantee !== false, upGuarantee: !!p.upGuarantee && UpRole(poolId) > 0 };
}

// Счётчики гарантий игрока для типа баннера: ur — призывов без UR, up — призывов без куклы баннера.
// Хранятся в UserInfo.gachaCounters[тип]. Раньше был один общий счётчик gachaPity — он переходит в тип,
// на котором игрок крутит первым после обновления.
export function Counters(user: any, poolId: number): { ur: number; up: number } {
    const info = user.PlayerInfo.UserInfo;
    if (!info.gachaCounters || typeof info.gachaCounters !== 'object') info.gachaCounters = {};
    const kind = String(PoolInfo(poolId).kind);
    if (!info.gachaCounters[kind]) {
        const legacy = Number(info.gachaPity) || 0;
        info.gachaCounters[kind] = { ur: legacy, up: legacy };
        delete info.gachaPity;
    }
    return info.gachaCounters[kind];
}
// Сколько призывов осталось до гарантии (для окна баннера: «A UR Doll is guaranteed within N summons», N = 1 — «next»)
export function Remaining(user: any, poolId: number) {
    const info = user?.PlayerInfo?.UserInfo;
    const kind = String(PoolInfo(poolId).kind);
    const c = info?.gachaCounters?.[kind] || { ur: Number(info?.gachaPity) || 0, up: Number(info?.gachaPity) || 0 };
    return { ur: Math.max(1, Gacha.pity - (Number(c.ur) || 0)), up: Math.max(1, Gacha.upPity - (Number(c.up) || 0)) };
}

// Пулы на экране призыва: пулы включённых баннеров призыва из списка событий (SummonBanners.ts), затем — из настроек
export function ActivePools() {
    const fromEvents: number[] = require('./SummonBanners').EventPools();
    return [...new Set([...fromEvents, ...Gacha.poolIds])].filter(id => pools.has(id) && pools.get(id).type === 1);
}

// ---------- Element Summon ----------
// Справка игры (cworditem 1802482): «Element Summon: … The pool includes all R&SR Dolls, and all SSR&UR Dolls of
// the featuring element, except Anemone: Elementalist». Тип пула — poolNameTextID 1803375, стихия — в названии
// (celementcfg: 1 Mercury 水银, 2 Saltstone 盐石, 3 Brimstone 硫火).
const ELEMENT_KIND = 1803375, ELEMENTALIST = 12;
const ELEMENT_NAMES: [string, number][] = [['水银', 1], ['盐石', 2], ['硫火', 3]];
const roleElement = new Map<number, number>(values(ServerRoleConfig).map(r => [Number(r.id), Number(r.element) || 0]));
export function PoolElement(poolId: number): number {
    const p = pools.get(poolId);
    if (!p || Number(p.kind) !== ELEMENT_KIND) return 0;
    return ELEMENT_NAMES.find(([n]) => String(p.name).includes(n))?.[1] || 0;
}
// куклы пула по редкости: у стихийного — SSR и UR только его стихии
export function PoolRoles(poolId: number): Record<'ur' | 'ssr' | 'sr' | 'r', number[]> {
    const e = PoolElement(poolId);
    if (!e) return RolesByRarity;
    const own = (ids: number[]) => ids.filter(id => roleElement.get(id) === e && id !== ELEMENTALIST);
    return { ur: own(RolesByRarity.ur), ssr: own(RolesByRarity.ssr), sr: RolesByRarity.sr, r: RolesByRarity.r };
}

// Все ролевые баннеры клиента (для панели)
export function AllPools(): { id: number, up: number }[] {
    return (data.pools as any[]).filter(p => p.type === 1).map(p => ({ id: p.id, up: UpRole(p.id) }));
}

export function ValidateGacha(g: any): string | null {
    if (!g || typeof g !== 'object') return 'нет данных';
    for (const k of ['money', 'priceOne', 'priceTen', 'pity', 'upPity']) {
        if (!Number.isInteger(g[k]) || g[k] < 0) return `${k}: нужно целое число от 0`;
    }
    if (g.pity < 1) return 'гарант должен быть от 1';
    if (g.upPity < 1) return 'гарант куклы баннера должен быть от 1';
    if (typeof g.upChance !== 'number' || g.upChance < 0 || g.upChance > 1) return 'шанс UP: от 0 до 1';
    const r = g.rates || {};
    for (const k of ['ur', 'ssr', 'sr', 'r']) {
        if (!Number.isInteger(r[k]) || r[k] < 0) return `шанс ${k}: нужно целое число от 0`;
    }
    if (r.ur + r.ssr + r.sr + r.r !== 10000) return `сумма шансов должна быть 100% (сейчас ${(r.ur + r.ssr + r.sr + r.r) / 100}%)`;
    if (!Array.isArray(g.poolIds) || g.poolIds.length === 0) return 'нужен хотя бы один баннер';
    for (const id of g.poolIds) {
        if (!pools.has(id) || pools.get(id).type !== 1) return `баннера ${id} нет в клиенте`;
    }
    if (new Set(g.poolIds).size !== g.poolIds.length) return 'баннеры повторяются';
    return null;
}

function ApplyGacha(g: GachaSettings) {
    Object.assign(Gacha, JSON.parse(JSON.stringify({
        money: g.money, priceOne: g.priceOne, priceTen: g.priceTen,
        rates: g.rates, pity: g.pity, upPity: g.upPity, upChance: g.upChance, poolIds: g.poolIds,
    })));
}

export function SaveGacha(g: GachaSettings) {
    ApplyGacha(g);
    WriteSettings('gacha.json', Gacha);
}

export function ResetGacha() {
    SaveGacha(DefaultGacha);
}

{
    const saved = ReadSettings<GachaSettings>('gacha.json');
    if (saved) {
        const merged = { ...DefaultGacha, ...saved, rates: { ...DefaultGacha.rates, ...(saved.rates || {}) } };
        if (ValidateGacha(merged) === null) ApplyGacha(merged);
        else console.log('[Gacha] settings/gacha.json с ошибкой — использую значения по умолчанию: ' + ValidateGacha(merged));
    }
}
