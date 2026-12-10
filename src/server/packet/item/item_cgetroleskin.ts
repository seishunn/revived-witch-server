import { CmdID } from '../../../data/CmdID';
import CGetRoleskin from '../../../data/def/item/cgetroleskin';
import SGetRoleskin from '../../../data/def/item/sgetroleskin';
import { RoleSkinList } from '../../../data/common/Role/Skins';

// Окно нарядов куклы: какие получены (Role/Skins.ts)
export default async function(socket:any, rawData:Buffer) {
    const { roleId } = CGetRoleskin.Unmarshal(rawData);
    socket.send(CmdID.item.sgetroleskin, SGetRoleskin.Marshal({ roleId, skins: RoleSkinList(socket.userData, roleId) }));
};
