// Уникальное оружие персонажа: пробуждение, характеристики, прокачка
import { CmdID } from '../../CmdID';
import SSpecialWeaponlvUp from '../../def/item/sspecialweaponlvup';
import SRoleUpdateProperties from '../../def/login/sroleupdateproperties';
import RoleConfig from '../../excel/role/roleconfig.json';
import BuildProperties from '../Role/BuildProperties';
import { UniqueEquipOfRole, UniqueAttrs, UniqueMaxLevel, RoleBonus, WithBonus } from './Equip';

const roleCfg = new Map<number, any>(Object.values((RoleConfig as any).Data).map((r: any) => [r.id, r]));

export function WeaponInfo(role: any) {
    const uid = UniqueEquipOfRole(role.id);
    const level = Math.max(0, Number(role.specialWeaponLevel) || 0);
    return {
        roleId: role.id,
        specialWeaponLevel: level,
        specialWeaponProperties: uid ? UniqueAttrs(uid, level) : [],
        specialWeaponPropertiesForNextLevel: uid && level < UniqueMaxLevel(uid) ? UniqueAttrs(uid, level + 1) : [],
    };
}

export function RefreshRoleProperties(socket: any, role: any) {
    const cfg = roleCfg.get(role.id);
    if (!cfg) return;
    const { nowProperties } = BuildProperties(cfg, role);
    role.properties = WithBonus(nowProperties, RoleBonus(socket.userData, role));
    socket.send(CmdID.login.sroleupdateproperties, SRoleUpdateProperties.Marshal({ roleId: role.id, properties: require('../Battle/DungeonHp').Props(socket.userData, role.id, role.properties) }));
}

// Пробудить (0 -> 1). Возвращает true, если пробуждено.
export function Awaken(socket: any, role: any, notify = true): boolean {
    if (!UniqueEquipOfRole(role.id) || (Number(role.specialWeaponLevel) || 0) > 0) return false;
    role.specialWeaponLevel = 1;
    if (notify) {
        socket.send(CmdID.item.sspecialweaponlvup, SSpecialWeaponlvUp.Marshal({ result: 1, ...WeaponInfo(role) }));
        RefreshRoleProperties(socket, role);
    }
    return true;
}
