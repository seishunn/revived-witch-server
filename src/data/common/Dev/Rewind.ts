// Перемотка сюжета (панель, вкладка «Игрок»): собрать состояние «перед сценой» по правилам сервера и игры,
// не проходя игру заново, и повторить отдельные сценки, бои, задания, обучения.
//
// Не трогает кукол, уровни, снаряжение, валюту. Меняет только сюжет: прогресс, сценки, бои, задания (без наград),
// сюжетные предметы, сундуки этажей, отметки и обучения, связанные с сюжетом.
// Порядок сцен — cdungeonselectmainline (sceneid, smallnodeid); сцена «воспоминание» 11004 — после 1-3.
// Сценки ВНУТРИ сцены по порядку не разложить (в таблицах его нет) — их включают по одной (Set…).
import * as P from '../Progress/Progress';
import * as D from '../Progress/DungeonEvents';
import * as SE from '../Progress/ServerEvents';
import * as SM from '../Progress/StoryModules';
import * as SI from '../Progress/StoryItems';
import * as T from '../Progress/Tasks';
import { RULES, SKIPPED_EVENTS } from '../Progress/ZoneAutoComplete';
import { FLOOR_GUIDES, SUPPORT_GUIDE } from '../Guide/StartGuide';
import { GetItemCount } from '../Shop/ShopConfig';
import { SceneLabel } from './Snapshots';
import EventTable from '../../excel/event/ceventconfig.json';
import Labels from '../../excel/event/storylabels.json';
import BoxTable from '../../excel/sceneinteractive/cboxconfig.json';
import InteractiveTable from '../../excel/sceneinteractive/cinteractiveconfig.json';
import NpcTable from '../../excel/npc/cnpc.json';
import GuideTable from '../../excel/guide/cguidelinkconfig.json';
import MissionTable from '../../excel/mission/cmissionconfig.json';
import TaskWords from '../../excel/mission/cwordtask_en.json';

const rows = (t: any): any[] => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data));
const MEMORY = 11004, AFTER_MEMORY = 3; // воспоминание — в конце 1-3
const labels: Record<string, any> = (Labels as any).Data;
const events = rows(EventTable);
const missions = new Map<number, any>(rows(MissionTable).map(m => [Number(m.id), m]));
const words = new Map<number, string>(rows(TaskWords).map(w => [Number(w.id), String(w.text)]));
const npcScene = new Map<number, number>(rows(NpcTable).map(n => [Number(n.id), Number(n.scene_id)]));
const sceneKey = (r: any) => Number(r.SceneID ?? r.sceneID ?? r.sceneid ?? r.scene_id ?? r.scene ?? r.Sceneid) || 0;
const optionScene = new Map<number, number>(rows(InteractiveTable).map(o => [Number(o.id), sceneKey(o)]));
const boxScene = new Map<number, number>(rows(BoxTable).map(b => [Number(b.id), Number(b.SceneID)]));

// сцены по порядку сюжета
export const Order: { scene: number; sort: number }[] = P.Floors.flatMap(f => {
    const list = [f.sceneid, ...f.smallnodeid].map(s => ({ scene: Number(s), sort: f.sort }));
    if (f.sort === AFTER_MEMORY) list.push({ scene: MEMORY, sort: f.sort });
    return list;
});
const Stored = (t: number) => t >= 4 && t <= 9;      // о таких сценках сервер помнит (3 игра серверу не сообщает)
const battleScene = (b: any): number => Number(RULES.find(r => r.battle === Number(b.BattleID))?.scene || D.StoryBattleScene(b));

export function EventLabel(id: number): string {
    const l = labels[String(id)];
    return `${id}${l?.text ? ` «${l.text.slice(0, 60)}»` : ''}`;
}

// ---------- сюжетные предметы ----------
// ключ storyItemsGiven → сцена и предметы
// сценка города → последняя сцена этажа, после которого она идёт
const GUIDE_SCENE: Record<number, number> = { 2004: 12025, 2009: 13035 };
function ItemSteps(): { key: string; scene: number; items: [number, number][] }[] {
    const out: { key: string; scene: number; items: [number, number][] }[] = [];
    const add = (key: string, scene: number, items: [number, number][]) => out.push({ key, scene: Number(scene) || 0, items });
    for (const k of Object.keys(SI.NPC_ITEMS)) add('npc' + k, npcScene.get(+k)!, SI.NPC_ITEMS[+k]);
    for (const k of Object.keys(SI.OPTION_ITEMS)) add('opt' + k, optionScene.get(+k)!, SI.OPTION_ITEMS[+k]);
    for (const k of Object.keys(SI.EVENT_ITEMS)) add('ev' + k, D.eventScene.get(+k)!, SI.EVENT_ITEMS[+k]);
    for (const k of Object.keys(SI.BATTLE_ITEMS)) add('win' + k, battleScene(D.storyBattles.find(b => Number(b.BattleID) === +k)), SI.BATTLE_ITEMS[+k]);
    for (const k of Object.keys(SI.MODULE_ITEMS)) add('mod' + k, SM.modules.find(m => m.id === +k)?.scene || 0, SI.MODULE_ITEMS[+k]);
    for (const k of Object.keys(SI.BOX_ITEMS)) add('box' + k, boxScene.get(+k)!, SI.BOX_ITEMS[+k].items);
    for (const k of Object.keys(SI.SCENE_ITEMS)) add('scene' + k, +k, SI.SCENE_ITEMS[+k]); // за вход на сцену (3-17 Castle: End)
    for (const k of Object.keys(SI.GUIDE_ITEMS)) add('guide' + k, GUIDE_SCENE[+k] || 12025, SI.GUIDE_ITEMS[+k]);
    return out;
}
async function SetCount(socket: any, id: number, n: number) {
    const cur = GetItemCount(socket.userData, id);
    if (n > cur) await require('../Item/AddItem').default(socket, [[id, n - cur]], true);
    if (n < cur) await require('../Item/UseItem').default(socket, id, cur - n);
}
const Given = (user: any): string[] => (user.PlayerInfo.UserInfo.storyItemsGiven ||= []);
async function GiveKey(socket: any, key: string, on: boolean) {
    const given = Given(socket.userData), has = given.includes(key);
    if (has === on) return;
    if (on) given.push(key); else given.splice(given.indexOf(key), 1);
    for (const [id, n] of ItemSteps().find(s => s.key === key)?.items || []) {
        const cur = GetItemCount(socket.userData, id);
        await SetCount(socket, id, on ? cur + n : Math.max(0, cur - n));
    }
}
async function RebuildShards(socket: any, before: Set<number>, progress: number) {
    const ui = socket.userData.PlayerInfo.UserInfo;
    let n = 0;
    for (const [key, v] of Object.entries(SI.SHARD_STEPS)) {
        const on = key === 'battle1122' || (key.startsWith('ev') && before.has(D.eventScene.get(+key.slice(2))!)) || (key === 'guide2001' && progress >= AFTER_MEMORY);
        ui.storyItemsGiven = Given(socket.userData).filter((k: string) => k !== key);
        if (on) { Given(socket.userData).push(key); n = Math.max(n, v); }
    }
    await SetCount(socket, SI.SHARD, n);
}

// ---------- отметки и обучения ----------
const guideRows = rows(GuideTable).map(g => ({ id: Number(g.id), notes: String(g.notes || ''), end: Number(g.FinalEndCondition) || 0 }));
function SetPair(list: [number, number][], id: number, v: number | null): void {
    const i = list.findIndex(([k]) => Number(k) === id);
    if (v === null) { if (i >= 0) list.splice(i, 1); }
    else if (i >= 0) list[i][1] = v; else list.push([id, v]);
}
function RebuildGuides(user: any, progress: number, cutscene: boolean) {
    const ui = user.PlayerInfo.UserInfo, tags = (ui.guides ||= []), procs = (ui.procedures ||= []);
    // обучения, которые игре уже не нужны (FinalEndCondition — прогресс; 99/999 — без срока)
    for (const g of guideRows) if (g.end > 0 && g.end < 90 && g.end <= progress) SetPair(procs, g.id, 1);
    if (progress >= 1) SetPair(tags, 4, 1);
    if (progress >= 2) { SetPair(tags, 2, 1); SetPair(procs, 7, 1); SetPair(procs, 50, 1); } // призыв после 1-2
    // 1-3: «вернуться домой» → Noble Lady отдаёт последний осколок (2001) → воспоминание → сценка 2010
    for (const id of [2001, 2010]) SetPair(tags, id, progress >= AFTER_MEMORY ? 1 : null);
    SetPair(procs, 15, progress >= AFTER_MEMORY ? 1 : null);
    if (progress < AFTER_MEMORY) delete ui.guide15Real; else ui.guide15Real = 1;
    // сценки города после этажей (2-2, 2-13)
    for (const [floor, cfg] of Object.entries(FLOOR_GUIDES)) {
        const sort = P.Floors.find(f => f.floor === floor)?.sort ?? 999;
        const now = progress === sort && cutscene;
        if (cfg.hint && progress >= sort && cfg.guides.every(g => tags.some(([id, v]) => Number(id) === g && Number(v) === 1))) continue; // уже видел
        for (const g of cfg.guides) SetPair(tags, g, progress < sort ? null : now ? 0 : 1);
        for (const g of cfg.procedures) if (progress < sort || now) SetPair(procs, g, null);
    }
    // 3.5-2: сценка 2007 (после 100418) — досмотрена, если 3.5-2 позади (Guide/StartGuide.ts, EVENT_GUIDES)
    SetPair(tags, 2007, progress >= 43 ? 1 : null);
    // помощники открываются после 2-8 — подсказка в бою про них тоже заново
    if (progress < (P.Floors.find(f => f.floor === '2-8')?.sort ?? 999)) SetPair(tags, SUPPORT_GUIDE, null);
    // двор ведьмы после 2-4: обучение 8 (вернуться в город) → 41 (сценка с Erina, семя магического дерева) → 21 (двор)
    const yard = P.Floors.find(f => f.floor === '2-4')?.sort ?? 999;
    if (progress < yard) for (const id of [8, 41, 21]) SetPair(procs, id, null);
    if (progress === yard) { SetPair(procs, 8, 1); if (cutscene) for (const id of [41, 21]) SetPair(procs, id, null); }
}

// Сундуки этих сцен снова закрыты — и вычтены из счётчика достижения «Chest Gatherer»
function CloseBoxes(user: any, match: (scene: number) => boolean) {
    const ui = user.PlayerInfo.UserInfo, opened: any[] = ui.openedBoxes || [];
    ui.openedBoxes = opened.filter(b => !match(boxScene.get(Number(b)) || -1));
    require('../User/Achievement').UncountChests(user, opened.length - ui.openedBoxes.length);
}

// ---------- собрать состояние ----------
export interface RewindOptions { scene: number; city?: boolean; cutscene?: boolean; boxes?: boolean }
// user меняется на месте. Возвращает пользователя (функции предметов могут подменить обёртку)
export async function Rewind(user: any, o: RewindOptions): Promise<any> {
    const at = Order.findIndex(x => x.scene === Number(o.scene));
    if (at < 0 || Number(o.scene) === MEMORY) throw new Error('такой сцены нет в сюжете');
    const progress = Order[at].sort - 1;
    const before = new Set(Order.slice(0, at).map(x => x.scene)), after = Order.slice(at).map(x => x.scene);
    // дома деревни (13101–13104): старик спасает ведьму из метели на 13002, значит пройдены они вместе с ней
    if (before.has(P.VILLAGE.after)) for (const h of P.VILLAGE.houses) before.add(h); else after.push(...P.VILLAGE.houses);
    const cityScene = !!o.cutscene && (at === 0 || Order[at - 1].sort !== Order[at].sort);
    const socket: any = { userData: user, send: () => { /* без игры */ }, noRewards: true };
    await SI.DropLegacy(socket);
    const ui = user.PlayerInfo.UserInfo;

    const claimed = T.Claimed(user); // до сброса заданий
    P.SetProgress(user, progress);
    D.ForgetScenes(user, after);
    delete ui.pendingBattle;
    ui.dungeonHp = {};

    // бои пройденных сцен — выиграны; модули — закончены
    ui.battleResults ||= {}; ui.sceneWins ||= {}; ui.wonStoryBattles ||= []; ui.storyModules ||= {};
    for (const b of D.storyBattles) {
        const scene = battleScene(b), id = Number(b.BattleID);
        for (const k of Object.keys(ui.sceneWins)) if (Number(k) !== scene && Number(ui.sceneWins[k]) === Number(b.id)) delete ui.sceneWins[k]; // победа записана не на ту сцену
        if (!before.has(scene)) { if (after.includes(scene)) { delete ui.battleResults[id]; ui.wonStoryBattles = ui.wonStoryBattles.filter((x: any) => Number(x) !== id); } continue; }
        ui.battleResults[id] = 'Success';
        if (!ui.wonStoryBattles.includes(id)) ui.wonStoryBattles.push(id);
        if (!SM.IsModuleBattle(Number(b.id))) ui.sceneWins[scene] = Number(b.id);
    }
    for (const m of SM.modules) if (before.has(m.scene)) ui.storyModules[m.id] = 4;

    require('../Role/SkillUnlock').RebuildWitchGuide(user); // окно «Skill unlocked» — только за бои впереди
    // сюжетные предметы
    for (const s of ItemSteps()) if (before.has(s.scene) || after.includes(s.scene)) await GiveKey(socket, s.key, before.has(s.scene)
        && !(s.key.startsWith('guide') && cityScene && Order[at - 1]?.scene === s.scene)); // сценку ещё покажут — предмет после неё
    await RebuildShards(socket, before, progress);
    // Intangible Memory открывается после 2-13 (SideQuest.ts)
    const forest = P.Floors.find(f => f.floor === '2-13')?.sort ?? 17;
    if (progress < forest || (progress === forest && cityScene)) await require('../Progress/SideQuest').Rebuild(socket.userData, (id: number, n: number) => SetCount(socket, id, n), progress >= forest);
    // босс впереди, достижение за него не получено — придёт снова
    require('../User/Achievement').ForgetBosses(socket.userData, progress);

    // события сервера на пройденных сценах могли открыться боем, который теперь впереди (2-1…2-2 меняет босс 2-13) — заново
    const server = new Set(SE.events.filter(e => before.has(Number(e.scene))).map(e => Number(e.id)));
    ui.finishedEvents = D.FinishedEvents(user).filter(e => !server.has(e));

    // сценки, которые игра завершает сама (4–7); 8/9 — ниже, по условиям сервера
    const finish = (id: number) => D.FinishEvent(socket.userData, id);
    for (const e of events) if (before.has(Number(e.scene)) && e.eventType >= 4 && e.eventType <= 7) finish(Number(e.id));
    for (const r of RULES) if (before.has(r.scene)) for (const id of [r.open, ...r.done]) finish(id);
    if (before.has(12002)) finish(100184); // лягушка 2-1 (Tasks.ts, FROG)
    if (before.has(10004)) finish(100630); // кот на 1-2 (DungeonEvents.ts, FORCED_EVENTS)

    SetPair((ui.guides ||= []), 2007, progress >= 43 ? 1 : null); // сценка 2007 открывает задание 10043 (Tasks.ts, STEPS)
    // задания: заново по условиям; 10003/10004 (призывы, уровень куклы) от места в сюжете не зависят
    const keep = T.States(socket.userData), old: any = { ...keep };
    ui.storyTasks = {};
    for (const id of [10003, 10004]) if (old[id]) ui.storyTasks[id] = old[id];
    const passed = (scene: number) => before.has(Number(scene));
    // бои и задания пройденных сцен открывают события сервера, события — новые задания: несколько кругов
    for (let i = 0; i < 12; i++) { // 4 кругов не хватало на цепочку Эгама (20003 → 20007)
        T.Evaluate(socket, { passed }, false);
        for (const { scene } of Order.slice(0, at)) for (const g of SE.TASK_GIVERS) if (g.scene === scene) {
            if (g.complete && T.HasTask(socket.userData, g.complete)) T.Finish(socket, g.complete, false);
            if (g.task) T.Accept(socket, g.task, false);
        }
        for (const ev of SE.events) {
            if (ev.isrepeat || !before.has(Number(ev.scene)) || SKIPPED_EVENTS.has(Number(ev.id))) continue;
            const ok = (t: any) => t.type === 'gridpos' ? true
                : t.type === 'pretask' ? T.HasTask(socket.userData, t.task)
                : !!ui.battleResults[t.battle] && (t.expect === 'Either' || t.expect === ui.battleResults[t.battle]);
            if (ev.op === 'or' ? ev.triggers.some(ok) : ev.triggers.every(ok)) finish(Number(ev.id));
        }
    }
    // награда уже забрана — задание закрыто; не забрана — ждёт в журнале с «Получить», как в оригинале
    for (const [id, s] of Object.entries<any>(T.States(socket.userData)))
        if (s.status === T.Status.FINISHED && claimed.includes(+id) && ![10003, 10004].includes(+id)) { s.status = T.Status.COMMITED; s.visited = 1; }

    // сценка города — только перед первой сценой этажа: с середины этажа (2-3 Crossroad) она выскочила бы уже после него
    RebuildGuides(socket.userData, progress, cityScene);
    // автобой и ×2: после 1-3 и после боя 1187 (BattleGuide.ts)
    if (progress >= AFTER_MEMORY) ui.battleAuto = 1; else { delete ui.battleAuto; ui.battleGuides = {}; }
    if (progress >= AFTER_MEMORY || ui.battleResults[1187]) ui.battleSpeed = 1; else delete ui.battleSpeed;

    if (o.boxes !== false) {
        const gone = new Set(after);
        CloseBoxes(socket.userData, scene => gone.has(scene));
        const open = new Set(P.Floors.filter(f => f.sort > progress).map(f => f.id));
        ui.pointAwards = (ui.pointAwards || []).filter((id: any) => !open.has(Number(id)));
    }
    Object.assign(socket.userData.BattleInfo.DungeonInfo, { id: Number(o.scene), lastbattleid: 0, battleresult: 0, reconnect: { kind: 0, value: 0 } });
    if (o.city) ui.devStartCity = 1; else delete ui.devStartCity;
    return socket.userData;
}

// ---------- повторить / отметить одно ----------
export async function SetOne(socket: any, kind: string, id: number, value: any) {
    const user = socket.userData, ui = user.PlayerInfo.UserInfo;
    switch (kind) {
        case 'event': {
            const list = D.FinishedEvents(user), i = list.indexOf(id);
            if (value) D.FinishEvent(user, id); else if (i >= 0) list.splice(i, 1);
            if (SI.EVENT_ITEMS[id]) await GiveKey(socket, 'ev' + id, !!value);
            break;
        }
        case 'battle': { // id — BattleID
            const b = D.storyBattles.find(x => Number(x.BattleID) === id);
            if (!b) throw new Error('нет такого сюжетного боя');
            const scene = battleScene(b), m = SM.modules.find(x => x.battle === Number(b.id) || x.battle === id);
            ui.battleResults ||= {}; ui.sceneWins ||= {}; ui.storyModules ||= {};
            ui.wonStoryBattles = (ui.wonStoryBattles || []).filter((x: any) => Number(x) !== id);
            if (SI.BATTLE_ITEMS[id]) await GiveKey(socket, 'win' + id, !!value);
            if (m && SI.MODULE_ITEMS[m.id]) await GiveKey(socket, 'mod' + m.id, !!value);
            if (value) {
                ui.battleResults[id] = 'Success'; ui.wonStoryBattles.push(id);
                if (m) ui.storyModules[m.id] = 4; else ui.sceneWins[scene] = Number(b.id);
            } else {
                delete ui.battleResults[id]; delete ui.pendingBattle;
                if (Number(ui.sceneWins[scene]) === Number(b.id)) delete ui.sceneWins[scene];
                if (m) delete ui.storyModules[m.id];
                // события и проход, которые открыла победа (сценка перед боем тоже должна идти снова)
                const gone = new Set<number>(SE.events.filter(e => e.triggers.some((t: any) => t.type === 'battleend' && t.battle === id)).map(e => Number(e.id)));
                for (const r of RULES) if (r.battle === id) for (const e of [r.open, ...r.done]) gone.add(e);
                for (const e of events) if (Number(labels[String(e.id)]?.battle) === Number(b.id)) gone.add(Number(e.id));
                ui.finishedEvents = D.FinishedEvents(user).filter(e => !gone.has(e));
            }
            break;
        }
        case 'task': { // value: 'none' | 'taken' | 'done'
            if (!T.IsStoryTask(id)) throw new Error('это задание сервер пока не ведёт');
            ui.tasksClaimed = T.Claimed(user).filter(x => x !== id);
            if (value === 'none') T.Forget(user, [id]);
            else {
                T.Forget(user, [id]);
                T.States(user)[id] = { status: value === 'done' ? T.Status.FINISHED : T.Status.PROCESSING, acceptTime: Date.now(), visited: 0 };
            }
            break;
        }
        case 'guide': SetPair((ui.guides ||= []), id, value === null ? null : Number(value)); break;
        case 'procedure': SetPair((ui.procedures ||= []), id, value ? 1 : null); if (id === 15 && !value) delete ui.guide15Real; break;
        case 'buffguide': SetPair((ui.buffGuides ||= []), id, value ? 1 : null); break;
        case 'boxes': CloseBoxes(user, scene => scene === id); break;
        default: throw new Error('неизвестное действие');
    }
}

// ---------- для панели ----------
const TAGS: Record<number, string> = {
    2001: 'Город: Noble Lady отдаёт последний осколок (после 1-3)', 2010: 'Город: «Master, you are finally awake» (после воспоминания)',
    2003: 'Город: Music Box и Dreamworld (после 2-2)', 5: 'Подсказка Dreamworld (после 2-2)', 2004: 'Город: Intangible Memory (после 2-13)',
    2009: 'Город: «Master, you have finally awoken» (после 3-18)', 2007: 'Город: после гибели Dejase на 3.5-2',
};
export function View(user: any) {
    const ui = user.PlayerInfo.UserInfo, done = new Set(D.FinishedEvents(user)), st: any = T.States(user);
    const opened = new Set((ui.openedBoxes || []).map(Number));
    const floorOf = new Map(P.Floors.map(f => [f.sort, f.floor]));
    const scenes = Order.map(({ scene, sort }) => ({
        scene, floor: floorOf.get(sort), sort, start: scene !== MEMORY, label: SceneLabel(scene) || String(scene),
        events: events.filter(e => Number(e.scene) === scene && Stored(Number(e.eventType)) || (Number(e.scene) === scene && done.has(Number(e.id))))
            .map(e => ({ id: Number(e.id), done: done.has(Number(e.id)), text: labels[String(e.id)]?.text || '', server: e.eventType >= 8, repeat: !!e.isrepeat })),
        battles: D.storyBattles.filter(b => battleScene(b) === scene)
            .map(b => ({ id: Number(b.BattleID), won: ui.battleResults?.[b.BattleID] === 'Success' })),
        boxes: [...boxScene].filter(([, s]) => s === scene).length, opened: [...boxScene].filter(([id, s]) => s === scene && opened.has(id)).length,
    }));
    const tasks = [...T.ENABLED].map(id => {
        const s = st[id]?.status;
        return { id, name: words.get(Number(missions.get(id)?.missionnameTextID)) || missions.get(id)?.missionname || String(id),
            state: s === undefined ? 'none' : s === T.Status.COMMITED || s === T.Status.FINISHED ? 'done' : 'taken', claimed: s === T.Status.COMMITED };
    });
    const val = (l: any[], id: number) => { const p = (l || []).find(([k]: any) => Number(k) === id); return p ? Number(p[1]) : null; };
    return {
        progress: P.GetProgress(user), scene: Number(user.BattleInfo?.DungeonInfo?.id) || 0, scenes, tasks,
        guides: Object.keys(TAGS).map(Number).map(id => ({ id, name: TAGS[id], value: val(ui.guides, id) })),
        procedures: guideRows.filter(g => g.end < 999 && !g.notes.includes('作废')).map(g => ({ id: g.id, done: val(ui.procedures, g.id) !== null })),
    };
}
