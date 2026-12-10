import CReceiveTaskShop from '../../../data/def/activity/creceivetaskshop';

// Шкала наград «задания + магазин» (Autumn Harvest) — Activity/TaskShop.ts
export default async function (socket: any, rawData: Buffer) {
    const { activityId, rewardID } = CReceiveTaskShop.Unmarshal(rawData);
    await require('../../../data/common/Activity/TaskShop').ReceiveAward(socket, Number(activityId), Number(rewardID));
}
