import { CmdID } from '../../../data/CmdID';

import SGetShopInfo from '../../../data/def/shop/sgetshopinfo';
import { GetShopGoods } from '../../../data/common/Shop/ShopConfig';

export default async function(socket:any, shopId:number = 7) {

    socket.send(CmdID.shop.sgetshopinfo,
        SGetShopInfo.Marshal({
            shopId: shopId,
            goods: GetShopGoods(shopId, socket.userData),
            rmtGoods: []
        })
    )
};
