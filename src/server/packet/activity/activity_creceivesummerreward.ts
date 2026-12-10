import CReceiveSummerReward from '../../../data/def/activity/creceivesummerreward';
import { ReceiveReward } from '../../../data/common/Activity/SummerEcho';

// Summer Echo: забрать награду за общий счёт (rewardId; -1 — все)
export default async function(socket: any, rawData: Buffer) {
    const { rewardId } = CReceiveSummerReward.Unmarshal(rawData);
    await ReceiveReward(socket, Number(rewardId));
};
