import CAddFriend from '../../../data/def/chat/caddfriend';

// Друзья — data/common/Friends/Friends.ts
export default async function (socket: any, rawData: Buffer) {
    const m = CAddFriend.Unmarshal(rawData);
    require('../../../data/common/Friends/Friends').AddFriend(socket, m.userId);
}
