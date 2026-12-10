import P from '../../../data/def/activity/creceivespringbossreward';
// Budding Fortune: награда за поверженную часть босса — Activity/SpringFestival.ts
export default async function (socket: any, rawData: Buffer) {
    const { bossId } = P.Unmarshal(rawData);
    await require('../../../data/common/Activity/SpringFestival').ReceiveBossReward(socket, Number(bossId));
}
