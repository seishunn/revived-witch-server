import { CmdID } from '../../../data/CmdID';

import CChangDisplayRoles from '../../../data/def/chat/cchangedisplayroles';
import SChangDisplayRoles from '../../../data/def/chat/schangedisplayroles';
import { UserData } from '../../../db/UserData';
import SSendAssistRoles, { CleanDisplayRoles } from '../../../server/import/chat/ssendassistroles';

// Показываемые куклы (Witch Profile → Doll Display, до 4). Игра присылает весь новый список.
// (Раньше список в разборе пакета копился между запросами — его «отрезали» через socket.displayRole;
//  разбор исправлен, лишнее больше не нужно.)
export default async function(socket:any, rawData:Buffer) {
    const User =  new UserData(socket.userData);
    const client_message= CChangDisplayRoles.Unmarshal(rawData);

    User.PlayerInfo.AssetsRoleInfo.displayRole = [...client_message.roleIds];
    CleanDisplayRoles(User);
    const roleIds = User.PlayerInfo.AssetsRoleInfo.displayRole;

    socket.send(CmdID.chat.schangedisplayroles,
        SChangDisplayRoles.Marshal({
            roleIds : roleIds
        })
    );
    await SSendAssistRoles(socket);

    socket.userData=User;
}
