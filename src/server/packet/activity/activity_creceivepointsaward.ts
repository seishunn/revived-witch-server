import CReceivePointsAward from '../../../data/def/activity/creceivepointsaward';

// Забрать накопительную награду (Phantom Mirror of Stars: Activity/StarMirage.ts)
export default async function (socket: any, rawData: Buffer) {
    const { activityID, taskID } = CReceivePointsAward.Unmarshal(rawData);
    await require('../../../data/common/Activity/StarMirage').ReceivePoints(socket, Number(activityID), Number(taskID));
}
