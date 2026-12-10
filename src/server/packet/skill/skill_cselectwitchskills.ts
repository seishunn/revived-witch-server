// Выбор двух активных навыков ведьмы (кнопка смены навыков в окне героини, character/newcharskillchangedialog.lua).
// Клиент шлёт ровно 2 skillItemId из открытых (role.contractSkill). В бой идут отмеченные (SkillUnlock.BattleSkills).
// Ответ srefreshwitchskills {changedSkills: skillItemId -> 1/0} → Role:RefreshLeaderSkills, окно закрывается.
import { CmdID } from '../../../data/CmdID';
import CSelectWitchSkills from '../../../data/def/skill/cselectwitchskills';
import SRefreshWitchSkills from '../../../data/def/skill/srefreshwitchskills';

const NEED = 2;

export default async function (socket: any, rawData: Buffer) {
    CSelectWitchSkills.DefaultData.skillItemIds = []; // иначе список копится между пакетами
    const { skillItemIds } = CSelectWitchSkills.Unmarshal(rawData);
    const leader = socket.userData.PlayerInfo.Roles.find((r: any) => Number(r.isLeader) === 1);
    const list: any[] = Array.isArray(leader?.contractSkill) ? leader.contractSkill : [];
    const pick = [...new Set((skillItemIds || []).map(Number))];
    if (!leader || pick.length !== Math.min(NEED, list.length) || !pick.every(id => list.some(c => Number(c.skillItemId) === id)))
        return console.log(`[Навыки ведьмы] отказ: ${JSON.stringify(skillItemIds)}`);
    for (const c of list) c.selected = pick.includes(Number(c.skillItemId)) ? 1 : 0;
    socket.send(CmdID.skill.srefreshwitchskills, SRefreshWitchSkills.Marshal({ changedSkills: list.map(c => [Number(c.skillItemId), Number(c.selected)] as [number, number]) }));
    console.log(`[Навыки ведьмы] ${socket.userData.PlayerInfo.UserInfo.userid}: выбраны ${pick.join(', ')}`);
}
