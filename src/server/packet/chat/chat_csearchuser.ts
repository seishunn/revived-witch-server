import { CmdID } from '../../../data/CmdID';
import CSearchUser from '../../../data/def/chat/csearchuser';
import SSearchUser from '../../../data/def/chat/ssearchuser';
import SSendMsgNotify from '../../../data/def/notify/ssendmsgnotify';

// Поиск игрока по ID (или имени) — data/common/Friends/Friends.ts
export default async function(socket:any, rawData:Buffer) {
    const client_message = CSearchUser.Unmarshal(rawData);
    const F = require('../../../data/common/Friends/Friends');
    const key = String(client_message.Keyword || '').trim();
    let found = /^\d+$/.test(key) ? F.FindUser(key) : undefined;
    if (!found && key) {
        const pool = Object.values(require('../../../index').default.AccountData) as any[];
        const byName = pool.find(u => String(u?.PlayerInfo?.UserInfo?.username || '') === key);
        if (byName) found = F.FindUser(byName.PlayerInfo.UserInfo.userid);
    }
    if (!found) {
        socket.send(CmdID.notify.ssendmsgnotify, SSendMsgNotify.Marshal({ msgId: 100191, parameters: [] }));
        return;
    }
    socket.send(CmdID.chat.ssearchuser, SSearchUser.Marshal({ users: F.SearchInfo(socket.userData, found) }));
};
