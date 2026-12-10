// Просмотр куклы, которой у игрока может не быть (mainline/bossrush/checkotherroleinfodialog, тип BaseLevelInfo):
// награда в Chronospace Breach, результат призыва, витрины событий. Клиент шлёт clookcardbaseattr {roleId, cfgId}
// и ждёт slookcardbaseattr {role} (bean card/role) — куклу в том виде, что задан записью cfgId таблицы
// clookroleinfo: уровень, прорыв, эволюция, уровень активных навыков (skillLevel) и пассивного (passiveSkillLevel).
import { CmdID } from '../../../data/CmdID';
import CLookCardBaseAttr from '../../../data/def/card/clookcardbaseattr';
import SLookCardBaseAttr from '../../../data/def/card/slookcardbaseattr';
import CLookRoleInfo from '../../../data/excel/role/clookroleinfo.json';
import RoleConfig from '../../../data/excel/role/roleconfig.json';
import CSkillItem from '../../../data/excel/item/cskillitem.json';
import CRoleSkin from '../../../data/excel/role/croleskin.json';
import BuildProperties from '../../../data/common/Role/BuildProperties';

const rows = (t: any) => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data)) as any[];
const Look = new Map<number, any>(rows(CLookRoleInfo).map(r => [Number(r.id), r]));
const Roles = new Map<number, any>(rows(RoleConfig).map(r => [Number(r.id), r]));
const Skills = new Map<number, any>(rows(CSkillItem).map(r => [Number(r.id), r]));
const SkinOf = (id: number) => Number(rows(CRoleSkin).find(r => Number(r.id) === id)?.skinID?.[0]) || 0;

// Активный навык контракта на уровне lv: skillItemId — запись cskillitem, skillLevel — id навыка этого уровня
function Active(itemId: number, lv: number) {
    const ids: any[] = Skills.get(itemId)?.skillID || [];
    if (!ids.length) return null;
    const skill = Number(ids[Math.min(ids.length, Math.max(1, lv)) - 1]);
    return { skillItemId: itemId, skillLevel: skill, power: 0, selected: 1 };
}

export default async function (socket: any, rawData: Buffer) {
    const { roleId, cfgId } = CLookCardBaseAttr.Unmarshal(rawData);
    const rc = Roles.get(Number(roleId));
    const look = Look.get(Number(cfgId)) || Look.get(1);
    if (!rc || !look) { console.log(`[Просмотр куклы] нет куклы ${roleId} или записи ${cfgId}`); return; }

    const lv = Number(look.level) || 1, breakLv = Number(look.breakLevel) || 0;
    const evolution = Math.min(Number(look.evolutionLevel) || 0, Number(rc.evolutionLimit) || 0);
    const { nowProperties } = BuildProperties(rc, { lv, breakLv, evolution } as any);
    const contractSkill = [Active(Number(rc.contractskillid), look.skillLevel), Active(Number(rc.contractskillid2), look.skillLevel)].filter(Boolean);
    // пассивный навык: id уровня 1 — contractskillid3, следующие уровни идут подряд (500401, 500402)
    const passive = Number(rc.contractskillid3) ? [{ id: Number(rc.contractskillid3) + Math.max(0, (Number(look.passiveSkillLevel) || 1) - 1), lock: 0 }] : [];

    socket.send(CmdID.card.slookcardbaseattr, SLookCardBaseAttr.Marshal({
        role: {
            id: Number(roleId), breakLv, lv, properties: nowProperties,
            contractSkill, passiveskill: passive, evolution,
            skin: SkinOf(Number(roleId)), unlockedNode: [], runeLevel: 0,
        } as any,
    }));
}
