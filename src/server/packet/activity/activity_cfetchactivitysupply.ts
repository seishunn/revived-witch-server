import CFetchActivitySupply from '../../../data/def/activity/cfetchactivitysupply';

// Взять ежедневные припасы события (Phantom Mirror of Stars, повтор: Activity/StarMirage.ts)
export default async function (socket: any, rawData: Buffer) {
    const { activityId, supply } = CFetchActivitySupply.Unmarshal(rawData);
    await require('../../../data/common/Activity/StarMirage').FetchSupply(socket, Number(activityId), Number(supply));
}
