import CActivityDailySupply from '../../../data/def/activity/cactivitydailysupply';

// Ежедневные припасы события: клиент просит заново, когда подходит время следующих (Activity/StarMirage.ts)
export default async function (socket: any, rawData: Buffer) {
    const { activityId } = CActivityDailySupply.Unmarshal(rawData);
    const SM = require('../../../data/common/Activity/StarMirage');
    const v = SM.VariantOf(activityId);
    if (v) SM.SendSupply(socket, v);
    else console.log(`[События] припасы события ${activityId} — событие не поддерживается`);
}
