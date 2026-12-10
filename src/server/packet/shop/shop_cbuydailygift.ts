import CBuyDailyGift from '../../../data/def/shop/cbuydailygift';
import { BuyDaily } from '../../../data/common/Shop/HotDeals';

// «Hot Deals»: купить Daily Pack (раз в день)
export default async function(socket: any, rawData: Buffer) {
    const { giftID } = CBuyDailyGift.Unmarshal(rawData);
    await BuyDaily(socket, giftID);
};
