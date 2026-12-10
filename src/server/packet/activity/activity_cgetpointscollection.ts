import CGetPointsCollection from '../../../data/def/activity/cgetpointscollection';

// Накопительные награды события (Phantom Mirror of Stars: Activity/StarMirage.ts)
export default async function (socket: any, rawData: Buffer) {
    const { activityID } = CGetPointsCollection.Unmarshal(rawData);
    const SM = require('../../../data/common/Activity/StarMirage');
    const v = SM.VariantOf(activityID);
    if (v) SM.SendPoints(socket, v);
    else console.log(`[События] накопительные награды события ${activityID} — событие не поддерживается`);
}
