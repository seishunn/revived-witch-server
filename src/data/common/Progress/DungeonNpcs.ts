// NPC на картах подземелий (таблица cnpc).
// Игра сама NPC не создаёт — ждёт их от сервера в senterdungeon.objects.npcs и потом snpcappear / snpcdisappear.
// Если сценка двигает NPC, которого сервер не прислал (ctimelinedynamic.npcID), игра зависает — герой не может ходить.
//
// Кто стоит на карте, решают условия самой игры: cnpc.appear_id / disappear_id -> cnpceventconfig.condition ->
// cnpcconditionconfig.lua (его копия в виде дерева — excel/npc/cnpcconditionserver.json, делает scratchpad/npctree.js).
// NPC стоит, когда условие появления выполнено (или его нет) и условие исчезновения не выполнено (или его нет).
// Условия:
//   pretask T          — задание T выдано (Tasks.ts). Если то же задание есть и в условии появления,
//                        в условии исчезновения оно значит «выполнено» (NPC стоит, пока задание идёт: гусеница 10012)
//   battleend B Success — сюжетный бой B выигран; Either — бой был (выигран или проигран).
//                        Тот же бой в обоих условиях (Дилукка на 1-3: уходит «BeforeReturn», появляется «AfterReturn»)
//                        — после боя NPC стоит: в условии исчезновения такой бой не учитывается
//   counter item N C   — в сумке ровно C штук предмета N (как CounterTrigger: значение ==)
// Защита (excel/npc/cnpctimelineguard.json): NPC, которого двигает ещё не показанная сценка этажа, не убирается —
// иначе сценка зависнет (Лягушачий рыцарь на 2-1 уходит после задания 10011, но сначала его сценка 100184).
import NpcTable from '../../excel/npc/cnpc.json';
import NpcEventTable from '../../excel/npc/cnpceventconfig.json';
import ConditionTree from '../../excel/npc/cnpcconditionserver.json';
import TimelineGuard from '../../excel/npc/cnpctimelineguard.json';

type Cond = null | { op: 'and' | 'or' | 'not'; items: Cond[] } | { type: string; [k: string]: any };
export interface DungeonNpc { id: number; x: number; z: number; state: number }
interface Same { tasks: Set<number>; battles: Set<number> }
interface NpcDef { id: number; scene: number; x: number; z: number; appear: Cond; disappear: Cond; same: Same }

const rows = (t: any): any[] => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data));
const npcEvents = new Map<number, any>(rows(NpcEventTable).map(e => [Number(e.id), e]));
const trees: Record<string, Cond> = (ConditionTree as any).Data;
const guard: Record<string, number[]> = (TimelineGuard as any).Data;

const condOf = (eventId: number): Cond => {
    const e = npcEvents.get(Number(eventId));
    const c = e ? trees[String(e.condition)] : null;
    return isEmpty(c) ? null : c;
};
function isEmpty(c: Cond): boolean {
    if (!c) return true;
    if ('op' in c) return c.items.every(isEmpty);
    return false;
}
// задания и бои из условия появления
function refsIn(c: Cond, out: Same = { tasks: new Set(), battles: new Set() }): Same {
    if (!c) return out;
    if ('op' in c) c.items.forEach(i => refsIn(i, out));
    else if (c.type === 'pretask') out.tasks.add(Number(c.task));
    else if (c.type === 'battleend') out.battles.add(Number(c.battle));
    return out;
}

// Уходят, когда задание выполнено, а не выдано. Лиса (10061, 4-7): условие ухода — «задание 20017 Stored Food», а
// после своей сценки она ждёт с этим заданием («Have you found the food? It should be buried nearby…») и говорит
// в сценке тайника (1295) — уходит после того, как еда найдена
const DONE_TASKS: Record<number, number[]> = { 10061: [20017] };
const defs: NpcDef[] = [];
for (const n of rows(NpcTable)) {
    const [x, z] = String(n.situation || '').split(',').map(v => parseInt(v));
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    const appear = condOf(n.appear_id), disappear = condOf(n.disappear_id);
    const same = refsIn(appear);
    for (const t of DONE_TASKS[Number(n.id)] || []) same.tasks.add(t);
    defs.push({ id: Number(n.id), scene: Number(n.scene_id), x, z, appear, disappear, same });
}
const defById = new Map(defs.map(d => [d.id, d]));

// ---------- сюжетные бои ----------
export function WonBattles(user: any): number[] {
    const info = user?.PlayerInfo?.UserInfo;
    if (!info) return [];
    if (!Array.isArray(info.wonStoryBattles)) info.wonStoryBattles = [];
    // бои-«модули», выигранные до того, как сервер начал запоминать победы
    for (const b of require('./StoryModules').WonModuleBattles(user)) if (!info.wonStoryBattles.includes(b)) info.wonStoryBattles.push(b);
    return info.wonStoryBattles;
}
function BattleResult(user: any, battle: number): string | undefined {
    // бой-«модуль» (Делука на 1-3): исход — по состоянию модуля в этом прохождении (0–2 — боя ещё не было,
    // 3/4 — выигран, 5/6 — проигран). Старая победа после сброса этажа не в счёт — иначе лежащая Делука (NPC 10047,
    // «после победы») появлялась ещё до боя рядом с сидящей.
    const ms = require('./StoryModules').ModuleStateOfBattle(user, battle);
    if (ms !== null) return ms === 3 || ms === 4 ? 'Success' : ms === 5 || ms === 6 ? 'Fail' : undefined;
    const r = user?.PlayerInfo?.UserInfo?.battleResults?.[battle];
    if (r) return String(r);
    return WonBattles(user).includes(Number(battle)) ? 'Success' : undefined;
}

// ---------- проверка условий ----------
function Check(user: any, c: Cond, same?: Same): boolean {
    if (!c) return true;
    if ('op' in c) {
        if (c.op === 'not') return !c.items.every(i => Check(user, i, same));
        if (c.op === 'or') return c.items.some(i => Check(user, i, same));
        return c.items.every(i => Check(user, i, same));
    }
    const T = require('./Tasks');
    switch (c.type) {
        case 'pretask': return same?.tasks.has(Number(c.task)) ? T.TaskDone(user, Number(c.task)) : T.HasTask(user, Number(c.task));
        case 'battleend': {
            if (same?.battles.has(Number(c.battle))) return false;
            const r = BattleResult(user, Number(c.battle));
            return String(c.expect) === 'Either' ? !!r : r === String(c.expect || 'Success');
        }
        case 'counter':
            if (c.args?.[0] === 'item') return require('../Shop/ShopConfig').GetItemCount(user, Number(c.args[1])) === (Number(c.args[2]) || 0);
            return false;
        default: return false; // gridpos / rolestatus у NPC не встречаются
    }
}
// Эгам (дерево): по таблице уходит, как только выдано следующее задание «Precious Things» — а оно выдаётся уже при
// запуске его сценки, и он пропадал прямо во время разговора. В оригинале он стоит до выхода с этажа
// (на 2-3 дарит сундук рядом — его открывают при нём), а при следующем заходе ждёт уже на следующем этаже.
// Младший брат-гусеница (10012, 2-5) после «Brothers: Search completed» в оригинале тоже остаётся на месте.
// Солейль (10009, 2-6) после своей сценки (выдаёт «Soleil's Songbook: Search») — тоже.
// Он же на 2-7 (10002, 12014): сценка 100496 выдаёт 20004 сразу при запуске — он пропадал, когда ведьма к нему подходила.
// Эгам на 2-9 (10005, 12018): сценка 100495 завершает 20006 сразу при запуске — он пропадал до своих слов «my hometown…».
// Убирать NPC посреди сценки, которая его двигает (ctimelinedynamic), нельзя: в конце игра падает в timelineeffect.lua:96, её
// EventManager остаётся в «_updating» — и до перезапуска игры не работают телепорты и сценки. Поэтому же и 10034 (13012, 100295).
// 3 глава, так же: старик (10031, дом 13101), старый охотник (10032, 13008), вожак стаи (10045, 13015), Silverbow (10036, 13016) —
// задание, после которого они уходят, приходит посреди их же разговора.
// Лиса (10061, 4-7) — в сценке тайника 1295 она говорит, её задание выполняется в начале этой сценки.
const STAY_UNTIL_EXIT = new Set([10010, 10003, 10004, 10005, 10012, 10009, 10002, 10034, 10031, 10032, 10045, 10036, 10061,
    10058, 10059]); // 4-11 старый охотник и 4-12 юноша с луком — в оригинале стоят и после своей сценки
// Энди (10044, свой дом 13104): по таблице стоит, пока идёт «Search for Wood» (20009), но других слов, кроме
// «трость готова, спасибо за помощь» (cnpcchat 34), у него нет — разговор, где он просит дерево, вырезан.
// Задание выдаёт хромой охотник (Tasks.ts, WOOD), а Энди появляется дома, когда ведьма принесла дерево
const AFTER_TASK: Record<number, number> = { 10044: 20009 };
function Visible(user: any, d: NpcDef): boolean {
    if (AFTER_TASK[d.id]) return require('./Tasks').TaskDone(user, AFTER_TASK[d.id]);
    if (!Check(user, d.appear)) return false;
    if (!d.disappear || !Check(user, d.disappear, d.same)) return true;
    // сценка с этим NPC на этаже ещё не показана — не убирать
    const finished: number[] = require('./DungeonEvents').FinishedEvents(user);
    return (guard[String(d.id)] || []).some(ev => !finished.includes(ev));
}

export function SceneNpcs(sceneId: number, user?: any): DungeonNpc[] {
    return defs.filter(d => d.scene === Number(sceneId) && Visible(user, d)).map(d => ({ id: d.id, x: d.x, z: d.z, state: 0 }));
}

// ---------- изменения на этаже, где сейчас игрок ----------
// senterdungeon запоминает, кого прислал (socket.npcShown); после задания/боя — прислать разницу
export function RememberShown(socket: any, sceneId: number, npcs: DungeonNpc[]) {
    socket.npcShown = { scene: Number(sceneId), ids: new Set(npcs.map(n => n.id)) };
}
export function Refresh(socket: any, why: string) {
    const scene = Number(socket?.userData?.BattleInfo?.DungeonInfo?.id);
    if (!scene || !socket?.send) return;
    const shown: { scene: number; ids: Set<number> } | undefined = socket.npcShown;
    const before = shown && shown.scene === scene ? shown.ids : new Set(SceneNpcs(scene, socket.userData).map(n => n.id));
    const now = SceneNpcs(scene, socket.userData);
    for (const id of before) {
        const d = defById.get(id);
        if (d && STAY_UNTIL_EXIT.has(id) && !now.some(n => n.id === id)) now.push({ id, x: d.x, z: d.z, state: 0 });
    }
    const nowIds = new Set(now.map(n => n.id));
    const { CmdID } = require('../../CmdID');
    const appear = now.filter(n => !before.has(n.id));
    const gone = [...before].filter(id => !nowIds.has(id)).map(id => defById.get(id)).filter(Boolean)
        .map(d => ({ id: d!.id, x: d!.x, z: d!.z, state: 0 }));
    if (appear.length) socket.send(CmdID.npc.snpcappear, require('../../def/npc/snpcappear').default.Marshal({ sceneId: scene, npcs: appear }));
    if (gone.length) socket.send(CmdID.npc.snpcdisappear, require('../../def/npc/snpcdisappear').default.Marshal({ sceneId: scene, npcs: gone }));
    for (const n of appear) console.log(`[NPC] ${n.id} появился (${why})`);
    for (const n of gone) console.log(`[NPC] ${n.id} ушёл (${why})`);
    RememberShown(socket, scene, now);
}

// Выигран сюжетный бой (cbattleend): запомнить и сразу показать/убрать NPC на этаже
export function OnStoryBattleWon(socket: any, user: any, battleId: number) {
    const won = WonBattles(user);
    if (!won.includes(battleId)) won.push(battleId);
    Refresh(socket, `бой ${battleId}`);
}

// Сброс прогресса в панели — забыть победы в сюжетных боях этих этажей
export function ForgetBattleScenes(user: any, battleScene: (battleId: number) => number | undefined, scenes: number[]) {
    const set = new Set(scenes.map(Number));
    const won = WonBattles(user);
    for (const id of [...won]) if (set.has(Number(battleScene(id)))) won.splice(won.indexOf(id), 1);
}

// Задание выдано/выполнено — показать или убрать NPC, если игрок сейчас на его этаже
export function OnTaskChanged(socket: any, taskId: number) {
    Refresh(socket, `задание ${taskId}`);
    require('./SceneObjects').Refresh(socket); // объекты по заданию (тайник лисы)
}
