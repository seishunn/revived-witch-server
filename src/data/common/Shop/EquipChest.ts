// «Legendary Equipment Box» в магазине «Doll Equipment» (№16, товар 1001). Как ждёт игра (towershopcell.lua, equipboxbuydialog.lua):
//  • нажатие на товар 1001–2000 → shop.cgetequipchestinfo {chestID} → sgetequipchestinfo {chestID, realBox — предмет-сундук
//    (recharge.cequipbox: что показать), currencyType, price, ddlTime — мс до обновления запаса, remainChance — сколько ещё можно};
//  • «Купить» → shop.cbuyshopgood {shopId 16, goods {chestID: 1}} → sbuyequipchest {result, remain, equipments[iteminfo]};
//    игра показывает выпавшее снаряжение по equipments[1].id.
// Что выпадает — recharge.cequipshow: оружие / броня / украшения, у каждой группы «33% chance» (cwordshop 1100036),
// внутри группы — поровну.
import { CmdID } from '../../CmdID';

const SHOP = 16;
const GROUPS: number[][] = [
    [45009, 45007, 45209, 45207, 45409, 45407, 45609, 45607, 45809, 45807, 46009, 46007, 46209, 46207, 46409, 46407, 46609, 46607, 46809, 46807, 47009, 47007, 47209, 47207],
    [47409, 47407, 47609, 47607],
    [47809, 47807, 48009, 48007],
];
const SC = () => require('./ShopConfig');
const GoodOf = (chestID: number) => SC().FindShop(SHOP)?.goods.find((g: any) => g.goodId === Number(chestID) && g.goodId >= 1000 && g.goodId <= 2000);
export const IsChest = (shopId: number, goodId: number) => shopId === SHOP && !!GoodOf(goodId);

export function SendInfo(socket: any, chestID: number) {
    const g = GoodOf(chestID);
    if (!g) { console.log(`[Сундук снаряжения] нет сундука ${chestID}`); return; }
    const info = SC().ToGoodInfo(g, 0, SC().GoodRemain(socket.userData, SHOP, g));
    socket.send(CmdID.shop.sgetequipchestinfo, require('../../def/shop/sgetequipchestinfo').default.Marshal({
        chestID: g.goodId, realBox: g.itemId, currencyType: g.moneyType, price: g.price,
        ddlTime: info.endTime, remainChance: info.goodRemain,
    }));
}
export async function Buy(socket: any, chestID: number) {
    const user = socket.userData;
    const g = GoodOf(chestID);
    const reply = (result: number, equipments: any[]) => {
        const D = require('../../def/shop/sbuyequipchest').default;
        D.DefaultData.equipments = [];
        socket.send(CmdID.shop.sbuyequipchest, D.Marshal({ result, remain: g ? SC().GoodRemain(user, SHOP, g) : 0, equipments }));
        socket.send(CmdID.notify.scancelloading, require('../../def/notify/scancelloading').default.Marshal({ protocolType: CmdID.shop.cbuyshopgood }));
    };
    let err: string | null = null;
    if (!g) err = `нет сундука ${chestID}`;
    else if (SC().GoodRemain(user, SHOP, g) === 0) err = 'запас кончился';
    else if (SC().GetItemCount(user, g.moneyType) < g.price) err = 'не хватает валюты';
    if (err) { console.log(`[Сундук снаряжения] ${err}`); reply(0, []); return; }
    if (g.price > 0) await require('../Item/UseItem').default(socket, g.moneyType, g.price);
    SC().AddBought(user, SHOP, g, 1);
    const group = GROUPS[Math.floor(Math.random() * GROUPS.length)];
    const equipId = group[Math.floor(Math.random() * group.length)];
    const { AddItemInfos } = await require('../Item/AddItem').default(socket, [[equipId, 1]], true);
    console.log(`[Сундук снаряжения] ${user.PlayerInfo.UserInfo.userid}: выпало ${equipId}`);
    reply(1, AddItemInfos.filter((i: any) => Number(i.itemtype) === 2));
    await require('../../../server/import/shop/sgetshopinfo').default(socket, SHOP); // обновить запас на карточке
}
