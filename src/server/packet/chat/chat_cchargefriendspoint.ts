import { CollectFriendPoints } from '../../../data/common/Friends/Friends';

export default async function (socket: any, rawData: Buffer) {
    if (rawData.length === 0) await CollectFriendPoints(socket);
}
