import CReceiveShopPointReward from '../../../data/def/good/creceiveshoppointreward';
import { Claim } from '../../../data/common/Shop/ShopPoints';

export default async function (socket: any, rawData: Buffer) {
    if (rawData.length !== 4) return;
    await Claim(socket, CReceiveShopPointReward.Unmarshal(rawData).id);
}
