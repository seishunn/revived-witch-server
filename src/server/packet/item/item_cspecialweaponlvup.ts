import { CmdID } from '../../../data/CmdID';
import CSpecialWeaponlvUp from '../../../data/def/item/cspecialweaponlvup';
import SSpecialWeaponlvUp from '../../../data/def/item/sspecialweaponlvup';
import UseItem from '../../../data/common/Item/UseItem';
import { GetItemCount } from '../../../data/common/Shop/ShopConfig';
import { UniqueEquipOfRole, UniqueLevelCfg, UniqueMaxLevel } from '../../../data/common/Equip/Equip';
import { WeaponInfo, RefreshRoleProperties } from '../../../data/common/Equip/SpecialWeapon';

const MANA = 35002;

// Прокачка уникального оружия на 1 уровень (стоимость — в строке текущего уровня cuniqueequipcfg)
export default async function(socket: any, rawData: Buffer) {
    const { roleId } = CSpecialWeaponlvUp.Unmarshal(rawData);
    const user = socket.userData;
    const role = user.PlayerInfo.Roles.find((r: any) => r.id === roleId);
    const uid = role ? UniqueEquipOfRole(roleId) : 0;
    const level = Number(role?.specialWeaponLevel) || 0;
    const cfg = uid ? UniqueLevelCfg(uid, level) : null;
    const fail = (why: string) => {
        console.log(`[SpecialWeapon] ${roleId}: отказ — ${why}`);
        socket.send(CmdID.item.sspecialweaponlvup, SSpecialWeaponlvUp.Marshal({ result: 0, ...(role ? WeaponInfo(role) : { roleId, specialWeaponLevel: 0, specialWeaponProperties: [], specialWeaponPropertiesForNextLevel: [] }) }));
    };
    if (!role || !uid) return fail('нет персонажа или уникального оружия');
    if (level < 1) return fail('оружие не пробуждено');
    if (level >= UniqueMaxLevel(uid) || !cfg) return fail('максимальный уровень');

    const cost: [number, number][] = (cfg.itemId || []).map((id: number, i: number) => [id, Number(cfg.itemNum?.[i]) || 0]);
    if (cfg.mana) cost.push([MANA, Number(cfg.mana)]);
    for (const [id, n] of cost) {
        if (id && n && GetItemCount(user, id) < n) return fail(`не хватает ${id} x${n}`);
    }
    for (const [id, n] of cost) if (id && n) await UseItem(socket, id, n);

    role.specialWeaponLevel = level + 1;
    socket.send(CmdID.item.sspecialweaponlvup, SSpecialWeaponlvUp.Marshal({ result: 1, ...WeaponInfo(role) }));
    RefreshRoleProperties(socket, role);
    console.log(`[SpecialWeapon] ${roleId}: уровень ${role.specialWeaponLevel}`);
}
