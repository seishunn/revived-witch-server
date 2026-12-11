// Вкладка магазина «Hot Deals» (магазин 1, shoprecommendpage.lua) и Monthly Card.
// Как ждёт игра:
//  • sopenshop — запись {shopId 1, shopType 1}; при выборе вкладки — cgetshopinfo(1) → shop.sgetshophomepage
//    {dailyGitfInfo: mixgoodinfo[] — «Daily Pack» справа, monthCardInfo: mixgoodinfo[] — карточка карты слева}.
//    Кнопка карточки карты ведёт в магазин алмазов (4); там карта — товар goodType 13 (shopmonthcell.lua).
//  • Daily Pack: cbuydailygift {giftID} → shop.sbuydiamondgood {result, shopId 1, refresh — сам набор} (shopmaindialog.lua:
//    для shopId 1 обновляет одну карточку). Лимит — раз в игровой день (с 4:00).
//  • Monthly Card: покупка — charge.cbuydiamond(goodId карты), как пакет алмазов (оплаты у нас нет — покупка сразу
//    выполняется): сразу 30 алмазов (topup.cmonthcard itemShow/numShow), карта на 30 дней; shop.smonthcardstate
//    {monthCardType, remainTime (мс), endTime — строка «до какого дня», '0' — нет карты}.
//    Каждый день с картой при входе — shop.smonthcarddailyreward {dailyReward: [[35008, 150], [31037, 1]]} (cmonthcard)
//    и эти предметы. Продлить можно, пока остаток меньше MAX_DAYS (иначе игра пишет «лимит покупок исчерпан»).
// Содержимое Daily Pack в клиенте не хранилось (только предметы-«ярлыки» 31060/31061 «Daily Pack») — подобрано.
// Хранится: PlayerInfo.UserInfo.monthCard = { end (мс), lastDaily: 'ГГГГ-ММ-ДД' }; покупки наборов — paidShop.packs.
import { CmdID } from '../../CmdID';

export const HOT_SHOP = 1;
export const CARD_GOOD = 408;
const DAY = 86400000;
const CARD_DAYS = 30, MAX_DAYS = 180;
const CARD_PRICE = 499; // $4.99, только для вида
const CARD_INSTANT: [number, number] = [35001, 30];
const CARD_DAILY: [number, number][] = [[35008, 150], [31037, 1]];
// Daily Pack: бесплатный и за 6 алмазов (было 15, «-60%»), раз в день
const DAILY_PACKS = [
    { goodId: 101, label: 31060, items: [[35008, 20], [35002, 20000]] as [number, number][], price: 0, oldPrice: 0 },
    { goodId: 102, label: 31061, items: [[31037, 1], [35008, 50], [35002, 50000]] as [number, number][], price: 6, oldPrice: 15 },
];
const P = () => require('./PaidShop');
const Ymd = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const Today = () => Ymd(Date.now() - 4 * 3600e3); // игровой день начинается в 4:00

function CardState(user: any) {
    const info = user.PlayerInfo.UserInfo;
    if (!info.monthCard || typeof info.monthCard !== 'object') info.monthCard = {};
    const s = info.monthCard;
    s.end = Number(s.end) || 0;
    if (typeof s.lastDaily !== 'string') s.lastDaily = '';
    return s as { end: number; lastDaily: string };
}
const CardLeft = (user: any) => Math.max(0, CardState(user).end - Date.now());
export const HasCard = (user: any) => CardLeft(user) > 0; // действует ли Monthly Card

// ---------- Monthly Card ----------
export function CardInfo(user: any, sortId = 0) {
    return P().Mix({
        goodId: CARD_GOOD, sortId, goodType: 13, diamondSum: CARD_INSTANT[1], price: CARD_PRICE, discountPrice: CARD_PRICE,
        pictureId: 11422, goodName: 1700008, goodRemain: CardLeft(user) / DAY < MAX_DAYS - CARD_DAYS ? -1 : 0,
    });
}
export function SendCardState(socket: any) {
    const s = CardState(socket.userData), left = CardLeft(socket.userData);
    socket.send(CmdID.shop.smonthcardstate, require('../../def/shop/smonthcardstate').default.Marshal({
        monthCardType: left > 0 ? 1 : 0, remainTime: BigInt(left), endTime: left > 0 ? Ymd(s.end) : '0',
    }));
}
export async function BuyCard(socket: any) {
    const user = socket.userData, s = CardState(user);
    const ok = CardLeft(user) / DAY < MAX_DAYS - CARD_DAYS;
    if (ok) {
        s.end = Math.max(s.end, Date.now()) + CARD_DAYS * DAY;
        await require('../Item/AddItem').default(socket, [CARD_INSTANT]);
        require('./ShopPoints').AddForTopUp(socket, CARD_PRICE);
        console.log(`[Monthly Card] ${user.PlayerInfo.UserInfo.userid}: куплена, до ${Ymd(s.end)}`);
    } else console.log(`[Monthly Card] покупка отклонена: карта уже больше чем на ${MAX_DAYS - CARD_DAYS} дн.`);
    socket.send(CmdID.shop.sbuydiamondgood, require('../../def/shop/sbuydiamondgood').default.Marshal({
        result: ok ? 1 : 0, shopId: P().DIAMOND_SHOP, refresh: CardInfo(user),
    }));
    SendCardState(socket);
    if (ok) await DailyCard(socket); // в день покупки — и сегодняшняя награда
}
// Награда карты за сегодня (при входе и после покупки)
export async function DailyCard(socket: any) {
    const s = CardState(socket.userData);
    if (CardLeft(socket.userData) <= 0 || s.lastDaily === Today()) return;
    s.lastDaily = Today();
    await require('../Item/AddItem').default(socket, CARD_DAILY, true);
    socket.send(CmdID.shop.smonthcarddailyreward, require('../../def/shop/smonthcarddailyreward').default.Marshal({ dailyReward: CARD_DAILY.map(([a, b]) => [a, b] as [number, number]) }));
    console.log(`[Monthly Card] ${socket.userData.PlayerInfo.UserInfo.userid}: награда дня`);
}
export async function OnLogin(socket: any) {
    SendCardState(socket);
    await DailyCard(socket);
}

// ---------- Daily Pack ----------
function Bought(user: any, goodId: number) {
    const info = user.PlayerInfo.UserInfo;
    const s = (info.hotDeals ||= {});
    const rec = s[goodId];
    return rec && rec.day === Today() ? Number(rec.count) || 0 : 0;
}
function PackInfo(user: any, p: typeof DAILY_PACKS[number], sortId: number) {
    const tenth = p.oldPrice > p.price ? Math.min(9, Math.max(1, Math.round((p.price / p.oldPrice) * 10))) : -1;
    return P().Mix({
        goodId: p.goodId, sortId, giftId: p.label, goodName: p.label, itemId: p.items.map(i => i[0]), itemSum: p.items.map(i => i[1]),
        goodRemain: Math.max(0, 1 - Bought(user, p.goodId)), moneyType: 35001, price: p.oldPrice || p.price, discount: tenth,
        discountPrice: p.price, pictureId: p.price ? 0 : 1, beginTime: 1n, endTime: P().PeriodLeft('daily'),
    });
}
export function SendHome(socket: any) {
    const D = require('../../def/shop/sgetshophomepage').default;
    D.DefaultData.dailyGitfInfo = []; D.DefaultData.monthCardInfo = [];
    socket.send(CmdID.shop.sgetshophomepage, D.Marshal({
        dailyGitfInfo: DAILY_PACKS.map((p, i) => PackInfo(socket.userData, p, i + 1)), monthCardInfo: [CardInfo(socket.userData, 1)],
    }));
}
export async function BuyDaily(socket: any, giftID: number) {
    const user = socket.userData;
    const p = DAILY_PACKS.find(x => x.goodId === Number(giftID));
    let err: string | null = null;
    if (!p) err = `нет набора ${giftID}`;
    else if (Bought(user, p.goodId) >= 1) err = 'сегодня уже куплен';
    else if (require('./ShopConfig').GetItemCount(user, 35001) < p.price) err = 'не хватает алмазов';
    if (!err) {
        if (p!.price > 0) await require('../Item/UseItem').default(socket, 35001, p!.price);
        user.PlayerInfo.UserInfo.hotDeals[p!.goodId] = { day: Today(), count: Bought(user, p!.goodId) + 1 };
        await P().GiveItems(socket, p!.items);
    }
    console.log(`[Hot Deals] Daily Pack ${giftID}: ${err || 'куплен'}`);
    socket.send(CmdID.shop.sbuydiamondgood, require('../../def/shop/sbuydiamondgood').default.Marshal({
        result: err ? 0 : 1, shopId: HOT_SHOP, refresh: p ? PackInfo(user, p, DAILY_PACKS.indexOf(p) + 1) : P().Mix({ goodId: Number(giftID) }),
    }));
    socket.send(CmdID.notify.scancelloading, require('../../def/notify/scancelloading').default.Marshal({ protocolType: CmdID.shop.cbuydailygift }));
}
