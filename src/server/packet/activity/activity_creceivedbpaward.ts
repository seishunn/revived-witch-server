import C from '../../../data/def/activity/creceivedbpaward';
import { ReceivePuzzleAward } from '../../../data/common/Activity/ChronoGifts';

// Chrono Puzzle: награда за собранный ряд / столбец / весь пазл
export default async function(socket: any, rawData: Buffer) {
    const { awardId } = C.Unmarshal(rawData);
    await ReceivePuzzleAward(socket, Number(awardId));
};
