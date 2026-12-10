import { CmdID } from '../../../data/CmdID';
import SSendRecommendedFriends from '../../../data/def/chat/ssendrecommendedfriends';

// Рекомендации: другие игроки этого сервера (cfriendconfig.FriendRecommendation штук) — data/common/Friends/Friends.ts
export default async function(socket:any, rawData:Buffer) {
    socket.send(CmdID.chat.ssendrecommendedfriends,
        SSendRecommendedFriends.Marshal({ users: require('../../../data/common/Friends/Friends').Recommended(socket.userData) })
    );
};
