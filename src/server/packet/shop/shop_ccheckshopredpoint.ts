import { CmdID } from '../../../data/CmdID';
import CCheckShopRedpoint from '../../../data/def/shop/ccheckshopredpoint';
import SCheckShopRedpoint from '../../../data/def/shop/scheckshopredpoint';
import { HasAvailableGood } from '../../../data/common/Shop/PaidShop';

export default function (socket: any, rawData: Buffer) {
    if (rawData.length !== 8) return;
    const { shoptype, goodId } = CCheckShopRedpoint.Unmarshal(rawData);
    const canDo = Number(HasAvailableGood(socket.userData, shoptype, goodId));
    socket.send(CmdID.shop.scheckshopredpoint, SCheckShopRedpoint.Marshal({ shoptype, goodId, canDo }));
}
