// Path Not Taken: забрать награду за счёт (rewardId 0 — все доступные) — data/common/Activity/UndecidedRoad.ts
import CReceiveReward from '../../../data/def/activity/creceivereward';

export default async function (socket: any, rawData: Buffer) {
    const { rewardId } = CReceiveReward.Unmarshal(rawData);
    await require('../../../data/common/Activity/UndecidedRoad').TakeReward(socket, Number(rewardId) || 0);
}
