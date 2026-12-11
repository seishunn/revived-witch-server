import { CmdID } from '../../../data/CmdID';

import SGetShopInfo from '../../../data/def/shop/sgetshopinfo';
import { FRIEND_SHOP, GetShopGoods } from '../../../data/common/Shop/ShopConfig';
import sendResetPanel from './sopenresetshoppanel';

export default async function(socket:any, shopId:number = 7) {
    if (shopId === FRIEND_SHOP) sendResetPanel(socket);
    socket.send(CmdID.shop.sgetshopinfo,
        SGetShopInfo.Marshal({
            shopId: shopId,
            goods: GetShopGoods(shopId, socket.userData),
            rmtGoods: []
        })
    )
};
