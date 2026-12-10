// Событие «Halloween Carnival» (EN 2022-10-31 – 11-21): баннер 125, событие 40001. В клиенте это движок
// китайской годовщины (папки anniversary / anniversarypackage, DM_Anniversary / BM_Anniversary).
//
// Что ждёт клиент (разобрано по lua-коду клиента 0.2.2):
//   окно события (баннер 125) — 3 вкладки: «Главная» (кнопка Go: первый раз — сценка, canniversarydramapass),
//   «Задания» (задания за тыквы + награды за очки, нужен sopenanniversarydraw с leftTime > 0), «Магазин» (№47).
//   карта этапов: 2 сложности (Easy / Hard). Список этапов присылает сервер сам (sgetactivitybattlelist) —
//   клиент его не просит, только по таймеру time2NextPeriod (открытие Hard).
//   Этап: UNCLEAR → сценка до боя (cactivitydramapassed BEFORE) → BEFORE_CLEAR → бой (cbattlestart 15)
//     → победа: CLEAR (если есть сценка после боя, клиент показывает её сразу после боя — статус CLEAR должен
//       прийти ДО sbattleend) → cactivitydramapassed AFTER → PASSED. Без сценки после боя — сразу PASSED.
//   Следующий этап открывается, когда пройден (PASSED) этап из unlockCondition.
//   Боссы: 40001408 / 40001416 — «ежедневный вызов»: здоровье в % (lefthp) общее на день, сброс в 04:00;
//     40001417 / 40001418 — «повтор» босса (Hard открывается прохождением 417), у него ступень сложности bossLevel.
//   Кнопки карты: «Припасы» (canniversarysupply / cfetchanniversarysupply — 2 раза в день по 30 энергии),
//     «Задания» (task.cactivitytasks 8: 2 задания дня «выиграть 3 боя на этапе» + накопительная награда
//     за 15 выполненных — staskfinishprogress / cfetchtaskfinishaward), «Магазин» (44 Easy, 45 Hard).
//
// Таблицы — из клиента EN (client_halloween.json, tools/export_halloween.py): в data/excel лежат китайские,
// там другие дни и 202 задания вместо 30.
//
// Чего нет в клиенте и выбрано здесь (на оригинальном сервере не сохранилось):
//   - дни события считаются от начала баннера 125 в панели (без даты — от первого входа игрока);
//     задания дня идут по кругу из 15 дней таблицы, припасы — из 14;
//   - Hard открывается через settings.events.halloween.hardAfterDays дней (по умолчанию 7, как в таблице
//     сложностей: Hard на неделю позже Easy);
//   - энергия списывается в начале боя;
//   - ежедневный босс: каждый бой с полным здоровьем, урон за день копится (cbattleend.totalDamage);
//     победа — босс повержен до 04:00, награда — sureDrop этапа;
//   - «повтор» босса: каждая победа поднимает ступень (до maxStage), сила монстров не меняется;
//   - тыквы (35075) за задания — очки на шкале наград (score), в сумку не кладутся (у предмета maxNum = 1);
//   - случайная добыча этапа (mayDrop) — по 50%;
//   - магазин №47 «Trick or Treat» (леденец, Candy Pack, наряд недели, Doll Pack) — см. HalloweenPacks.ts.
import { CmdID } from '../../CmdID';
import AddItem from '../Item/AddItem';
import Data from './client_halloween.json';
import { IsEventOpen, LeftMs, GetEvents } from './Events';

export const ACTIVITY_ID = 40001;
export const BANNER = 125;
export const BATTLE_TYPE = 15; // CBattleStart.ANNIVERSARY
export const TASKS_DAILY = 8;  // CActivityTasks.ANNIVERSARY
export const TASKS_DRAW = 9;   // CActivityTasks.ANNIVERSARY_DRAW
export const SHOP_EASY = 44, SHOP_HARD = 45, SHOP_PACKAGE = 47;
export const CANDY = 35071, DESSERT = 35072, PUMPKIN = 35075;
const SPIRIT = 35003;

const ST = { LOCK: 0, UNSTART: 1, UNCLEAR: 2, CLEAR: 3, PASSED: 4, BEFORE_CLEAR: 5 };
const TS = { COMMITED: 1, FINISHED: 3, PROCESSING: 4 };
const AW = { LOCKED: 0, UNLOCKED: 1, FETCHED: 2 };
const DAY = 86400000, RESET_HOUR = 4;

const D: any = Data;
const Levels = new Map<number, any>(D.levels.map((l: any) => [l.id, l]));
const LevelIds: number[] = D.levels.map((l: any) => l.id).sort((a: number, b: number) => a - b);
const Boost = new Map<number, any>(D.bossBoost.map((b: any) => [b.id, b]));
const Pairs = (ids: number[] = [], nums: number[] = []): [number, number][] =>
    ids.map((id, i) => [Number(id), Number(nums[i]) || 0] as [number, number]).filter(([id, n]) => id && n > 0);
const IsDailyBoss = (l: any) => Number(l?.bosslevelornot) === 1;
// лимит боя с ежедневным боссом (сек) — клиент берёт его из sbattlestart.battleDuration, табло — из canniversaryspecialcfg[3]
export function DailyBossDuration(id: number) { return IsDailyBoss(Levels.get(Number(id))) ? 60 : 0; }
const IsMemoryBoss = (l: any) => Number(l?.bosslevelornot) === 2;

// задания за тыквы: endevent -> что считаем и сколько нужно (по тексту задания в таблице)
const DRAW_GOAL: Record<number, [string, number]> = {
    9: ['spirit', 1000], 10: ['spirit', 2000], 11: ['spirit', 3000],
    14: ['supply', 2], 17: ['supply', 5], 18: ['supply', 10],
    15: ['candy', 500], 19: ['candy', 1000], 20: ['candy', 2000],
    16: ['dessert', 500], 21: ['dessert', 1000], 22: ['dessert', 2000],
};

export function Settings(): any { return (GetEvents() as any).halloween || {}; }
export function HardAfterDays(): number {
    const n = Number(Settings().hardAfterDays);
    return Number.isFinite(n) && n >= 0 ? n : 7;
}

// ---------- состояние игрока: PlayerInfo.UserInfo.halloween ----------
export interface HalloweenState {
    key: number;            // начало события (сек); сменилось — событие запущено заново, прогресс сбрасывается
    since: number;          // первый вход в событие (мс) — если у события нет даты начала
    levels: Record<string, number>;   // этап -> статус
    first: number[];        // этапы, за которые получена награда первой победы
    bossLv: Record<string, number>;   // «повтор» босса -> ступень
    drama: number;          // 1 — первая сценка события просмотрена
    day: number;            // день (номер суток с 04:00), к которому относятся поля ниже
    bossHp: Record<string, number>;   // ежедневный босс -> здоровье, %
    bossDmg: Record<string, number>;  // ежедневный босс -> урон за день (ед. здоровья): следующий бой начинается с остатком
    wins: Record<string, number>;     // победы на этапе за день
    dailyDone: number[];    // сданные сегодня задания дня
    dailyCount: number;     // всего сдано заданий дня (накопительная награда)
    cumFetched: number;
    supplyGot: string[];    // «день:номер» полученных припасов
    supplyCount: number;
    spent: { spirit: number; candy: number; dessert: number };
    drawDone: number[];     // сданные задания за тыквы
    score: number;          // тыквы
    awards: number[];       // полученные награды за тыквы
    lastLineup: number;
    best: Record<string, BossRec>;    // «повтор» босса -> лучший заход (рейтинг)
}
// лучший заход «повтора» босса: ступень, время боя (мс), команда — как у Phantom Mirror of Stars
export interface BossRec { difficulty: number; passTime: number; time: number; roleIdList: number[]; roleLvList: number[]; roleBreakList: number[]; roleSkinList: number[]; runeLevelList: number[] }

function EventKey(): number { return Number(GetEvents().events?.[BANNER]?.start) || 0; }

export function GetState(user: any): HalloweenState {
    const info = user.PlayerInfo.UserInfo;
    const key = EventKey();
    if (!info.halloween || typeof info.halloween !== 'object' || info.halloween.key !== key) info.halloween = { key, since: Date.now() };
    const s = info.halloween;
    for (const k of ['levels', 'bossLv', 'bossHp', 'bossDmg', 'wins', 'best']) if (!s[k] || typeof s[k] !== 'object') s[k] = {};
    for (const k of ['first', 'dailyDone', 'supplyGot', 'drawDone', 'awards']) if (!Array.isArray(s[k])) s[k] = [];
    for (const k of ['drama', 'day', 'dailyCount', 'cumFetched', 'supplyCount', 'score', 'lastLineup']) if (!Number.isFinite(s[k])) s[k] = 0;
    if (!Number.isFinite(s.since)) s.since = Date.now();
    if (!s.spent || typeof s.spent !== 'object') s.spent = { spirit: 0, candy: 0, dessert: 0 };
    const today = DayKey(Date.now());
    if (s.day !== today) { s.day = today; s.bossHp = {}; s.bossDmg = {}; s.wins = {}; s.dailyDone = []; }
    return s;
}

// ---------- время ----------
const TzMs = (t: number) => -new Date(t).getTimezoneOffset() * 60000;
// номер суток, которые начинаются в 04:00 по времени сервера
export function DayKey(t: number) { return Math.floor((t + TzMs(t) - RESET_HOUR * 3600000) / DAY); }
// начало суток (04:00) с этим номером, мс
function DayStart(key: number) { const t = key * DAY + RESET_HOUR * 3600000; return t - TzMs(t); }
function StartMs(s: HalloweenState) { return EventKey() ? EventKey() * 1000 : s.since; }
// какой по счёту день события (0 — первый)
export function DayIndex(s: HalloweenState, now = Date.now()) { return Math.max(0, DayKey(now) - DayKey(StartMs(s))); }
function NextReset(now = Date.now()) { return DayStart(DayKey(now) + 1) - now; }
function HardOpenAt(s: HalloweenState) { return DayStart(DayKey(StartMs(s)) + HardAfterDays()); }

// ---------- этапы ----------
function Status(s: HalloweenState, id: number) { return Number(s.levels[id]) || ST.UNCLEAR; }
function Available(s: HalloweenState, id: number, now = Date.now()) {
    const l = Levels.get(id);
    if (!l) return false;
    if (Number(l.difficulty) === 2 && now < HardOpenAt(s)) return false;
    const c = Number(l.unlockCondition) || 0;
    return c === 0 || Status(s, c) === ST.PASSED;
}
function ItemInfos(items: [number, number][]) {
    return items.map(([id, n]) => ({ gain: 0, id, itemtype: 1, bagtype: 1, number: n, delTime: [] as bigint[] }));
}
function Node(s: HalloweenState, id: number, now = Date.now()) {
    const l = Levels.get(id);
    return {
        id, status: Status(s, id), level: Number(l.suggestlevel) || 1, battletype: Number(l.difficulty), spirit: Number(l.spirit) || 0,
        firstItems: ItemInfos(Pairs(l.firstItems, l.firstItemNums)),
        normalItems: ItemInfos(Pairs(l.sureDropItems, l.sureDropItemsNums)),
        randItems: ItemInfos(Pairs(l.mayDropItems, l.mayDropItemsNums)),
        first: s.first.includes(id) ? 1 : 0,
        bossLevel: IsMemoryBoss(l) ? BossStage(s, id) : 0,
        lefttime: BigInt(IsDailyBoss(l) ? NextReset(now) : 0),
        lefthp: BigInt(IsDailyBoss(l) ? BossHp(s, id) : 0),
    };
}
function BossHp(s: HalloweenState, id: number) { const v = s.bossHp[id]; return v === undefined ? 100 : Math.max(0, Math.min(100, Number(v) || 0)); }
function BossStage(s: HalloweenState, id: number) { return Math.max(1, Number(s.bossLv[id]) || 1); }
export function OpenLevels(s: HalloweenState, now = Date.now()) { return LevelIds.filter(id => Available(s, id, now)); }

export function SendBattleList(socket: any) {
    const s = GetState(socket.userData);
    const now = Date.now();
    const SGet = require('../../def/battle/sgetactivitybattlelist').default;
    SGet.DefaultData.battleNodes = [];
    socket.send(CmdID.battle.sgetactivitybattlelist, SGet.Marshal({
        activityId: ACTIVITY_ID,
        time2NextPeriod: BigInt(Math.max(0, HardOpenAt(s) - now)),
        battleNodes: OpenLevels(s, now).map(id => Node(s, id, now)),
    }));
}
function SendNodes(socket: any, ids: number[]) {
    if (!ids.length) return;
    const s = GetState(socket.userData);
    const SUpd = require('../../def/battle/supdateactivitybattlelist').default;
    SUpd.DefaultData.battleNodes = [];
    socket.send(CmdID.battle.supdateactivitybattlelist, SUpd.Marshal({ activityId: ACTIVITY_ID, battleNodes: ids.map(id => Node(s, id)) }));
}
// поменять статус этапа; вернуть этапы для supdateactivitybattlelist (сам этап + открывшиеся им)
function SetStatus(s: HalloweenState, id: number, st: number): number[] {
    const before = new Set(OpenLevels(s));
    s.levels[id] = st;
    return [id, ...OpenLevels(s).filter(x => !before.has(x))];
}

// ---------- бой ----------
// Начало боя (cbattlestart 15): проверки и энергия. null — бой нельзя начать.
export async function BattleStart(socket: any, id: number, lineupId: number): Promise<{ battleId: number; sceneId: number } | null> {
    const s = GetState(socket.userData);
    const l = Levels.get(Number(id));
    const deny = (why: string) => { console.log(`[Halloween] бой ${id} отклонён: ${why}`); return null; };
    if (!l) return deny('нет такого этапа');
    if (!IsEventOpen(BANNER)) return deny('событие сейчас не идёт (панель → События)');
    if (!Available(s, l.id)) return deny('этап ещё закрыт');
    const st = Status(s, l.id);
    if (st === ST.UNCLEAR && Number(l.forebattleplot) !== -1) return deny('сначала сценка перед боем');
    if (IsDailyBoss(l) && BossHp(s, l.id) <= 0) return deny('босс сегодня уже повержен');
    const cost = Number(l.spirit) || 0;
    if (cost > 0) {
        const Spirit = require('../Spirit/Spirit');
        Spirit.UpdateSpirit(socket.userData);
        if ((Number(socket.userData.PlayerInfo.SpiritInfo?.spirit) || 0) < cost) return deny('не хватает энергии');
        Spirit.AddSpirit(socket.userData, -cost);
        await require('../../../server/import/item/sresspirit').default(socket);
    }
    if (lineupId && lineupId !== 5001) s.lastLineup = lineupId; // 5001 — отряд автоисследования
    socket.halloweenBattle = { id: l.id, start: Date.now() };
    return { battleId: Number(l.battleid), sceneId: Number(l.battlesceneid) };
}

// Данные боя для GetBattleInfo
export function BattleOf(id: number) {
    const l = Levels.get(Number(id));
    return l ? { battleId: Number(l.battleid), sceneId: Number(l.battlesceneid) } : null;
}

// Конец боя: статус этапа, задания дня, урон боссу. Возвращает награду для окна итогов.
// Обновление этапов уходит здесь же — до sbattleend (клиент сразу после боя проверяет CLEAR для сценки).
export function BattleEnd(socket: any, id: number, won: boolean, totalDamage: number, timeout = false, roles?: any): [number, number][] {
    const s = GetState(socket.userData);
    const l = Levels.get(Number(id));
    const started = socket.halloweenBattle?.id === Number(id) ? Number(socket.halloweenBattle.start) || 0 : 0;
    socket.halloweenBattle = null;
    if (!l) return [];
    // ежедневный босс: время вышло (клиент шлёт BATTLE_SUCCESS_TIMEOUT) — босс жив, урон переносится на следующий заход
    if (IsDailyBoss(l) && timeout) won = false;
    const changed: number[] = [];
    const items: [number, number][] = [];
    if (IsDailyBoss(l) && !won && totalDamage > 0) {
        const total = BossTotalHp(l);
        if (total > 0) {
            s.bossDmg[l.id] = Math.min(total - 1, (Number(s.bossDmg[l.id]) || 0) + totalDamage);
            s.bossHp[l.id] = Math.max(1, Math.ceil((total - s.bossDmg[l.id]) * 100 / total));
            changed.push(l.id);
            console.log(`[Halloween] босс ${l.id}: урон ${totalDamage}, осталось ${total - s.bossDmg[l.id]}/${total} (${s.bossHp[l.id]}%)`);
        }
    }
    if (won) {
        if (!s.first.includes(l.id)) { s.first.push(l.id); items.push(...Pairs(l.firstItems, l.firstItemNums)); }
        if (IsDailyBoss(l)) {
            s.bossHp[l.id] = 0;
            items.push(...Pairs(l.sureDropItems, l.sureDropItemsNums));
        } else if (IsMemoryBoss(l)) {
            const stage = BossStage(s, l.id);
            if (roles && started) RecordBest(s, l.id, stage, Date.now() - started, roles);
            const max = Number(Boost.get(l.id)?.maxStage) || 7;
            s.bossLv[l.id] = Math.min(max, stage + 1);
        } else {
            const bonus = BoostPercent(socket.userData);
            for (const [iid, n] of Pairs(l.sureDropItems, l.sureDropItemsNums))
                items.push([iid, iid === CANDY || iid === DESSERT ? Math.round(n * (100 + bonus) / 100) : n]);
            for (const p of Pairs(l.mayDropItems, l.mayDropItemsNums)) if (Math.random() < 0.5) items.push(p);
        }
        const st = Status(s, l.id);
        if (st !== ST.PASSED) changed.push(...SetStatus(s, l.id, Number(l.afterbattleplot) !== -1 ? ST.CLEAR : ST.PASSED));
        else changed.push(l.id);
        s.wins[l.id] = (Number(s.wins[l.id]) || 0) + 1;
        console.log(`[Halloween] бой ${l.id} выигран (статус ${Status(s, l.id)}), награда ${JSON.stringify(items)}`);
    }
    SendNodes(socket, [...new Set(changed)]);
    if (won) SendDailyTasks(socket);
    return items;
}
function BossMonster(l: any) {
    try {
        const battle = Object.values<any>(require('../../excel/battle/cbattleinfo.json').Data).find(b => Number(b.id) === Number(l.battleid));
        return battle && Object.values<any>(require('../../excel/npc/cmonsterconfig.json').Data).find(x => Number(x.id) === Number(battle.bossID));
    } catch { return null; }
}
// здоровье босса так же, как его шлёт бой (BuildMonsterRight → MonsterHp)
function BossTotalHp(l: any) { const m = BossMonster(l); return m ? Number(require('../Battle/Rewards').MonsterHp(m).hp) || 0 : 0; }
// Бойцы справа (sbattlestart.right): ежедневный босс выходит с остатком здоровья за день
export function ApplyBossHp(user: any, id: number, right: [number, any][]) {
    const l = Levels.get(Number(id));
    if (!l || !IsDailyBoss(l)) return right;
    const dmg = Number(GetState(user).bossDmg[l.id]) || 0, m = BossMonster(l);
    if (dmg <= 0 || !m) return right;
    const HP = 10; // AttrType.HP
    for (const [, f] of right) if (Number(f?.id) === Number(m.id)) {
        const a = (f.attrs || []).find((x: any) => Number(x[0]) === HP);
        if (a) a[1] = Math.max(1, Number(a[1]) - dmg);
    }
    return right;
}
// куклы события в отряде: +20% / +10% конфет и десертов (как пишет окно этапа)
function BoostPercent(user: any) {
    const lineupId = user.BattleInfo?.DungeonInfo?.lineupId;
    const lineup = (user.PlayerInfo?.Lineups || []).find((x: any) => x.id == lineupId);
    const team = new Set<number>((lineup?.roles || []).map(([, r]: any) => Number(r)).filter(Boolean));
    return D.boostRoles.filter((r: any) => team.has(Number(r.roleid))).reduce((a: number, r: any) => a + (Number(r.boostpercentage) || 0), 0);
}

// Сценка до/после боя просмотрена (cactivitydramapassed)
export function DramaPassed(socket: any, dramaType: number, id: number) {
    const s = GetState(socket.userData);
    const l = Levels.get(Number(id));
    if (!l || !Available(s, l.id)) return;
    const st = Status(s, l.id);
    if (dramaType === 1 && st === ST.UNCLEAR) SendNodes(socket, SetStatus(s, l.id, ST.BEFORE_CLEAR));
    else if (dramaType === 2 && st === ST.CLEAR) SendNodes(socket, SetStatus(s, l.id, ST.PASSED));
    else return;
    console.log(`[Halloween] сценка ${dramaType === 1 ? 'до' : 'после'} боя ${l.id} — статус ${Status(s, l.id)}`);
}
// Первая сценка события (кнопка Go на главной вкладке)
export function FirstDramaPassed(socket: any) {
    GetState(socket.userData).drama = 1;
    SendFinishProgress(socket);
}

// автоисследование: только пройденные этапы с полученной наградой первой победы (кнопка «Авто» так и включается)
export function CanAutoExplore(user: any, id: number) {
    const s = GetState(user);
    const l = Levels.get(Number(id));
    return !!l && !IsDailyBoss(l) && !IsMemoryBoss(l) && s.first.includes(l.id) && Status(s, l.id) === ST.PASSED && IsEventOpen(BANNER);
}

// ---------- припасы (2 раза в день по 30 энергии) ----------
function SupplyToday(s: HalloweenState, now = Date.now()) {
    const day = DayIndex(s, now) % 14;
    const start = DayStart(DayKey(now));
    return D.supply.filter((r: any) => r.id === day * 2 + 1 || r.id === day * 2 + 2).map((r: any) => {
        const [h, m] = String(r.missionstart).split(' ')[1].split(':').map(Number);
        const opens = start + ((h - RESET_HOUR + 24) % 24) * 3600000 + (m || 0) * 60000;
        return { r, opens, got: s.supplyGot.includes(`${DayKey(now)}:${r.id}`) };
    });
}
export function SendSupply(socket: any) {
    const s = GetState(socket.userData);
    const now = Date.now();
    const list = SupplyToday(s, now).map(({ r, opens, got }: any) => {
        const status = got ? AW.FETCHED : now >= opens ? AW.UNLOCKED : AW.LOCKED;
        return [r.id, { status, leftTime: BigInt(status === AW.LOCKED ? opens - now : NextReset(now)) }] as [number, any];
    });
    // в описании пакета на сервере значение — число, а у клиента это SupplyInfo { status, leftTime:int64 }
    const W = require('../../../util/buffer/BufferWriter').default;
    const w = new W();
    w.writeCompactInt32(list.length);
    for (const [id, v] of list) { w.writeInt32(id); w.writeInt32(v.status); w.writeInt64(v.leftTime); }
    socket.send(CmdID.activity.sanniversarysupply, w.getBuffer());
}
export async function FetchSupply(socket: any, id: number) {
    const s = GetState(socket.userData);
    const it = SupplyToday(s).find((x: any) => x.r.id === Number(id));
    if (!it || it.got || Date.now() < it.opens || !IsEventOpen(BANNER)) { SendSupply(socket); return; }
    s.supplyGot = s.supplyGot.filter(k => k.startsWith(`${DayKey(Date.now())}:`));
    s.supplyGot.push(`${DayKey(Date.now())}:${it.r.id}`);
    s.supplyCount += 1;
    const n = Number(it.r.itemnum) || 0;
    if (Number(it.r.itemid) === SPIRIT) {
        require('../Spirit/Spirit').AddSpirit(socket.userData, n);
        await require('../../../server/import/item/sresspirit').default(socket);
    } else await AddItem(socket, [[Number(it.r.itemid), n]]);
    console.log(`[Halloween] припасы ${it.r.id}: ${it.r.itemid} ×${n}`);
    SendSupply(socket);
    SyncDraw(socket);
}

// ---------- задания дня (task.cactivitytasks 8) ----------
function DailyToday(s: HalloweenState) {
    const day = DayIndex(s) % 15 + 1;
    return D.dailyTasks.filter((t: any) => t.eventid === day);
}
function DailyInfo(s: HalloweenState, t: any) {
    const need = Number(t.battlecount) || 1, have = Number(s.wins[t.levelid]) || 0;
    const status = s.dailyDone.includes(t.id) ? TS.COMMITED : have >= need ? TS.FINISHED : TS.PROCESSING;
    return { taskid: t.id, taskstatus: status, conditions: [{ conditionIndex: 0, value: Math.min(have, need), destValue: need }], acceptTime: 0n, visitable: 0 };
}
export function SendDailyTasks(socket: any) {
    const s = GetState(socket.userData);
    SendTasks(socket, TASKS_DAILY, DailyToday(s).map((t: any) => DailyInfo(s, t)));
}
async function CommitDaily(socket: any, taskId: number) {
    const s = GetState(socket.userData);
    const t = DailyToday(s).find((x: any) => x.id === Number(taskId));
    if (!t || DailyInfo(s, t).taskstatus !== TS.FINISHED) { SendDailyTasks(socket); return; }
    s.dailyDone.push(t.id);
    s.dailyCount += 1;
    await AddItem(socket, [[Number(t.itemid), Number(t.itemnum) || 1]]);
    console.log(`[Halloween] задание дня ${t.id} сдано (всего ${s.dailyCount})`);
    SendTaskRefresh(socket, TASKS_DAILY, DailyInfo(s, t));
    SendFinishProgress(socket);
}
// накопительная награда (canniversarymissionaward) и «первая сценка просмотрена»
export function SendFinishProgress(socket: any) {
    const s = GetState(socket.userData);
    const a = D.dailyAward[0];
    const status = s.cumFetched ? AW.FETCHED : s.dailyCount >= Number(a.count) ? AW.UNLOCKED : AW.LOCKED;
    const STFP = require('../../def/activity/staskfinishprogress').default;
    socket.send(CmdID.activity.staskfinishprogress, STFP.Marshal({ tasks: [[a.id, { status, num: Math.min(s.dailyCount, Number(a.count)) }]], firstDrama: s.drama ? 1 : 0 }));
}
export async function FetchFinishAward(socket: any, id: number) {
    const s = GetState(socket.userData);
    const a = D.dailyAward.find((x: any) => x.id === Number(id));
    if (a && !s.cumFetched && s.dailyCount >= Number(a.count)) {
        s.cumFetched = 1;
        await AddItem(socket, Pairs(a.Items, a.ItemNums));
        console.log(`[Halloween] накопительная награда ${a.id} получена`);
    }
    SendFinishProgress(socket);
}

// ---------- задания за тыквы (task.cactivitytasks 9) и шкала наград ----------
function DrawValue(s: HalloweenState, t: any) {
    const g = DRAW_GOAL[Number(t.endevent)];
    if (!g) return [0, 1];
    const v = g[0] === 'supply' ? s.supplyCount : Number((s.spent as any)[g[0]]) || 0;
    return [v, g[1]];
}
function DrawInfo(s: HalloweenState, t: any) {
    const [v, need] = DrawValue(s, t);
    const status = s.drawDone.includes(t.id) ? TS.COMMITED : v >= need ? TS.FINISHED : TS.PROCESSING;
    return { taskid: t.id, taskstatus: status, conditions: [{ conditionIndex: 0, value: Math.min(v, need), destValue: need }], acceptTime: 0n, visitable: 0 };
}
export function SendDrawTasks(socket: any) {
    const s = GetState(socket.userData);
    const list = D.drawTasks.map((t: any) => DrawInfo(s, t));
    socket.halloweenDraw = Object.fromEntries(list.map((i: any) => [i.taskid, `${i.taskstatus}:${i.conditions[0].value}`]));
    SendTasks(socket, TASKS_DRAW, list);
}
// после траты энергии / конфет / получения припасов: обновить изменившиеся задания
export function SyncDraw(socket: any) {
    if (!socket || socket.offline || !socket.halloweenDraw || !IsEventOpen(BANNER)) return;
    const s = GetState(socket.userData);
    for (const t of D.drawTasks) {
        const i = DrawInfo(s, t), key = `${i.taskstatus}:${i.conditions[0].value}`;
        if (socket.halloweenDraw[t.id] !== key) { socket.halloweenDraw[t.id] = key; SendTaskRefresh(socket, TASKS_DRAW, i); }
    }
}
async function CommitDraw(socket: any, taskId: number) {
    const s = GetState(socket.userData);
    const t = D.drawTasks.find((x: any) => x.id === Number(taskId));
    if (!t || DrawInfo(s, t).taskstatus !== TS.FINISHED) { SendDrawTasks(socket); return; }
    s.drawDone.push(t.id);
    const add = Pairs(t.rewarditem, t.rewardquantity);
    s.score += add.filter(([id]) => id === PUMPKIN).reduce((a, [, n]) => a + n, 0);
    const other = add.filter(([id]) => id !== PUMPKIN);
    if (other.length) await AddItem(socket, other);
    console.log(`[Halloween] задание ${t.id} сдано, тыкв ${s.score}`);
    SyncDraw(socket);
    SendDraw(socket);
}
function AwardStatus(s: HalloweenState, a: any) {
    if (!Pairs(a.rewardItem, a.rewardQuantity).length) return AW.FETCHED; // пустая точка шкалы (0 очков)
    return s.awards.includes(a.id) ? AW.FETCHED : s.score >= Number(a.rewardNum) ? AW.UNLOCKED : AW.LOCKED;
}
export function SendDraw(socket: any) {
    const s = GetState(socket.userData);
    const SDraw = require('../../def/activity/sopenanniversarydraw').default;
    socket.send(CmdID.activity.sopenanniversarydraw, SDraw.Marshal({
        award: D.drawAwards.map((a: any) => [a.id, AwardStatus(s, a)]),
        score: s.score,
        leftTime: BigInt(LeftMs(BANNER)),
    }));
}
export async function FetchDrawAward(socket: any, awardId: number) {
    const s = GetState(socket.userData);
    const a = D.drawAwards.find((x: any) => x.id === Number(awardId));
    if (a && AwardStatus(s, a) === AW.UNLOCKED) {
        s.awards.push(a.id);
        await AddItem(socket, Pairs(a.rewardItem, a.rewardQuantity));
        console.log(`[Halloween] награда за тыквы ${a.id} получена`);
    }
    SendDraw(socket);
}

// счётчики для заданий за тыквы (только пока событие идёт)
export function OnSpiritSpent(user: any, n: number) {
    if (n > 0 && IsEventOpen(BANNER)) GetState(user).spent.spirit += n;
}
export function OnMoneySpent(socket: any, moneyType: number, n: number) {
    if (!(n > 0) || !IsEventOpen(BANNER) || (moneyType !== CANDY && moneyType !== DESSERT)) return;
    GetState(socket.userData).spent[moneyType === CANDY ? 'candy' : 'dessert'] += n;
    SyncDraw(socket);
}

// ---------- задания событий: общий вход (ActivityTasks.ts) ----------
function SendTasks(socket: any, activityID: number, list: any[]) {
    const P = require('../../def/task/sactivitytasks').default;
    P.DefaultData.activityTasks = [];
    socket.send(CmdID.task.sactivitytasks, P.Marshal({ activityID, activityTasks: list, refresh: 1 }));
}
function SendTaskRefresh(socket: any, activityID: number, taskinfo: any) {
    const P = require('../../def/task/srefreshactivitytask').default;
    socket.send(CmdID.task.srefreshactivitytask, P.Marshal({ activityID, taskinfo }));
}
export const TaskHandlers = {
    [TASKS_DAILY]: { send: SendDailyTasks, commit: CommitDaily },
    [TASKS_DRAW]: { send: SendDrawTasks, commit: CommitDraw },
};

// ---------- вход в игру ----------
export function SendAll(socket: any) {
    if (!IsEventOpen(BANNER)) return;
    SendBattleList(socket);
    SendDailyTasks(socket);
    SendDrawTasks(socket);
    SendSupply(socket);
    SendFinishProgress(socket);
    SendDraw(socket);
}
export function OnLogin(socket: any) {
    try { SendAll(socket); } catch (e) { console.log('[Halloween] ошибка при входе:', e); }
}

// ---------- для панели ----------
export function PlayerSummary(user: any) {
    const s = GetState(user);
    return { day: DayIndex(s) + 1, levels: s.levels, first: s.first, score: s.score, dailyCount: s.dailyCount, supplyCount: s.supplyCount, spent: s.spent };
}
export function ResetPlayer(user: any) { delete user.PlayerInfo.UserInfo.halloween; }

// ---------- рейтинг «повтора» босса ----------
// Окно activity.starmirage.rankmaindialog (общее с Phantom Mirror of Stars): ranking.cactivitychallengeranking
// { activity 40001, id — этап 40001417 (Easy) / 40001418 (Hard) } -> sactivitychallengeranking; в строке — ступень
// сложности (bossPanelData.times) и время боя (passTime, мс). Выше — больше ступень, при равной — быстрее.
// Кнопка рейтинга открывается клиентом сама после победы над 40001417 (canniversaryfuncunlock 4).
// Команда игрока из рейтинга — ranking.cuserlineupdata { rankType 1, rankId — этап }.
function RecordBest(s: HalloweenState, id: number, stage: number, passTime: number, roles: any) {
    const rec: BossRec = {
        difficulty: stage, passTime: Math.max(1, Math.round(passTime)), time: Date.now(),
        roleIdList: [...(roles.roleIdList || [])], roleLvList: [...(roles.roleLvList || [])], roleBreakList: [...(roles.roleBreakList || [])],
        roleSkinList: [...(roles.roleSkinList || [])], runeLevelList: [...(roles.runeLevelList || [])],
    };
    const b = s.best[id];
    if (!b || rec.difficulty > b.difficulty || (rec.difficulty === b.difficulty && rec.passTime < b.passTime)) s.best[id] = rec;
}
const PanelData = (r: BossRec | null) => ({
    passTime: BigInt(r?.passTime || 0), power: 0, times: r ? r.difficulty : 0,
    roleIdList: r?.roleIdList || [], roleLvList: r?.roleLvList || [], roleBreakList: r?.roleBreakList || [],
    roleSkinList: r?.roleSkinList || [], runeLevelList: r?.runeLevelList || [],
});
const RankUser = (user: any) => {
    const u = user.PlayerInfo.UserInfo;
    return { userId: BigInt(u.userid), userName: String(u.username || ''), avatarId: Number(u.avatarId) || 0, frameId: Number(u.frameId) || 0, userLv: Number(u.userlevel) || 1, showBadges: [], spiritvip: 0, iplocaladdr: '' };
};
function RankUsers(self: any): any[] {
    // список аккаунтов — у запущенного сервера (index); без него (проверки офлайн) — только сам игрок
    const loaded = require.cache[require.resolve('../../../index')];
    if (!loaded) return [self];
    const pool = loaded.exports.default.AccountData as Record<string, any>;
    const F = require('../Friends/Friends');
    const selfId = Number(self.PlayerInfo.UserInfo.userid);
    const out: any[] = [self]; // сам игрок — по живым данным
    for (const acc of Object.keys(pool || {})) {
        const id = pool[acc]?.PlayerInfo?.UserInfo?.userid;
        if (id !== undefined && Number(id) !== selfId) out.push(F.FindUser(id) || pool[acc]);
    }
    return out;
}
function BestOf(user: any, id: number): BossRec | null {
    const s = user?.PlayerInfo?.UserInfo?.halloween;
    return s && s.key === EventKey() ? s.best?.[id] || null : null;
}
export function Rank(socket: any, id: number) {
    const l = Levels.get(Number(id));
    const P = require('../../def/ranking/sactivitychallengeranking').default;
    P.DefaultData.ranking = [];
    const list = (l && IsMemoryBoss(l) ? RankUsers(socket.userData).map(user => ({ user, rec: BestOf(user, Number(id)) })).filter(e => e.rec) : []) as { user: any; rec: BossRec }[];
    list.sort((a, b) => b.rec.difficulty - a.rec.difficulty || a.rec.passTime - b.rec.passTime);
    const ranking = list.slice(0, 200).map((e, i) => ({ rank: i + 1, bossPanelData: PanelData(e.rec), baseUserData: RankUser(e.user) }));
    const myId = Number(socket.userData.PlayerInfo.UserInfo.userid);
    const mine = ranking.find(r => Number(r.baseUserData.userId) === myId);
    socket.send(CmdID.ranking.sactivitychallengeranking, P.Marshal({
        activity: ACTIVITY_ID, id, ranking,
        personRank: mine || { rank: -1, bossPanelData: PanelData(BestOf(socket.userData, Number(id))), baseUserData: RankUser(socket.userData) },
    }));
}
export function LineupFor(user: any, rankId: number): number[] {
    const l = Levels.get(Number(rankId));
    return l && IsMemoryBoss(l) ? BestOf(user, Number(rankId))?.roleIdList || [] : [];
}
