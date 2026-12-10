import CRecoverBlackList from '../../../data/def/chat/crecoverblacklist';

// Друзья — data/common/Friends/Friends.ts
export default async function (socket: any, rawData: Buffer) {
    const m = CRecoverBlackList.Unmarshal(rawData);
    require('../../../data/common/Friends/Friends').RecoverBlackList(socket, m.userId);
}
