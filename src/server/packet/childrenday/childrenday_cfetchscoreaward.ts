import CFetchScoreAward from '../../../data/def/activity/childrenday/cfetchscoreaward';

// Summer Breeze: награда за потраченные Cicada Slough (Activity/SummerBreeze.ts)
export default async function (socket: any, rawData: Buffer) {
    const { node } = CFetchScoreAward.Unmarshal(rawData);
    await require('../../../data/common/Activity/SummerBreeze').FetchAward(socket, Number(node));
}
