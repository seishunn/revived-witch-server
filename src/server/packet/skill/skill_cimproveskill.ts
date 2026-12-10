// Разблокировка узла в дереве навыков героя (окно «Skills», кнопка «Разблокировать»).
// Узел — строка cskillmap: что даёт (skillID + skillLevel), что стоит (money — мана 35002, itemID/itemNum — предметы),
// какой узел должен быть открыт раньше (frontNode).
//   skillID — предмет-навык из cskillitem (активный навык): узел открывает или повышает его уровень → contractSkill
//   иначе — пассивный навык или прибавка к характеристике (например «Magic DEF +36») → passiveskill
// Раньше сервер отвечал «разблокировано», но ничего не списывал, а на узлах-характеристиках падал (искал их
// в cskillitem) и разблокировку не сохранял.
import { CmdID } from '../../../data/CmdID';
import CImproveSkill from '../../../data/def/skill/cimproveskill';
import SImproveSkill from '../../../data/def/skill/simproveskill';
import SRoleList from '../../../server/import/login/srolelist';
import CSkillItem from '../../../data/excel/item/cskillitem.json';
import CSkillMap from '../../../data/excel/skill/cskillmap.json';
import UseItem from '../../../data/common/Item/UseItem';
import { GetItemCount } from '../../../data/common/Shop/ShopConfig';

const MANA = 35002;
const rows = (t: any): any[] => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data));
const nodes = new Map<number, any>(rows(CSkillMap).map(n => [Number(n.id), n]));
const skillItems = new Map<number, any>(rows(CSkillItem).map(s => [Number(s.id), s]));

export default async function (socket: any, rawData: Buffer) {
    const { roleId, unlockNode } = CImproveSkill.Unmarshal(rawData);
    const user = socket.userData;
    const role = user.PlayerInfo.Roles.find((r: any) => r.id === roleId);
    const node = nodes.get(Number(unlockNode));
    const fail = async (why: string) => {
        console.log(`[Навыки] герой ${roleId}, узел ${unlockNode}: отказ — ${why}`);
        await SRoleList(socket); // игра покажет настоящее состояние
    };
    if (!role) return fail('нет героя');
    if (!node || Number(node.roleID) !== Number(roleId)) return fail('узел не этого героя');
    if (!Array.isArray(role.unlockedNode)) role.unlockedNode = [];
    role.unlockedNode = [...new Set(role.unlockedNode.map(Number))]; // убрать повторы, оставшиеся от старого кода
    if (Array.isArray(role.contractSkill)) {
        const seen = new Set<string>();
        role.contractSkill = role.contractSkill.filter((c: any) => { const k = `${c.skillItemId}:${c.skillLevel}`; if (seen.has(k)) return false; seen.add(k); return true; });
    }
    if (role.unlockedNode.includes(Number(unlockNode))) return fail('уже разблокирован');
    const front = String(node.frontNode ?? '-1').split(/[;,]/).map(Number).filter(n => n > 0);
    if (front.some(f => !role.unlockedNode.includes(f))) return fail(`сначала нужен узел ${front.join(', ')}`);

    // стоимость
    const cost: [number, number][] = (node.itemID || []).map((id: number, i: number) => [Number(id), Number(node.itemNum?.[i]) || 0]);
    if (Number(node.money) > 0) cost.push([MANA, Number(node.money)]);
    for (const [id, n] of cost) {
        if (id && n > 0 && GetItemCount(user, id) < n) return fail(`не хватает ${id}: нужно ${n}, есть ${GetItemCount(user, id)}`);
    }
    for (const [id, n] of cost) if (id && n > 0) await UseItem(socket, id, n);

    role.unlockedNode.push(Number(unlockNode));
    const skillId = Number(node.skillID), level = Math.max(1, Number(node.skillLevel) || 1);
    const item = skillItems.get(skillId);
    if (item) {
        // активный навык: в contractSkill skillItemId — первый уровень навыка, skillLevel — id навыка нужного уровня
        const ids: number[] = (item.skillID || []).map(Number);
        const levelSkill = ids[Math.min(level, ids.length) - 1] || ids[0];
        if (!Array.isArray(role.contractSkill)) role.contractSkill = [];
        const family = new Set([...ids, ...(item.assistskillID || []).map(Number)]);
        const own = role.contractSkill.filter((c: any) => family.has(Number(c.skillItemId)) || family.has(Number(c.skillLevel)));
        if (own.length) {
            own[0].skillLevel = Math.max(Number(own[0].skillLevel) || 0, levelSkill);
            // повторы того же навыка от старого кода
            role.contractSkill = role.contractSkill.filter((c: any) => c === own[0] || !own.includes(c));
        } else {
            role.contractSkill.push({ skillItemId: Number(item.assistskillID?.[0]) || ids[0], skillLevel: levelSkill, selected: role.contractSkill.filter((c: any) => c.selected).length < 2 ? 1 : 0, power: 0 });
        }
    } else {
        if (!Array.isArray(role.passiveskill)) role.passiveskill = [];
        if (!role.passiveskill.some((p: any) => Number(p.id) === skillId)) role.passiveskill.push({ id: skillId, lock: 0 });
    }
    require('../../../data/common/Activity/SummerBreeze').On(socket, 11); // Summer Breeze: усилить куклу
    console.log(`[Навыки] герой ${roleId}: узел ${unlockNode} разблокирован (${item ? 'навык' : 'пассивный'} ${skillId}, ур. ${level}), потрачено ${JSON.stringify(cost)}`);

    await SRoleList(socket); // сначала новые данные героя — окно перечитывает их по simproveskill
    socket.send(CmdID.skill.simproveskill, SImproveSkill.Marshal({ roleId, unlockNode }));
}
