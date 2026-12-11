// Домик ведьмы (здание 500 во дворе): этажи, мебель, куклы-жильцы, название и свои темы.
//
// Хранится в PlayerInfo.UserInfo.yard.room:
//   { name, floors: { [этаж]: { furniture: [{key, itemId, x, y}], roles: [ключ куклы] } },
//     themes: [{key, name, items: [{itemId, x, y}]}], themeSeq }
// Этажей столько, сколько даёт уровень домика (cdormlv.floorID). Мебель — предметы из сумки мебели (6),
// у каждого предмета мебели свой ключ (см. Furniture.ts), на этаже он ставится по этому ключу.
import FurnitureData from './client_furniture.json'; // из таблиц клиента: tools/export_furniture.py
import DormLvTable from '../../excel/courtyard/cdormlv.json';
import ComfortLvTable from '../../excel/courtyard/cdormcomfortlv.json';
import { CmdID } from '../../CmdID';
import SChangeRoomName from '../../def/yard/schangeroomname';
import SPlaceFurniture from '../../def/yard/splacefurniture';
import SRefreshFloor from '../../def/yard/srefreshfloor';
import SAddTheme from '../../def/yard/saddtheme';
import SDeleteTheme from '../../def/yard/sdeletetheme';
import SChangeThemeName from '../../def/yard/schangethemename';

export const ROLES_PER_FLOOR = 5;
const NAME_MAX = 20;
const THEMES_MAX = 20;
const FURNITURE_BAG = 6;

const comfortOf = new Map<number, number>((FurnitureData as any).furniture.map((f: any) => [f.id, Number(f.comfort) || 0]));
export function IsFurnitureId(id: number) { return comfortOf.has(id); }
const floorsByLevel = new Map<number, number>((Object.values((DormLvTable as any).Data) as any[]).map(r => [r.id, Number(r.floorID) || 1]));
const comfortLvs = (Object.values((ComfortLvTable as any).Data) as any[]).sort((a, b) => a.confort - b.confort);

export function FloorCount(level: number) {
    if (level <= 0) return 0;
    let n = 1;
    for (const [lv, f] of floorsByLevel) if (lv <= level) n = Math.max(n, f);
    return n;
}

interface Placed { key: number; itemId: number; x: number; y: number }
interface FloorState { furniture: Placed[]; roles: number[] }
export interface RoomState { name: string; floors: Record<string, FloorState>; themes: { key: number; name: string; items: { itemId: number; x: number; y: number }[] }[]; themeSeq: number }

export function GetRoom(yard: any, level: number): RoomState {
    if (!yard.room || typeof yard.room !== 'object') yard.room = {};
    const r = yard.room;
    if (typeof r.name !== 'string') r.name = '';
    if (!r.floors || typeof r.floors !== 'object') r.floors = {};
    if (!Array.isArray(r.themes)) r.themes = [];
    if (!Number.isInteger(r.themeSeq)) r.themeSeq = r.themes.reduce((m: number, t: any) => Math.max(m, t.key || 0), 0);
    for (let f = 1; f <= FloorCount(level); f++) {
        const fl = r.floors[f] || (r.floors[f] = {});
        if (!Array.isArray(fl.furniture)) fl.furniture = [];
        if (!Array.isArray(fl.roles)) fl.roles = [];
    }
    return r;
}

// ---------- в формат протокола ----------
function ComfortRecord(comfort: number) {
    let rec = comfortLvs[0];
    for (const r of comfortLvs) if (comfort >= r.confort) rec = r;
    return rec || { likability: 0, emotion: 0 };
}
export function FloorBean(room: RoomState, id: number) {
    const fl = room.floors[id] || { furniture: [], roles: [] };
    const comfort = fl.furniture.reduce((s, f) => s + (comfortOf.get(f.itemId) || 0), 0);
    const rec = ComfortRecord(comfort);
    return {
        id, recovery: Number(rec.emotion) || 0, good: Number(rec.likability) || 0,
        furniture: fl.furniture.map(f => ({ key: f.key, itemId: f.itemId, point: { x: f.x, y: f.y } })),
        // до следующего начисления энергии, мс (0 — энергия полная) — Energy.ts
        rolesLeftRecoveryTime: fl.roles.map(k => [k, BigInt(Math.max(0, Math.round((Number((room as any).recovery?.[k]) || 0) - Date.now())))]),
    };
}
function ThemeBean(t: RoomState['themes'][number]) {
    return { key: t.key, name: t.name, furniturePositions: t.items.map(i => ({ itemId: i.itemId, point: { x: i.x, y: i.y } })) };
}
export function RoomBean(room: RoomState, level: number) {
    const floors: [number, any][] = [];
    for (let f = 1; f <= FloorCount(level); f++) floors.push([f, FloorBean(room, f)]);
    return { name: room.name, id: 500, level, floors, defaultTheme: room.themes.map(ThemeBean) };
}

// ---------- действия ----------
function CleanName(s: any) { return String(s || '').replace(/[\r\n\t]/g, ' ').trim().slice(0, NAME_MAX); }
function HasFloor(room: RoomState, level: number, id: number) { return Number.isInteger(id) && id >= 1 && id <= FloorCount(level) && !!room.floors[id]; }

export function Rename(socket: any, room: RoomState, name: string) {
    room.name = CleanName(name);
    socket.send(CmdID.yard.schangeroomname, SChangeRoomName.Marshal({ name: room.name }));
}

// Расставить мебель на этаже (клиент присылает всю мебель этажа целиком)
export function PlaceFurniture(socket: any, room: RoomState, level: number, floorId: number, list: any[]): string | null {
    if (!HasFloor(room, level, floorId)) return `нет этажа ${floorId}`;
    const Energy = require("./Energy");
    Energy.Settle(socket.userData); // начислить энергию до переселения
    const bag = (socket.userData.PlayerInfo.Bags.find(([t]: any) => t === FURNITURE_BAG) || [0, { items: [] }])[1];
    const owned = new Map<number, number>(bag.items.map((i: any) => [i.key, i.id]));
    const seen = new Set<number>();
    const placed: Placed[] = [];
    for (const f of list || []) {
        const key = Number(f.key), itemId = owned.get(key);
        if (!itemId || seen.has(key)) continue; // нет такой мебели в сумке или поставлена дважды
        seen.add(key);
        placed.push({ key, itemId, x: Number(f.point?.x) || 0, y: Number(f.point?.y) || 0 });
    }
    // та же вещь не может стоять на двух этажах
    for (const [id, fl] of Object.entries(room.floors)) if (Number(id) !== floorId) fl.furniture = fl.furniture.filter(f => !seen.has(f.key));
    room.floors[floorId].furniture = placed;
    socket.send(CmdID.yard.splacefurniture, SPlaceFurniture.Marshal({ floor: FloorBean(room, floorId) } as any));
    return placed.length < (list || []).length ? 'часть мебели не найдена в сумке' : null;
}

// Поселить кукол на этаж (клиент присылает весь список жильцов этажа)
export function SetRoles(socket: any, room: RoomState, level: number, floorId: number, roles: number[]): string | null {
    if (!HasFloor(room, level, floorId)) return `нет этажа ${floorId}`;
    if (roles.some(id => require('./Training').IsTraining(socket.userData, Number(id)))) return 'кукла на тренировке';
    const Energy = require("./Energy");
    Energy.Settle(socket.userData); // начислить энергию до переселения
    const have = new Set<number>((socket.userData.PlayerInfo.Roles || []).map((r: any) => r.id));
    const list = [...new Set((roles || []).map(Number))].filter(k => have.has(k)).slice(0, ROLES_PER_FLOOR);
    const moved = new Set(list);
    const changed: number[] = [];
    for (const [id, fl] of Object.entries(room.floors)) {
        if (Number(id) === floorId) continue;
        const before = fl.roles.length;
        fl.roles = fl.roles.filter(k => !moved.has(k));
        if (fl.roles.length !== before) changed.push(Number(id));
    }
    room.floors[floorId].roles = list;
    Energy.Settle(socket.userData); // новые жильцы начинают восстанавливаться с этого момента
    try { require("./Alchemy").OnRolesMoved(socket, list); } catch (e) { console.error(e); } // кукла не может быть сразу и в лаборатории
    try { require("./Mirror").OnRolesMoved(socket, list); } catch (e) { console.error(e); } // и в зеркале
    for (const id of changed) socket.send(CmdID.yard.srefreshfloor, SRefreshFloor.Marshal({ floor: FloorBean(room, id) } as any));
    socket.send(CmdID.yard.srefreshfloor, SRefreshFloor.Marshal({ floor: FloorBean(room, floorId) } as any));
    return null;
}

export function AddTheme(socket: any, room: RoomState, name: string, list: any[]): string | null {
    if (room.themes.length >= THEMES_MAX) return 'слишком много тем';
    const items = (list || []).map(f => ({ itemId: Number(f.itemId), x: Number(f.point?.x) || 0, y: Number(f.point?.y) || 0 })).filter(i => IsFurnitureId(i.itemId));
    const t = { key: ++room.themeSeq, name: CleanName(name) || `Тема ${room.themeSeq}`, items };
    room.themes.push(t);
    socket.send(CmdID.yard.saddtheme, SAddTheme.Marshal({ theme: ThemeBean(t) } as any));
    return null;
}
export function DeleteTheme(socket: any, room: RoomState, key: number) {
    const i = room.themes.findIndex(t => t.key === key);
    if (i >= 0) room.themes.splice(i, 1);
    socket.send(CmdID.yard.sdeletetheme, SDeleteTheme.Marshal({ key }));
}
export function RenameTheme(socket: any, room: RoomState, key: number, name: string) {
    const t = room.themes.find(x => x.key === key);
    if (!t) return 'нет такой темы';
    t.name = CleanName(name) || t.name;
    socket.send(CmdID.yard.schangethemename, SChangeThemeName.Marshal({ key, name: t.name }));
    return null;
}
