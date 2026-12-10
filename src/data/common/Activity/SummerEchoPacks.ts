// Summer Echo — вкладка «Event Shop» окна события (магазин №51, окно swimsuitechoes/sheet2.lua).
//
// Из клиента 0.2.2:
//   справка 702388: «Conch Pack» — бесплатно раз в день, «Lobster Pack» — покупка раз в день, «Tuonel Costume Pack» —
//   раз за событие (наряд Tuonel «Fresh Feeling», 905111 / предмет 90041);
//   расписание — recharge.csugarshopopen 287–315 (14 дней, магазин открыт до 11.10, cshoptypeconfig 51):
//     287–300 бесплатный Conch Pack (картинка — предмет 31567–31573 по кругу), 301–314 Lobster Pack (подарок 31574–31587,
//     название topup 1700091), 315 Tuonel Costume Pack (подарок 31588, название 1700092);
//   окно ждёт ровно 3 товара (иначе пишет ошибку и пустеет), сортирует по цене; бесплатный — goodinfo + cbuyshopgood,
//   платные — mixgoodinfo (moneyType 5 = $), покупка charge.cbuydiamond -> shop.sbuydiamondgood { shopId 51 }.
//   Вкладка открывается, только когда открыт ларёк с напитками (участок 12) — так в клиенте.
//
// Содержимое мешков было только на сервере — выбрано как у Summer Pack, меняется в settings/events.json →
// summerEcho.eventShop { free: [id, n], lobster: [[id, n]…], costume: [[id, n]…], days: 14 }.
// Платные товары, как и весь платный магазин (Shop/PaidShop.ts), выдаются сразу, без оплаты.
import { CmdID } from '../../CmdID';
import { Settings, GetState, BANNER, DayKey, DayIndex, LeftToday, SHELL } from './SummerEcho';
import { IsEventOpen, GetEvents, LeftMs } from './Events';

export const SHOP = 51;
const DAY = 86400000;
const USD = 5, DIAMOND = 35001, MANA = 35002, RUNESTONE = 70001;
const FREE_FIRST = 287, LOBSTER_GIFT_FIRST = 31574, DAYS = 14;
const LOBSTER_GOOD = 51100, COSTUME_GOOD = 51200; // клиент номер ни с чем не сверяет
const SKIN_ITEM = 90041, SKIN_RESOLVE = 68;

interface Pack { goodId: number; name: number; picture: number; price: number; skin?: number }
const LOBSTER: Pack = { goodId: LOBSTER_GOOD, name: 1700091, picture: 15329, price: 99 };
const COSTUME: Pack = { goodId: COSTUME_GOOD, name: 1700092, picture: 15484, price: 1999, skin: SKIN_ITEM };
const Packs = [LOBSTER, COSTUME];
const Gift = (p: Pack) => p.skin ? 31588 : LOBSTER_GIFT_FIRST + DayIndex() % DAYS;

const DEFAULTS = {
    free: [RUNESTONE, 5] as [number, number],
    lobster: [[DIAMOND, 60], [SHELL, 100], [MANA, 30000]] as [number, number][],
    costume: [[DIAMOND, 1280]] as [number, number][],
};
const PairsOf = (v: any, def: [number, number][]) => Array.isArray(v) && v.every(p => Array.isArray(p) && p.length === 2)
    ? v.map((p: any) => [Number(p[0]), Number(p[1])] as [number, number]).filter(([id, n]) => id > 0 && n > 0) : def;
const Conf = () => Settings().eventShop || {};
function Contents() {
    const c = Conf();
    const free = Array.isArray(c.free) && Number(c.free[0]) > 0 && Number(c.free[1]) > 0 ? [Number(c.free[0]), Number(c.free[1])] as [number, number] : DEFAULTS.free;
    return { free, lobster: PairsOf(c.lobster, DEFAULTS.lobster), costume: PairsOf(c.costume, DEFAULTS.costume) };
}
const PackDays = () => Number(Conf().days) > 0 ? Number(Conf().days) : DAYS;
const StartSec = () => Number(GetEvents().events?.[BANNER]?.start) || 0;
const DayStart = (key: number) => { const t = key * DAY + 4 * 3600000; return t + new Date(t).getTimezoneOffset() * 60000; };
function LeftPacks(now = Date.now()): bigint {
    if (StartSec()) return BigInt(Math.max(1000, DayStart(DayKey(StartSec() * 1000) + PackDays()) - now));
    const left = LeftMs(BANNER, now);
    return left > 0 && left < 365 * DAY ? BigInt(left) : 0n;
}
// у события без даты — всё время, с датой — первые 14 дней
export const PacksOpen = (now = Date.now()) => IsEventOpen(BANNER) && (!StartSec() || DayIndex(now) < PackDays());

function Bought(user: any): { day: number; free: number; lobster: number; costume: number } {
    const s: any = GetState(user);
    const today = DayKey(Date.now());
    if (!s.packs || typeof s.packs !== 'object') s.packs = { day: today, free: 0, lobster: 0, costume: 0 };
    const p = s.packs;
    if (p.day !== today) { p.day = today; p.free = 0; p.lobster = 0; }
    return p;
}
export const FreeAvailable = (user: any) => PacksOpen() && !Bought(user).free;

const PackItems = (p: Pack): [number, number][] => p.skin ? [[p.skin, 1], ...Contents().costume] : Contents().lobster;
const Remain = (user: any, p: Pack) => (p.skin ? Bought(user).costume : Bought(user).lobster) ? 0 : 1;
function MixInfo(user: any, p: Pack, sortId: number) {
    const items = PackItems(p);
    const end = p.skin ? LeftPacks() : BigInt(LeftToday());
    return {
        goodId: p.goodId, sortId, goodType: 11, diamondSum: 0, freeDiamondSum: 0, giftId: Gift(p),
        itemId: items.map(i => i[0]), itemSum: items.map(i => i[1]), goodRemain: Remain(user, p),
        moneyType: USD, price: p.price, discount: -1, discountPrice: p.price, pictureId: p.picture, goodName: p.name,
        visiualEffect: 0, condition: 0, beginTime: end > 0n ? 1n : 0n, endTime: end, optionId: 0,
    };
}
function FreeInfo(user: any) {
    const [itemId, itemSum] = Contents().free;
    return {
        goodId: FREE_FIRST + DayIndex() % DAYS, sortId: 1, itemId, itemSum, goodRemain: Bought(user).free ? 0 : 1, maxRemain: 1,
        moneyType: DIAMOND, price: 0, discount: -1, discountPrice: 0, beginTime: 1n, endTime: BigInt(LeftToday()), status: 0,
    };
}

export function IsPackShop(shopId: number) { return shopId === SHOP; }
export function IsPackGood(goodId: number) { return goodId === LOBSTER_GOOD || goodId === COSTUME_GOOD; }

export function SendShop(socket: any) {
    const user = socket.userData;
    const open = PacksOpen();
    const SGet = require('../../def/shop/sgetshopinfo').default;
    socket.send(CmdID.shop.sgetshopinfo, SGet.Marshal({
        shopId: SHOP,
        goods: open ? [FreeInfo(user)] : [],
        rmtGoods: open ? Packs.map((p, i) => MixInfo(user, p, i + 2)) : [],
    }));
}

// Бесплатный Conch Pack: cbuyshopgood { 287+день: 1 }
export async function BuyFree(socket: any, goods: [number, number][]) {
    const user = socket.userData;
    const [goodId, count] = goods[0] || [0, 0];
    const ok = PacksOpen() && goods.length === 1 && count === 1 && goodId === FREE_FIRST + DayIndex() % DAYS && !Bought(user).free;
    if (ok) {
        Bought(user).free = 1;
        await require('../Item/AddItem').default(socket, [Contents().free]);
        console.log(`[Summer Echo] ${user.PlayerInfo.UserInfo.userid}: Conch Pack получен`);
    } else console.log(`[Summer Echo] бесплатный набор отклонён: ${JSON.stringify(goods)}`);
    socket.send(CmdID.shop.sbuyshopgood, require('../../def/shop/sbuyshopgood').default.Marshal({
        result: ok ? 1 : 0, shopId: SHOP, refresh: ok ? [FreeInfo(user)] : [],
    }));
    socket.send(CmdID.notify.scancelloading, require('../../def/notify/scancelloading').default.Marshal({ protocolType: CmdID.shop.cbuyshopgood }));
}

// Платный набор: charge.cbuydiamond. scancelloading шлёт обработчик.
export async function BuyPack(socket: any, goodId: number) {
    const user = socket.userData;
    const p = PacksOpen() ? Packs.find(x => x.goodId === goodId) : undefined;
    const reply = (result: number, info: any) => socket.send(CmdID.shop.sbuydiamondgood,
        require('../../def/shop/sbuydiamondgood').default.Marshal({ result, shopId: SHOP, refresh: info }));
    if (!p || !Remain(user, p)) {
        console.log(`[Summer Echo] набор ${goodId} отклонён`);
        reply(0, MixInfo(user, p || LOBSTER, 0));
        return;
    }
    const b = Bought(user);
    if (p.skin) b.costume = 1; else b.lobster = 1;
    let items = PackItems(p).slice();
    // наряд, который уже есть, — алмазами (как у наряда Summer Pack)
    if (p.skin) {
        const skinId = Number(require('../../excel/item/cskinitem.json').Data[p.skin]?.Skinid);
        if (skinId && require('../Role/Skins').HasSkin(user, skinId)) items = [...items.filter(([id]) => id !== p.skin), [DIAMOND, SKIN_RESOLVE]];
    }
    await require('../Shop/PaidShop').GiveItems(socket, items);
    console.log(`[Summer Echo] ${user.PlayerInfo.UserInfo.userid}: набор ${p.goodId} ($${(p.price / 100).toFixed(2)}) → ${JSON.stringify(items)}`);
    reply(1, MixInfo(user, p, Packs.indexOf(p) + 2));
}
