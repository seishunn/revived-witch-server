import { CmdID } from '../../../data/CmdID';
import {UserData} from '../../../db/UserData';

import RoleConfig from '../../../data/excel/role/roleconfig.json'
import CRoleBreakCfg from '../../../data/excel/role/crolebreakcfg.json'
import CRoleLevelCfg from '../../../data/excel/role/crolelevelcfg.json'

import BuildProperties from '../../../data/common/Role/BuildProperties';
import { RoleBonus, WithBonus } from '../Equip/Equip';

import SRoleUpdateLv from '../../../data/def/login/sroleupdatelv';
import SRoleUpdateProperties from '../../../data/def/login/sroleupdateproperties';
import SRoleBaseProperties from '../../../data/def/login/srolebaseproperties';


// Возвращает, сколько опыта герой получил на самом деле (на пределе уровня лишнее пропадает)
export default async function(socket:any, roleid:number,exp: any): Promise<bigint> { 
    const User = new UserData(socket.userData);

    const upRoleIndex=User.PlayerInfo.Roles.findIndex(role => role.id === roleid);
    const upRole=User.PlayerInfo.Roles[upRoleIndex];
    
    const roleData=Object.values(RoleConfig.Data).find(data=>data.id===roleid);
    
    const BreakData = Object.values(CRoleBreakCfg.Data).find(data =>
        data.breaklv === upRole.breakLv &&
        data.breakType === roleData.breakType
    );

    const oldexp=BigInt(upRole.exp);
    let newexp=oldexp+BigInt(exp);
    let spent=0n; // опыт, ушедший на новые уровни
    // предел уровня: прорыв героя и уровень игрока (cplayerlevel.roleMaxLv — как в игре)
    const levelCap = Math.min(BreakLevelMax(BreakData, upRole), require('../Battle/Rewards').RoleMaxLv(User));

    function UpRoleLevel() {
        while (newexp > 0 && levelCap > upRole.lv) {
            const LevelData=CRoleLevelCfg.Data.find(data=>data.id===upRole.lv)
            const levelUpConditions = {
                5: LevelData.EXexp,
                4: LevelData.URexp,
                3: LevelData.SSRexp,
                2: LevelData.SRexp,
                1: LevelData.Rexp
            };
            const requiredExp = levelUpConditions[roleData.rarity];

            if (levelCap <= upRole.lv) {
                break;
            }else{
                if (newexp >= requiredExp) {
                    upRole.lv += 1;
                    newexp -= BigInt(requiredExp);
                    spent += BigInt(requiredExp);
                } else {
                    break;
                }
            }
        }

        // на пределе опыт не копится сверх одного уровня
        if (upRole.lv >= levelCap) {
            const LevelData=CRoleLevelCfg.Data.find(data=>data.id===upRole.lv);
            const need = LevelData ? BigInt(({5: LevelData.EXexp, 4: LevelData.URexp, 3: LevelData.SSRexp, 2: LevelData.SRexp, 1: LevelData.Rexp} as any)[roleData.rarity] || 0) : 0n;
            if (need > 0n && newexp >= need) newexp = need - 1n;
        }

        const {nowProperties, nextLvProperties} = BuildProperties(roleData,upRole);

        upRole.exp=newexp;
        upRole.properties=WithBonus(nowProperties, RoleBonus(User, upRole));
        upRole.curLvBasePro=nowProperties;
        upRole.nextLvBasePro=nextLvProperties;

        //console.log("角色:",roleid,"经验增加成功,当前经验:",upRole.exp,"当前等级:",upRole.lv,"当前属性:",upRole.curLvBasePro,"下一等级属性:",upRole.nextLvBasePro);
    }
    UpRoleLevel();

    socket.send(CmdID.login.sroleupdatelv,
        SRoleUpdateLv.Marshal({
            roleId:roleid,
            level:upRole.lv,
            exp:upRole.exp,
        })
    );

    socket.send(CmdID.login.srolebaseproperties,
        SRoleBaseProperties.Marshal({
            roleId:roleid,
            curLvBasePro : upRole.curLvBasePro, // базовые, как и nextLvBasePro (без снаряжения и симпатии), иначе «текущее» больше «следующего»
            nextLvBasePro :upRole.nextLvBasePro,
            breakLvRange : [],//突破等级范围
            addPercent : [],//加成百分比
        })
    );

    socket.send(CmdID.login.sroleupdateproperties,
        SRoleUpdateProperties.Marshal({
            roleId:roleid,
            properties:require('../Battle/DungeonHp').Props(socket.userData, roleid, upRole.properties), // здоровье на вылазке
        })
    );

    socket.userData=User;
    require('../Progress/Tasks').OnChange(socket); // задание «Первый рост» (кукла 10 ур.) — Tasks.ts
    const gained = spent + newexp - oldexp;
    require('../Activity/DreamSpiral').Sync(socket); // поручения Dream Maelstrom «поднять куклу на 5 уровней»
    return gained > 0n ? gained : 0n;
}

// Герой на пределе уровня (Role:GetMaxLevel в игре: вознесение и уровень игрока)
export function AtLevelCap(user: any, role: any): boolean {
    const cfg: any = Object.values(RoleConfig.Data).find(data => data.id === Number(role?.id));
    const rec = Object.values(CRoleBreakCfg.Data).find(data => data.breaklv === role?.breakLv && data.breakType === cfg?.breakType);
    return !!rec && Number(role.lv) >= Math.min(BreakLevelMax(rec, role), require('../Battle/Rewards').RoleMaxLv(user));
}

// Предел уровня в текущем вознесении — как Role:GetMaxLevelIgnorePlayerLv в игре:
// если уникальное оружие куклы пробуждено (specialWeaponLevel > 0) — unlocklevelmax (например, 100 вместо 90), иначе levelmax
export function BreakLevelMax(breakRec: any, role: any): number {
    const unlocked = (Number(role?.specialWeaponLevel) || 0) > 0 && !!require('../Equip/Equip').UniqueEquipOfRole(role.id);
    return Number(unlocked ? breakRec?.unlocklevelmax : breakRec?.levelmax) || Number(breakRec?.levelmax) || 0;
}
