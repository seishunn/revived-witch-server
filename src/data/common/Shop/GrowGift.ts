// «Growth Pack» (окно Gift, вкладка 3; welfare/growgifttabcell.lua, growgiftcell.lua; ещё карточка в рекомендуемом магазине).
//  • shop.sleveluprewardinfo {unlock 0/1 — куплен ли, goodId, chargeNum — цена в центах (клиент EN делит на 100), ids — полученные}.
//  • Купить: charge.cbuydiamond {goodId} — как остальные платные наборы, оплата сразу считается прошедшей.
//  • Награды: welfare/clevelreward — 60 алмазов на уровнях ведьмы 5, 10 … 40 (всего 480);
//    shop.creceivelevelupreward {id} → награда, затем sleveluprewardinfo (клиент обновит вкладку).
// Номер товара и цена были только на оригинальном сервере: выбраны GOOD = 18001 (тип магазина 18 «Growth Pack»), $9.99.
// Хранится: PlayerInfo.UserInfo.growGift = {bought, ids}.
import CLevelReward from '../../excel/welfare/clevelreward.json';
import { CmdID } from '../../CmdID';

export const GOOD = 18001;
export const PRICE = 999;
const rewards = (Object.values((CLevelReward as any).Data) as any[]).sort((a, b) => a.id - b.id);

export const IsPackGood = (goodId: number) => Number(goodId) === GOOD;

export function State(user: any) {
    const info = user.PlayerInfo.UserInfo;
    if (!info.growGift || typeof info.growGift !== 'object') info.growGift = {};
    const s = info.growGift;
    s.bought = Number(s.bought) ? 1 : 0;
    if (!Array.isArray(s.ids)) s.ids = [];
    return s as { bought: number; ids: number[] };
}

export function Send(socket: any) {
    const s = State(socket.userData);
    const D = require('../../def/shop/sleveluprewardinfo').default;
    D.DefaultData.ids = [];
    socket.send(CmdID.shop.sleveluprewardinfo, D.Marshal({ unlock: s.bought, goodId: GOOD, chargeNum: PRICE, ids: s.ids.slice() }));
}

export async function BuyPack(socket: any, goodId: number) {
    const s = State(socket.userData);
    if (!IsPackGood(goodId) || s.bought) { console.log(`[Growth Pack] покупка ${goodId} отклонена`); Send(socket); return; }
    s.bought = 1;
    console.log(`[Growth Pack] ${socket.userData.PlayerInfo.UserInfo.userid}: куплен ($${(PRICE / 100).toFixed(2)})`);
    Send(socket);
}

export async function Receive(socket: any, id: number) {
    const user = socket.userData, s = State(user);
    const r = rewards.find(x => x.id === Number(id));
    const lv = Number(user.PlayerInfo.UserInfo.userlevel) || 0;
    let err = '';
    if (!r) err = `нет награды ${id}`;
    else if (!s.bought) err = 'набор не куплен';
    else if (s.ids.includes(r.id)) err = 'уже получена';
    else if (lv < Number(r.level)) err = `нужен уровень ${r.level}, сейчас ${lv}`;
    if (!err) {
        s.ids.push(r.id);
        const items: [number, number][] = (r.itemID || []).map((it: number, i: number) => [Number(it), Number(r.ItemNum?.[i]) || 0] as [number, number]).filter(([a, n]: any) => a > 0 && n > 0);
        const itemInfo = await require('../Activity/SignIn').GrantItems(socket, items);
        if (itemInfo.length) socket.send(CmdID.item.sreceiveitems, require('../../def/item/sreceiveitems').default.Marshal({ itemList: itemInfo }));
    }
    console.log(`[Growth Pack] награда ${id}: ${err || 'получена'}`);
    Send(socket);
}
