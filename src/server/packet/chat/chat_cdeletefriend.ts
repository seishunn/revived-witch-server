import CDeleteFriend from '../../../data/def/chat/cdeletefriend';

// Друзья — data/common/Friends/Friends.ts
export default async function (socket: any, rawData: Buffer) {
    const m = CDeleteFriend.Unmarshal(rawData);
    require('../../../data/common/Friends/Friends').DeleteFriend(socket, m.userId);
}
