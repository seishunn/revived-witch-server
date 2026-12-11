import { FRIEND_SHOP } from '../../../data/common/Shop/ShopConfig';
import COpenResetShopPanel from '../../../data/def/shop/copenresetshoppanel';
import sendResetPanel from '../../import/shop/sopenresetshoppanel';

export default function (socket: any, rawData: Buffer) {
    if (rawData.length === 4 && COpenResetShopPanel.Unmarshal(rawData).shopType === FRIEND_SHOP) sendResetPanel(socket);
}
