// Budding Fortune — вкладка «Gift» (магазин 34, окно springfestival/gifttabcell.lua).
//
// Из клиента 0.2.2 (справка 701662): только за деньги, оба набора — один раз за событие:
//   «Spring Festival Doll Pack» (topup 1700044, подарок 31714, картинка 13829) — кукла на выбор (item.cselectitemcfg 2,
//     окно springfestival/itembuydialog -> charge.cbuyoptionalitem) и предметы призыва (описание 1803133);
//   «Spring Festival Best Deal» (topup 1700045, подарок 31715, картинка 13948) — алмазы и предметы призыва (1803221).
//   Расписание — recharge.csugarshopopen 433/434 (itemsType 4, с 17.01.2023). Платные — mixgoodinfo (moneyType 5 = $),
//   ответ shop.sbuydiamondgood { shopId 34 }.
//
// Цены и содержимое были только на сервере — выбрано (как у Halloween Doll Pack), меняется в settings/events.json →
// springFestival.gift { doll: [[id, n]…], deal: [[id, n]…] }. Платные товары, как и весь платный магазин
// (Shop/PaidShop.ts), выдаются сразу, без оплаты.
import { CmdID } from '../../CmdID';
import { IsEventOpen, LeftMs } from './Events';
import { BANNER, Settings } from './SpringFestival';

export const SHOP = 34;
const USD = 5, DIAMOND = 35001, SUMMON = 30076, SUMMON10 = 30077;
const DOLL_OPTION = 2;
const DAY = 86400000;

interface Pack { goodId: number; gift: number; name: number; picture: number; price: number; option?: number }
const DOLL: Pack = { goodId: 34100, gift: 31714, name: 1700044, picture: 13829, price: 2999, option: DOLL_OPTION };
const DEAL: Pack = { goodId: 34200, gift: 31715, name: 1700045, picture: 13948, price: 999 };
const Packs = [DOLL, DEAL];

const DEFAULTS = { doll: [[SUMMON10, 1]] as [number, number][], deal: [[DIAMOND, 680], [SUMMON, 5]] as [number, number][] };
const PairsOf = (v: any, def: [number, number][]) => Array.isArray(v) && v.every(p => Array.isArray(p) && p.length === 2)
    ? v.map((p: any) => [Number(p[0]), Number(p[1])] as [number, number]).filter(([id, n]) => id > 0 && n > 0) : def;
function Contents() { const c = Settings().gift || {}; return { doll: PairsOf(c.doll, DEFAULTS.doll), deal: PairsOf(c.deal, DEFAULTS.deal) }; }
// В клиенте 0.2.2 строки cselectitemcfg 1 и 2 одинаковые (42 куклы), а серверная строка 2 старее — в ней нет
// 40104, 40106, 40108, 40114, 40118, и такие куклы отклонялись. Проверяем по строке 2 вместе со строкой 1.
const DollChoices: number[] = (() => {
    const rows: any[] = Object.values(require('../../excel/item/cselectitemcfg.json').Data);
    return [...new Set(rows.filter(r => [1, DOLL_OPTION].includes(Number(r.id))).flatMap(r => (r.itemId || []) as any[]).map(Number))];
})();

function Bought(user: any): Record<string, number> {
    const s = require('./SpringFestival').GetState(user) as any;
    if (!s.gift || typeof s.gift !== 'object') s.gift = {};
    return s.gift;
}
const PackItems = (p: Pack) => p === DOLL ? Contents().doll : Contents().deal;
function MixInfo(user: any, p: Pack, sortId: number) {
    const items = PackItems(p);
    const left = LeftMs(BANNER);
    const end = left > 0 && left < 365 * DAY ? BigInt(left) : 0n;
    return {
        goodId: p.goodId, sortId, goodType: 11, diamondSum: 0, freeDiamondSum: 0, giftId: p.gift,
        itemId: items.map(i => i[0]), itemSum: items.map(i => i[1]), goodRemain: Bought(user)[p.goodId] ? 0 : 1,
        moneyType: USD, price: p.price, discount: -1, discountPrice: p.price, pictureId: p.picture, goodName: p.name,
        visiualEffect: 0, condition: 0, beginTime: end > 0n ? 1n : 0n, endTime: end, optionId: p.option || 0,
    };
}

export function IsPackShop(shopId: number) { return shopId === SHOP; }
export function IsPackGood(goodId: number) { return Packs.some(p => p.goodId === goodId); }

export function SendShop(socket: any) {
    const open = IsEventOpen(BANNER);
    socket.send(CmdID.shop.sgetshopinfo, require('../../def/shop/sgetshopinfo').default.Marshal({
        shopId: SHOP, goods: [], rmtGoods: open ? Packs.map((p, i) => MixInfo(socket.userData, p, i + 1)) : [],
    }));
}

// charge.cbuydiamond (Best Deal) или charge.cbuyoptionalitem (Doll Pack). scancelloading шлёт обработчик.
export async function BuyPack(socket: any, goodId: number, option = 0) {
    const user = socket.userData;
    const p = IsEventOpen(BANNER) ? Packs.find(x => x.goodId === goodId) : undefined;
    const reply = (result: number, info: any) => socket.send(CmdID.shop.sbuydiamondgood,
        require('../../def/shop/sbuydiamondgood').default.Marshal({ result, shopId: SHOP, refresh: info }));
    if (!p || Bought(user)[p.goodId] || (p.option ? !DollChoices.includes(option) : option !== 0)) {
        console.log(`[Budding Fortune] набор ${goodId} отклонён (кукла ${option})`);
        if (IsEventOpen(BANNER)) reply(0, MixInfo(user, p || DEAL, 0));
        return;
    }
    Bought(user)[p.goodId] = 1;
    const items = PackItems(p).slice();
    if (p.option) items.push([option, 1]);
    await require('../Shop/PaidShop').GiveItems(socket, items);
    console.log(`[Budding Fortune] ${user.PlayerInfo.UserInfo.userid}: набор ${p.goodId} ($${(p.price / 100).toFixed(2)})${option ? `, кукла ${option}` : ''} → ${JSON.stringify(items)}`);
    reply(1, MixInfo(user, p, Packs.indexOf(p) + 1));
}
