// Intangible Memory (сторона героев, «支线»): история Dejase «A Missed Opportunity» — как ждёт игра
// (dialog/mainline/branchline/*, dialog/dungeon/branchlinenextfloordialog, scene/trapcontroller):
//  • sopensidequestpanel при входе — открытые истории {id: {DungeonID, questInfo: {этап: состояние}, hasPassed}};
//    нет записи — история закрыта («Tap to unlock»). Меняется одна — supdatesidequestdungeon.
//  • cunlocknewsidequest — открыть за предмет csidestorychapter.unlockitem (Broken Segment 31091, дают за 2-13).
//  • вход — centerdungeon {dungeonType 7, id — ЭТАП 5001…}, у этапа своя сцена (csidestorystage.sceneid).
//  • конец этапа — ccompletezone {floorId — сцена} из сценки (FinishBranchEffect); ответ scompletezone, где zoneId ≥ 5000:
//    окно итогов этапа → выбор следующего. Последний этап (60006) вместе с ccompletezone сразу уходит в город —
//    награда показывается там («Clearance Rewards»).
//  • cresetpassedquest — пройденную историю начать заново (hasPassed остаётся: награды и цены больше нет).
// Состояние — UserInfo.sideQuests = { [история]: { stages: { [этап]: 0…3 }, passed } }.
import { CmdID } from '../../CmdID';
import ChapterTable from '../../excel/dungeonselect/csidestorychapter.json';
import StageTable from '../../excel/dungeonselect/csidestorystage.json';

export const DUNGEON_TYPE = 7; // protocol.battle.dungeontype SIDE_QUEST
const LOCK = 0, OPEN = 1, STARTED = 2, PASS = 3;
const rows = (t: any): any[] => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data));
// 201 (Mortimer) в таблице сервера есть, а в игре этой версии нет — её окно упало бы на неизвестной истории
const chapters = rows(ChapterTable).filter(c => Number(c.id) === 101).map(c => ({ id: Number(c.id), item: Number(c.unlockitem), floors: (c.floorlist as any[]).map(Number) }));
const stages = new Map<number, any>(rows(StageTable).map(s => [Number(s.id), s]));
const chapterOf = (stage: number) => chapters.find(c => c.floors.includes(Number(stage)));
const stageOfScene = (scene: number) => chapters.flatMap(c => c.floors).find(id => Number(stages.get(id)?.sceneid) === Number(scene)) || 0;
const scenesOf = (c: typeof chapters[number]) => c.floors.map(id => Number(stages.get(id).sceneid));
export const IsScene = (scene: number) => !!stageOfScene(scene);
export function ScenePassed(user: any, scene: number): boolean {
    const stage = stageOfScene(scene), c = chapterOf(stage);
    return !!c && Number(All(user)[c.id]?.stages[stage]) === PASS;
}
export const SceneOfStage = (stage: number) => chapterOf(stage) ? Number(stages.get(Number(stage))?.sceneid) || 0 : 0;

interface Quest { stages: Record<string, number>; passed: number }
const All = (user: any): Record<string, Quest> => (user.PlayerInfo.UserInfo.sideQuests ||= {});
export function HasUnlockedWithItem(user: any, itemId: number): boolean {
    return chapters.some(c => c.item === itemId && Boolean(All(user)[c.id]));
}
const Fresh = (c: typeof chapters[number]) => Object.fromEntries(c.floors.map((id, i) => [id, i ? LOCK : OPEN]));
const Bean = (id: number, q: Quest) => ({ DungeonID: id, questInfo: Object.entries(q.stages).map(([k, v]) => [Number(k), v] as [number, number]), hasPassed: q.passed });

export function Panel(user: any): [number, ReturnType<typeof Bean>][] {
    return chapters.filter(c => All(user)[c.id]).map(c => [c.id, Bean(c.id, All(user)[c.id])]);
}
function SendUpdate(socket: any, id: number) {
    socket.send(CmdID.activity.supdatesidequestdungeon, require('../../def/activity/supdatesidequestdungeon').default.Marshal({ dungeons: Bean(id, All(socket.userData)[id]) }));
}

// 0 — открыта, иначе причина отказа
export async function Unlock(socket: any, id: number): Promise<boolean> {
    const c = chapters.find(x => x.id === Number(id));
    if (!c) return false;
    if (!All(socket.userData)[c.id]) {
        if (c.item > 0) {
            if (Number(require('../Shop/ShopConfig').GetItemCount(socket.userData, c.item)) < 1) { console.log(`[Intangible Memory] ${id}: нет предмета ${c.item}`); return false; }
            await require('../Item/UseItem').default(socket, c.item, 1);
        }
        All(socket.userData)[c.id] = { stages: Fresh(c), passed: 0 };
        console.log(`[Intangible Memory] история ${c.id} открыта`);
    }
    SendUpdate(socket, c.id);
    return true;
}

// Этап начинается сначала (вход из списка): сценки и бои прошлой попытки не считаются, иначе конец этапа не наступит
export function Enter(socket: any, stage: number): boolean {
    const c = chapterOf(stage), q = c && All(socket.userData)[c.id];
    if (!c || !q || ![OPEN, STARTED].includes(Number(q.stages[stage]))) return false;
    require('./DungeonEvents').ForgetScenes(socket.userData, [SceneOfStage(stage)]);
    q.stages[stage] = STARTED;
    SendUpdate(socket, c.id);
    return true;
}

// Этап пройден. null — это не сцена истории
export async function Complete(socket: any, scene: number): Promise<null | { stage: number; next: number; last: boolean; firstPass: any[] }> {
    const stage = stageOfScene(scene), c = chapterOf(stage);
    if (!c) return null;
    const q = All(socket.userData)[c.id];
    const last = c.floors[c.floors.length - 1] === stage, next = last ? stage : c.floors[c.floors.indexOf(stage) + 1];
    let firstPass: any[] = [];
    if (q && [OPEN, STARTED].includes(Number(q.stages[stage]))) {
        q.stages[stage] = PASS;
        if (!last) q.stages[next] = OPEN;
        if (!q.passed) {
            const s = stages.get(stage), items = (s.firstItems || []).map((id: any, i: number) => [Number(id), Number(s.firstItemNums?.[i]) || 0]).filter(([id, n]: number[]) => id > 0 && n > 0);
            if (items.length) firstPass = (await require('../Item/AddItem').default(socket, items, true)).AddItemInfos;
        }
        if (last) q.passed = 1;
        console.log(`[Intangible Memory] этап ${stage} (сцена ${scene}) пройден${last ? ', история закончена' : ''}`);
        SendUpdate(socket, c.id);
    }
    return { stage, next, last, firstPass };
}

export function Reset(socket: any, id: number) {
    const c = chapters.find(x => x.id === Number(id)), q = c && All(socket.userData)[c.id];
    if (!c || !q || !c.floors.every(f => q.stages[f] === PASS)) return;
    q.stages = Fresh(c);
    require('./DungeonEvents').ForgetScenes(socket.userData, scenesOf(c));
    SendUpdate(socket, c.id);
}

// Перемотка сюжета (Dev/Rewind.ts) до 2-13 или на сценку после него: история снова закрыта, предмет — как после 2-13.
// Иначе обучение 43 «Tap to unlock» ждало бы того, что уже открыто
export async function Rebuild(user: any, setCount: (id: number, n: number) => Promise<void>, afterForest: boolean) {
    user.PlayerInfo.UserInfo.sideQuests = {};
    for (const c of chapters) {
        require('./DungeonEvents').ForgetScenes(user, scenesOf(c));
        if (c.item > 0) await setCount(c.item, afterForest ? 1 : 0);
    }
}
