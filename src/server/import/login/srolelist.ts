import { CmdID } from '../../../data/CmdID';
import SRoleList from '../../../data/def/login/srolelist';
import {UserData} from '../../../db/UserData';
import RoleConfig from '../../../data/excel/role/roleconfig.json';
import BuildProperties from '../../../data/common/Role/BuildProperties';
import { RoleBonus, WithBonus, NormalizeSlots } from '../../../data/common/Equip/Equip';

export default async function(socket:any) {
    const User = new UserData(socket.userData);
    const roles = User.PlayerInfo.Roles;
    try { require("../../../data/common/Yard/Energy").Settle(socket.userData); } catch (e) { console.error(e); } // энергия кукол (двор)

    // Пересчитываем характеристики: у старых аккаунтов могут быть null или
    // отсутствовать поля, и тогда клиент не может разобрать пакет (unmarshal error 1011)
    for (const role of roles) {
        const cfg = Object.values(RoleConfig.Data).find((d: any) => d.id === role.id);
        if (!cfg) continue;
        role.evolution = role.evolution || 0;
        const { nowProperties, nextLvProperties, nextEvolutionProperties } = BuildProperties(cfg, role);
        // итоговые характеристики = базовые + надетое снаряжение + уникальное оружие
        role.properties = WithBonus(nowProperties, RoleBonus(User, role));
        role.curLvBasePro = nowProperties;
        role.nextLvBasePro = nextLvProperties;
        role.nextEvolutionLvBasePro = nextEvolutionProperties;
        role.breakLvRange = role.breakLvRange || [];
        NormalizeSlots(role);
    }
    const excludedIds = new Set([31, 40, 50, 46, 58, 62]); // 使用Set存储排除的ID
    const batchSize = 30; // 每批发送的角色数量

    for (let i = 0; i < roles.length; i++) {
        const data = roles[i];
        // 检查ID是否在排除列表中
        if (!excludedIds.has(data.id)) {
            const newRoles = []; // 批次角色列表
            newRoles.push(data);
            // 检查是否达到批次大小
            while (newRoles.length < batchSize && i < roles.length - 1) {
                i++;
                if (!excludedIds.has(roles[i].id)) {
                    newRoles.push(roles[i]);
                }
            }
            // 发送当前批次的角色数据
            try {
                socket.send(CmdID.login.srolelist,
                    SRoleList.Marshal({
                        // здоровье на вылазке (DungeonHp.ts) — копии, сами свойства не меняются
                        roles: newRoles.map((r: any) => ({ ...r, properties: require('../../../data/common/Battle/DungeonHp').Props(socket.userData, r.id, r.properties) })),
                        capacity: newRoles.length
                    })
                );
            } catch (error) {
                console.error(error);
            }
        }
    }
}