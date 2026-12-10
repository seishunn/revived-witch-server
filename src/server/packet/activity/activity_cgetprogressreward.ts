import CGetProgressReward from '../../../data/def/activity/cgetprogressreward';

// Пазл (Memory Shards): награда за число открытых кусочков — Activity/Puzzle.ts
export default async function (socket: any, rawData: Buffer) {
    const { activityId, boxId } = CGetProgressReward.Unmarshal(rawData);
    await require('../../../data/common/Activity/Puzzle').GetReward(socket, Number(activityId), Number(boxId));
}
