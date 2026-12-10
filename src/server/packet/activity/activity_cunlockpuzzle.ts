import CUnlockPuzzle from '../../../data/def/activity/cunlockpuzzle';

// Пазл (Memory Shards): открыть кусочек — Activity/Puzzle.ts
export default async function (socket: any, rawData: Buffer) {
    const { activityId, puzzleId } = CUnlockPuzzle.Unmarshal(rawData);
    await require('../../../data/common/Activity/Puzzle').Unlock(socket, Number(activityId), Number(puzzleId));
}
