import CReceiveAllPointsAward from '../../../data/def/activity/creceiveallpointsaward';

// Забрать все доступные накопительные награды (Phantom Mirror of Stars: Activity/StarMirage.ts)
export default async function (socket: any, rawData: Buffer) {
    const { activityID } = CReceiveAllPointsAward.Unmarshal(rawData);
    await require('../../../data/common/Activity/StarMirage').ReceivePoints(socket, Number(activityID), null);
}
