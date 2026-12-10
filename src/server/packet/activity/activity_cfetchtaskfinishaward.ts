import CFetchTaskFinishAward from '../../../data/def/activity/cfetchtaskfinishaward';

// Halloween Carnival: накопительная награда за задания дня — Activity/Halloween.ts
export default async function (socket: any, rawData: Buffer) {
    const { id } = CFetchTaskFinishAward.Unmarshal(rawData);
    await require('../../../data/common/Activity/Halloween').FetchFinishAward(socket, Number(id));
}
