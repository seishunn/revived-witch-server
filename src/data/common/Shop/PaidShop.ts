// «Платный» магазин — как в игре, только без настоящей оплаты:
//  • вкладка «Diamonds» (магазин 4, shoprechargecell.lua): cgetshopinfo(4) → sopendiamondshop { goods: mixgoodinfo[] }.
//    Нажатие на пакет шлёт charge.cbuydiamond(goodId). Оригинальный сервер отвечал sresponsebuydiamond, и клиент открывал
//    оплату Google Play/Yostar (SdkManager.Pay) — этого мы НЕ делаем: заказ сразу «оплачен», алмазы начисляются,
//    и приходит то, что приходило после оплаты: shop.sbuydiamondgood { result 1, shopId 4, refresh }.
//    Первая покупка каждого пакета — двойная (goodType 12: «x2» на карточке, freeDiamondSum = бонус), потом goodType 11.
//  • наборы (магазины 5 «Limited», 20 «Monthly», 46 «Weekly», shopgiftpage.lua / itemgiftbuydialog.lua):
//    cgetshopinfo → sgetshopinfo { goods: [], rmtGoods: mixgoodinfo[] }; покупка — cbuyshopgood { [goodId]: 1 } за алмазы
//    (клиент сравнивает с discountPrice), ответ sbuyshopgood, затем магазин присылается заново (refresh там — goodinfo,
//    а наборы — mixgoodinfo, поэтому не заменяем по одному, а шлём весь список, как оригинал).
//  • награды первого пополнения (welfare/fitstrechargedialog.lua, cfirstrechargereward): после первой покупки алмазов
//    statue = 1, награда 1 доступна сразу, награда 2 — после 2-13 (level 17 в таблице — номер этажа сюжета, а не уровень игрока); cgetfirstrechargegift(id) выдаёт её.
// Всё настраивается в веб-панели и хранится в settings/paidshop.json. Покупки игрока — UserInfo.paidShop.
import { CmdID } from '../../CmdID';
import { ReadSettings, WriteSettings } from '../../../admin/SettingsFile';
import FirstRechargeReward from '../../excel/welfare/cfirstrechargereward.json';
import SoulExchange from '../../excel/item/csoulexchange.json';

const FILE = 'paidshop.json';
export const DIAMOND = 35001;
export const DIAMOND_SHOP = 4;
const SOUL_SHOP = 19, SOUL = 35008, SOUL_GOOD = 1901;
const soulRate = SoulExchange.Data.find(row => row.id === 1)!;
export const PACK_SHOPS = [5, 20, 46];          // Limited / Monthly / Weekly
const GOOD_NORMAL = 11, GOOD_FIRST_DOUBLE = 12;
const MSG_NO_REWARD = 100238;                    // «сначала пополните»

export interface DiamondGood {
    goodId: number;
    diamonds: number;     // сколько алмазов
    bonus: number;        // бонусные алмазы при обычной покупке
    price: number;        // цена в центах (99 = $0.99), только для вида
    firstDouble: boolean; // первая покупка — x2
    picture: number;      // картинка (cimagepath)
    name: number;         // текст названия (cwordshop)
}
export type Reset = 'none' | 'daily' | 'weekly' | 'monthly';
export interface PackGood {
    goodId: number;
    shopId: number;       // 5, 20 или 46
    label: number;        // предмет-«подарок» (иконка, название, описание набора)
    items: [number, number][]; // содержимое
    price: number;        // цена в алмазах
    oldPrice: number;     // зачёркнутая цена (0 — без скидки)
    limit: number;        // сколько раз можно купить за период (-1 — без ограничений)
    reset: Reset;
    altBack: boolean;     // другой фон карточки (pictureId 1)
}
// goodId — ячейка из ccommoditclothes, itemId в ответе — номер наряда (cskin).
export interface SkinGood { goodId: number; skinId: number; price: number }
export const SKIN_SHOP = 6;
const ORIGINAL_SKIN_SLOTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 22, 24, 25];
// В английском клиенте у этих записей отсутствует сам наряд, привязка к кукле или ресурс внешности.
const UnavailableSkins = new Set([
    900311, 903011, 903903, 905303, 909302, 909303, 909503, 909903, 910003,
    910603, 910803, 911602, 911603, 911802, 911803, 912602, 912603, 913002,
]);
const ShopSkins = (Object.values(require('../../excel/role/cskin.json').Data) as any[])
    .filter(r => Number(r.getwayID) > 0 && !UnavailableSkins.has(Number(r.id)));
const ShopSkinIds = ShopSkins.map(r => Number(r.id));
// Расширенные ячейки объявлены в клиентском патче recharge.ccommoditclothes.
export const SKIN_SLOTS = [
    ...ORIGINAL_SKIN_SLOTS,
    ...Array.from({ length: Math.max(0, ShopSkinIds.length - ORIGINAL_SKIN_SLOTS.length) }, (_, i) => 31 + i),
];
interface SoulOffer { amount: number; price: number }
export interface PaidShopConfig { enabled: boolean; diamonds: DiamondGood[]; soul: SoulOffer; packs: PackGood[]; skins: SkinGood[]; nextPackGoodId?: number }
// shoprechargecellsoul.lua выводит количество в ячейках на 1–4 цифры.
const MAX_SOUL_AMOUNT = 9999, MAX_SOUL_PRICE = 1e8;
function ValidSoulOffer(offer: any): offer is SoulOffer {
    return Number.isInteger(offer?.amount) && offer.amount >= 1 && offer.amount <= MAX_SOUL_AMOUNT &&
        Number.isInteger(offer.price) && offer.price >= 0 && offer.price <= MAX_SOUL_PRICE;
}

const D = (goodId: number, diamonds: number, bonus: number, price: number, picture: number, name: number): DiamondGood =>
    ({ goodId, diamonds, bonus, price, firstDouble: true, picture, name });

export const DefaultPaidShop: PaidShopConfig = {
    enabled: true,
    soul: { amount: soulRate.soulNum, price: soulRate.diamondNum },
    diamonds: [
        D(401, 60, 0, 99, 11423, 1700001),
        D(402, 300, 30, 499, 11424, 1700002),
        D(403, 980, 110, 1499, 11425, 1700003),
        D(404, 1280, 150, 1999, 11426, 1700004),
        D(405, 1980, 260, 2999, 11702, 1700005),
        D(406, 3280, 600, 4999, 11703, 1700006),
        D(407, 6480, 1600, 9999, 11704, 1700007),
    ],
    packs: [
        { goodId: 501, shopId: 5, label: 31059, items: [[35002, 50000], [75000, 3], [75003, 3]], price: 30, oldPrice: 0, limit: 1, reset: 'daily', altBack: false },
        { goodId: 2001, shopId: 20, label: 31077, items: [[35002, 1500000]], price: 680, oldPrice: 980, limit: 1, reset: 'monthly', altBack: false },
        { goodId: 2002, shopId: 20, label: 31078, items: [[75002, 10], [75005, 10], [75008, 10], [75011, 10], [75014, 10], [75017, 10]], price: 980, oldPrice: 1480, limit: 1, reset: 'monthly', altBack: false },
        { goodId: 2003, shopId: 20, label: 31079, items: [[74000, 20], [74001, 10], [74002, 5]], price: 680, oldPrice: 980, limit: 1, reset: 'monthly', altBack: false },
        { goodId: 2004, shopId: 20, label: 31081, items: [[35018, 5000]], price: 300, oldPrice: 0, limit: 1, reset: 'monthly', altBack: false },
        { goodId: 4602, shopId: 46, label: 31399, items: [[35008, 100], [31038, 1]], price: 0, oldPrice: 0, limit: 1, reset: 'weekly', altBack: false },
        { goodId: 4603, shopId: 46, label: 31400, items: [[30076, 1], [31038, 1]], price: 6, oldPrice: 30, limit: 1, reset: 'weekly', altBack: false },
        { goodId: 4604, shopId: 46, label: 31401, items: [[30077, 1]], price: 68, oldPrice: 200, limit: 1, reset: 'weekly', altBack: false },
        { goodId: 4605, shopId: 46, label: 31402, items: [[30077, 1]], price: 128, oldPrice: 200, limit: 1, reset: 'weekly', altBack: false },
        { goodId: 4606, shopId: 46, label: 31407, items: [[35018, 1000]], price: 30, oldPrice: 40, limit: 1, reset: 'weekly', altBack: false },
    ],
    skins: ShopSkins.filter(r => r.getwayID === 502627).slice(0, ORIGINAL_SKIN_SLOTS.length)
        .map((skin, i) => ({ goodId: ORIGINAL_SKIN_SLOTS[i], skinId: Number(skin.id), price: 980 })),
};

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
export let Config: PaidShopConfig = Object.assign(clone(DefaultPaidShop), ReadSettings<PaidShopConfig>(FILE) || {});
if (!ValidSoulOffer(Config.soul)) Config.soul = clone(DefaultPaidShop.soul);
if (!Array.isArray(Config.skins)) Config.skins = clone(DefaultPaidShop.skins); // старый paidshop.json без нарядов
Config.skins = Config.skins.filter(g => ShopSkinIds.includes(g.skinId)); // убираем наряды без картинок
export const ShopSkinList = () => ShopSkinIds;
// Наряды, которые сейчас продаются (для окна нарядов: «можно купить»)
export function SellingSkins(): number[] { return Config.enabled ? Config.skins.map(g => g.skinId) : []; }

// ---------- проверка и сохранение (веб-панель) ----------
const int = (v: any) => Number.isInteger(v);
export function ValidatePaidShop(c: any): string | null {
    if (!c || typeof c !== 'object' || !Array.isArray(c.diamonds) || !Array.isArray(c.packs)) return 'Неверный формат';
    if (c.soul !== undefined && !ValidSoulOffer(c.soul))
        return 'Soul — количество от 1 до 9999, цена от 0 до 100 000 000 алмазов. Оба значения должны быть целыми числами.';
    const ids = new Set<number>();
    for (const [i, d] of c.diamonds.entries()) {
        const at = `Алмазы, строка ${i + 1}`;
        if (!int(d.goodId) || d.goodId <= 0 || ids.has(d.goodId)) return `${at}: неверный или повторяющийся номер`;
        ids.add(d.goodId);
        if (!int(d.diamonds) || d.diamonds <= 0 || d.diamonds > 1e8) return `${at}: количество алмазов — целое больше 0`;
        if (!int(d.bonus) || d.bonus < 0 || d.bonus > 1e8) return `${at}: бонус — целое от 0`;
        if (!int(d.price) || d.price < 0 || d.price > 1e7) return `${at}: цена — целое число центов от 0`;
    }
    for (const [i, p] of c.packs.entries()) {
        const at = `Наборы, строка ${i + 1}`;
        if (!int(p.goodId) || p.goodId <= 0 || ids.has(p.goodId)) return `${at}: неверный или повторяющийся номер`;
        ids.add(p.goodId);
        if (!PACK_SHOPS.includes(p.shopId)) return `${at}: вкладка должна быть 5, 20 или 46`;
        if (!int(p.label) || p.label <= 0) return `${at}: выберите вид набора`;
        if (!Array.isArray(p.items) || !p.items.length || p.items.length > 12) return `${at}: в наборе от 1 до 12 предметов`;
        for (const it of p.items) if (!Array.isArray(it) || !int(it[0]) || it[0] <= 0 || !int(it[1]) || it[1] <= 0) return `${at}: предмет и количество — целые больше 0`;
        if (!int(p.price) || p.price < 0 || p.price > 1e8) return `${at}: цена — целое от 0`;
        if (!int(p.oldPrice) || p.oldPrice < 0) return `${at}: старая цена — целое от 0`;
        if (!int(p.limit) || (p.limit < 1 && p.limit !== -1)) return `${at}: лимит — целое от 1 или -1`;
        if (!['none', 'daily', 'weekly', 'monthly'].includes(p.reset)) return `${at}: неверный сброс лимита`;
    }
    if (!Array.isArray(c.skins)) return 'Нет списка нарядов';
    const slots = new Set<number>(), skins = new Set<number>();
    for (const [i, g] of c.skins.entries()) {
        const at = `Наряды, строка ${i + 1}`;
        if (!SKIN_SLOTS.includes(g.goodId) || slots.has(g.goodId)) return `${at}: неверная ячейка (не больше ${SKIN_SLOTS.length} нарядов)`;
        slots.add(g.goodId);
        if (!ShopSkinIds.includes(g.skinId) || skins.has(g.skinId)) return `${at}: наряд недоступен в клиенте или повторяется`;
        skins.add(g.skinId);
        if (!int(g.price) || g.price < 0 || g.price > 1e8) return `${at}: цена — целое от 0`;
    }
    return null;
}
export function SavePaidShop(c: Omit<PaidShopConfig, 'soul'> & { soul?: SoulOffer }) {
    const { amount, price } = c.soul ?? Config.soul;
    const next: PaidShopConfig = {
        enabled: !!c.enabled,
        soul: { amount, price },
        diamonds: c.diamonds.map(d => ({ goodId: d.goodId, diamonds: d.diamonds, bonus: d.bonus, price: d.price, firstDouble: !!d.firstDouble, picture: Number(d.picture) || 11423, name: Number(d.name) || 1700001 })),
        packs: c.packs.map(p => ({ goodId: p.goodId, shopId: p.shopId, label: p.label, items: p.items.map(([a, b]) => [a, b] as [number, number]), price: p.price, oldPrice: p.oldPrice, limit: p.limit, reset: p.reset, altBack: !!p.altBack })),
        skins: c.skins.map(g => ({ goodId: g.goodId, skinId: g.skinId, price: g.price })),
        nextPackGoodId: Math.max(5001, Config.nextPackGoodId || 0, ...Config.packs.map(p => p.goodId + 1), ...c.packs.map(p => p.goodId + 1)),
    };
    WriteSettings(FILE, next);
    Config = next;
}
export function ResetPaidShop() { SavePaidShop(clone(DefaultPaidShop)); }

// ---------- данные игрока ----------
function State(user: any) {
    const info = user.PlayerInfo.UserInfo;
    const s = info.paidShop && typeof info.paidShop === 'object' ? info.paidShop : (info.paidShop = {});
    s.diamonds ||= {};   // {goodId: сколько раз куплен}
    s.packs ||= {};      // {goodId: {period, count}}
    s.first ||= { charged: 0, gifts: {} }; // первое пополнение: gifts {1: 1 — получена}
    s.first.gifts ||= {};
    return s;
}
// Ключ периода для сброса лимита (сутки игры начинаются в 4:00 по местному времени, как в оригинале)
export function Period(reset: Reset, now = new Date()): string {
    const d = new Date(now.getTime() - 4 * 3600e3);
    const ymd = (x: Date) => `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()}`;
    if (reset === 'daily') return ymd(d);
    if (reset === 'weekly') { const m = new Date(d); m.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return 'w' + ymd(m); }
    if (reset === 'monthly') return `${d.getFullYear()}-${d.getMonth() + 1}`;
    return 'all';
}
function PackBought(user: any, p: PackGood): number {
    const rec = State(user).packs[p.goodId];
    const once = p.limit === 1 && p.reset === 'none';
    return rec && (once || rec.period === Period(p.reset)) ? Number(rec.count) || 0 : 0;
}
function PackRemain(user: any, p: PackGood) { return p.limit < 0 ? -1 : Math.max(0, p.limit - PackBought(user, p)); }
// Сколько осталось до сброса лимита (мс) — игра показывает это на карточке как «осталось …» (BM_Shop:GetRemainTimeStr)
export function PeriodLeft(reset: Reset): bigint {
    if (reset === 'none') return 0n;
    const now = new Date();
    const d = new Date(now.getTime() - 4 * 3600e3);
    let end: Date;
    if (reset === 'daily') end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 4);
    else if (reset === 'weekly') end = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7) + 7, 4);
    else end = new Date(d.getFullYear(), d.getMonth() + 1, 1, 4);
    return BigInt(Math.max(1000, end.getTime() - 4 * 3600e3 - d.getTime()));
}

export function Mix(extra: any) {
    return {
        goodId: 0, sortId: 0, goodType: GOOD_NORMAL, diamondSum: 0, freeDiamondSum: 0, giftId: 0, itemId: [], itemSum: [],
        goodRemain: -1, moneyType: 0, price: 0, discount: -1, discountPrice: 0, pictureId: 0, goodName: 0,
        visiualEffect: 0, condition: 0, beginTime: 0n, endTime: 0n, optionId: 0, ...extra,
    };
}
function DiamondInfo(user: any, d: DiamondGood, sortId: number) {
    const first = d.firstDouble && !(State(user).diamonds[d.goodId] > 0);
    return Mix({
        goodId: d.goodId, sortId, goodType: first ? GOOD_FIRST_DOUBLE : GOOD_NORMAL,
        diamondSum: d.diamonds, freeDiamondSum: first ? d.diamonds : d.bonus,
        price: d.price, discountPrice: d.price, pictureId: d.picture, goodName: d.name,
    });
}
function PackInfo(user: any, p: PackGood, sortId: number) {
    // скидка в «折»: 1..9 — цена составляет 10..90% старой (картинки «-90%»…«-10%», BM_Shop:GetDiscountAsset); -1 — без скидки
    const discountTenths = p.oldPrice > p.price ? Math.round((p.oldPrice - p.price) * 10 / p.oldPrice) : 0;
    const discount = p.price > 0 && discountTenths > 0 ? Math.max(1, 10 - discountTenths) : -1;
    return Mix({
        goodId: p.goodId, sortId, giftId: p.label, goodName: p.label,
        itemId: p.items.map(i => i[0]), itemSum: p.items.map(i => i[1]),
        goodRemain: PackRemain(user, p), moneyType: DIAMOND,
        price: p.oldPrice > p.price ? p.oldPrice : p.price, discount, discountPrice: p.price,
        pictureId: p.altBack ? 1 : 0, ...(p.reset === 'none' ? {} : { beginTime: 1n, endTime: PeriodLeft(p.reset) }),
    });
}

// Вкладки для sopenshop (только включённые и непустые)
export function OpenShopEntries() {
    if (!Config.enabled) return [];
    const ids = [DIAMOND_SHOP, SOUL_SHOP, ...PACK_SHOPS.filter(s => Config.packs.some(p => p.shopId === s)), ...(Config.skins.length ? [SKIN_SHOP] : [])];
    return ids.map(shopId => ({ shopId, shopType: shopId === DIAMOND_SHOP || shopId === SOUL_SHOP ? 2 : shopId === SKIN_SHOP ? 4 : 3, moneyType: String(DIAMOND), openType: 0, openTime: 0n, closeTime: 0n, closeTimeShow: 0n }));
}
export function IsPaidShop(shopId: number) { return Config.enabled && (shopId === DIAMOND_SHOP || shopId === SOUL_SHOP || shopId === SKIN_SHOP || PACK_SHOPS.includes(shopId)); }

export function HasAvailableGood(user: any, shopId: number, goodId: number): boolean {
    if (!IsPaidShop(shopId)) return false;
    if (shopId === SKIN_SHOP) {
        const skin = Config.skins.find(item => item.goodId === goodId);
        return !!skin && SkinInfo(user, skin, 0).goodRemain > 0;
    }
    const pack = Config.packs.find(item => item.shopId === shopId && item.goodId === goodId);
    return !!pack && PackRemain(user, pack) !== 0;
}

export function SendShop(socket: any, shopId: number) {
    const user = socket.userData;
    if (shopId === DIAMOND_SHOP) {
        require('./ShopPoints').Send(socket);
        socket.send(CmdID.shop.sopendiamondshop, require('../../def/shop/sopendiamondshop').default.Marshal({
            // Monthly Card — первой карточкой (Shop/HotDeals.ts)
            shopId, goods: [require('./HotDeals').CardInfo(user, 0), ...Config.diamonds.map((d, i) => DiamondInfo(user, d, i + 1))],
        }));
    } else if (shopId === SOUL_SHOP) {
        const { amount, price } = Config.soul;
        socket.soulOffer = { amount, price };
        socket.send(CmdID.shop.sgetshopinfo, require('../../def/shop/sgetshopinfo').default.Marshal({
            shopId, goods: [],
            rmtGoods: [Mix({
                goodId: SOUL_GOOD, sortId: 1, itemId: [SOUL],
                itemSum: [amount, 0], // itembuy2dialog читает второй элемент даже без бонуса
                moneyType: DIAMOND, price, discountPrice: price,
                pictureId: 12442, goodName: 1100064,
            })],
        }));
    } else if (shopId === SKIN_SHOP) {
        socket.send(CmdID.shop.sgetshopinfo, require('../../def/shop/sgetshopinfo').default.Marshal({
            shopId, goods: Config.skins.map((g, i) => SkinInfo(user, g, i + 1)), rmtGoods: [],
        }));
    } else {
        socket.send(CmdID.shop.sgetshopinfo, require('../../def/shop/sgetshopinfo').default.Marshal({
            shopId, goods: [], rmtGoods: Config.packs.filter(p => p.shopId === shopId).map((p, i) => PackInfo(user, p, i + 1)),
        }));
    }
}

// ---------- покупка алмазов (charge.cbuydiamond) ----------
export async function BuyDiamond(socket: any, goodId: number) {
    const user = socket.userData;
    if (goodId === require('./HotDeals').CARD_GOOD) return require('./HotDeals').BuyCard(socket); // Monthly Card
    const d = Config.enabled ? Config.diamonds.find(x => x.goodId === goodId) : undefined;
    if (!d) {
        console.log(`[Платный магазин] пакет алмазов ${goodId} не найден`);
        socket.send(CmdID.shop.sbuydiamondgood, require('../../def/shop/sbuydiamondgood').default.Marshal({ result: 0, shopId: DIAMOND_SHOP, refresh: Mix({ goodId }) }));
        return;
    }
    const s = State(user);
    const first = d.firstDouble && !(s.diamonds[d.goodId] > 0);
    const total = d.diamonds + (first ? d.diamonds : d.bonus);
    s.diamonds[d.goodId] = (s.diamonds[d.goodId] || 0) + 1;
    const wasFirstCharge = !s.first.charged;
    s.first.charged = 1;
    await require('../Item/AddItem').default(socket, [[DIAMOND, total]]);
    require('./ShopPoints').AddForTopUp(socket, d.price);
    console.log(`[Платный магазин] ${user.PlayerInfo.UserInfo.userid}: пакет ${goodId} ($${(d.price / 100).toFixed(2)}) → +${total} алмазов${first ? ' (первая покупка x2)' : ''}`);
    socket.send(CmdID.shop.sbuydiamondgood, require('../../def/shop/sbuydiamondgood').default.Marshal({
        result: 1, shopId: DIAMOND_SHOP, refresh: DiamondInfo(user, d, Config.diamonds.indexOf(d) + 1),
    }));
    if (wasFirstCharge) { SendFirstRechargeState(socket); SendFirstRechargeRedPoint(socket); }
}

// ---------- покупка набора (cbuyshopgood в магазинах 5/20/46); true — обработано здесь ----------
// Наряд в магазине: goodRemain 1 — можно купить, 0 — уже есть (игра такие не показывает)
function SkinInfo(user: any, g: SkinGood, sortId: number) {
    const owned = require('../Role/Skins').HasSkin(user, g.skinId);
    return {
        goodId: g.goodId, sortId, itemId: g.skinId, itemSum: 1, goodRemain: owned ? 0 : 1, maxRemain: 1,
        moneyType: DIAMOND, price: g.price, discount: -1, discountPrice: g.price, beginTime: 0n, endTime: 0n, status: 0,
    };
}

export async function BuyPack(socket: any, shopId: number, goods: [number, number][]): Promise<void> {
    if (shopId === SKIN_SHOP) return BuySkin(socket, goods);
    const user = socket.userData;
    const SCancelLoading = require('../../def/notify/scancelloading').default;
    const reply = (result: number) => {
        socket.send(CmdID.shop.sbuyshopgood, require('../../def/shop/sbuyshopgood').default.Marshal({ result, shopId, refresh: [] }));
        socket.send(CmdID.notify.scancelloading, SCancelLoading.Marshal({ protocolType: CmdID.shop.cbuyshopgood }));
    };
    const [goodId, count] = goods[0] || [0, 0];
    const { GetItemCount } = require('./ShopConfig');
    if (shopId === SOUL_SHOP) {
        const { amount, price } = Config.soul;
        const shown: SoulOffer | undefined = socket.soulOffer;
        if (shown && (shown.amount !== amount || shown.price !== price)) {
            reply(0);
            SendShop(socket, shopId);
            return;
        }
        const valid = goods.length === 1 && goodId === SOUL_GOOD && count === 1 &&
            GetItemCount(user, DIAMOND) >= price && GetItemCount(user, SOUL) + amount <= 0x7fffffff;
        if (valid) {
            if (price > 0) await require('../Item/UseItem').default(socket, DIAMOND, price);
            await require('../Item/AddItem').default(socket, [[SOUL, amount]]);
        }
        reply(valid ? 1 : 0);
        return;
    }
    const p = Config.packs.find(x => x.goodId === goodId && x.shopId === shopId);
    const remain = p ? PackRemain(user, p) : 0;
    if (!p || goods.length !== 1 || count < 1 || (remain >= 0 && count > remain) || GetItemCount(user, DIAMOND) < p.price * count) {
        console.log(`[Платный магазин] набор отклонён: магазин ${shopId}, ${JSON.stringify(goods)}`);
        reply(0);
        return;
    }
    if (p.price > 0) await require('../Item/UseItem').default(socket, DIAMOND, p.price * count);
    const s = State(user);
    const per = Period(p.reset);
    const rec = s.packs[p.goodId];
    s.packs[p.goodId] = { period: per, count: (rec && rec.period === per ? Number(rec.count) || 0 : 0) + count };
    await GiveItems(socket, p.items.map(([id, n]) => [id, n * count] as [number, number]));
    console.log(`[Платный магазин] ${user.PlayerInfo.UserInfo.userid}: набор ${p.goodId} (${p.label}) x${count} за ${p.price * count} алмазов`);
    reply(1);
    SendShop(socket, shopId);
}

// Выдача предметов; энергия (35003) — не предмет, а запас; предмет-кукла — новая кукла (повтор — камни души, как в призыве)
export async function GiveItems(socket: any, items: [number, number][]) {
    const { SpiritItemId } = require('./ShopConfig');
    const { ResolveItems } = require('../Gacha/GachaConfig');
    const roleByItem = new Map<number, number>((Object.values(require('../../excel/item/croleitem.json').Data) as any[]).map(r => [Number(r.id), Number(r.roleid)]));
    const spirit = items.filter(([id]) => id === SpiritItemId).reduce((a, [, n]) => a + n, 0);
    let rest = items.filter(([id]) => id !== SpiritItemId && !roleByItem.has(id));
    let newRoles = false;
    for (const [id] of items.filter(([id]) => roleByItem.has(id))) {
        const roleId = roleByItem.get(id)!;
        if (!socket.userData.PlayerInfo.Roles.some((r: any) => r.id === roleId)) {
            await require('../Role/AddRole').default(socket, roleId);
            await require('../Gacha/DrawWeapon').AwakenFromBag(socket, roleId);
            newRoles = true;
        } else rest = rest.concat(ResolveItems(roleId));
    }
    if (rest.length) await require('../Item/AddItem').default(socket, rest);
    if (newRoles) {
        await require('../../../server/import/login/srolelist').default(socket);
        await require('../../../server/import/login/slineupinfo').default(socket);
    }
    if (spirit) {
        require('../Spirit/Spirit').AddSpirit(socket.userData, spirit);
        await require('../../../server/import/item/sresspirit').default(socket);
    }
}

// ---------- первое пополнение ----------
const Rewards = Object.values((FirstRechargeReward as any).Data) as { id: number; level: number; itemID: number[]; ItemNum: number[] }[];
function FirstState(user: any) {
    const s = State(user).first;
    const passed = Number(require('../Progress/Progress').GetProgress(user)) || 0; // «Clear Main Story 2-13 to claim the reward»
    const gifts: [number, number][] = [];
    // уже полученная награда остаётся полученной и после перемотки сюжета
    if (s.charged) for (const r of Rewards) if (passed >= r.level || s.gifts[r.id]) gifts.push([r.id, s.gifts[r.id] ? 1 : 0]);
    return { statue: s.charged ? 1 : 0, giftsState: gifts };
}
export function SendFirstRechargeState(socket: any) {
    socket.send(CmdID.shop.sgetfirstrechargegiftstate, require('../../def/shop/sgetfirstrechargegiftstate').default.Marshal(FirstState(socket.userData)));
}
// Красная точка на значке, если есть что забрать
export function SendFirstRechargeRedPoint(socket: any) {
    if (FirstState(socket.userData).giftsState.some(([, v]) => v === 0))
        socket.send(CmdID.shop.sfitstrechargegiftredpoint, require('../../def/shop/sfitstrechargegiftredpoint').default.Marshal({}));
}
// Этаж сюжета пройден: если им открылась награда — обновить окно и поставить красную точку
export function OnFloorPassed(socket: any, before: number, now: number) {
    if (!State(socket.userData).first.charged || !Rewards.some(r => r.level > before && r.level <= now)) return;
    SendFirstRechargeState(socket);
    SendFirstRechargeRedPoint(socket);
}
export async function ClaimFirstRecharge(socket: any, id: number) {
    const user = socket.userData;
    const st = FirstState(user);
    const reward = Rewards.find(r => r.id === id);
    const entry = st.giftsState.find(([k]) => k === id);
    if (!reward || !entry || entry[1] === 1) {
        if (!st.statue) socket.send(CmdID.notify.ssendmsgnotify, require('../../def/notify/ssendmsgnotify').default.Marshal({ msgId: MSG_NO_REWARD, parameters: [] }));
        SendFirstRechargeState(socket);
        return;
    }
    State(user).first.gifts[id] = 1;
    await GiveItems(socket, reward.itemID.map((it, i) => [it, Number(reward.ItemNum[i]) || 1] as [number, number]));
    console.log(`[Платный магазин] ${user.PlayerInfo.UserInfo.userid}: награда первого пополнения ${id} получена`);
    SendFirstRechargeState(socket);
}

// ---------- покупка наряда (cbuyshopgood в магазине 6) ----------
async function BuySkin(socket: any, goods: [number, number][]) {
    const user = socket.userData;
    const [goodId] = goods[0] || [0];
    const g = Config.skins.find(x => x.goodId === goodId);
    const Skins = require('../Role/Skins');
    const { GetItemCount } = require('./ShopConfig');
    let result = 0;
    const refresh: any[] = [];
    if (g && goods.length === 1 && !Skins.HasSkin(user, g.skinId) && GetItemCount(user, DIAMOND) >= g.price) {
        if (g.price > 0) await require('../Item/UseItem').default(socket, DIAMOND, g.price);
        Skins.GiveSkin(socket, g.skinId);
        console.log(`[Платный магазин] ${user.PlayerInfo.UserInfo.userid}: наряд ${g.skinId} за ${g.price} алмазов`);
        refresh.push(SkinInfo(user, g, Config.skins.indexOf(g) + 1));
        result = 1;
    } else console.log(`[Платный магазин] наряд отклонён: ${JSON.stringify(goods)}`);
    socket.send(CmdID.shop.sbuyshopgood, require('../../def/shop/sbuyshopgood').default.Marshal({ result, shopId: SKIN_SHOP, refresh }));
    socket.send(CmdID.notify.scancelloading, require('../../def/notify/scancelloading').default.Marshal({ protocolType: CmdID.shop.cbuyshopgood }));
}
