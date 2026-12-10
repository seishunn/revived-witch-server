import CAddBlackList from '../../../data/def/chat/caddblacklist';

// Друзья — data/common/Friends/Friends.ts
export default async function (socket: any, rawData: Buffer) {
    const m = CAddBlackList.Unmarshal(rawData);
    require('../../../data/common/Friends/Friends').AddBlackList(socket, m.userId);
}
