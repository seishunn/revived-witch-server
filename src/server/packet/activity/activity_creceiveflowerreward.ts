import CReceiveFlowerReward from '../../../data/def/activity/creceiveflowerreward';
import { ReceiveFlowerReward } from '../../../data/common/Activity/Lunia';

// «Popularity Contest»: забрать награду за общий счёт букетов
export default async function(socket: any, rawData: Buffer) {
    const { rewardType, id } = CReceiveFlowerReward.Unmarshal(rawData);
    const err = await ReceiveFlowerReward(socket, Number(rewardType), Number(id));
    if (err) console.log(`[Луния] ${err}`);
};
