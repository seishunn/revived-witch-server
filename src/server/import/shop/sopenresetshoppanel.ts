import { CmdID } from '../../../data/CmdID';
import { FRIEND_POINTS, FRIEND_REFRESH_COST, FRIEND_SHOP, FriendRefreshUsed, Shops } from '../../../data/common/Shop/ShopConfig';
import SOpenResetShopPanel from '../../../data/def/shop/sopenresetshoppanel';

export default function sendResetPanel(socket: any) {
    const canRefresh = Shops[FRIEND_SHOP].goods.length > 1 && !FriendRefreshUsed(socket.userData);
    socket.send(CmdID.shop.sopenresetshoppanel, SOpenResetShopPanel.Marshal({
        shoptype: FRIEND_SHOP,
        leftChance: Number(canRefresh),
        currencyType: FRIEND_POINTS,
        nextTimeCost: FRIEND_REFRESH_COST,
    }));
}
