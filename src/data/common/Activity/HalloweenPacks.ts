// Halloween Carnival — вкладка «Trick or Treat» (магазин №47, окно anniversarypackage/shopmainpage.lua).
//
// Что известно из клиента 0.2.2:
//   расписание — recharge.csugarshopopen (id 374–404, EN 2022-10-31 … 11-13):
//     374–387  бесплатный «Naughty Lollipop», по одному на день (itemsType 1, картинка — предмет 31424–31430);
//     388–401  «Mischief Candy Pack» $0.99, по одному на день (itemsType 2; предметы-«подарки» 31681–31694);
//     404 / 403 наряды (itemsType 3): Норн «Healing Imps ♪sing» (904311) первая неделя, Катерина
//               «Glamorous Feast» (902311) вторая (текст справки 702491);
//     402      «Doll Pack» $29.99 (itemsType 4): кукла на выбор из item.cselectitemcfg[1] + предметы.
//   Окно: бесплатный товар — обычный goodinfo (картинка из csugarshopopen.Items), покупка cbuyshopgood;
//   платные — mixgoodinfo с moneyType из topup.ccurrencysymbol (5 = $), покупка charge.cbuydiamond (с выбором куклы —
//   charge.cbuyoptionalitem), ответ shop.sbuydiamondgood { shopId 47, refresh }.
//   Лимиты (справка 702491): леденец и Candy Pack — раз в день (сброс 04:00), наряд и Doll Pack — раз за событие.
//
// Чего нет в клиенте (было только на сервере) — содержимое наборов. Ниже выбрано близко к оригиналу
// (наряд + алмазы, кукла на выбор + алмазы; алмазов — как в пакете алмазов той же цены); всё меняется в
// settings/events.json → halloween.trickOrTreat { free: [id, n], candy: [[id, n]…], costume: [[id, n]…], doll: [[id, n]…] }.
// Платные товары, как и весь платный магазин (Shop/PaidShop.ts), выдаются сразу, без оплаты.
import { CmdID } from '../../CmdID';
import { GetState, DayIndex, DayKey, Settings, BANNER, SHOP_PACKAGE, CANDY } from './Halloween';
import { IsEventOpen, LeftMs } from './Events';

const DAY = 86400000, RESET_HOUR = 4;
const USD = 5;                 // topup.ccurrencysymbol: 5 = «$»
const DIAMOND = 35001, MANA = 35002;
// Номер товара: у бесплатного — строка csugarshopopen (клиент берёт оттуда картинку); у платных клиент номер ни с чем
// не сверяет (csugarshopopen 388–404 пересекаются с пакетами алмазов 401–407 в cbuydiamond), поэтому свои: 47xxx.
const FREE_FIRST = 374, CANDY_FIRST = 47100, CANDY_GIFT_FIRST = 31681, DAYS = 14;
const DOLL_GOOD = 47300, DOLL_OPTION = 1;

interface Pack { goodId: number; gift: number; name: number; picture: number; price: number; skin?: number; resolve?: number; option?: number }
const COSTUMES: Pack[] = [
    { goodId: 47200, gift: 31696, name: 1700035, picture: 13574, price: 1999, skin: 90022, resolve: 68 }, // Норн — 1-я неделя
    { goodId: 47201, gift: 31697, name: 1803950, picture: 15722, price: 1999, skin: 90044, resolve: 98 }, // Катерина — 2-я неделя
];
const DOLL: Pack = { goodId: DOLL_GOOD, gift: 31695, name: 1700066, picture: 14866, price: 2999, option: DOLL_OPTION };

const DEFAULTS = {
    free: [CANDY, 50] as [number, number],
    candy: [[DIAMOND, 60], [CANDY, 150], [MANA, 30000]] as [number, number][],
    costume: [[DIAMOND, 1280]] as [number, number][],
    doll: [[DIAMOND, 1980]] as [number, number][],
};
const Pairs = (v: any, def: [number, number][]) => Array.isArray(v) && v.every(p => Array.isArray(p) && p.length === 2)
    ? v.map((p: any) => [Number(p[0]), Number(p[1])] as [number, number]).filter(([id, n]) => id > 0 && n > 0) : def;
function Contents() {
    const c = Settings().trickOrTreat || {};
    const free = Array.isArray(c.free) && Number(c.free[0]) > 0 && Number(c.free[1]) > 0 ? [Number(c.free[0]), Number(c.free[1])] as [number, number] : DEFAULTS.free;
    return { free, candy: Pairs(c.candy, DEFAULTS.candy), costume: Pairs(c.costume, DEFAULTS.costume), doll: Pairs(c.doll, DEFAULTS.doll) };
}
const DollChoices: number[] = (() => {
    const rows: any[] = Object.values(require('../../excel/item/cselectitemcfg.json').Data);
    return ((rows.find(r => Number(r.id) === DOLL_OPTION)?.itemId || []) as any[]).map(Number);
})();

// ---------- время ----------
const TzMs = (t: number) => -new Date(t).getTimezoneOffset() * 60000;
const DayStart = (key: number) => { const t = key * DAY + RESET_HOUR * 3600000; return t - TzMs(t); };
function Day(user: any, now = Date.now()) { return DayIndex(GetState(user), now) % DAYS; }
const LeftToday = (now = Date.now()) => BigInt(Math.max(1000, DayStart(DayKey(now) + 1) - now));

// ---------- покупки игрока: halloween.packs ----------
function Bought(user: any): { day: number; free: number; candy: number; once: Record<string, number> } {
    const s: any = GetState(user);
    const today = DayKey(Date.now());
    if (!s.packs || typeof s.packs !== 'object') s.packs = { day: today, free: 0, candy: 0, once: {} };
    const p = s.packs;
    if (!p.once || typeof p.once !== 'object') p.once = {};
    if (p.day !== today) { p.day = today; p.free = 0; p.candy = 0; }
    return p;
}

// ---------- что продаётся сегодня ----------
function Costume(user: any) { return COSTUMES[Day(user) < 7 ? 0 : 1]; }
function CandyPack(user: any): Pack { const d = Day(user); return { goodId: CANDY_FIRST + d, gift: CANDY_GIFT_FIRST + d, name: 1700031, picture: 13569, price: 99 }; }
function PackItems(p: Pack): [number, number][] {
    const c = Contents();
    if (p.goodId === DOLL_GOOD) return c.doll;
    if (p.skin) return [[p.skin, 1], ...c.costume];
    return c.candy;
}
function Remain(user: any, p: Pack) {
    const b = Bought(user);
    if (p.goodId >= CANDY_FIRST && p.goodId < CANDY_FIRST + DAYS) return b.candy ? 0 : 1;
    return b.once[p.goodId] ? 0 : 1;
}
function EndIn(user: any, p: Pack): bigint {
    if (p.goodId >= CANDY_FIRST && p.goodId < CANDY_FIRST + DAYS) return LeftToday();
    if (p.skin) {
        const s = GetState(user), now = Date.now();
        const startKey = DayKey(now) - DayIndex(s, now) % DAYS;
        return BigInt(Math.max(1000, DayStart(startKey + (Day(user) < 7 ? 7 : DAYS)) - now));
    }
    const left = LeftMs(BANNER);
    return left > 0 && left < 365 * DAY ? BigInt(left) : 0n;
}
function MixInfo(user: any, p: Pack, sortId: number) {
    const items = PackItems(p);
    const end = EndIn(user, p);
    return {
        goodId: p.goodId, sortId, goodType: 11, diamondSum: 0, freeDiamondSum: 0, giftId: p.gift,
        itemId: items.map(i => i[0]), itemSum: items.map(i => i[1]), goodRemain: Remain(user, p),
        moneyType: USD, price: p.price, discount: -1, discountPrice: p.price, pictureId: p.picture, goodName: p.name,
        visiualEffect: 0, condition: 0, beginTime: end > 0n ? 1n : 0n, endTime: end, optionId: p.option || 0,
    };
}
function FreeInfo(user: any) {
    const [itemId, itemSum] = Contents().free;
    const left = Bought(user).free ? 0 : 1;
    return {
        goodId: FREE_FIRST + Day(user), sortId: 1, itemId, itemSum, goodRemain: left, maxRemain: 1,
        moneyType: DIAMOND, price: 0, discount: -1, discountPrice: 0, beginTime: 1n, endTime: LeftToday(), status: 0,
    };
}
function Packs(user: any): Pack[] { return [CandyPack(user), Costume(user), DOLL]; }
const FindPack = (user: any, goodId: number) => Packs(user).find(p => p.goodId === goodId);

export function IsPackShop(shopId: number) { return shopId === SHOP_PACKAGE; }
export function IsPackGood(goodId: number) { return (goodId >= CANDY_FIRST && goodId < CANDY_FIRST + DAYS) || goodId === 47200 || goodId === 47201 || goodId === DOLL_GOOD; }

export function SendShop(socket: any) {
    const user = socket.userData;
    const open = IsEventOpen(BANNER);
    const SGet = require('../../def/shop/sgetshopinfo').default;
    socket.send(CmdID.shop.sgetshopinfo, SGet.Marshal({
        shopId: SHOP_PACKAGE,
        goods: open ? [FreeInfo(user)] : [],
        rmtGoods: open ? Packs(user).map((p, i) => MixInfo(user, p, i + 2)) : [],
    }));
}

// Бесплатный леденец: cbuyshopgood { 374+день: 1 }
export async function BuyFree(socket: any, goods: [number, number][]) {
    const user = socket.userData;
    const [goodId, count] = goods[0] || [0, 0];
    const ok = IsEventOpen(BANNER) && goods.length === 1 && count === 1 && goodId === FREE_FIRST + Day(user) && !Bought(user).free;
    if (ok) {
        Bought(user).free = 1;
        await require('../Item/AddItem').default(socket, [Contents().free]);
        console.log(`[Halloween] ${user.PlayerInfo.UserInfo.userid}: Naughty Lollipop получен`);
    } else console.log(`[Halloween] бесплатный товар отклонён: ${JSON.stringify(goods)}`);
    socket.send(CmdID.shop.sbuyshopgood, require('../../def/shop/sbuyshopgood').default.Marshal({
        result: ok ? 1 : 0, shopId: SHOP_PACKAGE, refresh: ok ? [FreeInfo(user)] : [],
    }));
    socket.send(CmdID.notify.scancelloading, require('../../def/notify/scancelloading').default.Marshal({ protocolType: CmdID.shop.cbuyshopgood }));
}

// Платный набор: charge.cbuydiamond (option 0) или charge.cbuyoptionalitem (кукла). scancelloading шлёт обработчик.
export async function BuyPack(socket: any, goodId: number, option = 0) {
    const user = socket.userData;
    const p = IsEventOpen(BANNER) ? FindPack(user, goodId) : undefined;
    const reply = (result: number, info: any) => socket.send(CmdID.shop.sbuydiamondgood,
        require('../../def/shop/sbuydiamondgood').default.Marshal({ result, shopId: SHOP_PACKAGE, refresh: info }));
    if (!p || !Remain(user, p) || (p.option ? !DollChoices.includes(option) : option !== 0)) {
        console.log(`[Halloween] набор ${goodId} отклонён (кукла ${option})`);
        reply(0, p ? MixInfo(user, p, 0) : { ...MixInfo(user, DOLL, 0), goodId });
        return;
    }
    const b = Bought(user);
    if (p.goodId >= CANDY_FIRST && p.goodId < CANDY_FIRST + DAYS) b.candy = 1; else b.once[p.goodId] = 1;
    let items = PackItems(p).slice();
    if (p.option) items.push([option, 1]);
    // наряд, который уже есть, — алмазами (resolvegetitem в citemattr клиента EN: 68 / 98; клиент предупреждает, сообщение 147)
    if (p.skin) {
        const skinId = Number(require('../../excel/item/cskinitem.json').Data[p.skin]?.Skinid);
        if (skinId && require('../Role/Skins').HasSkin(user, skinId)) {
            items = items.filter(([id]) => id !== p.skin);
            if (p.resolve) items.push([DIAMOND, p.resolve]);
        }
    }
    await require('../Shop/PaidShop').GiveItems(socket, items);
    console.log(`[Halloween] ${user.PlayerInfo.UserInfo.userid}: набор ${p.goodId} ($${(p.price / 100).toFixed(2)})${option ? `, кукла ${option}` : ''} → ${JSON.stringify(items)}`);
    reply(1, MixInfo(user, p, Packs(user).indexOf(p) + 2));
}
