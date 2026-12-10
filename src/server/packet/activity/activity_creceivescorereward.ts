import CReceiveScoreReward from '../../../data/def/activity/creceivescorereward';
import { ReceiveScoreReward } from '../../../data/common/Activity/Christmas';

// Награды за очки рождественского события (rewardId 0 — забрать все доступные)
export default async function(socket: any, rawData: Buffer) {
    const { scoreType, rewardId } = CReceiveScoreReward.Unmarshal(rawData);
    await ReceiveScoreReward(socket, scoreType, rewardId);
};
