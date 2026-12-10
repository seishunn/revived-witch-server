// Магазин событий «задания + магазин» (№48, окно activitycommon/shopmainpage.lua): у каждого события свои наборы —
// бесплатный раз в день, платный раз в день, платный раз за событие (PACKS ниже).
//
// Autumn Harvest — вкладка «Bountiful Granary».
//
// Из клиента 0.2.2:
//   справка события (activeTip 16): «Free Cool Autumn Pack» — бесплатно раз в день, «Large Turkey Pack» — покупка раз
//   в день (сброс в 04:00), «Thanksgiving Feast Pack» — раз за событие, наряд Туонель (кукла 51);
//   расписание — recharge.csugarshopopen 316–343 (14 дней, EN 22.11 – 06.12):
//     316–329 бесплатный «Cool Autumn» (картинка — предмет 31598–31611), 330–343 Large Turkey (подарок 31612–31625,
//     название 1803910 «Large Turkey», картинка 15741), Thanksgiving Feast (подарок 31626, название 1700093,
//     картинка 15745). Наряд — «Heart of White Night» (905112 / предмет 90052, «Purchase in Shop»; второй наряд
//     Туонель, 905111, продавался в Summer Echo);
//   бесплатный — goodinfo + cbuyshopgood; платные — mixgoodinfo (moneyType 5 = $), покупка charge.cbuydiamond ->
//   shop.sbuydiamondgood { shopId 48 }; окно сортирует по цене.
//
// Содержимое наборов было только на сервере — выбрано как у Summer Echo, меняется в settings/events.json →
// autumnHarvest.granary { free: [id, n], turkey: [[id, n]…], feast: [[id, n]…], days: 14 }.
//
// Qixi (45001) — вкладка «Event Shop» (в английской версии не шла; тексты — tools/clienttext). Справка события
// (activeTip 9): бесплатный набор раз в день, Beret Pack — покупка раз в день, Heartbeat Journey Pack — раз за
// событие. Подарки: Beret 31488, 31489, 31500–31504 (по дням; название — Gothic Beret 1803751 / Chic Beret 1803752,
// картинка — их значки 15020 / 15021), Heartbeat Journey 31495 (1803758, картинка 15022). Своей строки
// recharge.csugarshopopen у бесплатного набора Qixi в клиенте нет — берётся 91–97 (значок и название Cool Fortune
// Bag). Содержимое — settings/events.json → qixi.granary (как у Autumn Harvest), дней наборов — 7.
// Платные товары, как и весь платный магазин (Shop/PaidShop.ts), выдаются сразу, без оплаты.
import { CmdID } from '../../CmdID';
import { Settings, GetState, Current, SHOP } from './TaskShop';
import { GetEvents, LeftMs } from './Events';

const DAY = 86400000, RESET_HOUR = 4;
const USD = 5, DIAMOND = 35001, MANA = 35002, RUNESTONE = 70001, EXP_BOOK = 30076;
const SKIN_RESOLVE = 98; // citemattr 90052: resolvegetitem 35001 × 98

// once — набор раз за событие (в состоянии игрока — feast), daily — раз в день (turkey)
interface Pack { goodId: number; name: (day: number) => number; picture: (day: number) => number; gift: (day: number) => number; price: number; skin?: number; once?: boolean }
interface Shop {
    actId: number; label: string; freeFirst: number; freeCycle: number; days: number; free: string; daily: Pack; once: Pack;
    defaults: { free: [number, number]; turkey: [number, number][]; feast: [number, number][] };
}
const QIXI_BERETS = [31488, 31489, 31500, 31501, 31502, 31503, 31504];
const SHOPS: Shop[] = [
    {
        actId: 45002, label: 'Autumn Harvest', freeFirst: 316, freeCycle: 14, days: 14, free: 'Cool Autumn Pack',
        daily: { goodId: 48100, name: () => 1803910, picture: () => 15741, gift: d => 31612 + d, price: 99 },
        once: { goodId: 48200, name: () => 1700093, picture: () => 15745, gift: () => 31626, price: 1999, skin: 90052, once: true },
        defaults: { free: [RUNESTONE, 5], turkey: [[DIAMOND, 60], [MANA, 30000], [EXP_BOOK, 1]], feast: [[DIAMOND, 1280]] },
    },
    {
        actId: 45001, label: 'Qixi', freeFirst: 91, freeCycle: 7, days: 7, free: 'Daily Free Pack',
        daily: { goodId: 48110, name: d => d % 2 ? 1803752 : 1803751, picture: d => d % 2 ? 15021 : 15020, gift: d => QIXI_BERETS[d % 7], price: 99 },
        once: { goodId: 48210, name: () => 1803758, picture: () => 15022, gift: () => 31495, price: 1999, once: true },
        defaults: { free: [RUNESTONE, 5], turkey: [[DIAMOND, 60], [MANA, 30000], [EXP_BOOK, 1]], feast: [[DIAMOND, 1280]] },
    },
];
const ShopNow = (): Shop | undefined => { const a = Current(); return a && SHOPS.find(x => x.actId === a.actId); };
const Packs = (sh: Shop) => [sh.daily, sh.once];

const PairsOf = (v: any, def: [number, number][]) => Array.isArray(v) && v.every(p => Array.isArray(p) && p.length === 2)
    ? v.map((p: any) => [Number(p[0]), Number(p[1])] as [number, number]).filter(([id, n]) => id > 0 && n > 0) : def;
const Conf = () => Settings().granary || {};
function Contents(sh: Shop) {
    const c = Conf(), d = sh.defaults;
    const free = Array.isArray(c.free) && Number(c.free[0]) > 0 && Number(c.free[1]) > 0 ? [Number(c.free[0]), Number(c.free[1])] as [number, number] : d.free;
    return { free, turkey: PairsOf(c.turkey, d.turkey), feast: PairsOf(c.feast, d.feast) };
}
const PackDays = (sh: Shop) => Number(Conf().days) > 0 ? Number(Conf().days) : sh.days;

// ---------- время: день — с 04:00 ----------
const TzMs = (t: number) => -new Date(t).getTimezoneOffset() * 60000;
const DayKey = (t: number) => Math.floor((t + TzMs(t) - RESET_HOUR * 3600000) / DAY);
const DayStart = (key: number) => { const t = key * DAY + RESET_HOUR * 3600000; return t - TzMs(t); };
const StartSec = () => { const a = Current(); return a ? Number(GetEvents().events?.[a.banner]?.start) || 0 : 0; };
// у события без даты день — по календарю
const DayIndex = (now = Date.now()) => StartSec() ? Math.max(0, DayKey(now) - DayKey(StartSec() * 1000)) : DayKey(now);
const LeftToday = (now = Date.now()) => BigInt(Math.max(1000, DayStart(DayKey(now) + 1) - now));
function LeftPacks(sh: Shop, now = Date.now()): bigint {
    if (StartSec()) return BigInt(Math.max(1000, DayStart(DayKey(StartSec() * 1000) + PackDays(sh)) - now));
    const a = Current(), left = a ? LeftMs(a.banner, now) : 0;
    return left > 0 && left < 365 * DAY ? BigInt(left) : 0n;
}
// событие с датой — первые дни наборов (14 / 7), без даты — всё время
export const PacksOpen = (now = Date.now()) => { const sh = ShopNow(); return !!sh && (!StartSec() || DayIndex(now) < PackDays(sh)); };
const Day = (cycle: number) => ((DayIndex() % cycle) + cycle) % cycle;

function Bought(user: any): { day: number; free: number; turkey: number; feast: number } {
    const a = Current()!;
    const s: any = GetState(user, a);
    const today = DayKey(Date.now());
    const p = s.packs;
    if (p.day !== today) { p.day = today; p.free = 0; p.turkey = 0; }
    p.feast = Number(p.feast) || 0;
    return p;
}

const PackItems = (sh: Shop, p: Pack): [number, number][] => p.once ? [...(p.skin ? [[p.skin, 1] as [number, number]] : []), ...Contents(sh).feast] : Contents(sh).turkey;
const Remain = (user: any, p: Pack) => (p.once ? Bought(user).feast : Bought(user).turkey) ? 0 : 1;
function MixInfo(user: any, sh: Shop, p: Pack, sortId: number) {
    const items = PackItems(sh, p), d = Day(sh.days);
    const end = p.once ? LeftPacks(sh) : LeftToday();
    return {
        goodId: p.goodId, sortId, goodType: 11, diamondSum: 0, freeDiamondSum: 0, giftId: p.gift(d),
        itemId: items.map(i => i[0]), itemSum: items.map(i => i[1]), goodRemain: Remain(user, p),
        moneyType: USD, price: p.price, discount: -1, discountPrice: p.price, pictureId: p.picture(d), goodName: p.name(d),
        visiualEffect: 0, condition: 0, beginTime: end > 0n ? 1n : 0n, endTime: end, optionId: 0,
    };
}
const FreeGood = (sh: Shop) => sh.freeFirst + Day(sh.freeCycle);
function FreeInfo(user: any, sh: Shop) {
    const [itemId, itemSum] = Contents(sh).free;
    return {
        goodId: FreeGood(sh), sortId: 1, itemId, itemSum, goodRemain: Bought(user).free ? 0 : 1, maxRemain: 1,
        moneyType: DIAMOND, price: 0, discount: -1, discountPrice: 0, beginTime: 1n, endTime: LeftToday(), status: 0,
    };
}

export function IsPackShop(shopId: number) { return shopId === SHOP; }
export function IsPackGood(goodId: number) { return SHOPS.some(sh => Packs(sh).some(p => p.goodId === goodId)); }

export function SendShop(socket: any) {
    const user = socket.userData;
    const sh = ShopNow();
    const open = !!sh && PacksOpen();
    const SGet = require('../../def/shop/sgetshopinfo').default;
    socket.send(CmdID.shop.sgetshopinfo, SGet.Marshal({
        shopId: SHOP,
        goods: open ? [FreeInfo(user, sh!)] : [],
        rmtGoods: open ? Packs(sh!).map((p, i) => MixInfo(user, sh!, p, i + 2)) : [],
    }));
}

// Бесплатный набор дня: cbuyshopgood { первый+день: 1 }
export async function BuyFree(socket: any, goods: [number, number][]) {
    const user = socket.userData;
    const sh = ShopNow();
    const [goodId, count] = goods[0] || [0, 0];
    const ok = !!sh && PacksOpen() && goods.length === 1 && count === 1 && goodId === FreeGood(sh) && !Bought(user).free;
    if (ok) {
        Bought(user).free = 1;
        await require('../Item/AddItem').default(socket, [Contents(sh!).free]);
        console.log(`[${sh!.label}] ${user.PlayerInfo.UserInfo.userid}: ${sh!.free} получен`);
    } else console.log(`[${sh?.label || 'Магазин 48'}] бесплатный набор отклонён: ${JSON.stringify(goods)}`);
    socket.send(CmdID.shop.sbuyshopgood, require('../../def/shop/sbuyshopgood').default.Marshal({
        result: ok ? 1 : 0, shopId: SHOP, refresh: ok ? [FreeInfo(user, sh!)] : [],
    }));
    socket.send(CmdID.notify.scancelloading, require('../../def/notify/scancelloading').default.Marshal({ protocolType: CmdID.shop.cbuyshopgood }));
}

// Платный набор: charge.cbuydiamond. scancelloading шлёт обработчик.
export async function BuyPack(socket: any, goodId: number) {
    const user = socket.userData;
    const sh = ShopNow();
    const p = sh && PacksOpen() ? Packs(sh).find(x => x.goodId === goodId) : undefined;
    const reply = (result: number, info: any) => socket.send(CmdID.shop.sbuydiamondgood,
        require('../../def/shop/sbuydiamondgood').default.Marshal({ result, shopId: SHOP, refresh: info }));
    if (!sh || !p || !Remain(user, p)) {
        console.log(`[${sh?.label || 'Магазин 48'}] набор ${goodId} отклонён`);
        if (sh) reply(0, MixInfo(user, sh, p || sh.daily, 0));
        return;
    }
    const b = Bought(user);
    if (p.once) b.feast = 1; else b.turkey = 1;
    let items = PackItems(sh, p).slice();
    // наряд, который уже есть, — алмазами (клиент предупреждает в окне покупки)
    if (p.skin) {
        const skinId = Number(require('../../excel/item/cskinitem.json').Data[p.skin]?.Skinid);
        if (skinId && require('../Role/Skins').HasSkin(user, skinId)) items = [...items.filter(([id]) => id !== p.skin), [DIAMOND, SKIN_RESOLVE]];
    }
    await require('../Shop/PaidShop').GiveItems(socket, items);
    console.log(`[${sh.label}] ${user.PlayerInfo.UserInfo.userid}: набор ${p.goodId} ($${(p.price / 100).toFixed(2)}) → ${JSON.stringify(items)}`);
    reply(1, MixInfo(user, sh, p, Packs(sh).indexOf(p) + 2));
}
