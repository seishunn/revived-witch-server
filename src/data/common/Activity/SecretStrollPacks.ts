// Secret Stroll — вкладка «Secret Shop» (магазин 42, окно dragonboatfestival/sheet2.lua).
//
// Из клиента 0.2.2 (справка cstringres 1814): три набора, окно требует ровно 3 товара и сортирует их по цене:
//   - бесплатный — раз в день (сброс в 04:00): «Grass Dumpling» — goodinfo, goodId = recharge.csugarshopopen 135–148
//     (предметы 31327–31333 по кругу), покупка shop.cbuyshopgood;
//   - платный дневной — «Hand-made Dessert Pack» Эрины / Amanami / Ninsar (topup 1700049–1700051, подарки 31334–31336,
//     картинки 14631 / 14630 / 14632) — по кругу, раз в день;
//   - «Secret Stroll Pack» (topup 1700052, подарок 31337, картинка 14634) — раз за событие: наряд Эрины «Full Bloom»
//     (предмет 90039, наряд 903511) и много алмазов.
//   Платные — mixgoodinfo (moneyType 5 = $), покупка charge.cbuydiamond -> shop.sbuydiamondgood { shopId 42 }.
//
// Содержимое и цены были только на сервере — выбрано (как у Autumn Harvest), меняется в settings/events.json →
// secretStroll.shop { free: [id, n], dessert: [[id, n]…], stroll: [[id, n]…] }.
// Платные товары, как и весь платный магазин (Shop/PaidShop.ts), выдаются сразу, без оплаты.
import { CmdID } from '../../CmdID';
import { IsEventOpen, LeftMs, GetEvents } from './Events';
import { BANNER, COIN, Settings, GetState } from './SecretStroll';

export const SHOP = 42;
const DAY = 86400000, RESET_HOUR = 4;
const USD = 5, DIAMOND = 35001, MANA = 35002, EXP_BOOK = 30076;
const FREE_FIRST = 135, FREE_DAYS = 14;
const DESSERT_GOOD = 42100, STROLL_GOOD = 42200;
const SKIN_ITEM = 90039, SKIN_RESOLVE = 98;

const DESSERTS = [
    { gift: 31334, name: 1700049, picture: 14631 }, // Эрина
    { gift: 31335, name: 1700050, picture: 14630 }, // Amanami
    { gift: 31336, name: 1700051, picture: 14632 }, // Ninsar
];
const STROLL = { gift: 31337, name: 1700052, picture: 14634 };
const PRICE = { dessert: 99, stroll: 1999 };

const DEFAULTS = {
    free: [COIN, 30] as [number, number], // одно желание
    dessert: [[DIAMOND, 60], [MANA, 30000], [EXP_BOOK, 1]] as [number, number][],
    stroll: [[DIAMOND, 1280]] as [number, number][],
};
const PairsOf = (v: any, def: [number, number][]) => Array.isArray(v) && v.every(p => Array.isArray(p) && p.length === 2)
    ? v.map((p: any) => [Number(p[0]), Number(p[1])] as [number, number]).filter(([id, n]) => id > 0 && n > 0) : def;
function Contents() {
    const c = Settings().shop || {};
    const free = Array.isArray(c.free) && Number(c.free[0]) > 0 && Number(c.free[1]) > 0 ? [Number(c.free[0]), Number(c.free[1])] as [number, number] : DEFAULTS.free;
    return { free, dessert: PairsOf(c.dessert, DEFAULTS.dessert), stroll: [[SKIN_ITEM, 1], ...PairsOf(c.stroll, DEFAULTS.stroll)] as [number, number][] };
}

// ---------- время: день — с 04:00 ----------
const TzMs = (t: number) => -new Date(t).getTimezoneOffset() * 60000;
const DayKey = (t: number) => Math.floor((t + TzMs(t) - RESET_HOUR * 3600000) / DAY);
const DayStart = (key: number) => { const t = key * DAY + RESET_HOUR * 3600000; return t - TzMs(t); };
const StartSec = () => Number(GetEvents().events?.[BANNER]?.start) || 0;
const DayIndex = (now = Date.now()) => StartSec() ? Math.max(0, DayKey(now) - DayKey(StartSec() * 1000)) : DayKey(now);
const LeftToday = (now = Date.now()) => BigInt(Math.max(1000, DayStart(DayKey(now) + 1) - now));
function LeftEvent(): bigint { const l = LeftMs(BANNER); return l > 0 && l < 365 * DAY ? BigInt(l) : 0n; }

function Bought(user: any): { day: number; free: number; dessert: number; stroll: number } {
    const s: any = GetState(user);
    if (!s.shop || typeof s.shop !== 'object') s.shop = {};
    const b = s.shop, today = DayKey(Date.now());
    if (b.day !== today) { b.day = today; b.free = 0; b.dessert = 0; }
    b.stroll = Number(b.stroll) || 0;
    return b;
}
export const FreeAvailable = (user: any) => IsEventOpen(BANNER) && !Bought(user).free;

const FreeGood = () => FREE_FIRST + (DayIndex() % FREE_DAYS);
const Dessert = () => DESSERTS[DayIndex() % DESSERTS.length];
function MixInfo(user: any, goodId: number, sortId: number) {
    const stroll = goodId === STROLL_GOOD;
    const p = stroll ? STROLL : Dessert();
    const items = stroll ? Contents().stroll : Contents().dessert;
    const end = stroll ? LeftEvent() : LeftToday();
    const price = stroll ? PRICE.stroll : PRICE.dessert;
    return {
        goodId, sortId, goodType: 11, diamondSum: 0, freeDiamondSum: 0, giftId: p.gift,
        itemId: items.map(i => i[0]), itemSum: items.map(i => i[1]), goodRemain: (stroll ? Bought(user).stroll : Bought(user).dessert) ? 0 : 1,
        moneyType: USD, price, discount: -1, discountPrice: price, pictureId: p.picture, goodName: p.name,
        visiualEffect: 0, condition: 0, beginTime: end > 0n ? 1n : 0n, endTime: end, optionId: 0,
    };
}
function FreeInfo(user: any) {
    const [itemId, itemSum] = Contents().free;
    return {
        goodId: FreeGood(), sortId: 1, itemId, itemSum, goodRemain: Bought(user).free ? 0 : 1, maxRemain: 1,
        moneyType: DIAMOND, price: 0, discount: -1, discountPrice: 0, beginTime: 1n, endTime: LeftToday(), status: 0,
    };
}

export function IsPackShop(shopId: number) { return shopId === SHOP; }
export function IsPackGood(goodId: number) { return goodId === DESSERT_GOOD || goodId === STROLL_GOOD; }

export function SendShop(socket: any) {
    const user = socket.userData, open = IsEventOpen(BANNER);
    socket.send(CmdID.shop.sgetshopinfo, require('../../def/shop/sgetshopinfo').default.Marshal({
        shopId: SHOP,
        goods: open ? [FreeInfo(user)] : [],
        rmtGoods: open ? [MixInfo(user, DESSERT_GOOD, 2), MixInfo(user, STROLL_GOOD, 3)] : [],
    }));
}

// бесплатный Grass Dumpling: cbuyshopgood { 135+день: 1 }
export async function BuyFree(socket: any, goods: [number, number][]) {
    const user = socket.userData;
    const [goodId, count] = goods[0] || [0, 0];
    const ok = IsEventOpen(BANNER) && goods.length === 1 && count === 1 && goodId === FreeGood() && !Bought(user).free;
    if (ok) {
        Bought(user).free = 1;
        await require('../Item/AddItem').default(socket, [Contents().free]);
        console.log(`[Secret Stroll] ${user.PlayerInfo.UserInfo.userid}: Grass Dumpling получен`);
    } else console.log(`[Secret Stroll] бесплатный набор отклонён: ${JSON.stringify(goods)}`);
    socket.send(CmdID.shop.sbuyshopgood, require('../../def/shop/sbuyshopgood').default.Marshal({
        result: ok ? 1 : 0, shopId: SHOP, refresh: ok ? [FreeInfo(user)] : [],
    }));
    socket.send(CmdID.notify.scancelloading, require('../../def/notify/scancelloading').default.Marshal({ protocolType: CmdID.shop.cbuyshopgood }));
    if (ok) require('./SecretStroll').SendInfo(socket); // убрать точку с вкладки
}

// платный набор: charge.cbuydiamond. scancelloading шлёт обработчик.
export async function BuyPack(socket: any, goodId: number) {
    const user = socket.userData;
    const reply = (result: number, info: any) => socket.send(CmdID.shop.sbuydiamondgood,
        require('../../def/shop/sbuydiamondgood').default.Marshal({ result, shopId: SHOP, refresh: info }));
    const stroll = goodId === STROLL_GOOD;
    const b = IsEventOpen(BANNER) && IsPackGood(goodId) ? Bought(user) : null;
    if (!b || (stroll ? b.stroll : b.dessert)) {
        console.log(`[Secret Stroll] набор ${goodId} отклонён`);
        if (IsEventOpen(BANNER)) reply(0, MixInfo(user, IsPackGood(goodId) ? goodId : DESSERT_GOOD, 0));
        return;
    }
    if (stroll) b.stroll = 1; else b.dessert = 1;
    let items = (stroll ? Contents().stroll : Contents().dessert).slice();
    // наряд, который уже есть, — алмазами (как в остальных наборах с нарядом)
    if (stroll) {
        const skinId = Number(require('../../excel/item/cskinitem.json').Data[SKIN_ITEM]?.Skinid);
        if (skinId && require('../Role/Skins').HasSkin(user, skinId)) items = [...items.filter(([id]) => id !== SKIN_ITEM), [DIAMOND, SKIN_RESOLVE]];
    }
    await require('../Shop/PaidShop').GiveItems(socket, items);
    console.log(`[Secret Stroll] ${user.PlayerInfo.UserInfo.userid}: набор ${goodId} ($${((stroll ? PRICE.stroll : PRICE.dessert) / 100).toFixed(2)}) → ${JSON.stringify(items)}`);
    reply(1, MixInfo(user, goodId, stroll ? 3 : 2));
}
