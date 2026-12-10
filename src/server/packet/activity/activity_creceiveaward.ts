import CReceiveAward from '../../../data/def/activity/creceiveaward';

// Подарок за вход (окно «Gift») — data/common/Activity/SignIn.ts
export default async function (socket: any, rawData: Buffer) {
    const { actId } = CReceiveAward.Unmarshal(rawData);
    await require('../../../data/common/Activity/SignIn').Receive(socket, actId);
}
