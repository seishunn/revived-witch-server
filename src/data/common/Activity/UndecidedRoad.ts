// «Path Not Taken» (未定之路, undecidedroad) — как ждёт игра (dialog/mainline/undecidedroad/*, DM/BM_UndecidedRoad):
//  • Сезон — неделя (cweidingtimeconfig: 50 сезонов по кругу, type — набор боссов 1/2/3 из cweidingbattleconfig).
//    В сезоне: недельный босс (battletype 1) и каждый день свой дневной (battletype 2, по порядку номеров).
//  • copenundecidedroad → sopenundecidedroad: battleIds {100: недельный, d+1: босс дня d}, day = сегодняшний день + 1
//    (клиент показывает «Day (day-1)»), challenge {1: недельный, 2: сегодняшний дневной} — лучший счёт и число попыток,
//    leftTime — мс до конца сезона.
//  • Бой: cconfirmentries {battleType 0 тренировка / 1 неделя / 2 день, battleId, entries} → sconfirmentries {score —
//    сумма бонусов выбранных условий}. Счёт боя = points босса + бонусы. Попытки: weekfreetime / dayfreetime бесплатно,
//    дальше weekPhysical / dayPhysical энергии (cweidingexertion). Тренировка (copentrain, cweidingtestbattleconfig) —
//    бесплатно и без записи.
//  • Общий счёт сезона = лучший счёт недельного + сумма лучших счетов дневных. Награды (cweidingcollect) —
//    copenrewardlist → sopenrewardlist, creceivereward {rewardId, 0 = все} → sreceivereward {rewardIds}.
//  • Записи: ccheckchallengerecord {battleType 3 = сезон} → scheckchallengerecord {100: лучший недельный, d+1: лучший дня d};
//    для отдельного босса (1 / 2) — {0: лучший, 1: последний}.
// Данные игрока — UserInfo.undr (UserInfo сохраняется целиком).
import { CmdID } from '../../CmdID';
import CBattle from '../../excel/dungeonselect/cweidingbattleconfig.json';
import CTest from '../../excel/dungeonselect/cweidingtestbattleconfig.json';
import CTime from '../../excel/dungeonselect/cweidingtimeconfig.json';
import CCollect from '../../excel/dungeonselect/cweidingcollect.json';
import CExertion from '../../excel/dungeonselect/cweidingexertion.json';
import CEntry from '../../excel/dungeonselect/centryconfig.json';

const rows = (t: any) => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data)) as any[];
const Battles = rows(CBattle).sort((a, b) => a.id - b.id);
const Tests = rows(CTest).sort((a, b) => a.id - b.id);
const Times = rows(CTime).sort((a, b) => a.id - b.id);
const Collect = rows(CCollect).sort((a, b) => a.id - b.id);
const Exertion = rows(CExertion)[0] || { weekfreetime: 10, weekPhysical: 10, dayfreetime: 5, dayPhysical: 10 };
const Entries = new Map<number, any>(rows(CEntry).map(r => [Number(r.id), r]));

export const MODE = { TRAIN: 0, WEEK: 1, DAILY: 2, SEASON: 3 };
const DAY = 24 * 3600 * 1000;
const WEEK = 7 * DAY;
const SEASON_START = new Date(2021, 8, 13, 4).getTime(); // понедельник, 04:00

// ---------- сезон ----------
export function SeasonNow(t = Date.now()) {
    const idx = Math.max(0, Math.floor((t - SEASON_START) / WEEK));
    const start = SEASON_START + idx * WEEK;
    const cfg = Times[idx % Times.length];
    const type = Number(cfg?.type) || 1;
    const week = Battles.find(b => b.type === type && b.battletype === 1);
    const dailies = Battles.filter(b => b.type === type && b.battletype === 2);
    const day = Math.min(7, Math.floor((t - start) / DAY) + 1);             // 1…7
    return { idx, seasonId: Number(cfg?.id) || 1, type, start, end: start + WEEK, day, week, dailies };
}
type Season = ReturnType<typeof SeasonNow>;
// босс дня d (1…); дневных боссов 6, в 7-й день — снова последний
const DailyOf = (s: Season, d: number) => s.dailies[Math.min(d, s.dailies.length) - 1];

// ---------- игрок ----------
interface Rec { score: number; time: number; passTime: number; roleIdList: number[]; roleLvList: number[]; roleBreakList: number[]; roleSkinList: number[]; runeLevelList: number[] }
interface Run { battleId: number; times: number; best: Rec | null; last: Rec | null }
interface State { season: number; week: Run; days: Record<string, Run>; received: number[] }
const NewRun = (battleId: number): Run => ({ battleId, times: 0, best: null, last: null });

export function StateOf(user: any, s: Season = SeasonNow()): State {
    const u = user.PlayerInfo.UserInfo;
    if (!u.undr || typeof u.undr !== 'object' || u.undr.season !== s.idx)
        u.undr = { season: s.idx, week: NewRun(Number(s.week?.id) || 0), days: {}, received: [] };
    const st: State = u.undr;
    const today = DailyOf(s, s.day);
    if (today && !st.days[s.day]) st.days[s.day] = NewRun(Number(today.id));
    return st;
}
export function TotalScore(st: State) {
    let total = st.week.best?.score || 0;
    for (const d of Object.values(st.days)) total += d.best?.score || 0;
    return total;
}

const def = (mod: string, n: string) => require(`../../def/${mod}/${n}`).default;
const Send = (socket: any, mod: string, name: string, data: any) => socket.send((CmdID as any)[mod][name], def(mod, name).Marshal(data));
const Uid = (user: any) => Number(user?.PlayerInfo?.UserInfo?.userid) || 0;
const Info = (user: any) => {
    const a = user.ActivityInfo || (user.ActivityInfo = {});
    if (!a.undrChallengeInfo) a.undrChallengeInfo = { entries: 0, score: 0, buffs: [] };
    return a.undrChallengeInfo;
};
const ChallengeInfo = (run: Run) => ({ battleId: run.battleId, score: run.best?.score || 0, battleTimes: run.times });

// ---------- окна ----------
export function Open(socket: any) {
    const s = SeasonNow();
    const st = StateOf(socket.userData, s);
    const battleIds: [number, number][] = [[100, Number(s.week?.id) || 0]];
    for (let d = 1; d <= s.day; d++) { const b = DailyOf(s, d); if (b) battleIds.push([d + 1, Number(b.id)]); }
    const challenge: [number, any][] = [[MODE.WEEK, ChallengeInfo(st.week)]];
    if (st.days[s.day]) challenge.push([MODE.DAILY, ChallengeInfo(st.days[s.day])]);
    Send(socket, 'activity', 'sopenundecidedroad', {
        seasonId: s.seasonId, totalScore: TotalScore(st), leftTime: BigInt(Math.max(0, s.end - Date.now())),
        battleIds, day: s.day + 1, challenge,
    });
}

export function OpenTrain(socket: any) {
    const s = SeasonNow();
    const ids = new Set([s.week, ...s.dailies].filter(Boolean).map(b => Number(b.id)));
    const list = Tests.filter(t => ids.has(Number(t.id)));
    Send(socket, 'activity', 'sopentrain', { trainsInfo: (list.length ? list : Tests.slice(0, 4)).map(t => ({ battleId: Number(t.id), score: 0, battleTimes: 0 })) });
}

export function RewardList(socket: any) {
    const s = SeasonNow();
    const st = StateOf(socket.userData, s);
    Send(socket, 'activity', 'sopenrewardlist', { receiveAward: [...st.received], maxContinueId: 0, score: TotalScore(st), endTime: BigInt(s.end) });
}

export async function TakeReward(socket: any, rewardId: number) {
    const st = StateOf(socket.userData);
    const total = TotalScore(st);
    const ids = (rewardId > 0 ? Collect.filter(c => Number(c.id) === rewardId) : Collect)
        .filter(c => Number(c.collectrequirenum) <= total && !st.received.includes(Number(c.id)));
    if (!ids.length) return;
    const items = new Map<number, number>();
    for (const c of ids) {
        st.received.push(Number(c.id));
        (c.collectbonus || []).forEach((it: any, i: number) => items.set(Number(it), (items.get(Number(it)) || 0) + Number(c.collectbonusnum?.[i] || 0)));
    }
    Send(socket, 'activity', 'sreceivereward', { rewardIds: ids.map(c => Number(c.id)) });
    await require('../Item/AddItem').default(socket, [...items.entries()].filter(([, n]) => n > 0));
    console.log(`[Path Not Taken] ${Uid(socket.userData)}: награды за счёт ${ids.map(c => c.id).join(',')}`);
}

const RecOut = (r: Rec | null) => r ? {
    score: r.score, time: BigInt(r.time), roleIdList: r.roleIdList, roleLvList: r.roleLvList,
    roleBreakList: r.roleBreakList, roleSkinList: r.roleSkinList, runeLevelList: r.runeLevelList,
} : null;

export function CheckRecord(socket: any, battleType: number, battleId: number) {
    const s = SeasonNow();
    const st = StateOf(socket.userData, s);
    const record: [number, any][] = [];
    if (battleType === MODE.SEASON) {
        if (st.week.best) record.push([100, RecOut(st.week.best)]);
        for (const [d, run] of Object.entries(st.days)) if (run.best) record.push([Number(d) + 1, RecOut(run.best)]);
    } else {
        const run = battleType === MODE.WEEK ? st.week : (Object.values(st.days).find(r => r.battleId === battleId) || st.days[s.day]);
        if (run?.best) record.push([0, RecOut(run.best)]);   // HIGHEST
        if (run?.last) record.push([1, RecOut(run.last)]);   // LATEST
    }
    Send(socket, 'activity', 'scheckchallengerecord', { battleType, record });
}

// ---------- бой ----------
// cconfirmentries: проверка условий, счёт бонусов, баффы для боя
export function ConfirmEntries(socket: any, battleType: number, battleId: number, entries: number[]) {
    const info = Info(socket.userData);
    const cfg = battleType === MODE.TRAIN ? Tests.find(t => Number(t.id) === battleId) : Battles.find(b => Number(b.id) === battleId);
    const allowed = battleType === MODE.TRAIN ? null : new Set((cfg?.entryId || []).map(Number));
    const ids = [...new Set(entries.map(Number))];
    const bad = !cfg || ids.some(id => !Entries.has(id) || (allowed && !allowed.has(id)));
    if (bad) {
        console.log(`[Path Not Taken] ${Uid(socket.userData)}: неверные условия ${battleType}/${battleId}: ${entries.join(',')}`);
        Object.assign(info, { mode: -1, battleId: 0, score: 0, buffs: [], entries: 0 });
        Send(socket, 'activity', 'sconfirmentries', { score: -1 });
        return;
    }
    const bonus = ids.reduce((a, id) => a + (Number(Entries.get(id).bonusPoints) || 0), 0);
    Object.assign(info, {
        mode: battleType, battleId, score: bonus, entries: 0,
        buffs: ids.map(id => ({ id: parseInt(Entries.get(id).buffid), num: 1 })).filter(b => b.id),
    });
    Send(socket, 'activity', 'sconfirmentries', { score: bonus });
}

// cbattlestart (battleType 9): попытка и энергия. false — бой не начинать.
export async function BattleStart(socket: any, battleId: number): Promise<boolean> {
    const info = Info(socket.userData);
    if (info.battleId !== battleId) Object.assign(info, { mode: MODE.TRAIN, battleId, score: 0, buffs: [] });
    if (info.mode !== MODE.WEEK && info.mode !== MODE.DAILY) return true;
    const s = SeasonNow();
    const st = StateOf(socket.userData, s);
    const run = info.mode === MODE.WEEK ? st.week : st.days[s.day];
    if (!run || run.battleId !== battleId) { info.mode = MODE.TRAIN; return true; }   // сезон/день сменился — как тренировка
    const free = info.mode === MODE.WEEK ? Exertion.weekfreetime : Exertion.dayfreetime;
    const cost = run.times >= free ? Number(info.mode === MODE.WEEK ? Exertion.weekPhysical : Exertion.dayPhysical) || 0 : 0;
    if (cost > 0) {
        const Spirit = require('../Spirit/Spirit');
        Spirit.UpdateSpirit(socket.userData);
        if ((Number(socket.userData.PlayerInfo.SpiritInfo?.spirit) || 0) < cost) {
            Send(socket, 'notify', 'ssendmsgnotify', { msgId: 100013, parameters: [] });
            return false;
        }
        Spirit.AddSpirit(socket.userData, -cost);
        await require('../../../server/import/item/sresspirit').default(socket);
    }
    run.times++;
    return true;
}

// cbattleend: запись результата. Возвращает счёт боя (0 — не засчитан).
export function BattleEnd(socket: any, battleId: number, won: boolean, roles: any, passTime: number): number {
    const info = Info(socket.userData);
    const mode = info.battleId === battleId ? info.mode : MODE.TRAIN;
    const bonus = Number(info.score) || 0;
    Object.assign(info, { mode: -1, battleId: 0, score: 0, buffs: [] });
    if (!won || (mode !== MODE.WEEK && mode !== MODE.DAILY)) return 0;
    const s = SeasonNow();
    const st = StateOf(socket.userData, s);
    const run = mode === MODE.WEEK ? st.week : Object.values(st.days).find(r => r.battleId === battleId && r === st.days[s.day]);
    if (!run || run.battleId !== battleId) return 0;
    const cfg = Battles.find(b => Number(b.id) === battleId);
    const rec: Rec = {
        score: (Number(cfg?.points) || 0) + bonus, time: Date.now(), passTime,
        roleIdList: [...roles.roleIdList], roleLvList: [...roles.roleLvList], roleBreakList: [...roles.roleBreakList],
        roleSkinList: [...roles.roleSkinList], runeLevelList: [...roles.runeLevelList],
    };
    run.last = rec;
    if (!run.best || rec.score > run.best.score || (rec.score === run.best.score && passTime < run.best.passTime)) run.best = rec;
    console.log(`[Path Not Taken] ${Uid(socket.userData)}: ${mode === MODE.WEEK ? 'неделя' : 'день ' + s.day} бой ${battleId} — ${rec.score}, всего ${TotalScore(st)}`);
    return rec.score;
}

// ---------- рейтинг (day: 100 — недельный, d+1 — босс дня d) ----------
export function RankingEntries(day: number) {
    const s = SeasonNow();
    const pool = require('../../../index').default.AccountData as Record<string, any>;
    const F = require('../Friends/Friends');
    const out: { user: any; rec: Rec }[] = [];
    for (const acc of Object.keys(pool)) {
        const id = pool[acc]?.PlayerInfo?.UserInfo?.userid;
        if (id === undefined) continue;
        const user = F.FindUser(id) || pool[acc];
        const st = user.PlayerInfo.UserInfo.undr;
        if (!st || st.season !== s.idx) continue;
        const run: Run | undefined = day === 100 ? st.week : st.days?.[day - 1];
        if (run?.best) out.push({ user, rec: run.best });
    }
    out.sort((a, b) => b.rec.score - a.rec.score || a.rec.passTime - b.rec.passTime);
    return out;
}
