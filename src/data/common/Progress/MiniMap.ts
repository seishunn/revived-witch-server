// Мини-карта этажа: открывается постепенно, как в оригинале (клиент: bm_minimap.lua, dm_minimap.lua).
//  • senterdungeon.mapOpened = 1 — карта открыта целиком; 0 — открыты только клетки points (видел) и prePoints (край видимого).
//    Номер клетки = строка * ширина карты + столбец (считает игра).
//  • Что открылось по пути, игра сама присылает раз в 5 секунд и при выходе со сцены — cupdatefogareal { sceneId, points, prePoints }.
// Раньше сервер всегда слал mapOpened = 1.
// Хранится: PlayerInfo.UserInfo.miniMap = { [сцена]: { p, o } } — битовые карты клеток в base64.
// Этаж пройден ещё до этого исправления (записи нет) — карта открыта целиком. Служебные сцены, пролог, воспоминание — тоже.
import * as P from './Progress';

const MAX_CELL = 32767; // клетки идут как int16
function Store(user: any): Record<string, { p: string; o: string }> {
    const ui = user?.PlayerInfo?.UserInfo;
    if (!ui) return {};
    if (!ui.miniMap || typeof ui.miniMap !== 'object') ui.miniMap = {};
    return ui.miniMap;
}
function Unpack(s?: string): Set<number> {
    const out = new Set<number>(), b = Buffer.from(String(s || ''), 'base64');
    for (let i = 0; i < b.length * 8; i++) if (b[i >> 3] & (1 << (i & 7))) out.add(i);
    return out;
}
function Pack(cells: Set<number>): string {
    if (!cells.size) return '';
    const b = Buffer.alloc((Math.max(...cells) >> 3) + 1);
    for (const c of cells) b[c >> 3] |= 1 << (c & 7);
    return b.toString('base64');
}

// Для senterdungeon
export function MapFor(user: any, scene: number): { mapOpened: number; points: number[]; prePoints: number[] } {
    const floor = P.FloorByScene(Number(scene)), rec = Store(user)[String(scene)];
    if (!floor || P.VILLAGE.houses.includes(Number(scene)) || (!rec && floor.sort <= P.GetProgress(user))) return { mapOpened: 1, points: [], prePoints: [] };
    return { mapOpened: 0, points: [...Unpack(rec?.p)], prePoints: [...Unpack(rec?.o)] };
}
// На сцене уже были (для точек на карте главы — sopendungeonlist)
export const Visited = (user: any, scene: number) => !!Store(user)[String(scene)] || Number(user?.BattleInfo?.DungeonInfo?.id) === Number(scene);
// cupdatefogareal
export function OnUpdate(user: any, scene: number, points: number[], prePoints: number[]) {
    if (!P.FloorByScene(Number(scene))) return;
    const st = Store(user), rec = st[String(scene)];
    const seen = Unpack(rec?.p), edge = Unpack(rec?.o);
    const ok = (c: number) => Number.isInteger(c) && c >= 0 && c <= MAX_CELL;
    for (const c of points) if (ok(c)) { seen.add(c); edge.delete(c); }
    for (const c of prePoints) if (ok(c) && !seen.has(c)) edge.add(c);
    st[String(scene)] = { p: Pack(seen), o: Pack(edge) };
}
// Сброс прогресса / перемотка — эти сцены снова не разведаны
export function Forget(user: any, scenes: number[]) {
    const st = Store(user);
    for (const s of scenes) delete st[String(s)];
}
