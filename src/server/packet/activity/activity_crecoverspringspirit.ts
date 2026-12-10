import P from '../../../data/def/activity/crecoverspringspirit';
// Budding Fortune: съесть пельмень — +3 «Fortune» — Activity/SpringFestival.ts
export default async function (socket: any, rawData: Buffer) {
    const { itemId } = P.Unmarshal(rawData);
    await require('../../../data/common/Activity/SpringFestival').Recover(socket, Number(itemId));
}
