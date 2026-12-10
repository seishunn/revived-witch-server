// Достижения (Achievements: Progress / Bond / Growth / Social) — как ждёт игра (dialog/achievement/*, DM_Task 4):
//  • Задания-достижения (cachievemissionconfig, missiontype 4) приходят в salltasks.achieveTasks: состояние
//    4 — идёт (с прогрессом value/destValue), 3 — выполнено («Получить»), 1 — награда получена.
//    Без них окно падает на пустой вкладке и больше не закрывается.
//  • «Получить» (ccommittask) — награда задания, очки достижений (achievePoint) и значок (badgeID).
//  • srefreshachievementinfo {achievement: level, process — очки на текущем уровне, badges {id: время}, showBadges,
//    unReceiveLevels — уровни с неполученной наградой}. Уровень растёт, когда process ≥ cachievelevelconfig[level].achievePoint.
//    creceiveachievelevelaward {level} → награда уровня (rewardItem × itemNum) и sreceiveachievelevelaward.
//  • caddbadges {badges} — значки, выставленные в профиле → saddbadges.
// Прогресс: что видно по данным игрока (куклы, снаряжение, друзья, двор, призывы…) — считается сразу;
// остальное — счётчики (UserInfo.achievement.counters), которые растут с этого момента.
// Данные — UserInfo.achievement.
import { CmdID } from '../../CmdID';
import CMission from '../../excel/mission/cachievemissionconfig.json';
import CLevel from '../../excel/mission/cachievelevelconfig.json';
import CSkillItem from '../../excel/item/cskillitem.json';
import CRoleSkin from '../../excel/role/croleskin.json';
import CMonsterBook from '../../excel/handbook/cmonster_handbook.json';
import MainLine from '../../excel/dungeonselect/cdungeonselectmainline.json';
import CWordTask from '../../excel/word/cwordtask_en.json';

const rows = (t: any) => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data)) as any[];
const Missions = rows(CMission).sort((a, b) => a.id - b.id);
const Levels = new Map<number, any>(rows(CLevel).map(r => [Number(r.id), r]));
const MaxLevel = Math.max(...Levels.keys());
const SkillMax = new Map<number, number>(rows(CSkillItem).map(r => [Number(r.id), Number((r.skillID || []).slice(-1)[0]) || 0]));
const DefaultSkin = new Map<number, number>(rows(CRoleSkin).map(r => [Number(r.id), Number(r.skinID?.[0]) || 0]));
// Когда достижение открывается (unlockcondition, напр. «1,3»): текст игры unlockid — «Unlocks after clearing Main Story 1-1».
// Этаж из текста → его номер в сюжете; открыто, когда сюжет пройден до него. До этого задание не засчитывается.
const TaskWords = new Map<number, string>(rows(CWordTask).map(r => [Number(r.id), String(r.text || '')]));
const UnlockSort = new Map<number, number>();
for (const m of Missions) {
    const code = /Main Story (\d+-\d+)/.exec(TaskWords.get(Number(m.unlockid)) || '')?.[1];
    const floor = code && require('../Progress/Progress').Floors.find((f: any) => f.floor === code);
    if (floor) UnlockSort.set(Number(m.id), Number(floor.sort));
}
function UnlockedAt(m: any): number { return UnlockSort.get(Number(m.id)) || 0; }
function IsUnlocked(user: any, m: any) {
    const need = UnlockedAt(m);
    if (!need) return true;
    try { return Number(require('../Progress/Progress').GetProgress(user)) >= need; } catch { return true; }
}
const BossBook = (name: string) => rows(CMonsterBook).filter(r => String(r.name).includes(name)).map(r => Number(r.id));

export const Status = { COMMITED: 1, FINISHED: 3, PROCESSING: 4 };
const MANA = 35002, FRIEND_PT = 35009, FURNITURE_COIN = 35018;

interface State { level: number; process: number; committed: number[]; badges: Record<string, number>; show: number[]; unReceive: number[]; counters: Record<string, number> }
export function StateOf(user: any): State {
    const u = user.PlayerInfo.UserInfo;
    if (!u.achievement || typeof u.achievement !== 'object') u.achievement = {};
    const a = u.achievement;
    if (!(a.level >= 1)) a.level = 1;
    if (!(a.process >= 0)) a.process = 0;
    for (const k of ['committed', 'show', 'unReceive']) if (!Array.isArray(a[k])) a[k] = [];
    for (const k of ['badges', 'counters']) if (!a[k] || typeof a[k] !== 'object') a[k] = {};
    // раньше сервер всегда выдавал значок 25 («Исследуя неизвестное») и ставил его в профиль — оставляем
    if (!a.seeded) {
        a.seeded = 1;
        if (u.badgeTime) { a.badges[25] = a.badges[25] || Number(u.badgeTime); if (!a.show.length) a.show = [25]; }
    }
    return a;
}
export function Count(user: any, key: string, n = 1) {
    const c = StateOf(user).counters;
    c[key] = (Number(c[key]) || 0) + n;
}

// Перемотка закрыла n сундуков — их откроют и посчитают снова. Уже достигнутый порог (100, 500) не теряется
export function UncountChests(user: any, n: number) {
    const c = StateOf(user).counters, cur = Number(c.chests) || 0;
    if (!(n > 0) || !cur) return;
    const reached = Math.max(0, ...[EVENTS[5][1], EVENTS[6][1]].filter(t => t <= cur));
    c.chests = Math.max(reached, cur - n);
}

// ---------- прогресс по endevent ----------
const roles = (u: any) => (u.PlayerInfo.Roles || []) as any[];
const equips = (u: any) => { try { return (require('../Equip/Equip').EquipBag(u).items || []) as any[]; } catch { return []; } };
const atLeast = (list: any[], f: (x: any) => number, lv: number) => list.filter(x => f(x) >= lv).length;
const friends = (u: any) => (u.PlayerInfo.Friends || []).filter((f: any) => Number(f.identity) === 1).length;
const yardLv = (u: any, b: number) => Number(u.PlayerInfo.UserInfo.yard?.levels?.[b]) || 0;
const counter = (key: string) => (u: any) => Number(StateOf(u).counters[key]) || 0;
const bookHas = (ids: number[]) => (u: any) => ((u.PlayerInfo.HandbookInfo?.monsters || []) as any[]).map(Number).some(id => ids.includes(id)) ? 1 : 0;
const skillsMaxed = (r: any) => {
    const cs = (r.contractSkill || []).filter((s: any) => s && SkillMax.get(Number(s.skillItemId)));
    return cs.length && cs.every((s: any) => Number(s.skillLevel) >= (SkillMax.get(Number(s.skillItemId)) || Infinity));
};
const skinsOwned = (u: any) => new Set(((u.PlayerInfo.Skins || []) as any[]).filter(([rid, sid]) => Number(sid) !== DefaultSkin.get(Number(rid))).map(([, sid]) => Number(sid))).size;
const allBuildingsMax = (u: any) => { try { const Y = require('../Yard/Yard'); return Y.BUILDINGS.every((b: number) => yardLv(u, b) >= Y.MaxLevel(b)) ? 1 : 0; } catch { return 0; } };

// Перемотка сюжета на progress: боссы этажей, которые теперь впереди (monsterid этажа — записи архива), за которых достижение ещё не
// получено, — забыть, чтобы «Achievement reached» пришло снова. Полученные достижения не трогаем
export function ForgetBosses(user: any, progress: number) {
    const floorBooks: number[] = rows(MainLine).filter(f => Number(f.sort) > progress).flatMap(f => (f.monsterid || []).map(Number));
    const h = user.PlayerInfo.HandbookInfo, st = StateOf(user);
    if (!Array.isArray(h?.monsters)) return;
    for (const [ev, name] of Object.entries(BOSSES)) {
        const m = Missions.find(x => Number(x.endevent) === Number(ev));
        if (!m || st.committed.includes(Number(m.id))) continue;
        const ids = BossBook(name).filter(id => floorBooks.includes(id));
        h.monsters = h.monsters.filter((id: any) => !ids.includes(Number(id)));
    }
}
const BOSSES: Record<number, string> = { 20: '监视者', 21: '弗莱尔', 22: '埃舍雷', 23: '赫沃奥塔', 24: '瑟希薇', 25: '辛莫拉' };

// endevent → [что считать, сколько нужно]
const EVENTS: Record<number, [(u: any) => number, number]> = {
    33: [friends, 1], 34: [friends, 10], 35: [friends, 100],
    20: [bookHas(BossBook('监视者')), 1], 21: [bookHas(BossBook('弗莱尔')), 1], 22: [bookHas(BossBook('埃舍雷')), 1],
    23: [bookHas(BossBook('赫沃奥塔')), 1], 24: [bookHas(BossBook('瑟希薇')), 1],
    // «Save Snegurochka» — Sinmara в архиве уже после 4-18 (там она уходит), а побеждена окончательно на 4-20 (модуль 26)
    25: [u => bookHas(BossBook('辛莫拉'))(u) && [3, 4].includes(Number(u.PlayerInfo.UserInfo?.storyModules?.[26])) ? 1 : 0, 1],
    153: [bookHas(BossBook('卡蜜莉安')), 1], 154: [bookHas(BossBook('阿卡莎')), 1],
    5: [counter('chests'), 100], 6: [counter('chests'), 500], 8: [counter('manaCrystals'), 50], 9: [counter('manaCrystals'), 250],
    1: [counter('kills'), 50], 2: [counter('kills'), 500], 3: [counter('kills'), 2000],
    13: [counter('mana'), 100000], 14: [counter('mana'), 5000000], 15: [counter('mana'), 50000000],
    49: [counter('equips'), 20], 50: [counter('equips'), 200], 51: [counter('equips'), 500],
    117: [counter('dreamAll'), 1], 118: [counter('interrupts'), 1],
    29: [u => atLeast(roles(u), r => Number(r.breakLv) || 0, 1), 3], 30: [u => atLeast(roles(u), r => Number(r.breakLv) || 0, 2), 3],
    31: [u => atLeast(roles(u), r => Number(r.breakLv) || 0, 3), 3], 149: [u => atLeast(roles(u), r => Number(r.breakLv) || 0, 4), 3],
    119: [u => atLeast(roles(u), r => Number(r.evolution) || 0, 1), 1], 120: [u => atLeast(roles(u), r => Number(r.evolution) || 0, 2), 3],
    150: [u => atLeast(roles(u), r => Number(r.evolution) || 0, 3), 6],
    46: [u => roles(u).length, 10], 47: [u => roles(u).length, 30], 48: [u => roles(u).length, 50],
    59: [u => Math.max(0, ...roles(u).map(r => Number(r.relationLevel) || 0)), 2], 60: [u => Math.max(0, ...roles(u).map(r => Number(r.relationLevel) || 0)), 10],
    61: [u => Math.max(0, ...roles(u).map(r => Number(r.relationLevel) || 0)), 20],
    121: [u => roles(u).filter(skillsMaxed).length, 1], 122: [u => roles(u).filter(skillsMaxed).length, 3],
    123: [skinsOwned, 1], 124: [skinsOwned, 10],
    151: [u => atLeast(equips(u), e => Number(e.extra?.level) || 0, 5), 1], 125: [u => atLeast(equips(u), e => Number(e.extra?.level) || 0, 20), 3],
    126: [u => atLeast(equips(u), e => Number(e.extra?.level) || 0, 40), 3],
    71: [counter('enchants'), 1], 72: [counter('enchants'), 100], 73: [counter('enchants'), 500],
    152: [u => atLeast(equips(u), e => Number(e.extra?.stage) || 0, 1), 1], 127: [u => atLeast(equips(u), e => Number(e.extra?.stage) || 0, 2), 3],
    128: [u => atLeast(equips(u), e => Number(e.extra?.stage) || 0, 3), 3],
    106: [counter('friendPoints'), 200], 92: [counter('friendPoints'), 1000], 93: [counter('friendPoints'), 5000],
    94: [u => SummonCount(u), 30], 95: [u => SummonCount(u), 100], 96: [u => SummonCount(u), 500], 97: [u => SummonCount(u), 1000],
    98: [counter('friendShop'), 50], 99: [counter('friendShop'), 100],
    130: [counter('dreamSpiralMax'), 1], 131: [counter('dreamSpiralMax'), 2],
    100: [counter('furnitureCoin'), 100], 101: [counter('furnitureCoin'), 1000], 102: [counter('furnitureCoin'), 5000],
    43: [counter('mirror'), 1], 55: [counter('mirror'), 20], 56: [counter('mirror'), 100],
    132: [counter('alchemy'), 1], 133: [counter('alchemy'), 50], 134: [counter('alchemy'), 100],
    66: [allBuildingsMax, 1], 63: [u => yardLv(u, 100), 3],
    140: [counter('themes'), 1], 141: [counter('themes'), 5], 142: [counter('themes'), 10],
    143: [counter('broken'), 1], 144: [counter('broken'), 5], 145: [counter('broken'), 20],
    146: [u => Number(u.PlayerInfo.UserInfo.arena?.wins) || 0, 10], 147: [u => Number(u.PlayerInfo.UserInfo.arena?.wins) || 0, 100],
    148: [u => Number(u.PlayerInfo.UserInfo.arena?.wins) || 0, 500],
    37: [counter('dreamFirst'), 1],
    52: [u => TasksDone(u), 10], 53: [u => TasksDone(u), 100], 54: [u => TasksDone(u), 200],
    16: [u => FloorsDone(u), 1], 17: [u => FloorsDone(u), 50], 18: [u => FloorsDone(u), 100],
    107: [counter('comments'), 1],
};
function SummonCount(u: any) { try { return Number(require('../Progress/Tasks').SummonCount(u)) || 0; } catch { return 0; } }
function TasksDone(u: any) { return Object.values(u.PlayerInfo.UserInfo.storyTasks || {}).filter((s: any) => Number(s?.status) === 1).length + StateOf(u).committed.length; }
// «Exploring the Unknown» (累计完成N次关卡): этапы ресурсных миссий (battle_cbattleend → stageClears). Сюжетные этажи не в счёт —
// в оригинале достижение не приходит ни в конце 1-1, ни в конце 1-2. counters.stages — старый счётчик «каждый бой», не используется
function FloorsDone(u: any) { return Number(StateOf(u).counters.stageClears) || 0; }

function Progress(user: any, m: any): [number, number] {
    const ev = EVENTS[Number(m.endevent)];
    if (!ev) return [0, 1];
    if (!IsUnlocked(user, m)) return [0, ev[1]];
    let v = 0;
    try { v = Number(ev[0](user)) || 0; } catch { v = 0; }
    return [Math.min(v, ev[1]), ev[1]];
}
function Bean(user: any, m: any) {
    const st = StateOf(user);
    const [value, dest] = Progress(user, m);
    const status = st.committed.includes(Number(m.id)) ? Status.COMMITED : value >= dest ? Status.FINISHED : Status.PROCESSING;
    return { taskid: Number(m.id), taskstatus: status, conditions: [{ conditionIndex: 1, value: status === Status.COMMITED ? dest : value, destValue: dest }], acceptTime: 0n, visitable: 1 };
}
export const IsAchievement = (id: number) => Missions.some(m => Number(m.id) === Number(id));
// salltasks.achieveTasks
export function TaskBeans(user: any) { return Missions.map(m => Bean(user, m)); }

// После изменений — обновить изменившиеся задания (как Rebirth в BossRush.ts)
export function Check(socket: any) {
    if (!socket?.send || !socket.tasksSent) return;
    const prev: Record<string, string> = socket.achTaskCache || {};
    const next: Record<string, string> = {};
    for (const m of Missions) {
        const b = Bean(socket.userData, m);
        const key = `${b.taskstatus}/${b.conditions[0].value}`;
        next[m.id] = key;
        if (prev[m.id] !== undefined && prev[m.id] !== key)
            socket.send(CmdID.task.srefreshtask, require('../../def/task/srefreshtask').default.Marshal({ taskinfo: b }));
    }
    socket.achTaskCache = next;
}
export function Remember(socket: any) {
    socket.achTaskCache = Object.fromEntries(Missions.map(m => { const b = Bean(socket.userData, m); return [m.id, `${b.taskstatus}/${b.conditions[0].value}`]; }));
}

export function InfoBean(user: any) {
    const st = StateOf(user);
    return {
        level: st.level, process: st.process,
        badges: Object.entries(st.badges).map(([id, t]) => [Number(id), BigInt(t)] as [number, bigint]),
        showBadges: [...st.show], unReceiveLevels: [...st.unReceive],
    };
}
export function SendInfo(socket: any, sendType = 1) {
    socket.send(CmdID.task.srefreshachievementinfo, require('../../def/task/srefreshachievementinfo').default.Marshal({ achievement: InfoBean(socket.userData), sendType }));
}

function AddPoints(st: State, n: number) {
    st.process += n;
    while (st.level < MaxLevel) {
        const need = Number(Levels.get(st.level)?.achievePoint) || 0;
        if (!need || st.process < need) break;
        st.process -= need;
        st.level++;
        if (Number(Levels.get(st.level)?.rewardItem)) st.unReceive.push(st.level);
    }
}

// «Получить» в окне достижений (ccommittask)
export async function Commit(socket: any, id: number) {
    const user = socket.userData;
    const m = Missions.find(x => Number(x.id) === Number(id));
    if (!m || Bean(user, m).taskstatus !== Status.FINISHED) return;
    const st = StateOf(user);
    st.committed.push(Number(id));
    const items: [number, number][] = (m.rewarditem || []).map((it: any, i: number) => [Number(it), Number(m.rewardquantity?.[i]) || 0] as [number, number]).filter(([i, n]: any) => i && n > 0);
    const { AddItemInfos } = items.length ? await require('../Item/AddItem').default(socket, items, true) : { AddItemInfos: [] };
    AddPoints(st, Number(m.achievePoint) || 0);
    const newBadge = Number(m.badgeID) && !st.badges[m.badgeID];
    if (newBadge) st.badges[m.badgeID] = Date.now();
    Check(socket);
    socket.send(CmdID.task.staskaward, require('../../def/task/staskaward').default.Marshal({
        gold: items.filter(([i]) => i === MANA).reduce((a, [, n]) => a + n, 0), itemList: (AddItemInfos || []).filter((x: any) => x.id !== MANA),
    }));
    SendInfo(socket, newBadge ? 2 : 1);
    console.log(`[Достижения] ${user.PlayerInfo.UserInfo.userid}: ${id} «${m.missionname}», уровень ${st.level} (${st.process})`);
}

export async function LevelAward(socket: any, level: number) {
    const st = StateOf(socket.userData);
    if (!st.unReceive.includes(level)) return;
    const rec = Levels.get(level);
    st.unReceive = st.unReceive.filter(l => l !== level);
    if (rec?.rewardItem && rec.itemNum) await require('../Item/AddItem').default(socket, [[Number(rec.rewardItem), Number(rec.itemNum)]]);
    socket.send(CmdID.task.sreceiveachievelevelaward, require('../../def/task/sreceiveachievelevelaward').default.Marshal({ level }));
}

export function SetShowBadges(socket: any, badges: number[]) {
    const st = StateOf(socket.userData);
    st.show = badges.map(Number).filter(b => st.badges[b]);
    socket.send(CmdID.task.saddbadges, require('../../def/task/saddbadges').default.Marshal({ badges: [...st.show] }));
}

// Счётчики из полученных предметов (AddItem)
export function OnItems(socket: any, items: [number, number][]) {
    const user = socket?.userData;
    if (!user?.PlayerInfo) return;
    for (const [id, n] of items) {
        if (n <= 0) continue;
        if (id === MANA) Count(user, 'mana', n);
        else if (id === FRIEND_PT) Count(user, 'friendPoints', n);
        else if (id === FURNITURE_COIN) Count(user, 'furnitureCoin', n);
    }
}
