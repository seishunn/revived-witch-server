// Двор ведьмы (Witch Courtyard): уровни зданий и стройка через магическое дерево.
//
// Здания: 100 дерево, 200 зеркало (исследования), 300 светильник, 400 алхимия,
//         500 домик ведьмы, 600 дом светлячков (тренировки), 700 музыкальная шкатулка.
// Уровни и стоимость — таблица ccourtyardlvup: запись id = здание + уровень
// (201 — открыть зеркало, 202 — зеркало на 2 уровень...), openCondition — нужный уровень дерева.
//
// Хранится в аккаунте: PlayerInfo.UserInfo.yard = { levels: {здание: уровень}, jobs: {здание: время окончания, мс} }
// Пока сделаны: вход во двор и стройка/улучшение зданий. Сами функции зданий (исследования, алхимия,
// мебель, тренировки, светлячки, музыка) — пустые.
import { CmdID } from '../../CmdID';
import LvUpTable from '../../excel/courtyard/ccourtyardlvup.json';
import UseItem from '../Item/UseItem';
import { GetItemCount } from '../Shop/ShopConfig';
import SYardInfo from '../../def/yard/syardinfo';
import SRefreshTask from '../../def/yard/srefreshtask';
import SRefreshMagicTree from '../../def/yard/srefreshmagictree';
import SRefreshCavern from '../../def/yard/srefreshcavern';
import SRefreshLampStand from '../../def/yard/srefreshlampstand';
import SRefreshAlchemy from '../../def/yard/srefreshalchemy';
import SRefreshRoom from '../../def/yard/srefreshroom';
import SRefreshTrainRoom from '../../def/yard/srefreshtrainroom';
import SInitMusic from '../../def/yard/sinitmusic';
import { GetRoom, RoomBean as CabinRoomBean } from './Cabin';
import { MusicBean, SendRewards as SendMusicRewards } from './Music';
import { TrainRoomBean } from './Training';

export const YARD_SCENE = 30004;
export const B = { TREE: 100, MIRROR: 200, LAMP: 300, ALCHEMY: 400, ROOM: 500, TRAIN: 600, MUSIC: 700 };
export const BUILDINGS = [100, 200, 300, 400, 500, 600, 700];
export const BuildingNames: Record<number, string> = {
    100: 'Магическое дерево', 200: 'Зеркало', 300: 'Светильник', 400: 'Алхимия',
    500: 'Домик ведьмы', 600: 'Дом светлячков', 700: 'Музыкальная шкатулка',
};
// состояния задачи (protocol.yard.task)
export const ST = { LOCK: 0, UNLOCK: 1, DONE: 2, PROCESSING: 3, UNSTART: 4 };

interface LvRec { id: number; functionID: number; openCondition: number; time: number; items: number[]; nums: number[] }
const lvRecs = new Map<number, LvRec>((Object.values((LvUpTable as any).Data) as any[]).map(r => [r.id, {
    id: r.id, functionID: r.functionID, openCondition: Number(r.openCondition) || 0, time: Number(r.time) || 0,
    items: (r.items || []).filter((x: number) => x), nums: r.nums || [],
}]));
export function MaxLevel(b: number) { let l = 0; while (lvRecs.has(b + l + 1)) l++; return l; }
// запись для перехода здания на следующий уровень (нет — уже максимум)
export function NextRec(b: number, level: number) { return lvRecs.get(b + level + 1); }

export interface YardState { levels: Record<string, number>; jobs: Record<string, number>; room?: any }

const UserOfYard = new WeakMap<any, any>(); // данные двора → игрок (для данных лаборатории: куклы, энергия)
export function GetYard(user: any): YardState {
    const info = user.PlayerInfo.UserInfo;
    if (!info.yard || typeof info.yard !== 'object') info.yard = {};
    const y = info.yard;
    if (!y.levels || typeof y.levels !== 'object') y.levels = {};
    if (!y.jobs || typeof y.jobs !== 'object') y.jobs = {};
    for (const b of BUILDINGS) {
        const lv = Math.floor(Number(y.levels[b]));
        y.levels[b] = Number.isFinite(lv) ? Math.max(0, Math.min(MaxLevel(b), lv)) : 0;
    }
    if (y.levels[B.TREE] < 1) y.levels[B.TREE] = 1; // дерево есть сразу
    UserOfYard.set(y, user);
    return y;
}
export function Level(y: YardState, b: number) { return y.levels[b] || 0; }

// ---------- задачи дерева ----------
export function TaskOf(y: YardState, b: number, now = Date.now()) {
    const lv = Level(y, b), rec = NextRec(b, lv);
    const t = { statue: ST.UNLOCK, buildId: b, buildLvId: rec ? rec.id : 0, progress: 0, leftTime: 0n };
    if (!rec) return t; // максимальный уровень
    const end = Number(y.jobs[b]) || 0;
    if (end) {
        const left = end - now;
        if (left > 0) { t.statue = ST.PROCESSING; t.leftTime = BigInt(left); t.progress = Math.floor(100 * (1 - left / Math.max(1, rec.time * 1000))); }
        else { t.statue = ST.DONE; t.progress = 100; }
    } else if (Level(y, B.TREE) < rec.openCondition) {
        t.statue = ST.LOCK;
    }
    return t;
}
function Tasks(y: YardState) { return BUILDINGS.map((b, i) => [i, TaskOf(y, b)] as [number, any]); }
function WorkingNum(y: YardState) { return BUILDINGS.filter(b => y.jobs[b]).length; }

// ---------- данные зданий ----------
function MagicTreeBean(y: YardState) { return { level: Level(y, B.TREE), tasks: Tasks(y), speed: 0 }; }
function CavernBean(y: YardState) {
    const user = UserOfYard.get(y);
    if (user) return require("./Mirror").Bean(user); // исследования — Mirror.ts
    return { level: Level(y, B.MIRROR), tasks: [], refreshNums: 0, leftRefreshTime: 0n };
}
function LampBean(y: YardState) {
    const user = UserOfYard.get(y);
    if (user) return require("./Lamp").Bean(user); // светлячки, сбор света — Lamp.ts
    return { id: B.LAMP, level: Level(y, B.LAMP), leftRefreshTime: 0n, lampTask: [], LightSpots: [], leftRefreshLightSpotTime: 0n,
        glowwormLevel: 0, speed: 0, white: 0n, dark: 0n, mix: 0n };
}
function AlchemyBean(y: YardState) {
    const lv = Level(y, B.ALCHEMY);
    return require("./Alchemy").Bean(UserOfYard.get(y) || { PlayerInfo: { UserInfo: { yard: y }, Roles: [] } });
}
function RoomBean(y: YardState) { return CabinRoomBean(GetRoom(y, Level(y, B.ROOM)), Level(y, B.ROOM)); }
export function Room(user: any) { const y = GetYard(user); return { room: GetRoom(y, Level(y, B.ROOM)), level: Level(y, B.ROOM) }; }
export function YardInfo(y: YardState, socket: any) {
    return {
        magicTree: MagicTreeBean(y), cavern: CavernBean(y), lampStand: LampBean(y), alchemy: AlchemyBean(y),
        room: RoomBean(y), trainRoom: TrainRoomBean(socket.userData), music: MusicBean(socket, Level(y, B.MUSIC)),
    };
}

export function SendYardInfo(socket: any) {
    const lightGuide = require('./Lamp').PrepareFirstLight(socket.userData); // подсказка «Collect the Light of Fireflies»
    const y = GetYard(socket.userData);
    socket.send(CmdID.yard.syardinfo, SYardInfo.Marshal(YardInfo(y, socket) as any));
    SendMusicRewards(socket);
    if (lightGuide) require('./Lamp').StartLightGuide(socket);
}
function SendTask(socket: any, y: YardState, b: number) {
    socket.send(CmdID.yard.srefreshtask, SRefreshTask.Marshal({ task: TaskOf(y, b) } as any));
}
function SendTree(socket: any, y: YardState) {
    socket.send(CmdID.yard.srefreshmagictree, SRefreshMagicTree.Marshal({ magicTree: MagicTreeBean(y) } as any));
}
// новое состояние здания после стройки
function SendBuilding(socket: any, y: YardState, b: number) {
    switch (b) {
        case B.TREE: return SendTree(socket, y);
        case B.MIRROR: return socket.send(CmdID.yard.srefreshcavern, SRefreshCavern.Marshal({ cavern: CavernBean(y) } as any));
        case B.LAMP: return socket.send(CmdID.yard.srefreshlampstand, SRefreshLampStand.Marshal({ lampStand: LampBean(y) } as any));
        case B.ALCHEMY: return socket.send(CmdID.yard.srefreshalchemy, SRefreshAlchemy.Marshal({ alchemy: AlchemyBean(y), mainResult: [], secondResult: [], effect: 0 } as any));
        case B.ROOM: return socket.send(CmdID.yard.srefreshroom, SRefreshRoom.Marshal({ room: RoomBean(y) } as any));
        case B.TRAIN: return socket.send(CmdID.yard.srefreshtrainroom, SRefreshTrainRoom.Marshal({ room: TrainRoomBean(socket.userData) }));
        case B.MUSIC:
            socket.send(CmdID.yard.sinitmusic, SInitMusic.Marshal({ music: MusicBean(socket, Level(y, B.MUSIC)) }));
            return SendMusicRewards(socket);
    }
}

// ---------- стройка ----------
// Начать улучшение (или открытие) здания b. Возвращает текст ошибки или null.
export async function StartTask(socket: any, b: number): Promise<string | null> {
    const y = GetYard(socket.userData);
    if (!BUILDINGS.includes(b)) return 'нет такого здания';
    const rec = NextRec(b, Level(y, b));
    if (!rec) return 'уже максимальный уровень';
    if (y.jobs[b]) return 'уже строится';
    if (Level(y, B.TREE) < rec.openCondition) return `нужен уровень дерева ${rec.openCondition}`;
    for (let i = 0; i < rec.items.length; i++) {
        if (GetItemCount(socket.userData, rec.items[i]) < (rec.nums[i] || 0)) return 'не хватает ресурсов';
    }
    for (let i = 0; i < rec.items.length; i++) if (rec.nums[i] > 0) await UseItem(socket, rec.items[i], rec.nums[i]);
    if (rec.time <= 0) {
        // открытие без ожидания — сразу готово
        await Finish(socket, y, b);
        return null;
    }
    y.jobs[b] = Date.now() + rec.time * 1000;
    SendTask(socket, y, b);
    return null;
}

async function Finish(socket: any, y: YardState, b: number) {
    delete y.jobs[b];
    y.levels[b] = Math.min(MaxLevel(b), Level(y, b) + 1);
    const lightGuide = b === B.LAMP && y.levels[b] === 1 && require('./Lamp').PrepareFirstLight(socket.userData);
    SendBuilding(socket, y, b);
    // дерево выросло — меняются замки у всех задач; иначе — только у этого здания
    // дерево выросло — у светильника могут открыться сборщики (уровни зависят от дерева)
    if (b === B.TREE) { if (Level(y, B.LAMP) > 0) SendBuilding(socket, y, B.LAMP); return; }
    SendTask(socket, y, b);
    if (lightGuide) require('./Lamp').StartLightGuide(socket, true); // после srefreshlampstand: точка уже стоит во дворе
}

// Клиент: таймер стройки дошёл до нуля
export function Arrive(socket: any, b: number) {
    const y = GetYard(socket.userData);
    if (BUILDINGS.includes(b)) SendTask(socket, y, b);
}

// Забрать готовую стройку (кнопка «Finish»)
export async function Complete(socket: any, b: number): Promise<string | null> {
    const y = GetYard(socket.userData);
    if (!BUILDINGS.includes(b)) return 'нет такого здания';
    const end = Number(y.jobs[b]) || 0;
    if (!end) { SendTask(socket, y, b); return 'не строится'; }
    if (end > Date.now()) { SendTask(socket, y, b); return 'ещё не готово'; }
    await Finish(socket, y, b);
    return null;
}

// Для панели: поставить уровни зданий
export function SetLevels(user: any, levels: Record<string, number>) {
    const y = GetYard(user);
    for (const b of BUILDINGS) if (levels[b] !== undefined) { y.levels[b] = Number(levels[b]) || 0; delete y.jobs[b]; }
    return GetYard(user);
}
export { WorkingNum };
