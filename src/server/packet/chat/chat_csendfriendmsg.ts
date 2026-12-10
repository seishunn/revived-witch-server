import CSendFriendMsg from '../../../data/def/chat/csendfriendmsg';

// Сообщение другу — data/common/Friends/Friends.ts (SendFriendMsg)
export default async function (socket: any, rawData: Buffer) {
    const m = CSendFriendMsg.Unmarshal(rawData);
    require('../../../data/common/Friends/Friends').SendFriendMsg(socket, m.userId, m.msg, m.hyperlinks || []);
}
