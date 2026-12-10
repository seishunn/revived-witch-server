import { CmdID } from '../../../data/CmdID';
import CChangeEquipment from '../../../data/def/item/cchangeequipment';
import SChangeEquipment from '../../../data/def/item/schangeequipment';
import SRoleUpdateProperties from '../../../data/def/login/sroleupdateproperties';
import RoleConfig from '../../../data/excel/role/roleconfig.json';
import BuildProperties from '../../../data/common/Role/BuildProperties';
import { EquipBag, CanWear, RoleBonus, WithBonus } from '../../../data/common/Equip/Equip';

const roleCfg = new Map<number, any>(Object.values((RoleConfig as any).Data).map((r: any) => [r.id, r]));

// Надеть / снять снаряжение. equipToRole: key снаряжения -> id персонажа (0 — снять)
export default async function(socket: any, rawData: Buffer) {
    const { equipToRole } = CChangeEquipment.Unmarshal(rawData);
    const user = socket.userData;
    const roles: any[] = user.PlayerInfo.Roles;
    const bag = EquipBag(user);
    const touched = new Set<number>();
    // клиент понимает только одного персонажа на пакет, поэтому шлём по пакету на каждое изменение
    const packets: { equips: [number, number][], roles: [number, number][], equipType: [number, number][] }[] = [];

    const slotOf = (role: any, type: number) => (role.equips || []).find(([t]: any) => t === type);
    const setSlot = (role: any, type: number, key: number) => {
        role.equips = (role.equips || []).filter(([t]: any) => t !== type);
        role.equips.push([type, key]); // пустой слот остаётся с 0 — клиенту нужны все слоты
    };

    for (const [key, roleId] of equipToRole) {
        const eq = bag.items.find((i: any) => i.key === key);
        if (!eq) { console.log(`[Equip] нет снаряжения ${key}`); continue; }
        const type = eq.extra.equipType;
        const oldRoleId = Number(eq.extra.roleId) || 0;

        if (roleId) {
            const role = roles.find(r => r.id === roleId);
            if (!role || !CanWear(roleId, eq.id)) { console.log(`[Equip] ${roleId} не может носить ${eq.id}`); continue; }
            // снять с прошлого владельца
            if (oldRoleId && oldRoleId !== roleId) {
                const old = roles.find(r => r.id === oldRoleId);
                if (old) { setSlot(old, type, 0); touched.add(oldRoleId); packets.push({ equips: [], roles: [[oldRoleId, 0]], equipType: [[0, type]] }); }
            }
            // то, что было в этом слоте у персонажа, — в сумку
            const prev = slotOf(role, type);
            if (prev && prev[1] && prev[1] !== key) {
                const prevEq = bag.items.find((i: any) => i.key === prev[1]);
                if (prevEq) { prevEq.extra.roleId = 0; packets.push({ equips: [[prevEq.key, 0]], roles: [], equipType: [[prevEq.key, type]] }); }
            }
            setSlot(role, type, key);
            eq.extra.roleId = roleId;
            touched.add(roleId);
            packets.push({ equips: [[key, roleId]], roles: [[roleId, key]], equipType: [[key, type]] });
        } else if (oldRoleId) {
            const role = roles.find(r => r.id === oldRoleId);
            if (role) { setSlot(role, type, 0); touched.add(oldRoleId); }
            eq.extra.roleId = 0;
            packets.push({ equips: [[key, 0]], roles: [[oldRoleId, 0]], equipType: [[key, type], [0, type]] });
        }
    }

    for (const p of packets) socket.send(CmdID.item.schangeequipment, SChangeEquipment.Marshal(p));

    for (const roleId of touched) {
        const role = roles.find(r => r.id === roleId);
        const cfg = roleCfg.get(roleId);
        if (!role || !cfg) continue;
        const { nowProperties } = BuildProperties(cfg, role);
        role.properties = WithBonus(nowProperties, RoleBonus(user, role));
        socket.send(CmdID.login.sroleupdateproperties, SRoleUpdateProperties.Marshal({ roleId, properties: require('../../../data/common/Battle/DungeonHp').Props(user, roleId, role.properties) }));
    }
    console.log(`[Equip] изменения: ${JSON.stringify(equipToRole)}`);
}
