import CFetchAnniversaryMissionAward from '../../../data/def/activity/cfetchanniversarymissionaward';

// Halloween Carnival: награда на шкале тыкв — Activity/Halloween.ts
export default async function (socket: any, rawData: Buffer) {
    const { awardId } = CFetchAnniversaryMissionAward.Unmarshal(rawData);
    await require('../../../data/common/Activity/Halloween').FetchDrawAward(socket, Number(awardId));
}
