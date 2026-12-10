// Phantom Mirror of Stars, повтор (47001, баннер 157) — вкладка «Event Shop» (магазин №56, окно starmirage1package).
//
// Из клиента 0.2.2:
//   справка 12 (702363): «Starry Box» — бесплатно раз в день, «Starry Cake» — покупка раз в день, «Nannar Figurine» —
//   раз за событие (Large Soul Cryolite и материалы);
//   расписание — recharge.csugarshopopen (14 дней, EN 13.09 – 27.09): бесплатный Starry Box — 229–235 и 244–250 (значок
//   и название — предмет 31505–31518), Starry Cake — подарки 31519–31532 (название 1803831, картинка 15160), Nannar
//   Figurine — подарок 31533 (название 1803832, картинка 15162);
//   бесплатный — goodinfo + cbuyshopgood, платные — mixgoodinfo (moneyType 5 = $), покупка charge.cbuydiamond ->
//   shop.sbuydiamondgood { shopId 56 }; окно сортирует по цене.
//
// Содержимое наборов было только на сервере — выбрано как у других событий, меняется в settings/events.json →
// starMirage.eventShop { free: [id, n], cake: [[id, n]…], figurine: [[id, n]…], days: 14 }.
// Платные товары, как и весь платный магазин (Shop/PaidShop.ts), выдаются сразу, без оплаты.
import { CmdID } from '../../CmdID';
import { Settings, GetState, VARIANTS } from './StarMirage';
import { IsEventOpen, GetEvents, LeftMs } from './Events';

export const SHOP = 56;
const BANNER = 157;
const DAY = 86400000, RESET_HOUR = 4;
const USD = 5, DIAMOND = 35001, MANA = 35002, RUNESTONE = 70001, SMALL_CRYOLITE = 30076, SOUL_CRYOLITE = 30077;
const FREE_GOODS = [229, 230, 231, 232, 233, 234, 235, 244, 245, 246, 247, 248, 249, 250];
const DAYS = 14, CAKE_GIFT_FIRST = 31519, FIGURINE_GIFT = 31533;
const CAKE_GOOD = 56100, FIGURINE_GOOD = 56200; // клиент номер ни с чем не сверяет

interface Pack { goodId: number; name: number; picture: number; price: number; once: boolean }
const CAKE: Pack = { goodId: CAKE_GOOD, name: 1803831, picture: 15160, price: 99, once: false };
const FIGURINE: Pack = { goodId: FIGURINE_GOOD, name: 1803832, picture: 15162, price: 1999, once: true };
const Packs = [CAKE, FIGURINE];

const DEFAULTS = {
    free: [RUNESTONE, 5] as [number, number],
    cake: [[DIAMOND, 60], [MANA, 30000], [SMALL_CRYOLITE, 1]] as [number, number][],
    figurine: [[SOUL_CRYOLITE, 1], [DIAMOND, 1280], [SMALL_CRYOLITE, 5]] as [number, number][],
};
const PairsOf = (v: any, def: [number, number][]) => Array.isArray(v) && v.every(p => Array.isArray(p) && p.length === 2)
    ? v.map((p: any) => [Number(p[0]), Number(p[1])] as [number, number]).filter(([id, n]) => id > 0 && n > 0) : def;
const Conf = () => Settings().eventShop || {};
function Contents() {
    const c = Conf();
    const free = Array.isArray(c.free) && Number(c.free[0]) > 0 && Number(c.free[1]) > 0 ? [Number(c.free[0]), Number(c.free[1])] as [number, number] : DEFAULTS.free;
    return { free, cake: PairsOf(c.cake, DEFAULTS.cake), figurine: PairsOf(c.figurine, DEFAULTS.figurine) };
}
const PackDays = () => Number(Conf().days) > 0 ? Number(Conf().days) : DAYS;

// ---------- время: день — с 04:00 ----------
const TzMs = (t: number) => -new Date(t).getTimezoneOffset() * 60000;
const DayKey = (t: number) => Math.floor((t + TzMs(t) - RESET_HOUR * 3600000) / DAY);
const DayStart = (key: number) => { const t = key * DAY + RESET_HOUR * 3600000; return t - TzMs(t); };
const StartSec = () => Number(GetEvents().events?.[BANNER]?.start) || 0;
// у события без даты день — по календарю
const DayIndex = (now = Date.now()) => StartSec() ? Math.max(0, DayKey(now) - DayKey(StartSec() * 1000)) : DayKey(now);
const Day = () => ((DayIndex() % DAYS) + DAYS) % DAYS;
const LeftToday = (now = Date.now()) => BigInt(Math.max(1000, DayStart(DayKey(now) + 1) - now));
function LeftPacks(now = Date.now()): bigint {
    if (StartSec()) return BigInt(Math.max(1000, DayStart(DayKey(StartSec() * 1000) + PackDays()) - now));
    const left = LeftMs(BANNER, now);
    return left > 0 && left < 365 * DAY ? BigInt(left) : 0n;
}
// событие с датой — первые 14 дней, без даты — всё время
export const PacksOpen = (now = Date.now()) => IsEventOpen(BANNER) && (!StartSec() || DayIndex(now) < PackDays());

function Bought(user: any): { day: number; free: number; cake: number; figurine: number } {
    const s: any = GetState(user, VARIANTS[47001]);
    const today = DayKey(Date.now());
    if (!s.packs || typeof s.packs !== 'object') s.packs = { day: today, free: 0, cake: 0, figurine: 0 };
    const p = s.packs;
    if (p.day !== today) { p.day = today; p.free = 0; p.cake = 0; }
    p.figurine = Number(p.figurine) || 0;
    return p;
}

const PackItems = (p: Pack): [number, number][] => p.once ? Contents().figurine : Contents().cake;
const Remain = (user: any, p: Pack) => (p.once ? Bought(user).figurine : Bought(user).cake) ? 0 : 1;
const Gift = (p: Pack) => p.once ? FIGURINE_GIFT : CAKE_GIFT_FIRST + Day();
function MixInfo(user: any, p: Pack, sortId: number) {
    const items = PackItems(p);
    const end = p.once ? LeftPacks() : LeftToday();
    return {
        goodId: p.goodId, sortId, goodType: 11, diamondSum: 0, freeDiamondSum: 0, giftId: Gift(p),
        itemId: items.map(i => i[0]), itemSum: items.map(i => i[1]), goodRemain: Remain(user, p),
        moneyType: USD, price: p.price, discount: -1, discountPrice: p.price, pictureId: p.picture, goodName: p.name,
        visiualEffect: 0, condition: 0, beginTime: end > 0n ? 1n : 0n, endTime: end, optionId: 0,
    };
}
const FreeGood = () => FREE_GOODS[Day()];
function FreeInfo(user: any) {
    const [itemId, itemSum] = Contents().free;
    return {
        goodId: FreeGood(), sortId: 1, itemId, itemSum, goodRemain: Bought(user).free ? 0 : 1, maxRemain: 1,
        moneyType: DIAMOND, price: 0, discount: -1, discountPrice: 0, beginTime: 1n, endTime: LeftToday(), status: 0,
    };
}

export function IsPackShop(shopId: number) { return shopId === SHOP; }
export function IsPackGood(goodId: number) { return goodId === CAKE_GOOD || goodId === FIGURINE_GOOD; }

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

// Бесплатный Starry Box: cbuyshopgood { строка дня: 1 }
export async function BuyFree(socket: any, goods: [number, number][]) {
    const user = socket.userData;
    const [goodId, count] = goods[0] || [0, 0];
    const ok = PacksOpen() && goods.length === 1 && count === 1 && goodId === FreeGood() && !Bought(user).free;
    if (ok) {
        Bought(user).free = 1;
        await require('../Item/AddItem').default(socket, [Contents().free]);
        console.log(`[Phantom Mirror] ${user.PlayerInfo.UserInfo.userid}: Starry Box получен`);
    } else console.log(`[Phantom Mirror] бесплатный набор отклонён: ${JSON.stringify(goods)}`);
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
        console.log(`[Phantom Mirror] набор ${goodId} отклонён`);
        reply(0, MixInfo(user, p || CAKE, 0));
        return;
    }
    const b = Bought(user);
    if (p.once) b.figurine = 1; else b.cake = 1;
    const items = PackItems(p).slice();
    await require('../Shop/PaidShop').GiveItems(socket, items);
    console.log(`[Phantom Mirror] ${user.PlayerInfo.UserInfo.userid}: набор ${p.goodId} ($${(p.price / 100).toFixed(2)}) → ${JSON.stringify(items)}`);
    reply(1, MixInfo(user, p, Packs.indexOf(p) + 2));
}
