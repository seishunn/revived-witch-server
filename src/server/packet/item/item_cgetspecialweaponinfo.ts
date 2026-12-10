import { CmdID } from '../../../data/CmdID';
import CGetSpecialWeaponInfo from '../../../data/def/item/cgetspecialweaponinfo';
import SGetSpecialWeaponInfo from '../../../data/def/item/sgetspecialweaponinfo';
import { WeaponInfo } from '../../../data/common/Equip/SpecialWeapon';

// Характеристики уникального оружия персонажа
export default async function(socket: any, rawData: Buffer) {
    const { roleId } = CGetSpecialWeaponInfo.Unmarshal(rawData);
    const role = socket.userData.PlayerInfo.Roles.find((r: any) => r.id === roleId);
    if (!role) return;
    socket.send(CmdID.item.sgetspecialweaponinfo, SGetSpecialWeaponInfo.Marshal({ ...WeaponInfo(role), skillOpen: 0 }));
}
