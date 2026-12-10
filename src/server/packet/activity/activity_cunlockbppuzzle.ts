import C from '../../../data/def/activity/cunlockbppuzzle';
import { UnlockPuzzle } from '../../../data/common/Activity/ChronoGifts';

// Chrono Puzzle: открыть кусочек за Witch Stamp
export default async function(socket: any, rawData: Buffer) {
    const { puzzleId } = C.Unmarshal(rawData);
    await UnlockPuzzle(socket, Number(puzzleId));
};
