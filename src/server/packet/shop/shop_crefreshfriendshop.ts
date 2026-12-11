import UseItem from '../../../data/common/Item/UseItem';
import { FRIEND_POINTS, FRIEND_REFRESH_COST, FRIEND_SHOP, FriendRefreshUsed, GetItemCount, MarkFriendRefresh, Shops } from '../../../data/common/Shop/ShopConfig';
import CRefreshFriendShop from '../../../data/def/shop/crefreshfriendshop';
import sendShop from '../../import/shop/sgetshopinfo';

export default async function (socket: any, rawData: Buffer) {
    if (rawData.length !== 4 || CRefreshFriendShop.Unmarshal(rawData).shopType !== FRIEND_SHOP) return;
    if (Shops[FRIEND_SHOP].goods.length > 1 && !FriendRefreshUsed(socket.userData)
        && GetItemCount(socket.userData, FRIEND_POINTS) >= FRIEND_REFRESH_COST) {
        await UseItem(socket, FRIEND_POINTS, FRIEND_REFRESH_COST);
        MarkFriendRefresh(socket.userData);
    }
    await sendShop(socket, FRIEND_SHOP);
}
