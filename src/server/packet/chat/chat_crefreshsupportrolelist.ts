import { CmdID } from '../../../data/CmdID';

import CRefreshSupportRoleList from '../../../data/def/chat/crefreshsupportrolelist';
import SRefreshSupportRoleList from '../../../data/def/chat/srefreshsupportrolelist';

// «Select Assisting Doll» — помощники друзей и других игроков (data/common/Friends/Support.ts)
export default async function(socket:any, rawData:Buffer) {
    CRefreshSupportRoleList.Unmarshal(rawData);
    const list = require('../../../data/common/Friends/Support').SupportList(socket.userData);
    socket.send(CmdID.chat.srefreshsupportrolelist, SRefreshSupportRoleList.Marshal(list));
};
