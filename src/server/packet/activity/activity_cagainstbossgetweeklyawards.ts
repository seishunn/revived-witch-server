import C from '../../../data/def/activity/cagainstbossgetweeklyawards';
import { GetWeeklyAwards } from '../../../data/common/Activity/ChronoGifts';

// Chrono Crusade: награда за число побед (−1 — все доступные)
export default async function(socket: any, rawData: Buffer) {
    const { weeklyAwardId } = C.Unmarshal(rawData);
    await GetWeeklyAwards(socket, Number(weeklyAwardId));
};
