// Замок на кукле (значок замка в списке кукол / окне куклы). Клиент: character/basecharacterlistallcell.lua,
// assistbattle/changesupportrolecell.lua. Повторное нажатие снимает замок. Ответ srolelock → DM_AllRoles:OnSRoleLock.
import { CmdID } from '../../../data/CmdID';
import CRoleLock from '../../../data/def/login/crolelock';
import SRoleLock from '../../../data/def/login/srolelock';

export default async function (socket: any, rawData: Buffer) {
    const { roleId } = CRoleLock.Unmarshal(rawData);
    const role = socket.userData.PlayerInfo.Roles.find((r: any) => r.id === roleId);
    if (!role) return console.log(`[Замок куклы] нет куклы ${roleId}`);
    role.lock = Number(role.lock) ? 0 : 1;
    socket.send(CmdID.login.srolelock, SRoleLock.Marshal({ roleId, lock: role.lock }));
}
