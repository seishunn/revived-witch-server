// «Evil Return» (Boss Rush, battleType 6) и «Evil Return - Rebirth» (недельный босс, battleType 14) — как ждёт игра
// (dialog/mainline/bossrush/*, DM_Game:OnSOpenBossPanel, DM/BM_WeekBoss, DM_Task 16).
//
// Evil Return (cbossrush):
//  • Босс открывается, когда игрок победил его в ресурсной миссии (cdungeonbattleconfig: BattleID = bossbattleID,
//    сцены 40301… — «Available after defeating new Boss»). Для уже пройденных этапов — сразу при входе.
//  • copenbosspanel → sopenbosspanel {bosses: bossbean}: times — текущая сложность (0 = Easy), victoryTimes — лучшая
//    пройденная, status 1 — есть рекорд, passTime — время рекорда (мс), rank — место (-1 — нет в рейтинге),
//    awardTotalNum — сколько наград (cbossrushstagereward) уже заслужено (stagecondition ≤ лучшей сложности), awardGot — забранные.
//  • Победа открывает следующую сложность (до maxStage). Рекорд — самая высокая сложность, при равной — быстрее.
//    Сложность усиливает босса: уровень монстра растёт так же, как у недельного босса (там на каждую сложность свой монстр).
//  • creceivestageaward {id, stageId} → sreceivestageaward {id, stageId, items}. cbosschallengeranking {id} → sbosschallengeranking.
//
// Evil Return - Rebirth (cweeklybossrush, 8 боссов по кругу — по неделе каждый):
//  • Неделя с понедельника 04:00. До воскресенья 04:00 бой открыт (sweekbosstime.leftTime — мс до конца), потом подсчёт
//    до понедельника (leftTime -1, resetTime — мс до обновления). Сложности до Punishing 2 (cvarconfig 118 = 7) открыты сразу,
//    Nightmare (8+) — с четверга 04:00 (nightmareTime — мс до этого, -1 — уже открыто). 18 сложностей, у каждой свой бой (bossbattleID).
//  • copenweekbosspanel → sopenweekbosspanel {rankId (номер недели), bosses}. Награды — cweeklybossrushstagereward,
//    creceiveweekaward → sreceiveweekaward.
//  • Таланты (cweeklybosscultivateskillmap, mapID = босс): каждая пройденная сложность — 1 очко. cweekbosstalent →
//    sweekbosstalent {leftNum, unlockedTalentNode}, cimprovetalent {unlockNode} → simprovetalent. Открытые таланты — баффы в бою.
//    Сбрасываются с новым боссом.
//  • Рейтинг недели (top 200) — cweekchallengeranking → sweekchallengeranking + slastweekchallengeranking (тройка прошлой недели).
//  • Достижения (cweeklybossachievemissionconfig, задания типа 16) — в salltasks.weekBossTasks, «Получить» — ccommittask.
//
// Данные игрока — UserInfo.bossRush и UserInfo.weekBoss (UserInfo сохраняется целиком).
import { CmdID } from '../../CmdID';
import CBossRush from '../../excel/dungeonselect/cbossrush.json';
import CStageReward from '../../excel/dungeonselect/cbossrushstagereward.json';
import CWeekly from '../../excel/dungeonselect/cweeklybossrush.json';
import CWeeklyReward from '../../excel/dungeonselect/cweeklybossrushstagereward.json';
import CTalent from '../../excel/dungeonselect/cweeklybosscultivateskillmap.json';
import CDungeonBattle from '../../excel/dungeonbattle/cdungeonbattleconfig.json';
import CBattleInfo from '../../excel/battle/cbattleinfo.json';
import CMonster from '../../excel/npc/cmonsterconfig.json';
import RoleConfig from '../../excel/role/roleconfig.json';

const rows = (t: any) => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data)) as any[];
const Bosses = rows(CBossRush).sort((a, b) => a.sortID - b.sortID);
const StageRewards = rows(CStageReward).sort((a, b) => a.id - b.id);
const Weekly = rows(CWeekly).sort((a, b) => a.id - b.id);
const WeeklyRewards = rows(CWeeklyReward).sort((a, b) => a.id - b.id);
const Talents = new Map<number, any>(rows(CTalent).map(r => [Number(r.id), r]));
const Battles = (CBattleInfo as any).Data as Record<string, any>;
const Monsters = (CMonster as any).Data as Record<string, any>;
const Roles = new Map<number, any>(rows(RoleConfig).map(r => [Number(r.id), r]));
// sceneID в таблицах боссов — сцена-«вход» (BOSS挑战, loadType 1); сам бой идёт на сцене из её needLoad (20007, 20019…)
const Scenes = (require("../../excel/scene/csceneinfostatic.json") as any).Data as Record<string, any>;
const BattleScene = (id: any) => Number(Scenes[id]?.needLoad?.[0]) || Number(id);
const AchMissions = rows(require('../../excel/dungeonselect/cweeklybossachievemissionconfig.json')).sort((a, b) => a.id - b.id);

export const BOSS_RUSH = 6, WEEK_BOSS = 14;
const NOT_ON_LIST = -1;
const DAY = 24 * 3600 * 1000;
const WEEK_START = new Date(2021, 8, 13, 4).getTime();   // понедельник, 04:00
const NIGHTMARE = 8;                                    // первая сложность Nightmare (cbossrushstageshow 8)
const PRE_NIGHTMARE_CAP = 7;                            // cvarconfig 118: до четверга выше Punishing 2 не подняться
const RANK_LIMIT = 200;

const def = (mod: string, n: string) => require(`../../def/${mod}/${n}`).default;
const Send = (socket: any, mod: string, name: string, data: any) => socket.send((CmdID as any)[mod][name], def(mod, name).Marshal(data));
const Msg = (socket: any, msgId: number) => Send(socket, 'notify', 'ssendmsgnotify', { msgId, parameters: [] });
const Give = (socket: any, items: [number, number][]) => require('../Item/AddItem').default(socket, items, true);
const Uid = (user: any) => Number(user?.PlayerInfo?.UserInfo?.userid) || 0;
const Items = (cfg: any): [number, number][] => (cfg.rewardid || []).map((id: any, i: number) => [Number(id), Number(cfg.rewardnum?.[i]) || 0] as [number, number]).filter(([, n]: any) => n > 0);

function AllUsers(): any[] {
    const pool = require('../../../index').default.AccountData as Record<string, any>;
    const F = require('../Friends/Friends');
    const out: any[] = [];
    for (const acc of Object.keys(pool)) {
        const id = pool[acc]?.PlayerInfo?.UserInfo?.userid;
        if (id !== undefined) out.push(F.FindUser(id) || pool[acc]);
    }
    return out;
}
const BaseUser = (user: any) => {
    const u = user.PlayerInfo.UserInfo;
    return { userId: BigInt(u.userid), userName: String(u.username || ''), avatarId: Number(u.avatarId) || 0, frameId: Number(u.frameId) || 0, userLv: Number(u.userlevel) || 1, showBadges: [], spiritvip: 0, iplocaladdr: '' };
};

interface Rec { difficulty: number; passTime: number; time: number; roleIdList: number[]; roleLvList: number[]; roleBreakList: number[]; roleSkinList: number[]; runeLevelList: number[] }
const MakeRec = (difficulty: number, passTime: number, roles: any): Rec => ({
    difficulty, passTime: Math.max(1, Math.round(passTime)), time: Date.now(),
    roleIdList: [...roles.roleIdList], roleLvList: [...roles.roleLvList], roleBreakList: [...roles.roleBreakList],
    roleSkinList: [...roles.roleSkinList], runeLevelList: [...roles.runeLevelList],
});
const Better = (a: Rec, b: Rec | null) => !b || a.difficulty > b.difficulty || (a.difficulty === b.difficulty && a.passTime < b.passTime);
const PanelData = (r: Rec | null) => ({
    passTime: BigInt(r?.passTime || 0), power: 0, times: r ? r.difficulty : 0,
    roleIdList: r?.roleIdList || [], roleLvList: r?.roleLvList || [], roleBreakList: r?.roleBreakList || [],
    roleSkinList: r?.roleSkinList || [], runeLevelList: r?.runeLevelList || [],
});
// Рост уровня монстра по сложности — как у недельного босса (уровни его 18 монстров минус уровень первого)
const LevelSteps: number[] = (() => {
    const lv = (Weekly[0]?.bossbattleID || []).map((b: number) => Number(Monsters[Battles[b]?.bossID]?.npcLevel) || 0);
    return lv.length && lv[0] ? lv.map((x: number) => x - lv[0]) : [0];
})();
const MonstersOf = (battleId: number, addLevel = 0) => (Battles[battleId]?.enemyPositions || [])
    .filter((p: string) => p !== '0').map((p: string) => Monsters[p.split('@')[0]]).filter(Boolean)
    .map((m: any) => addLevel ? { ...m, npcLevel: (Number(m.npcLevel) || 1) + addLevel } : m);

// =====================================================================================
//                                    Evil Return
// =====================================================================================
interface BossState { victory: number; best: Rec | null; awardGot: number[] }
// бой босса в ресурсной миссии → сцена (этап) ресурсной миссии
const BossScene = new Map<number, number[]>();
for (const b of Bosses) {
    const scenes = rows(CDungeonBattle).filter(d => Number(d.BattleID) === Number(b.bossbattleID)).map(d => Number(d.Sceneid));
    BossScene.set(Number(b.id), scenes);
}
// у второго «Повелителя неба» (25) своего боя в миссии нет — открывается вместе с первым (24, тот же босс)
for (const b of Bosses) if (!BossScene.get(Number(b.id))!.length) {
    const twin = Bosses.find(x => x !== b && x.bossshapeid === b.bossshapeid && BossScene.get(Number(x.id))!.length);
    if (twin) BossScene.set(Number(b.id), BossScene.get(Number(twin.id))!);
}

// Босс открывается и за победу над ним в сюжете («powerful enemies that you have defeated in your adventure», обучение 23 после 3-15:
// оно сразу показывает первого босса панели, значит он открыт и без ресурсной миссии). Бой в сюжете — другой номер, но тот же монстр.
const StoryBattleIds = new Map<number, number[]>();
for (const b of Bosses) {
    const boss: any[] = MonstersOf(Number(b.bossbattleID)); // имя или модель: «Повелитель неба» в сюжете назван чуть иначе
    StoryBattleIds.set(Number(b.id), [...new Set<number>(require('../Progress/DungeonEvents').storyBattles.map((d: any) => Number(d.BattleID)))]
        .filter(id => MonstersOf(id).some((m: any) => boss.some(x => x.name === m.name || Number(x.shapeID) === Number(m.shapeID)))));
}
export const StoryBattlesOf = (bossId: number) => StoryBattleIds.get(bossId) || [];
export const HasRushBoss = (user: any) => RushOf(user).unlocked.length > 0;

function RushOf(user: any): { unlocked: number[]; bosses: Record<string, BossState> } {
    const u = user.PlayerInfo.UserInfo;
    if (!u.bossRush || typeof u.bossRush !== 'object') u.bossRush = { unlocked: [], bosses: {} };
    if (!Array.isArray(u.bossRush.unlocked)) u.bossRush.unlocked = [];
    if (!u.bossRush.bosses) u.bossRush.bosses = {};
    // этапы ресурсной миссии, пройденные раньше
    const cleared: number[] = (() => { try { return require('../Progress/Progress').ResourceCleared(user).map(Number); } catch { return []; } })();
    // и сюжетные победы, которые сервер запомнил (ServerEvents: battleResults по BattleID)
    const won = (id: number) => u.battleResults?.[id] === 'Success';
    for (const b of Bosses) if (!u.bossRush.unlocked.includes(Number(b.id)) && (BossScene.get(Number(b.id))!.some(s => cleared.includes(s))
        || StoryBattlesOf(Number(b.id)).some(won)))
        u.bossRush.unlocked.push(Number(b.id));
    return u.bossRush;
}
const BossOf = (st: any, id: number): BossState => st.bosses[id] || (st.bosses[id] = { victory: -1, best: null, awardGot: [] });
const BossCfg = (id: number) => Bosses.find(b => Number(b.id) === id);
const RushTimes = (b: BossState, cfg: any) => Math.min(b.victory + 1, Number(cfg.maxStage) || 17);
const RushAwards = (b: BossState) => b.best ? StageRewards.filter(s => Number(s.stagecondition) <= b.victory).length : 0;

function RushRanking(id: number) {
    const out: { user: any; rec: Rec }[] = [];
    for (const user of AllUsers()) {
        const rec = user.PlayerInfo.UserInfo.bossRush?.bosses?.[id]?.best;
        if (rec) out.push({ user, rec });
    }
    out.sort((a, b) => b.rec.difficulty - a.rec.difficulty || a.rec.passTime - b.rec.passTime);
    return out.slice(0, RANK_LIMIT);
}

// победа над боссом в ресурсной миссии (cbattleend, battleType 5)
export function OnResourceBattle(socket: any, battleId: number, won: boolean) {
    if (!won) return;
    const st = RushOf(socket.userData);
    const boss = Bosses.find(b => Number(b.bossbattleID) === battleId);
    if (!boss) return;
    // сам босс и его «двойник» без своего боя в миссии (25 ↔ 24)
    for (const b of Bosses) if (b === boss || (b.bossshapeid === boss.bossshapeid && !rows(CDungeonBattle).some(d => Number(d.BattleID) === Number(b.bossbattleID)))) {
        if (!st.unlocked.includes(Number(b.id))) {
            st.unlocked.push(Number(b.id));
            console.log(`[Evil Return] ${Uid(socket.userData)}: открыт босс ${b.id}`);
        }
    }
}

export function OpenRushPanel(socket: any) {
    const st = RushOf(socket.userData);
    const bosses = Bosses.filter(b => st.unlocked.includes(Number(b.id))).map(cfg => {
        const id = Number(cfg.id), b = BossOf(st, id);
        const rank = b.best ? RushRanking(id).findIndex(e => Uid(e.user) === Uid(socket.userData)) : -1;
        return {
            id, status: b.best ? 1 : 0, passTime: BigInt(b.best?.passTime || 0), rank: rank >= 0 ? rank + 1 : NOT_ON_LIST,
            awardTotalNum: RushAwards(b), awardGot: [...b.awardGot], times: RushTimes(b, cfg), victoryTimes: Math.max(0, b.victory),
        };
    });
    Send(socket, 'battle', 'sopenbosspanel', { bosses });
}

export async function RushStageAward(socket: any, id: number, stageId: number) {
    const st = RushOf(socket.userData);
    const b = BossOf(st, id);
    const cfg = StageRewards.find(s => Number(s.id) === stageId);
    if (!st.unlocked.includes(id) || !cfg || !b.best || Number(cfg.stagecondition) > b.victory || b.awardGot.includes(stageId)) return;
    b.awardGot.push(stageId);
    const { AddItemInfos } = await Give(socket, Items(cfg));
    Send(socket, 'ranking', 'sreceivestageaward', { id, stageId, items: AddItemInfos || [] });
    console.log(`[Evil Return] ${Uid(socket.userData)}: награда ${stageId} за босса ${id}`);
}

export function RushRank(socket: any, id: number) {
    const list = RushRanking(id);
    const ranking = list.map((e, i) => ({ rank: i + 1, bossPanelData: PanelData(e.rec), baseUserData: BaseUser(e.user) }));
    const mine = ranking.find(r => Number(r.baseUserData.userId) === Uid(socket.userData));
    Send(socket, 'ranking', 'sbosschallengeranking', {
        id, ranking,
        personRank: mine || { rank: NOT_ON_LIST, bossPanelData: PanelData(BossOf(RushOf(socket.userData), id).best), baseUserData: BaseUser(socket.userData) },
    });
}

// =====================================================================================
//                                Evil Return - Rebirth
// =====================================================================================
export function WeekNow(t = Date.now()) {
    const idx = Math.max(0, Math.floor((t - WEEK_START) / (7 * DAY)));
    const start = WEEK_START + idx * 7 * DAY;
    return {
        idx, start, boss: Weekly[idx % Weekly.length],
        settle: start + 6 * DAY,             // воскресенье 04:00 — подсчёт
        end: start + 7 * DAY,                // понедельник 04:00 — новый босс
        nightmare: start + 3 * DAY,          // четверг 04:00 — Nightmare
    };
}
type Week = ReturnType<typeof WeekNow>;
interface WeekState {
    week: number; boss: number; victory: number; best: Rec | null; awardGot: number[]; talents: number[];
    prev: { week: number; boss: number; best: Rec | null } | null;
    ach: { committed: number[]; done: number[]; fullClears: number; talentUnlocks: number; ranked: number };
}
export function WeekOf(user: any, w: Week = WeekNow()): WeekState {
    const u = user.PlayerInfo.UserInfo;
    if (!u.weekBoss || typeof u.weekBoss !== 'object') u.weekBoss = { week: -1 };
    const st = u.weekBoss as WeekState;
    if (!st.ach) st.ach = { committed: [], done: [], fullClears: 0, talentUnlocks: 0, ranked: 0 };
    if (st.week !== w.idx) {
        st.prev = st.week >= 0 && st.best ? { week: st.week, boss: st.boss, best: st.best } : (st.prev && st.prev.week === w.idx - 1 ? st.prev : null);
        Object.assign(st, { week: w.idx, boss: Number(w.boss.id), victory: -1, best: null, awardGot: [], talents: [] });
    }
    return st;
}
const IsOpen = (w: Week, t = Date.now()) => t < w.settle;
const NightmareOpen = (w: Week, t = Date.now()) => t >= w.nightmare;
const WeekTimes = (st: WeekState, w: Week) => Math.min(st.victory + 1, NightmareOpen(w) ? (w.boss.bossbattleID.length - 1) : PRE_NIGHTMARE_CAP);
const WeekAwards = (st: WeekState) => st.best ? WeeklyRewards.filter(s => Number(s.stagecondition) <= st.victory).length : 0;
const TalentPoints = (st: WeekState) => (st.best ? st.victory + 1 : 0) - st.talents.reduce((a, id) => a + (Number(Talents.get(id)?.unlockConsumptionTimes) || 0), 0);

function WeekRanking(weekIdx: number) {
    const out: { user: any; rec: Rec }[] = [];
    for (const user of AllUsers()) {
        const s = user.PlayerInfo.UserInfo.weekBoss;
        const rec = s?.week === weekIdx ? s.best : s?.prev?.week === weekIdx ? s.prev.best : null;
        if (rec) out.push({ user, rec });
    }
    out.sort((a, b) => b.rec.difficulty - a.rec.difficulty || a.rec.passTime - b.rec.passTime);
    return out.slice(0, RANK_LIMIT);
}

export function SendWeekTime(socket: any) {
    const w = WeekNow(), now = Date.now();
    Send(socket, 'battle', 'sweekbosstime', {
        leftTime: BigInt(IsOpen(w, now) ? w.settle - now : -1),
        resetTime: BigInt(IsOpen(w, now) ? -1 : w.end - now),
        nightmareTime: BigInt(NightmareOpen(w, now) ? -1 : w.nightmare - now),
    });
}
export function OpenWeekPanel(socket: any) {
    const w = WeekNow();
    const st = WeekOf(socket.userData, w);
    const rank = st.best ? WeekRanking(w.idx).findIndex(e => Uid(e.user) === Uid(socket.userData)) : -1;
    Send(socket, 'battle', 'sopenweekbosspanel', {
        rankId: w.idx,
        bosses: {
            id: Number(w.boss.id), status: st.best ? 1 : 0, passTime: BigInt(st.best?.passTime || 0), rank: rank >= 0 ? rank + 1 : NOT_ON_LIST,
            awardTotalNum: WeekAwards(st), awardGot: [...st.awardGot], times: WeekTimes(st, w), victoryTimes: Math.max(0, st.victory),
        },
    });
}

export async function WeekStageAward(socket: any, id: number, stageId: number) {
    const w = WeekNow();
    const st = WeekOf(socket.userData, w);
    const cfg = WeeklyRewards.find(s => Number(s.id) === stageId);
    if (id !== Number(w.boss.id) || !cfg || !st.best || Number(cfg.stagecondition) > st.victory || st.awardGot.includes(stageId)) return;
    st.awardGot.push(stageId);
    const { AddItemInfos } = await Give(socket, Items(cfg));
    Send(socket, 'ranking', 'sreceiveweekaward', { id, stageId, items: AddItemInfos || [] });
    console.log(`[Evil Return - Rebirth] ${Uid(socket.userData)}: награда ${stageId}`);
}

export function SendTalents(socket: any) {
    const st = WeekOf(socket.userData);
    Send(socket, 'battle', 'sweekbosstalent', { leftNum: Math.max(0, TalentPoints(st)), unlockedTalentNode: [...st.talents] });
}
export function ImproveTalent(socket: any, nodeId: number) {
    const w = WeekNow();
    const st = WeekOf(socket.userData, w);
    const node = Talents.get(nodeId);
    const front = String(node?.frontNode ?? '-1');
    const ok = node && IsOpen(w) && Number(node.mapID) === Number(w.boss.id) && !st.talents.includes(nodeId)
        && !(Number(node.conflictedNode) && st.talents.includes(Number(node.conflictedNode)))
        && (front === '-1' || front.split(';').some(id => st.talents.includes(Number(id))))
        && TalentPoints(st) >= (Number(node.unlockConsumptionTimes) || 0);
    if (!ok) { console.log(`[Evil Return - Rebirth] ${Uid(socket.userData)}: талант ${nodeId} открыть нельзя`); return; }
    st.talents.push(nodeId);
    st.ach.talentUnlocks++;
    Send(socket, 'battle', 'simprovetalent', { unlockNode: nodeId });
    CheckAchievements(socket);
}

export function WeekRank(socket: any) {
    const w = WeekNow();
    const list = WeekRanking(w.idx);
    const ranking = list.map((e, i) => ({ rank: i + 1, bossPanelData: PanelData(e.rec), baseUserData: BaseUser(e.user) }));
    const mine = ranking.find(r => Number(r.baseUserData.userId) === Uid(socket.userData));
    Send(socket, 'ranking', 'sweekchallengeranking', {
        ranking, personRank: mine || { rank: NOT_ON_LIST, bossPanelData: PanelData(WeekOf(socket.userData, w).best), baseUserData: BaseUser(socket.userData) },
    });
    const last = WeekNow(w.start - 1);
    Send(socket, 'ranking', 'slastweekchallengeranking', {
        rankId: last.idx, bossId: Number(last.boss.id),
        topThreeRank: WeekRanking(last.idx).slice(0, 3).map((e, i) => ({ rank: i + 1, bossPanelData: PanelData(e.rec), baseUserData: BaseUser(e.user) })),
    });
}

// =====================================================================================
//                                       Бой
// =====================================================================================
// cbattlestart: { battleId, sceneId, monsters, buffs } или null (бой не начинать)
export function BattleStart(socket: any, battleType: number, id: number) {
    if (battleType === BOSS_RUSH) {
        const st = RushOf(socket.userData), cfg = BossCfg(id);
        if (!cfg || !st.unlocked.includes(id)) { console.log(`[Evil Return] босс ${id} не открыт`); return null; }
        const d = RushTimes(BossOf(st, id), cfg);
        socket.bossFight = { type: BOSS_RUSH, id, difficulty: d, battleId: Number(cfg.bossbattleID) };
        const step = LevelSteps[Math.min(d, LevelSteps.length - 1)] || 0;
        return { battleId: Number(cfg.bossbattleID), sceneId: BattleScene(cfg.sceneID), monsters: MonstersOf(Number(cfg.bossbattleID), step), buffs: [] };
    }
    if (battleType === WEEK_BOSS) {
        const w = WeekNow();
        if (!IsOpen(w)) { Msg(socket, 100476); return null; }
        const st = WeekOf(socket.userData, w);
        if (id !== Number(w.boss.id)) { console.log(`[Evil Return - Rebirth] на этой неделе босс ${w.boss.id}, а не ${id}`); return null; }
        const d = WeekTimes(st, w);
        const battleId = Number(w.boss.bossbattleID[d]);
        socket.bossFight = { type: WEEK_BOSS, id, difficulty: d, week: w.idx, battleId };
        const buffs = st.talents.map(t => Number(Talents.get(t)?.buffID)).filter(Boolean).map(b => ({ id: b, num: 1 }));
        return { battleId, sceneId: BattleScene(w.boss.sceneID), monsters: MonstersOf(battleId), buffs };
    }
    return null;
}
// cbattleend: монстры боя (для архива) — по тому, что было при старте
export function BattleMonsters(socket: any): any[] {
    const f = socket.bossFight;
    if (!f) return [];
    if (f.type === BOSS_RUSH) { const cfg = BossCfg(f.id); return cfg ? MonstersOf(Number(cfg.bossbattleID)) : []; }
    const w = WeekNow();
    return Number(w.boss.id) === f.id ? MonstersOf(Number(w.boss.bossbattleID[f.difficulty])) : [];
}
// cbattleend: номер боя (cbattleinfo), который был при старте — игра по нему находит бой и закрывает его
export const BattleIdOf = (socket: any): number => Number(socket.bossFight?.battleId) || 0;
export function BattleEnd(socket: any, battleType: number, id: number, won: boolean, roles: any, passTime: number) {
    const f = socket.bossFight;
    socket.bossFight = null;
    if (!f || f.type !== battleType || f.id !== id || !won) return;
    const rec = MakeRec(f.difficulty, passTime, roles);
    if (battleType === BOSS_RUSH) {
        const b = BossOf(RushOf(socket.userData), id);
        b.victory = Math.max(b.victory, f.difficulty);
        if (Better(rec, b.best)) b.best = rec;
        console.log(`[Evil Return] ${Uid(socket.userData)}: босс ${id}, сложность ${f.difficulty} за ${(rec.passTime / 1000).toFixed(1)} с`);
        return;
    }
    const w = WeekNow();
    if (f.week !== w.idx) return;
    const st = WeekOf(socket.userData, w);
    const wasFull = st.victory >= w.boss.bossbattleID.length - 1;
    if (!st.best) st.ach.ranked = 1;           // попал в рейтинг недели
    st.victory = Math.max(st.victory, f.difficulty);
    if (Better(rec, st.best)) st.best = rec;
    if (!wasFull && st.victory >= w.boss.bossbattleID.length - 1) st.ach.fullClears++;
    if (f.difficulty >= NIGHTMARE) NightmareWin(st, Number(w.boss.id), roles.roleIdList.map(Number).filter(Boolean));
    console.log(`[Evil Return - Rebirth] ${Uid(socket.userData)}: босс ${id}, сложность ${f.difficulty} за ${(rec.passTime / 1000).toFixed(1)} с`);
    CheckAchievements(socket);
}

// =====================================================================================
//                       Достижения Rebirth (задания типа 16, endevent)
// =====================================================================================
// endevent: 1…8 — Nightmare определённого босса; 9/10/11 — Nightmare только куклами Ртути/Серы/Соли;
// 12 — попасть в рейтинг; 13 — только Маги и Принуждающие; 14 — только Убийцы и Разрушители;
// 15/19/20 — пройти все сложности 1/5/10 раз; 16/17/18 — открыть талант 5/25/50 раз.
const NIGHTMARE_BOSS: Record<number, number> = { 1: 4, 2: 3, 3: 2, 4: 1, 5: 5, 6: 6, 7: 7, 8: 8 };   // endevent → cweeklybossrush
const ELEMENT_EVENT: Record<number, number> = { 9: 1, 10: 3, 11: 2 };                                // Mercury 1, Brimstone 3, Saltstone 2
const VOCATION_EVENT: Record<number, number[]> = { 13: [6, 4], 14: [3, 2] };                         // Mage 6 + Compeller 4; Assassin 3 + Destroyer 2
const COUNT_EVENT: Record<number, ['fullClears' | 'talentUnlocks', number]> = { 15: ['fullClears', 1], 19: ['fullClears', 5], 20: ['fullClears', 10], 16: ['talentUnlocks', 5], 17: ['talentUnlocks', 25], 18: ['talentUnlocks', 50] };

function NightmareWin(st: WeekState, bossId: number, roleIds: number[]) {
    const done = new Set(st.ach.done);
    for (const [ev, boss] of Object.entries(NIGHTMARE_BOSS)) if (boss === bossId) done.add(Number(ev));
    const cfgs = roleIds.map(id => Roles.get(id)).filter(Boolean);
    if (cfgs.length) {
        for (const [ev, el] of Object.entries(ELEMENT_EVENT)) if (cfgs.every(r => Number(r.element) === el)) done.add(Number(ev));
        for (const [ev, vs] of Object.entries(VOCATION_EVENT)) if (cfgs.every(r => vs.includes(Number(r.vocation)))) done.add(Number(ev));
    }
    st.ach.done = [...done];
}
function AchProgress(st: WeekState, ev: number): [number, number] {
    if (COUNT_EVENT[ev]) { const [k, n] = COUNT_EVENT[ev]; return [Math.min(n, Number(st.ach[k]) || 0), n]; }
    if (ev === 12) return [st.ach.ranked ? 1 : 0, 1];
    return [st.ach.done.includes(ev) ? 1 : 0, 1];
}
const TaskStatus = { COMMITED: 1, FINISHED: 3, PROCESSING: 4 };
function TaskBean(st: WeekState, m: any) {
    const [value, dest] = AchProgress(st, Number(m.endevent));
    const status = st.ach.committed.includes(Number(m.id)) ? TaskStatus.COMMITED : value >= dest ? TaskStatus.FINISHED : TaskStatus.PROCESSING;
    return { taskid: Number(m.id), taskstatus: status, conditions: [{ conditionIndex: 1, value, destValue: dest }], acceptTime: 0n, visitable: 1 };
}
export const IsWeekBossTask = (id: number) => AchMissions.some(m => Number(m.id) === Number(id));
// для salltasks
export function TaskBeans(user: any) {
    const st = WeekOf(user);
    return AchMissions.map(m => TaskBean(st, m));
}
// после изменений — обновить задания, которые изменились
function CheckAchievements(socket: any) {
    const st = WeekOf(socket.userData);
    const prev: Record<string, string> = socket.weekBossTaskCache || {};
    const next: Record<string, string> = {};
    for (const m of AchMissions) {
        const bean = TaskBean(st, m);
        const key = `${bean.taskstatus}/${bean.conditions[0].value}`;
        next[m.id] = key;
        if (prev[m.id] !== key && socket.send && socket.tasksSent)
            socket.send(CmdID.task.srefreshtask, def('task', 'srefreshtask').Marshal({ taskinfo: bean }));
    }
    socket.weekBossTaskCache = next;
}
export function RememberTasks(socket: any) {
    const st = WeekOf(socket.userData);
    socket.weekBossTaskCache = Object.fromEntries(AchMissions.map(m => { const b = TaskBean(st, m); return [m.id, `${b.taskstatus}/${b.conditions[0].value}`]; }));
}
export async function CommitTask(socket: any, id: number) {
    const st = WeekOf(socket.userData);
    const m = AchMissions.find(x => Number(x.id) === Number(id));
    if (!m || TaskBean(st, m).taskstatus !== TaskStatus.FINISHED) return;
    st.ach.committed.push(Number(id));
    const items: [number, number][] = (m.rewarditem || []).map((it: any, i: number) => [Number(it), Number(m.rewardquantity?.[i]) || 0] as [number, number]).filter(([, n]: any) => n > 0);
    const { AddItemInfos } = items.length ? await Give(socket, items) : { AddItemInfos: [] };
    const MANA = 35002;
    CheckAchievements(socket);
    socket.send(CmdID.task.staskaward, def('task', 'staskaward').Marshal({
        gold: items.filter(([i]) => i === MANA).reduce((a, [, n]) => a + n, 0), itemList: (AddItemInfos || []).filter((x: any) => x.id !== MANA),
    }));
    console.log(`[Evil Return - Rebirth] ${Uid(socket.userData)}: достижение ${id}`);
}

// =====================================================================================
//                   Команда игрока из рейтинга (cuserlineupdata → suserlineupdata)
// =====================================================================================
// rankType 1 — Evil Return (rankId — номер босса), 11 — Rebirth (rankId — неделя), 7 — Path Not Taken («сезон|день»)
export function LineupFor(userId: number, rankType: number, rankId: string): number[] {
    const user = require('../Friends/Friends').FindUser(userId);
    if (!user) return [];
    const u = user.PlayerInfo.UserInfo;
    if (rankType === 1) return u.bossRush?.bosses?.[Number(rankId)]?.best?.roleIdList || [];
    if (rankType === 11) {
        const s = u.weekBoss, wk = Number(rankId);
        return (s?.week === wk ? s.best : s?.prev?.week === wk ? s.prev.best : s?.best)?.roleIdList || [];
    }
    if (rankType === 7) {
        const day = Number(String(rankId).split('|')[1]) || 100;
        const st = u.undr;
        const run = day === 100 ? st?.week : st?.days?.[day - 1];
        return run?.best?.roleIdList || [];
    }
    return [];
}
