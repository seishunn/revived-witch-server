// Summer Breeze — вкладка «Summer Pack» (магазин №41, окно children/shopmainpage.lua).
//
// Что известно из клиента 0.2.2:
//   расписание — recharge.csugarshopopen 91–105 (7 дней, справка 701887: «[Spinning Windmill] [Summer Pack] July 5 – July 12»):
//     91–97   бесплатный «Cool Fortune Bag» (itemsType 1, картинка — предмет 31317–31323), раз в день;
//     98–104  «Cicada Fortune Bag» $0.99 (itemsType 2, предмет-«подарок» 31325, название topup 1700047), раз в день;
//     105     «Inn & Lou Costume Fortune Bag» $19.99 (itemsType 3, предмет 31326, название 1700048) — наряд
//             «Starlit Memory» (90036), раз за событие (справка 701885).
//   Окно то же, что у Halloween «Trick or Treat»: бесплатный — goodinfo + cbuyshopgood; платные — mixgoodinfo
//   (moneyType 5 = $), покупка charge.cbuydiamond, ответ shop.sbuydiamondgood { shopId 41 }.
//   Список в окне не прокручивается: 3 ячейки — ровно три мешка.
//
// Содержимое: бесплатный мешок первого дня — 5 Basic Runestone (видео оригинала). Остальное было только на
// сервере — выбрано близко к оригиналу (как в наборах Halloween); меняется в settings/events.json →
// summerBreeze.summerPack { free: [id, n], cicada: [[id, n]…], costume: [[id, n]…], days: 7 }.
// Платные товары, как и весь платный магазин (Shop/PaidShop.ts), выдаются сразу, без оплаты.
import { CmdID } from '../../CmdID';
import { Settings, GetState, BANNER, SHOP, CICADA } from './SummerBreeze';
import { IsEventOpen, GetEvents, LeftMs } from './Events';

const DAY = 86400000, RESET_HOUR = 4;
const USD = 5, DIAMOND = 35001, MANA = 35002, RUNESTONE = 70001;
const FREE_FIRST = 91, DAYS = 7;
// у платных клиент номер ни с чем не сверяет — свои 41xxx (не пересекаются с пакетами алмазов)
const CICADA_GOOD = 41100, COSTUME_GOOD = 41200;
const SKIN = 90036, SKIN_RESOLVE = 68; // citemattr: resolvegetitem 35001 × 68

interface Pack { goodId: number; gift: number; name: number; picture: number; price: number; skin?: number }
const CICADA_PACK: Pack = { goodId: CICADA_GOOD, gift: 31325, name: 1700047, picture: 14538, price: 99 };
const COSTUME_PACK: Pack = { goodId: COSTUME_GOOD, gift: 31326, name: 1700048, picture: 14539, price: 1999, skin: SKIN };

const DEFAULTS = {
    free: [RUNESTONE, 5] as [number, number],
    cicada: [[DIAMOND, 60], [CICADA, 100], [MANA, 30000]] as [number, number][],
    costume: [[DIAMOND, 1280]] as [number, number][],
};
const Pairs = (v: any, def: [number, number][]) => Array.isArray(v) && v.every(p => Array.isArray(p) && p.length === 2)
    ? v.map((p: any) => [Number(p[0]), Number(p[1])] as [number, number]).filter(([id, n]) => id > 0 && n > 0) : def;
function Conf() { return Settings().summerPack || {}; }
function Contents() {
    const c = Conf();
    const free = Array.isArray(c.free) && Number(c.free[0]) > 0 && Number(c.free[1]) > 0 ? [Number(c.free[0]), Number(c.free[1])] as [number, number] : DEFAULTS.free;
    return { free, cicada: Pairs(c.cicada, DEFAULTS.cicada), costume: Pairs(c.costume, DEFAULTS.costume) };
}
const PackDays = () => Number(Conf().days) > 0 ? Number(Conf().days) : DAYS;

// ---------- время ----------
const TzMs = (t: number) => -new Date(t).getTimezoneOffset() * 60000;
const DayKey = (t: number) => Math.floor((t + TzMs(t) - RESET_HOUR * 3600000) / DAY);
const DayStart = (key: number) => { const t = key * DAY + RESET_HOUR * 3600000; return t - TzMs(t); };
// событие без даты начала (панель: «включено» без дат) — наборы идут всё время, день — по календарю
const StartSec = () => Number(GetEvents().events?.[BANNER]?.start) || 0;
const StartKey = () => DayKey(StartSec() * 1000);
const DayIndex = (now = Date.now()) => StartSec() ? Math.max(0, DayKey(now) - StartKey()) : DayKey(now);
const LeftToday = (now = Date.now()) => BigInt(Math.max(1000, DayStart(DayKey(now) + 1) - now));
function LeftPacks(now = Date.now()): bigint {
    if (StartSec()) return BigInt(Math.max(1000, DayStart(StartKey() + PackDays()) - now));
    const left = LeftMs(BANNER, now);
    return left > 0 && left < 365 * DAY ? BigInt(left) : 0n;
}
export const PacksOpen = (now = Date.now()) => IsEventOpen(BANNER) && (!StartSec() || DayIndex(now) < PackDays());

// ---------- покупки игрока: summerBreeze.packs ----------
function Bought(user: any): { day: number; free: number; cicada: number; costume: number } {
    const s: any = GetState(user);
    const today = DayKey(Date.now());
    if (!s.packs || typeof s.packs !== 'object') s.packs = { day: today, free: 0, cicada: 0, costume: 0 };
    const p = s.packs;
    if (p.day !== today) { p.day = today; p.free = 0; p.cicada = 0; }
    return p;
}

function PackItems(p: Pack): [number, number][] {
    const c = Contents();
    return p.skin ? [[p.skin, 1], ...c.costume] : c.cicada;
}
const Remain = (user: any, p: Pack) => (p.skin ? Bought(user).costume : Bought(user).cicada) ? 0 : 1;
function MixInfo(user: any, p: Pack, sortId: number) {
    const items = PackItems(p);
    const end = p.skin ? LeftPacks() : LeftToday();
    return {
        goodId: p.goodId, sortId, goodType: 11, diamondSum: 0, freeDiamondSum: 0, giftId: p.gift,
        itemId: items.map(i => i[0]), itemSum: items.map(i => i[1]), goodRemain: Remain(user, p),
        moneyType: USD, price: p.price, discount: -1, discountPrice: p.price, pictureId: p.picture, goodName: p.name,
        visiualEffect: 0, condition: 0, beginTime: end > 0n ? 1n : 0n, endTime: end, optionId: 0,
    };
}
function FreeInfo(user: any) {
    const [itemId, itemSum] = Contents().free;
    return {
        goodId: FREE_FIRST + DayIndex() % DAYS, sortId: 1, itemId, itemSum, goodRemain: Bought(user).free ? 0 : 1, maxRemain: 1,
        moneyType: DIAMOND, price: 0, discount: -1, discountPrice: 0, beginTime: 1n, endTime: LeftToday(), status: 0,
    };
}
const Packs = [CICADA_PACK, COSTUME_PACK];

export function IsPackShop(shopId: number) { return shopId === SHOP; }
export function IsPackGood(goodId: number) { return goodId === CICADA_GOOD || goodId === COSTUME_GOOD; }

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

// Бесплатный Cool Fortune Bag: cbuyshopgood { 91+день: 1 }
export async function BuyFree(socket: any, goods: [number, number][]) {
    const user = socket.userData;
    const [goodId, count] = goods[0] || [0, 0];
    const ok = PacksOpen() && goods.length === 1 && count === 1 && goodId === FREE_FIRST + DayIndex() % DAYS && !Bought(user).free;
    if (ok) {
        Bought(user).free = 1;
        await require('../Item/AddItem').default(socket, [Contents().free]);
        console.log(`[Summer Breeze] ${user.PlayerInfo.UserInfo.userid}: Cool Fortune Bag получен`);
    } else console.log(`[Summer Breeze] бесплатный мешок отклонён: ${JSON.stringify(goods)}`);
    socket.send(CmdID.shop.sbuyshopgood, require('../../def/shop/sbuyshopgood').default.Marshal({
        result: ok ? 1 : 0, shopId: SHOP, refresh: ok ? [FreeInfo(user)] : [],
    }));
    socket.send(CmdID.notify.scancelloading, require('../../def/notify/scancelloading').default.Marshal({ protocolType: CmdID.shop.cbuyshopgood }));
}

// Платный мешок: charge.cbuydiamond. scancelloading шлёт обработчик.
export async function BuyPack(socket: any, goodId: number) {
    const user = socket.userData;
    const p = PacksOpen() ? Packs.find(x => x.goodId === goodId) : undefined;
    const reply = (result: number, info: any) => socket.send(CmdID.shop.sbuydiamondgood,
        require('../../def/shop/sbuydiamondgood').default.Marshal({ result, shopId: SHOP, refresh: info }));
    if (!p || !Remain(user, p)) {
        console.log(`[Summer Breeze] мешок ${goodId} отклонён`);
        reply(0, MixInfo(user, p || CICADA_PACK, 0));
        return;
    }
    const b = Bought(user);
    if (p.skin) b.costume = 1; else b.cicada = 1;
    let items = PackItems(p).slice();
    // наряд, который уже есть, — алмазами (клиент предупреждает перед покупкой)
    if (p.skin) {
        const skinId = Number(require('../../excel/item/cskinitem.json').Data[p.skin]?.Skinid);
        if (skinId && require('../Role/Skins').HasSkin(user, skinId)) items = [...items.filter(([id]) => id !== p.skin), [DIAMOND, SKIN_RESOLVE]];
    }
    await require('../Shop/PaidShop').GiveItems(socket, items);
    console.log(`[Summer Breeze] ${user.PlayerInfo.UserInfo.userid}: мешок ${p.goodId} ($${(p.price / 100).toFixed(2)}) → ${JSON.stringify(items)}`);
    reply(1, MixInfo(user, p, Packs.indexOf(p) + 2));
}
