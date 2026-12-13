// Содержимое магазина (на оригинальном сервере это было на стороне сервера, в клиенте таблиц нет).
// Цены и ассортимент меняются в веб-панели (http://localhost:5000/admin) и хранятся в settings/shop.json.
// Ниже — значения по умолчанию (если shop.json нет).
import { ReadSettings, WriteSettings } from '../../../admin/SettingsFile';
import FurnitureData from '../Yard/client_furniture.json'; // мебель и темы из таблиц клиента (tools/export_furniture.py)
import { IsFurnitureId } from '../Yard/Furniture';
import ChristmasShops from '../Activity/client_christmas_shops.json';
import { HasSkin, SkinByItem } from '../Role/Skins';
import { IsFrameItem } from '../User/Heads';
import { IsUniqueEquip, UniqueEquipOfRole } from '../Equip/Equip';
import ClientGachaData from '../Gacha/clientdata.json';
import ItemAttr from '../../excel/item/citemattr.json';
import { GUILD_SHOP, GUILD_COIN, ShopGoods as GuildShopGoods, ShopLevel as GuildShopLevel, ShopRequiredLevel } from '../Guild/Guild';
//
// Валюты: 35001 алмазы, 35002 мана, 35003 энергия (精神), 35011 белые лепестки, 35012 золотые.
// limit: -1 = без ограничений.

export interface ShopGood {
    goodId: number;
    itemId: number;      // что получаем
    itemSum: number;     // сколько за одну покупку
    moneyType: number;   // чем платим
    price: number;       // цена одной покупки
    limit: number;
    reset?: 'weekly' | 'monthly'; // лимит обновляется (неделя — с понедельника 4:00, месяц — с 1-го числа 4:00)
    expiresAt?: number; // срок продажи, Unix в миллисекундах
}

export interface ShopDef {
    shopType: number;    // из recharge.cshoptypeconfig (5 = «杂货», вкладка «Разное»)
    moneyType: string;   // какие валюты показывать сверху, через «;»
    goods: ShopGood[];
    nextGoodId?: number;
}

const MANA = 35002, DIAMOND = 35001, SPIRIT = 35003;
const GOLDEN_PETAL_SHOP = 8;
export const ShopHeaderCurrencies = Object.values(ItemAttr.Data)
    .filter(i => i.id >= 35001 && i.id <= 35075 && (i.id <= 35003 || i.itemtypeid === 305))
    .map(i => i.id).sort((a, b) => a - b);
const headerCurrencies = new Set(ShopHeaderCurrencies);

const goldenPetalCosmetics: [number, number, number][] = [
    [806, 90008, 0], [807, 90009, 0], // костюмы с неполным комплектом ресурсов клиента
    [808, 90026, 980], [809, 90029, 980], [810, 90032, 980], [811, 90038, 980],
    [812, 90053, 980], [813, 90054, 980], [814, 90055, 980],
    [815, 31034, 100], [816, 31071, 100], [817, 31122, 100], [818, 31226, 100],
    [819, 31287, 100], [820, 31309, 100], [821, 31456, 100],
];

function crystals(startId: number, ids: number[], sum: number, price: number) {
    return ids.map((itemId, i) => ({ goodId: startId + i, itemId, itemSum: sum, moneyType: MANA, price, limit: -1 }));
}

export const SpiritItemId = SPIRIT;
export const FRIEND_SHOP = 9, FRIEND_POINTS = 35009, FRIEND_REFRESH_COST = 100;

export const Shops: Record<number, ShopDef> = {
    // «Белые лепестки» — энергия и кристаллы прорыва за ману
    7: {
        shopType: 5,
        moneyType: '35011;35002',
        goods: [
            { goodId: 701, itemId: SPIRIT, itemSum: 60,  moneyType: MANA, price: 2000, limit: -1 },
            { goodId: 702, itemId: SPIRIT, itemSum: 120, moneyType: MANA, price: 3500, limit: -1 },
            // низшие кристаллы: защита, разрушение, убийство, помехи, лечение, магия
            ...crystals(710, [75000, 75003, 75006, 75009, 75012, 75015], 5, 1000),
            // средние
            ...crystals(720, [75001, 75004, 75007, 75010, 75013, 75016], 5, 3000),
            // высшие
            ...crystals(730, [75002, 75005, 75008, 75011, 75014, 75017], 5, 8000),
        ],
    },
    // «Золотые лепестки» — энергия и мана за алмазы
    [GOLDEN_PETAL_SHOP]: {
        shopType: 5,
        moneyType: `${SPIRIT};${MANA};${DIAMOND}`,
        goods: [
            { goodId: 801, itemId: SPIRIT, itemSum: 60,      moneyType: DIAMOND, price: 50,  limit: -1 },
            { goodId: 802, itemId: SPIRIT, itemSum: 200,     moneyType: DIAMOND, price: 150, limit: -1 },
            { goodId: 803, itemId: MANA,   itemSum: 100000,  moneyType: DIAMOND, price: 100, limit: -1 },
            { goodId: 804, itemId: MANA,   itemSum: 1000000, moneyType: DIAMOND, price: 800, limit: -1 },
            ...goldenPetalCosmetics.map(([goodId, itemId, price]) => ({
                goodId, itemId, price, itemSum: 1, moneyType: DIAMOND, limit: 1,
            })),
        ],
    },
    [FRIEND_SHOP]: {
        shopType: 5,
        moneyType: String(FRIEND_POINTS),
        goods: [
            [901, MANA, 20000, 50], [902, 75000, 5, 80], [903, SPIRIT, 30, 100],
            [904, MANA, 50000, 100], [905, 75003, 5, 80], [906, 75006, 5, 80],
        ].map(([goodId, itemId, itemSum, price]) => ({ goodId, itemId, itemSum, price, moneyType: FRIEND_POINTS, limit: 1 })),
    },
};

// Значения по умолчанию (копия) и загрузка сохранённых из панели
export const DefaultShops: Record<number, ShopDef> = JSON.parse(JSON.stringify(Shops));

function ReplaceShops(next: Record<number, ShopDef>) {
    // меняем содержимое того же объекта — его уже импортировали другие файлы
    for (const id of Object.keys(Shops)) delete (Shops as any)[id];
    Object.assign(Shops, next);
}

// Проверка перед сохранением. Разрешены магазины из DefaultShops.
export function ValidateShops(next: any): string | null {
    if (!next || typeof next !== 'object') return 'нет данных';
    const ids = new Set<number>();
    for (const shopId of Object.keys(next)) {
        if (!(Number(shopId) in DefaultShops)) return `неизвестный магазин ${shopId}`;
        const shop = next[shopId];
        if (!Array.isArray(shop?.goods)) return `магазин ${shopId}: нет списка товаров`;
        if (shop.moneyType !== undefined && shop.moneyType !== '') {
            if (typeof shop.moneyType !== 'string') return `магазин ${shopId}: неверный список валют в шапке`;
            const currencies = shop.moneyType.split(';');
            if (new Set(currencies).size !== currencies.length || currencies.some(id => !/^\d{5}$/.test(id) || !headerCurrencies.has(Number(id))))
                return `магазин ${shopId}: неизвестная или повторяющаяся валюта в шапке`;
        }
        for (const g of shop.goods) {
            for (const k of ['goodId', 'itemId', 'itemSum', 'moneyType', 'price', 'limit']) {
                if (!Number.isInteger(g?.[k])) return `магазин ${shopId}: поле ${k} должно быть целым числом`;
            }
            if (g.itemSum <= 0) return `товар ${g.goodId}: количество должно быть больше 0`;
            if (Number(shopId) === FURNITURE_SHOP && (!IsFurnitureId(g.itemId) || g.goodId !== g.itemId ||
                g.itemSum !== 1 || g.moneyType !== FURNITURE_COIN || g.limit < 0 || g.reset !== undefined || g.expiresAt !== undefined))
                return `товар ${g.goodId}: укажите предмет мебели и постоянный конечный запас. Мебель продаётся по одной штуке за Furniture Coin`;
            if (Number(shopId) === DOLL_EQUIP_SHOP && g.goodId > 1000 && g.goodId < 2000
                && (g.itemId !== 31089 || g.itemSum !== 1)) return `товар ${g.goodId}: для сундука нужно выбрать Legendary Equipment Box ×1`;
            if (g.price < 0) return `товар ${g.goodId}: цена не может быть отрицательной`;
            if (g.reset !== undefined && g.reset !== 'weekly' && g.reset !== 'monthly') return `товар ${g.goodId}: неверный период сброса`;
            if (g.limit < -1 || g.limit > 2147483647) return `товар ${g.goodId}: остаток должен быть не меньше −1`;
            if (g.expiresAt !== undefined && (!Number.isSafeInteger(g.expiresAt) || g.expiresAt <= 0 || g.expiresAt >= 253402300800000))
                return `товар ${g.goodId}: некорректный срок продажи`;
            if (ids.has(g.goodId)) return `номер товара ${g.goodId} повторяется`;
            ids.add(g.goodId);
        }
    }
    return null;
}

export function SaveShops(next: Record<number, ShopDef>) {
    const merged: Record<number, ShopDef> = {};
    for (const id of Object.keys(DefaultShops)) {
        const n = Number(id);
        merged[n] = { ...DefaultShops[n], goods: (next as any)[id]?.goods ?? DefaultShops[n].goods };
        merged[n].moneyType = next[n]?.moneyType ?? (next[n] ? Shops[n]?.moneyType : undefined) ?? DefaultShops[n].moneyType;
        merged[n].nextGoodId = Math.max(10000 + n * 1000, Shops[n]?.nextGoodId || 0,
            ...(Shops[n]?.goods || []).map(g => g.goodId + 1), ...merged[n].goods.map(g => g.goodId + 1));
        merged[n].goods = merged[n].goods.map(g => ({
            goodId: g.goodId, itemId: g.itemId, itemSum: g.itemSum, moneyType: g.moneyType, price: g.price, limit: g.limit,
            reset: g.reset, expiresAt: g.expiresAt,
        }));
    }
    WriteSettings('shop.json', merged);
    ReplaceShops(merged);
}

export function ResetShops() {
    SaveShops(DefaultShops);
}

// ---------- Магазин мебели (№ 13, Supplies и Furniture Shop в домике ведьмы) ----------
// Клиент получает темы (itemId 777) перед мебелью. Темы вычисляются из доступного ассортимента.
// Игра требует лимит у каждого товара: мебели можно купить столько, сколько нужно на все разрешённые
// наборы тем (не меньше FURNITURE_MIN_LIMIT), купленное считается для каждого игрока.
export const FURNITURE_SHOP = 13;
export const FURNITURE_COIN = 35018;
export const FURNITURE_PRICE_PER_COMFORT = 10; // цена мебели = комфорт × 10 монет
const FURNITURE_MIN_LIMIT = 10;
const FD: any = FurnitureData;
const furnitureThemes = FD.themes.filter((t: any) => t.show !== 0)
    .sort((a: any, b: any) => (a.sort ?? 0) - (b.sort ?? 0) || a.id - b.id);
const furnitureLimit = new Map<number, number>();
for (const t of FD.themes) {
    const count = new Map<number, number>();
    for (const i of t.items) count.set(i, (count.get(i) || 0) + 1);
    for (const [i, n] of count) furnitureLimit.set(i, Math.max(furnitureLimit.get(i) || 0, n * (t.max || 1)));
}
Shops[FURNITURE_SHOP] = {
    shopType: 5,
    moneyType: String(FURNITURE_COIN),
    goods: FD.furniture.slice().sort((a: any, b: any) => a.id - b.id)
        .map((f: any) => ({ goodId: f.id, itemId: f.id, itemSum: 1, moneyType: FURNITURE_COIN,
            price: Math.max(10, (Number(f.comfort) || 1) * FURNITURE_PRICE_PER_COMFORT),
            limit: Math.max(FURNITURE_MIN_LIMIT, furnitureLimit.get(f.id) || 0) })),
};
export const ExtraShops: Record<number, ShopDef> = {};
// Магазины рождественского события (28 выразительность, 29 пение, 30 ритм) — товары из таблиц клиента
// (tools/export_christmas_shops.py); платят очками события, у каждого товара свой запас.
const CHRISTMAS_SHOP_MONEY: Record<number, string> = { 28: '35040', 29: '35038', 30: '35039' };
for (const [id, goods] of Object.entries(ChristmasShops as Record<string, any[]>)) {
    ExtraShops[Number(id)] = {
        shopType: 8,
        moneyType: CHRISTMAS_SHOP_MONEY[Number(id)] || '',
        goods: goods.map(g => ({ goodId: g.goodId, itemId: g.itemId, itemSum: g.itemSum, moneyType: g.moneyType, price: g.price, limit: g.limit })),
    };
}
// Магазины Halloween Carnival: 44 — за конфеты 35071 (Easy), 45 — за десерты 35072 (Hard); товары из таблиц клиента
// (canniversaryshopnormal / canniversaryshophard). 47 — магазин главного окна события (наряды, наборы): его товары
// были только на сервере, поэтому пустой.
{
    const HW: any = require('../Activity/client_halloween.json');
    const fromTable = (rows: any[]) => rows.slice().sort((a, b) => (a.Sort ?? 0) - (b.Sort ?? 0) || a.id - b.id)
        .map(r => ({ goodId: r.id, itemId: r.Items, itemSum: r.Nums, moneyType: r.MoneyType, price: r.DiscountPrice >= 0 ? r.DiscountPrice : r.Price, limit: r.Stock }));
    ExtraShops[44] = { shopType: 8, moneyType: '35071', goods: fromTable(HW.shopEasy) };
    ExtraShops[45] = { shopType: 8, moneyType: '35072', goods: fromTable(HW.shopHard) };
    ExtraShops[47] = { shopType: 8, moneyType: '35001', goods: [] }; // товары отдаёт Activity/HalloweenPacks.ts
    ExtraShops[43] = { shopType: 8, moneyType: '35001', goods: [] }; // Chrono Gifts: товары отдаёт Activity/ChronoGifts.ts
    // Summer Breeze — магазин события (№41): товары были только на сервере, пустой
    ExtraShops[41] = { shopType: 8, moneyType: '35055', goods: [] };
    // Phantom Mirror of Stars: 21 / 22 — первый запуск (35024 / 35025), 54 / 55 — повтор (35069 / 35070), товары из таблиц
    // клиента (ccommodit… / crecommodit…); 56 — магазин наборов повтора: Activity/StarMiragePacks.ts
    const SM: any = require('../Activity/client_star_mirage.json');
    const SM_MONEY: Record<string, string> = { 21: '35024', 22: '35025', 54: '35069', 55: '35070' };
    for (const [id, rows] of Object.entries<any[]>(SM.shops)) ExtraShops[Number(id)] = { shopType: 8, moneyType: SM_MONEY[id], goods: fromTable(rows) };
    ExtraShops[56] = { shopType: 8, moneyType: '35001', goods: [] };
    // Journey to Lunia «Commercial Street»: 35 — за монеты города (35044), 36 — за шоколад (35045); товары из таблиц клиента
    const LU: any = require('../Activity/client_lover.json');
    ExtraShops[35] = { shopType: 8, moneyType: '35044', goods: fromTable(LU.shopCurrency) };
    ExtraShops[36] = { shopType: 8, moneyType: '35045', goods: fromTable(LU.shopChocolate) };
    // Fool's Garden: 39 — за Red Clown Coin (35050), 40 — за Blue Clown Coin (35051), товары из таблиц клиента
    // (cclownshopred / cclownshopblue); 38 «Boutique» — наборы, их отдаёт Activity/FoolsGarden.ts
    const clown = (f: string) => Object.values<any>(require(`../../excel/recharge/${f}.json`).Data);
    ExtraShops[39] = { shopType: 8, moneyType: '35050', goods: fromTable(clown('cclownshopred')) };
    ExtraShops[40] = { shopType: 8, moneyType: '35051', goods: fromTable(clown('cclownshopblue')) };
    ExtraShops[38] = { shopType: 8, moneyType: '35001', goods: [] };
    // Happy Birthday — магазин 31 за конфеты (35041). Его товары были только на сервере — выбраны здесь:
    // открытка Birthday Card (+200 Intimacy кукле) и материалы, как в магазинах других событий
    ExtraShops[31] = { shopType: 8, moneyType: '35041', goods: [
        { goodId: 3101, itemId: 31257, itemSum: 1, moneyType: 35041, price: 100, limit: 10 },
        { goodId: 3102, itemId: 74002, itemSum: 1, moneyType: 35041, price: 100, limit: 5 },
        { goodId: 3103, itemId: 79002, itemSum: 1, moneyType: 35041, price: 70, limit: 10 },
        { goodId: 3104, itemId: 70002, itemSum: 1, moneyType: 35041, price: 150, limit: 5 },
        { goodId: 3105, itemId: 35002, itemSum: 10000, moneyType: 35041, price: 10, limit: -1 },
    ] };
}
// Summer Echo «Souvenir Shop»: 52 — за Shell Coin (35066), 53 — за Grilled Fish (35067, со 2-й недели).
// Товары были только на сервере (в клиенте таблиц нет) — набор по образцу магазинов Dazzling Stage; 51 — наборы
// (Activity/SummerEchoPacks.ts). Рамка аватара «Summer Echo» (31597) — предмет события.
{
    const g = (goodId: number, itemId: number, itemSum: number, moneyType: number, price: number, limit: number) => ({ goodId, itemId, itemSum, moneyType, price, limit });
    const S = 35066, F = 35067;
    ExtraShops[52] = { shopType: 8, moneyType: '35066;35067', goods: [
        g(5201, 31597, 1, S, 300, 1),       // рамка аватара «Summer Echo»
        g(5202, 35008, 200, S, 50, 3),
        g(5203, 74002, 5, S, 30, 30),
        g(5204, 75011, 2, S, 6, 15), g(5205, 75005, 2, S, 6, 15), g(5206, 75017, 2, S, 6, 15),
        g(5207, 79001, 20, S, 20, 5),
        g(5208, 35011, 5, S, 10, 30),
        g(5209, 35002, 200000, S, 20, 30),
        g(5210, 35002, 6000, S, 1, -1),
    ] };
    ExtraShops[53] = { shopType: 8, moneyType: '35066;35067', goods: [
        g(5301, 70003, 1, F, 150, 5),
        g(5302, 70002, 1, F, 30, 20),
        g(5303, 79002, 5, F, 50, 5),
        g(5304, 74004, 1, F, 15, 20), g(5305, 74005, 1, F, 15, 20),
        g(5306, 75002, 2, F, 6, 15), g(5307, 75008, 2, F, 6, 15), g(5308, 75014, 2, F, 6, 15),
        g(5309, 35008, 200, F, 50, 3),
        g(5310, 35002, 4000, F, 1, -1),
    ] };
}
// Isle Adventure «Beach Stand» (№26): платят ночными монетами события — Conch 35031, Pearl 35033, Coral 35034.
// Товары были только на сервере (в клиенте лишь подсказка «повысьте уровень — больше товаров»): набор по образцу
// магазинов Summer Echo; третья цифра номера товара — уровень Beach Stand, с которого он виден (Activity/IsleAdventure.ts).
export const ISLE_SHOP = 26;
{
    const g = (goodId: number, itemId: number, itemSum: number, moneyType: number, price: number, limit: number) => ({ goodId, itemId, itemSum, moneyType, price, limit });
    const C = 35031, P = 35033, R = 35034;
    ExtraShops[ISLE_SHOP] = { shopType: 8, moneyType: '35031;35033;35034', goods: [
        // уровень 1
        g(26101, 35002, 20000, C, 10, 30),
        g(26102, 35011, 2, C, 20, 10),
        g(26103, 74002, 2, P, 20, 10),
        g(26104, 75011, 1, R, 10, 10), g(26105, 75005, 1, R, 10, 10), g(26106, 75017, 1, R, 10, 10),
        g(26107, 35002, 3000, C, 1, -1),
        // уровень 2
        g(26201, 35008, 100, P, 60, 3),
        g(26202, 79001, 10, C, 40, 5),
        g(26203, 74004, 1, R, 30, 10), g(26204, 74005, 1, R, 30, 10),
        g(26205, 75002, 1, P, 15, 10), g(26206, 75008, 1, P, 15, 10), g(26207, 75014, 1, P, 15, 10),
        // уровень 3
        g(26301, 70003, 1, R, 200, 3),
        g(26302, 70002, 1, P, 50, 10),
        g(26303, 79002, 5, C, 80, 5),
        g(26304, 35008, 200, R, 100, 3),
    ] };
}
const IsleShopLevel = (user: any) => Number(require('../Activity/IsleAdventure').ShopLevel(user)) || 0;
const IsleGoodOpen = (user: any, good: ShopGood) => Math.floor(good.goodId / 100) % 10 <= IsleShopLevel(user);
// Магазин гильдии (№24): все товары cguildshop, игроку показываются открытые на уровне магазина его гильдии (Guild/Guild.ts)
Shops[GUILD_SHOP] = { shopType: 5, moneyType: String(GUILD_COIN), goods: GuildShopGoods() };
// Магазин Chronospace Breach (№17, платят Chronospace Essence 35023). Ассортимент на сервере, в клиенте только
// «где получить» у предметов: 4@17 — у 75018 и 75019. Цена и запас выбраны здесь.
export const ARENA_SHOP = 17;
Shops[ARENA_SHOP] = {
    shopType: 7, moneyType: '35022;35023',
    goods: [
        { goodId: 1701, itemId: 75018, itemSum: 1, moneyType: 35023, price: 30, limit: 10 },
        { goodId: 1702, itemId: 75019, itemSum: 1, moneyType: 35023, price: 30, limit: 10 },
    ],
};
// Вкладка «Trials» (shopType 7, activityshoppage.lua / towershopcell.lua). Товары были только на сервере —
// перенесены со скриншотов оригинала (май 2022): цены, запасы и сроки («18 ds remaining» — до конца месяца,
// «2 ds» — до конца недели).
//  • «Doll Equipment» (№16): платят Stone of Promise (35021, миссии снаряжения 401–403). Товар 1001 — «Legendary Equipment
//    Box» (номера 1001–2000 игра открывает окном сундука: cgetequipchestinfo → sgetequipchestinfo, покупка — cbuyshopgood
//    → sbuyequipchest со случайным снаряжением из recharge.cequipshow; Shop/EquipChest.ts). 2001–2008 — снаряжение
//    «of the Wild», 1 — Elves' Spawn. Номера — как в recharge.ccommodittower (там же ещё 4 товара 2–5, их на скриншоте не видно).
//  • «Unique Equipment» (№25): уникальное снаряжение за Intangible Core (35026) и материалы души; в конце — обмен
//    уникального снаряжения из сумки на 2000 ядер (moneyType — само снаряжение; игра сама так их и рисует,
//    towershopcell.lua «isUniqueEquipBuy35026»). Виден только для того, что у игрока лежит в сумке.
export const DOLL_EQUIP_SHOP = 16, UNIQUE_EQUIP_SHOP = 25;
{
    const STONE = 35021, CORE = 35026;
    Shops[DOLL_EQUIP_SHOP] = { shopType: 7, moneyType: String(STONE), goods: [
        { goodId: 1001, itemId: 31089, itemSum: 1, moneyType: STONE, price: 1000, limit: 10, reset: 'monthly' },
        ...[48101, 48102, 48103, 48104, 48105, 48106, 48107, 48108].map((itemId, i) =>
            ({ goodId: 2001 + i, itemId, itemSum: 1, moneyType: STONE, price: 300, limit: 1, reset: 'monthly' as const })),
        { goodId: 1, itemId: 74004, itemSum: 1, moneyType: STONE, price: 100, limit: 10, reset: 'weekly' },
    ] };
    const UNIQUE = [95008, 95010, 95013, 95056, 95070, 95017, 95011, 95063, 95038, 95099,
        95089, 95064, 95039, 95048, 95041, 95030, 95034, 95043, 95033, 95042, 95069, 95047];
    const extraUnique = ClientGachaData.uniqueEquipment
        .filter(({ roleId, itemId }) => UniqueEquipOfRole(roleId) === itemId)
        .map(({ itemId }) => itemId)
        .filter(itemId => IsUniqueEquip(itemId) && !UNIQUE.includes(itemId))
        .sort((a, b) => a - b);
    Shops[UNIQUE_EQUIP_SHOP] = { shopType: 7, moneyType: String(CORE), goods: [
        ...UNIQUE.map((itemId, i) => ({ goodId: 2501 + i, itemId, itemSum: 1, moneyType: CORE, price: 2000, limit: 1 })),
        ...extraUnique.map(itemId => ({ goodId: 3000 + itemId - 95000, itemId, itemSum: 1, moneyType: CORE, price: 2000, limit: 1 })),
        { goodId: 2601, itemId: 79001, itemSum: 30, moneyType: CORE, price: 10, limit: 10, reset: 'monthly' },
        { goodId: 2602, itemId: 79002, itemSum: 5, moneyType: CORE, price: 20, limit: 10, reset: 'monthly' },
        { goodId: 2603, itemId: 79004, itemSum: 1, moneyType: CORE, price: 200, limit: 1, reset: 'monthly' },
        ...UNIQUE.map((moneyType, i) => ({ goodId: 2701 + i, itemId: CORE, itemSum: 2000, moneyType, price: 1, limit: -1 })),
        ...extraUnique.map(moneyType => ({ goodId: 3300 + moneyType - 95000, itemId: CORE, itemSum: 2000, moneyType, price: 1, limit: -1 })),
    ] };
}

for (const id of [FURNITURE_SHOP, GUILD_SHOP, DOLL_EQUIP_SHOP, ARENA_SHOP, UNIQUE_EQUIP_SHOP])
    DefaultShops[id] = JSON.parse(JSON.stringify(Shops[id]));

{
    const saved = ReadSettings<Record<number, ShopDef>>('shop.json');
    if (saved && ValidateShops(saved) === null) ReplaceShops({ ...JSON.parse(JSON.stringify(DefaultShops)), ...saved });
    else if (saved) console.log('[Shop] settings/shop.json с ошибкой — использую значения по умолчанию');
}

// Магазины, где запас товара считается для каждого игрока
const LIMITED_SHOPS = new Set([7, GOLDEN_PETAL_SHOP, FRIEND_SHOP, FURNITURE_SHOP, GUILD_SHOP, 28, 29, 30, 31, 39, 40, ARENA_SHOP, ISLE_SHOP, DOLL_EQUIP_SHOP, UNIQUE_EQUIP_SHOP]);
const GoodExpired = (good: ShopGood) => good.expiresAt !== undefined && good.expiresAt <= Date.now();
// ключ покупок товара: с обновляемым лимитом — свой на каждый период
const BoughtKey = (good: ShopGood) => good.reset ? `${good.goodId}@${require('./PaidShop').Period(good.reset)}` : String(good.goodId);

// Магазин по номеру: из панели или встроенный
export function FindShop(shopId: number, user?: any): ShopDef | undefined {
    const shop = Shops[shopId] || ExtraShops[shopId];
    if (!shop || shopId !== FRIEND_SHOP || !user) return shop;
    const alternate = (FriendShopDay() + Number(FriendRefreshUsed(user))) % 2;
    const middle = Math.ceil(shop.goods.length / 2);
    return { ...shop, goods: shop.goods.length < 2 ? shop.goods : alternate ? shop.goods.slice(middle) : shop.goods.slice(0, middle) };
}

function FriendShopDay() {
    const date = new Date(Date.now() - 4 * 3600000);
    return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
}

export function FriendRefreshUsed(user: any): boolean {
    return user.PlayerInfo.UserInfo.friendShopRefreshDay === FriendShopDay();
}

export function MarkFriendRefresh(user: any) {
    user.PlayerInfo.UserInfo.friendShopRefreshDay = FriendShopDay();
    user.PlayerInfo.UserInfo.shopBought ||= {};
    user.PlayerInfo.UserInfo.shopBought[FRIEND_SHOP] = {};
}

// Сколько игрок уже купил: мебель — UserInfo.furnitureBought {товар: штук},
// остальные — UserInfo.shopBought {магазин: {товар: штук}}
function Bought(user: any, shopId: number = FURNITURE_SHOP): Record<string, number> {
    const info = user?.PlayerInfo?.UserInfo;
    if (!info) return {};
    if (shopId === FRIEND_SHOP && info.friendShopStockDay !== FriendShopDay()) {
        info.friendShopStockDay = FriendShopDay();
        info.shopBought ||= {};
        info.shopBought[FRIEND_SHOP] = {};
    }
    if (shopId === FURNITURE_SHOP) {
        if (!info.furnitureBought || typeof info.furnitureBought !== 'object') info.furnitureBought = {};
        return info.furnitureBought;
    }
    if (!info.shopBought || typeof info.shopBought !== 'object') info.shopBought = {};
    if (!info.shopBought[shopId] || typeof info.shopBought[shopId] !== 'object') info.shopBought[shopId] = {};
    return info.shopBought[shopId];
}
// Остаток товара для игрока (-1 — без ограничений). Лимиты считаются только в LIMITED_SHOPS.
export function GoodRemain(user: any, shopId: number, good: ShopGood): number {
    if (GoodExpired(good)) return 0;
    if (shopId === GUILD_SHOP && GuildShopLevel(user) < ShopRequiredLevel(good.itemId)) return 0;
    if (shopId === ISLE_SHOP && !IsleGoodOpen(user, good)) return 0; // не открыт на уровне Beach Stand
    if (user && shopId === GOLDEN_PETAL_SHOP) {
        const skinId = SkinByItem.get(good.itemId);
        if (skinId && HasSkin(user, skinId)) return 0;
        if (IsFrameItem(good.itemId) && GetItemCount(user, good.itemId) > 0) return 0;
    }
    if (!LIMITED_SHOPS.has(shopId) || good.limit < 0) return good.limit;
    return Math.max(0, good.limit - (Bought(user, shopId)[BoughtKey(good)] || 0));
}
export function AddBought(user: any, shopId: number, good: ShopGood, count: number) {
    if (!LIMITED_SHOPS.has(shopId) || ((shopId === 7 || shopId === GOLDEN_PETAL_SHOP || shopId === GUILD_SHOP) && good.limit < 0)) return;
    const b = Bought(user, shopId);
    if (good.reset) for (const k of Object.keys(b)) if (k.startsWith(good.goodId + '@') && k !== BoughtKey(good)) delete b[k]; // прошлые периоды
    b[BoughtKey(good)] = (b[BoughtKey(good)] || 0) + count;
}

export function ToGoodInfo(good: ShopGood, sortId: number, remain: number = good.limit) {
    const day = 86400000;
    const saleLeft = good.expiresAt === undefined ? 0 : Math.max(0, good.expiresAt - Date.now());
    // Клиент округляет дни вниз. Показываем текущий неполный день целиком, срок покупки проверяется отдельно.
    const endTime = good.expiresAt !== undefined
        ? BigInt(saleLeft >= day ? Math.ceil(saleLeft / day) * day : saleLeft)
        : good.reset ? require('./PaidShop').PeriodLeft(good.reset) as bigint : 0n;
    return {
        goodId: good.goodId,
        sortId: sortId,
        itemId: good.itemId,
        itemSum: good.itemSum,
        goodRemain: remain,
        maxRemain: good.limit,
        moneyType: good.moneyType,
        price: good.price,
        discount: 0,
        discountPrice: good.price,
        // срок обновляемого лимита — игра пишет на карточке «… remaining»
        beginTime: endTime > 0n ? 1n : 0n,
        endTime,
        status: 0,
    };
}

export function GetShopGoods(shopId: number, user?: any) {
    const shop = FindShop(shopId, user);
    if (!shop) return [];
    if (shopId === FURNITURE_SHOP) {
        const furniture = new Set(shop.goods.map(g => g.itemId));
        const themes: ShopGood[] = furnitureThemes.filter((t: any) => t.items.every((id: number) => furniture.has(id)))
            .map((t: any) => ({ goodId: t.id, itemId: 777, itemSum: 1, moneyType: FURNITURE_COIN, price: 0, limit: t.max || 1 }));
        return [
            ...themes.map((g, i) => ToGoodInfo(g, i + 1)),
            ...shop.goods.map((g, i) => ToGoodInfo(g, themes.length + i + 1, GoodRemain(user, shopId, g))),
        ];
    }
    const guildLevel = shopId === GUILD_SHOP ? GuildShopLevel(user) : 0;
    const goods = shopId === GUILD_SHOP ? shop.goods.filter(g => guildLevel >= ShopRequiredLevel(g.itemId))
        : shopId === ISLE_SHOP ? shop.goods.filter(g => IsleGoodOpen(user, g))
        : shopId === UNIQUE_EQUIP_SHOP ? shop.goods.filter(g => !require('../Equip/Equip').IsUniqueEquip(g.moneyType) || GetItemCount(user, g.moneyType) > 0)
        : shop.goods;
    return goods.flatMap((g, i) => GoodExpired(g) ? [] : [ToGoodInfo(g, i + 1, GoodRemain(user, shopId, g))]);
}

// Сколько предметов/валюты у игрока (по всем сумкам)
export function GetItemCount(userData: any, itemId: number): number {
    let total = 0;
    for (const [, bag] of userData?.PlayerInfo?.Bags || []) {
        for (const item of bag.items || []) {
            if (item.id === itemId) total += require('../Item/LimitedItems').AvailableCount(item);
        }
    }
    return total;
}
