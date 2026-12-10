// Исследование этажей сюжета (сундуки) и награды за исследование — как ждёт игра (mainline/newmainlinefloordialog):
//  • Сундуки на карте игра ставит сама по своей таблице cboxconfig (SceneID, position). Сервер в senterdungeon.objects.box
//    сообщает, какие уже открыты: они стоят открытыми и больше ничего не дают. Раньше список был пустым — сундуки
//    закрывались заново при каждом заходе.
//  • Что внутри сундука — Rewards.ChestItems (по умолчанию: «возможная добыча» этажа + Hematite, как на роликах 1-1).
//  • Прогресс этажа (Exploration Progress у этажа): sopendungeonlist.zone {openedBoxes, totalBoxes, isReceived}
//    и то же у каждой точки этажа (checkPoint/smallPoint). Когда открыты все сундуки — можно забрать
//    chestrewardItems этажа (Souls ×20, подарок, Hematite ×2): creceivedungeonpointaward → sreceivedungeonpointaward.
//  • Прогресс главы (clearZones/totalZones — пройденные этажи главы): когда пройдены все — worldrewardItems главы
//    (cdungeonselectworld): creceivedungeonworldaward → sreceivedungeonworldaward.
// Хранится: UserInfo.openedBoxes [id сундука], UserInfo.pointAwards [id этажа], UserInfo.worldAwards [id главы].
import { CmdID } from '../../CmdID';
import BoxTable from '../../excel/sceneinteractive/cboxconfig.json';
import MainLineTable from '../../excel/dungeonselect/cdungeonselectmainline.json';
import WorldTable from '../../excel/dungeonselect/cdungeonselectworld.json';

const rows = (t: any): any[] => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data));
const BoxesByScene = new Map<number, number[]>();
for (const b of rows(BoxTable)) {
    const l = BoxesByScene.get(Number(b.SceneID)) || []; l.push(Number(b.id)); BoxesByScene.set(Number(b.SceneID), l);
}
const Floors = new Map<number, any>(rows(MainLineTable).map(f => [Number(f.id), f]));
const Worlds = new Map<number, any>(rows(WorldTable).map(w => [Number(w.id), w]));
const BoxScene = new Map<number, number>(rows(BoxTable).map(b => [Number(b.id), Number(b.SceneID)]));

const Info = (user: any) => user.PlayerInfo.UserInfo;
const List = (user: any, key: string): number[] => (Info(user)[key] ||= []);
export const IsOpened = (user: any, boxId: number) => List(user, 'openedBoxes').includes(Number(boxId));
export const BoxExists = (boxId: number) => BoxScene.has(Number(boxId));

// сундук открыт впервые → true
export function MarkOpened(user: any, boxId: number): boolean {
    if (IsOpened(user, boxId)) return false;
    List(user, 'openedBoxes').push(Number(boxId));
    return true;
}

// для senterdungeon.objects.box
export const OpenedInScene = (user: any, sceneId: number) =>
    (BoxesByScene.get(Number(sceneId)) || []).filter(id => IsOpened(user, id));

export function Point(user: any, sceneId: number) {
    const all = BoxesByScene.get(Number(sceneId)) || [];
    return { openedBoxes: all.filter(id => IsOpened(user, id)).length, totalBoxes: all.length };
}
const ScenesOf = (f: any): number[] => [Number(f.sceneid), ...((f.smallnodeid || []) as number[]).map(Number)];
export function Zone(user: any, floorId: number) {
    const f = Floors.get(Number(floorId));
    let openedBoxes = 0, totalBoxes = 0;
    for (const s of f ? ScenesOf(f) : []) { const p = Point(user, s); openedBoxes += p.openedBoxes; totalBoxes += p.totalBoxes; }
    return { openedBoxes, totalBoxes, isReceived: List(user, 'pointAwards').includes(Number(floorId)) ? 1 : 0 };
}
export const WorldReceived = (user: any, worldId: number) => List(user, 'worldAwards').includes(Number(worldId)) ? 1 : 0;

const zip = (ids: number[] = [], nums: number[] = []) =>
    ids.map((id, i) => [Number(id), Number(nums[i]) || 1] as [number, number]).filter(([id, n]) => id > 0 && n > 0);

async function Give(socket: any, items: [number, number][]) {
    if (!items.length) return [];
    return (await require('../Item/AddItem').default(socket, items, true)).AddItemInfos || [];
}
function Reply(socket: any, name: 'sreceivedungeonpointaward' | 'sreceivedungeonworldaward', id: number, items: any[]) {
    const def = require('../../def/battle/' + name).default;
    def.DefaultData.items = [];
    socket.send((CmdID.battle as any)[name], def.Marshal({ id, items }));
}

// creceivedungeonpointaward — награда за исследование этажа (все сундуки открыты)
export async function ReceivePoint(socket: any, floorId: number) {
    const user = socket.userData, f = Floors.get(Number(floorId)), z = Zone(user, floorId);
    if (!f || z.isReceived || !z.totalBoxes || z.openedBoxes < z.totalBoxes) {
        console.log(`[Исследование] этаж ${floorId}: награду забрать нельзя (${z.openedBoxes}/${z.totalBoxes}, получена ${z.isReceived})`);
        return;
    }
    List(user, 'pointAwards').push(Number(floorId));
    const items = zip(f.chestrewardItems, f.chestrewardItemNums);
    Reply(socket, 'sreceivedungeonpointaward', Number(floorId), await Give(socket, items));
    console.log(`[Исследование] этаж ${floorId}: награда ${JSON.stringify(items)}`);
}

// creceivedungeonworldaward — награда главы (все этажи пройдены)
export async function ReceiveWorld(socket: any, worldId: number) {
    const user = socket.userData, w = Worlds.get(Number(worldId));
    const { FloorById, GetProgress } = require('./Progress');
    const progress = GetProgress(user);
    const floors = ((w?.floorlist || []) as number[]).map(id => FloorById(id)).filter(Boolean);
    const cleared = floors.length > 0 && floors.every((f: any) => f.sort <= progress);
    if (!w || WorldReceived(user, worldId) || !cleared) {
        console.log(`[Исследование] глава ${worldId}: награду забрать нельзя`);
        return;
    }
    List(user, 'worldAwards').push(Number(worldId));
    const items = zip(w.worldrewardItems, w.worldrewardItemNums);
    Reply(socket, 'sreceivedungeonworldaward', Number(worldId), await Give(socket, items));
    console.log(`[Исследование] глава ${worldId}: награда ${JSON.stringify(items)}`);
}
