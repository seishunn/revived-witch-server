import { CmdID } from '../../../data/CmdID';
import SRefreshFriendInfos from '../../../data/def/chat/srefreshfriendinfos';

// Друзья, заявки ко мне и чёрный список — data/common/Friends/Friends.ts
export default async function(socket:any) {
    const F = require('../../../data/common/Friends/Friends');
    socket.send(CmdID.chat.srefreshfriendinfos, SRefreshFriendInfos.Marshal({
        user : F.FriendInfos(socket.userData),
    }))
    F.MessagesDelivered(socket); // сообщения, пришедшие без игрока, игра забрала — больше не слать
    F.NotifyFriendPoints(socket);
}
