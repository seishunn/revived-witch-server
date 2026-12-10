// Навыки, которые открывает сервер (узлы cskillmap с serverUnlock = 1), и навыки героя в бою.
//
// В бою у куклы — только открытые активные навыки (contractSkill, отмеченные selected); на месте закрытого игра
// сама рисует замок. Раньше сервер слал в бой оба навыка 1-го уровня всегда — второй навык был открыт с самого
// начала, а улучшения навыков в бою не действовали.
//
// Сервер открывает:
//   Octavia (16), узел 16002 «Mind's Eye» — сценка 100651 на 1-1, Floor 4 (сцена 10003): её таймлайн
//     (T1_Area_04_ForBuild_04) показывает «Unlocked Successfully»;
//   ведьма (1), узлы 1011 / 1015 / 1019 — победа в сюжетном бою 1189 / 1346 / 1356 (cwitchskillunlock);
//   ведьма, узел 1002 (второй навык) — в прологе (обучение в замке «получить навык» перед боем со статуей),
//     у всех с самого начала.
import SkillMapTable from '../../excel/skill/cskillmap.json';
import SkillItemTable from '../../excel/item/cskillitem.json';
import WitchSkillUnlockTable from '../../excel/role/cwitchskillunlock.json';

const rows = (t: any): any[] => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data));
const nodes = new Map<number, any>(rows(SkillMapTable).map(n => [Number(n.id), n]));
const skillItems = new Map<number, any>(rows(SkillItemTable).map(s => [Number(s.id), s]));

const WITCH = 1;
const WITCH_START_NODES = [1002];
const EVENT_NODES: Record<number, number[]> = { 100651: [16002] };
const BATTLE_NODES: Record<number, number[]> = {};
for (const r of rows(WitchSkillUnlockTable)) (BATTLE_NODES[Number(r.id)] ||= []).push(Number(r.skillMapNodeID));

// Открыть узел (без оплаты). true — открыт сейчас
export function UnlockNode(role: any, nodeId: number): boolean {
    const node = nodes.get(Number(nodeId));
    if (!role || !node || Number(node.roleID) !== Number(role.id)) return false;
    if (!Array.isArray(role.unlockedNode)) role.unlockedNode = [];
    if (role.unlockedNode.map(Number).includes(Number(nodeId))) return false;
    role.unlockedNode.push(Number(nodeId));
    const skillId = Number(node.skillID), level = Math.max(1, Number(node.skillLevel) || 1);
    const item = skillItems.get(skillId);
    if (item) {
        const ids: number[] = (item.skillID || []).map(Number);
        const levelSkill = ids[Math.min(level, ids.length) - 1] || ids[0];
        if (!Array.isArray(role.contractSkill)) role.contractSkill = [];
        const family = new Set([...ids, ...(item.assistskillID || []).map(Number)]);
        const own = role.contractSkill.find((c: any) => family.has(Number(c.skillItemId)) || family.has(Number(c.skillLevel)));
        if (own) own.skillLevel = Math.max(Number(own.skillLevel) || 0, levelSkill);
        else role.contractSkill.push({ skillItemId: Number(item.assistskillID?.[0]) || ids[0], skillLevel: levelSkill, selected: role.contractSkill.filter((c: any) => c.selected).length < 2 ? 1 : 0, power: 0 });
    } else {
        if (!Array.isArray(role.passiveskill)) role.passiveskill = [];
        if (!role.passiveskill.some((p: any) => Number(p.id) === skillId)) role.passiveskill.push({ id: skillId, lock: 0 });
    }
    console.log(`[Навыки] сервер открыл герою ${role.id} узел ${nodeId} (навык ${skillId}, ур. ${level})`);
    return true;
}

function UnlockFor(user: any, nodeIds: number[]): boolean {
    let changed = false;
    for (const id of nodeIds) {
        const node = nodes.get(Number(id));
        const role = node && (user?.PlayerInfo?.Roles || []).find((r: any) => Number(r.id) === Number(node.roleID));
        if (role && UnlockNode(role, id)) changed = true;
    }
    return changed;
}
async function Changed(socket: any) {
    if (socket?.send) await require('../../../server/import/login/srolelist').default(socket);
}

// второй навык ведьмы — с пролога
export function EnsureWitch(user: any): boolean { return UnlockFor(user, WITCH_START_NODES); }

export async function OnEventFinished(socket: any, eventId: number) {
    const ids = EVENT_NODES[Number(eventId)];
    if (ids && UnlockFor(socket.userData, ids)) await Changed(socket);
}
export async function OnBattleWon(socket: any, battleId: number) {
    const ids = BATTLE_NODES[Number(battleId)];
    if (ids) WitchSeen(socket.userData); // список показанных окон — до того, как этаж засчитан
    if (ids && UnlockFor(socket.userData, ids)) await Changed(socket);
}

// Окно в городе «Skill unlocked: Bloom — Check your skills in the Witch Profile.» (fsm/basemainfsm/witchskillguide.lua):
// sstartwitchskillguide {skillItemIds — навыки, о которых ещё не рассказали; guide 0 — окно ещё ни разу не закрывали}.
// Закрыл — игра шлёт cfinishwitchskillguide (user_cfinishwitchskillguide.ts). Список показанных — UserInfo.witchSkillSeen
const GUIDE_SKILLS = new Map<number, number>(rows(WitchSkillUnlockTable).map(r => [Number(r.id), Number(nodes.get(Number(r.skillMapNodeID))?.skillID) || 0]));
const FOREST_PASSED = 17; // прогресс «2-13 пройден»
function WitchSeen(user: any): number[] {
    const ui = user.PlayerInfo.UserInfo;
    // кто прошёл это раньше, чем появилось окно, — не показываем
    if (!Array.isArray(ui.witchSkillSeen)) ui.witchSkillSeen = require('../Progress/Progress').GetProgress(user) < FOREST_PASSED ? []
        : [...GUIDE_SKILLS].filter(([b]) => ui.battleResults?.[b] === 'Success').map(([, s]) => s);
    return ui.witchSkillSeen;
}
export function SendWitchGuide(socket: any) {
    const ui = socket?.userData?.PlayerInfo?.UserInfo;
    if (!ui || !socket.send) return;
    const seen = WitchSeen(socket.userData);
    const skillItemIds = [...GUIDE_SKILLS].filter(([b, s]) => ui.battleResults?.[b] === 'Success' && !seen.includes(s)).map(([, s]) => s);
    if (!skillItemIds.length) return;
    socket.send(require('../../CmdID').CmdID.user.sstartwitchskillguide, require('../../def/user/sstartwitchskillguide').default.Marshal({ skillItemIds, guide: seen.length ? 1 : 0 }));
    console.log(`[Навыки] окно «навык открыт» в городе: ${skillItemIds.join()}`);
}
export function FinishWitchGuide(user: any, skill: number) {
    const seen = WitchSeen(user);
    if ([...GUIDE_SKILLS.values()].includes(Number(skill)) && !seen.includes(Number(skill))) seen.push(Number(skill));
}
// перемотка сюжета (Dev/Rewind.ts): бой впереди — окно придёт снова, позади — уже было
export function RebuildWitchGuide(user: any) {
    const ui = user.PlayerInfo.UserInfo;
    ui.witchSkillSeen = [...GUIDE_SKILLS].filter(([b]) => ui.battleResults?.[b] === 'Success').map(([, s]) => s);
}
// При входе: то, что уже пройдено
export async function GrantPassed(socket: any) {
    const user = socket.userData;
    let changed = EnsureWitch(user);
    const finished: number[] = (() => { try { return require('../Progress/DungeonEvents').FinishedEvents(user); } catch { return []; } })();
    for (const ev of Object.keys(EVENT_NODES).map(Number)) if (finished.includes(ev) && UnlockFor(user, EVENT_NODES[ev])) changed = true;
    const won = user?.PlayerInfo?.UserInfo?.battleResults || {};
    for (const b of Object.keys(BATTLE_NODES)) if (won[b] === 'Success' && UnlockFor(user, BATTLE_NODES[Number(b)])) changed = true;
    if (changed) await Changed(socket);
    SendWitchGuide(socket);
}

// Активные навыки героя для боя: открытые и выбранные (до двух), id навыка нужного уровня.
// null — у героя нет данных о навыках (тогда как раньше).
export function BattleSkills(role: any): number[] | null {
    const list = Array.isArray(role?.contractSkill) ? role.contractSkill : [];
    if (!list.length) return null;
    const sel = list.filter((c: any) => Number(c.selected) === 1);
    return (sel.length ? sel : list).slice(0, 2).map((c: any) => Number(c.skillLevel) || Number(c.skillItemId)).filter((x: number) => x > 0);
}
