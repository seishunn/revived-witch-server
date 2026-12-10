// The Broken Lands (破碎之境, «Осколки») — как ждёт игра (dialog/mainline/fragment, battleType SHATTERED = 2):
//  • Неделя — с понедельника 04:00 (как Evil Return - Rebirth). Каждую неделю — 4 зоны из cfragmentlevelcfg:
//    чётные недели 101–104, нечётные 201–204 (два набора в таблице). cgetshatteredzonesinfo →
//    sgetshatteredzonesinfo {zones: [{zoneIndex: id зоны, normalRewards, firstPassRewards, LineupsRecords, thisWeekState}],
//    zonesClearReward — награда за все 4, reloadInfoTime — когда новая неделя (мс)}.
//  • Бой: cbattlestart {battleType 2, id — номер зоны 1–4, lineup {место: кукла}} — бой cfragmentlevelcfg.battleID,
//    стоит spirit энергии. Куклы, которыми пройдена зона, на этой неделе в других зонах не участвуют.
//  • Победа: зона пройдена (thisWeekState 1, отряд запоминается в LineupsRecords), награда за зону; за первое в жизни
//    прохождение зоны — ещё и первая награда. Все 4 — sgetshatteredzonesclear {clearRewards} и награда за все.
//  • Награды: таблицы наград (rewardID / rewardFirstID) были только на сервере игры, в клиенте их нет — ниже
//    подобраны из предметов игры (мана, контракты навыков, души, дух-камни); их можно поменять здесь.
// Хранится: PlayerInfo.UserInfo.broken = { week, zones: {1–4: {roles: [[место, кукла]], time}}, firstPass: [id зон], clearGot }.
import { CmdID } from '../../CmdID';
import ZoneCfg from '../../excel/dungeonselect/cfragmentlevelcfg.json';

const Zones = new Map<number, any>((Object.values((ZoneCfg as any).Data) as any[]).map(r => [Number(r.id), r]));
const MANA = 35002, SOULS = 35008;
// награда за зону (по номеру 1–4) — каждую неделю
const NORMAL: Record<number, [number, number][]> = {
    1: [[MANA, 30000], [74001, 2]], 2: [[MANA, 40000], [74001, 3]],
    3: [[MANA, 50000], [74002, 1]], 4: [[MANA, 60000], [74002, 2]],
};
// за первое прохождение зоны
const FIRST: Record<number, [number, number][]> = { 1: [[SOULS, 50]], 2: [[SOULS, 60]], 3: [[SOULS, 80]], 4: [[SOULS, 100]] };
// за все 4 зоны недели
const CLEAR_ALL: [number, number][] = [[79002, 20], [74002, 3]];

const Week = () => require('./BossRush').WeekNow();
const ZoneId = (week: number, idx: number) => (week % 2 ? 200 : 100) + idx;

interface Run { roles: [number, number][]; time: number }
interface State { week: number; zones: Record<string, Run>; firstPass: number[]; clearGot: number }
export function StateOf(user: any): State {
    const u = user.PlayerInfo.UserInfo;
    if (!u.broken || typeof u.broken !== 'object') u.broken = {};
    const b = u.broken, w = Week();
    if (!Array.isArray(b.firstPass)) b.firstPass = [];
    if (b.week !== w.idx) Object.assign(b, { week: w.idx, zones: {}, clearGot: 0 });
    if (!b.zones || typeof b.zones !== 'object') b.zones = {};
    return b;
}
export const ZoneOf = (user: any, idx: number) => Zones.get(ZoneId(StateOf(user).week, Number(idx)));

function Info(user: any) {
    const st = StateOf(user);
    const zones = [1, 2, 3, 4].map(i => {
        const id = ZoneId(st.week, i), run = st.zones[i];
        return {
            zoneIndex: id, normalRewards: NORMAL[i] || [],
            firstPassRewards: st.firstPass.includes(id) ? [] : FIRST[i] || [],
            LineupsRecords: run ? [{ roles: run.roles, time: run.time }] : [],
            thisWeekState: run ? 1 : 0,
        };
    });
    return { zones, zonesClearReward: CLEAR_ALL, reloadInfoTime: BigInt(Week().end) };
}
export function SendInfo(socket: any) {
    socket.send(CmdID.activity.sgetshatteredzonesinfo, require('../../def/activity/sgetshatteredzonesinfo').default.Marshal(Info(socket.userData) as any));
}

// куклы, которыми уже пройдены другие зоны этой недели
const UsedRoles = (st: State, except: number) => new Set(Object.entries(st.zones).filter(([i]) => Number(i) !== except).flatMap(([, r]) => r.roles.map(([, k]) => k)));

// cbattlestart (battleType 2): проверка, энергия, отряд для боя. Возвращает { battleId, sceneId, lineup } или null.
export async function BattleStart(socket: any, idx: number, lineup: [number, number][]) {
    const user = socket.userData, st = StateOf(user), cfg = ZoneOf(user, idx);
    if (!cfg) return null;
    if (st.zones[idx]) { console.log(`[Осколки] зона ${idx} уже пройдена`); return null; }
    const have = new Set((user.PlayerInfo.Roles || []).map((r: any) => Number(r.id)));
    const used = UsedRoles(st, idx);
    const roles = (lineup || []).map(([p, k]) => [Number(p), Number(k)] as [number, number]).filter(([, k]) => have.has(k) && !used.has(k)).slice(0, 3);
    if (!roles.length) { console.log(`[Осколки] зона ${idx}: нет свободных кукол`); return null; }
    const cost = Number(cfg.spirit) || 0;
    if (cost > 0) {
        const Spirit = require('../Spirit/Spirit');
        Spirit.UpdateSpirit(user);
        if ((Number(user.PlayerInfo.SpiritInfo?.spirit) || 0) < cost) {
            socket.send(CmdID.notify.ssendmsgnotify, require('../../def/notify/ssendmsgnotify').default.Marshal({ msgId: 100013, parameters: [] } as any));
            return null;
        }
        Spirit.AddSpirit(user, -cost);
        await require('../../../server/import/item/sresspirit').default(socket);
    }
    socket.brokenRun = { idx, roles, week: st.week };
    return { battleId: Number(cfg.battleID), sceneId: Number(cfg.sceneID), roles };
}

// cbattleend (battleType 2): награды — в окно итогов боя
export async function BattleEnd(socket: any, won: boolean): Promise<[number, number][]> {
    const user = socket.userData, run = socket.brokenRun, st = StateOf(user);
    socket.brokenRun = null;
    if (!won || !run || run.week !== st.week || st.zones[run.idx]) return [];
    st.zones[run.idx] = { roles: run.roles, time: Math.floor(Date.now() / 1000) };
    const id = ZoneId(st.week, run.idx);
    const items: [number, number][] = [...(NORMAL[run.idx] || [])];
    if (!st.firstPass.includes(id)) { st.firstPass.push(id); items.push(...(FIRST[run.idx] || [])); }
    try { require('../User/Achievement').Count(user, 'broken'); } catch {}
    if ([1, 2, 3, 4].every(i => st.zones[i]) && !st.clearGot) {
        st.clearGot = 1;
        const { AddItemInfos } = await require('../Item/AddItem').default(socket, CLEAR_ALL, true);
        socket.send(CmdID.activity.sgetshatteredzonesclear, require('../../def/activity/sgetshatteredzonesclear').default.Marshal({ clearRewards: AddItemInfos || [] } as any));
    }
    console.log(`[Осколки] ${user.PlayerInfo.UserInfo.userid}: зона ${run.idx} (${id}) пройдена, куклы ${run.roles.map(([, k]: any) => k).join(',')}`);
    return items;
}
// отряд текущего боя — для опыта кукол в итогах
export const BattleLineup = (socket: any) => socket.brokenRun ? { roles: socket.brokenRun.roles } : null;
