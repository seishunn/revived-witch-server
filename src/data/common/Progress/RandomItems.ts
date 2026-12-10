// Жилы маны, алтари лечения и кристаллы маны на этажах (cscenerandomreward) — как ждёт игра:
//  • Что стоит на сцене — таблица cscenerandomreward (sceneID, type: 3 — жила маны «manatree», 2 — алтарь лечения,
//    1 — кристалл маны, который высыпается из жилы). Где стоит — разметка карт игры (mapdata/xml.*_area,
//    <карта>_randomItem.xml): группы клеток под каждый объект; их столько же, сколько объектов сцены в таблице.
//    Точка объекта — центр группы; у квадрата 2×2 — левая нижняя клетка (так жила на 1-2 Floor 6 в оригинале).
//    Выгружено в data/excel/scene/randomitempoints.json: {карта: [[x, z, клеток], …]}.
//  • senterdungeon.objects.items — [{id записи, key, x, z, status}] (status 0 — полная/не тронута, 1 — уже собрана).
//  • ctouchdungeonobject {sceneId, keys}:
//      жила — srecordexploreaward {way GROUND: мана} (в «трофеи» этажа, без окна) и stouchmanacollector {manas — кристаллы,
//              игра рассыпает их вокруг и сама подбирает};
//      кристалл/алтарь — sgetdungeonrandomitem {sceneId, key}.
//    Мана за жилу (manaTree в «Наградах») выдаётся сразу при касании; подобранные кристаллы её не добавляют.
//  • Собранное помнится до следующего входа на этаж из списка (centerdungeon) — как сундуки на один заход.
import { CmdID } from '../../CmdID';
import RewardTable from '../../excel/scene/cscenerandomreward.json';
import SceneTable from '../../excel/scene/csceneinfostatic.json';
import Points from '../../excel/scene/randomitempoints.json';
import Cells from '../../excel/scene/randomitemcells.json'; // клетки групп (tools/export_randomitems.py)

const TYPE = { MANA: 1, SHRINE: 2, TREE: 3 };
const MANA = 35002;
const rows = (t: any): any[] => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data));
const Scenes = new Map<number, any>(rows(SceneTable).map(r => [Number(r.id), r]));
const Entries = new Map<number, any[]>();
for (const r of rows(RewardTable)) if (Number(r.sceneID) > 0) {
    const l = Entries.get(Number(r.sceneID)) || []; l.push(r); Entries.set(Number(r.sceneID), l);
}
for (const l of Entries.values()) l.sort((a, b) => a.id - b.id);
const PICKUP_ID = Number((rows(RewardTable).find(r => Number(r.type) === TYPE.MANA) || {}).id) || 5;

// объекты сцены с местами по разметке игры: [{id, key, x, z, type, effect}]
function BaseLayout(sceneId: number) {
    const list = Entries.get(Number(sceneId)) || [];
    const map = Scenes.get(Number(sceneId))?.mapAsset;
    const pts: number[][] = (Points as any)[map] || [];
    const obj = (e: any, x: number, z: number) => ({ id: Number(e.id), key: Number(e.id), x, z, type: Number(e.type), effect: Number(e.effect) });
    if (list.length <= pts.length || !pts.length) return list.slice(0, pts.length).map((e, i) => obj(e, pts[i][0], pts[i][1]));
    // Объектов больше, чем групп (2-1 Riverside Path, 2-2 Western Forest: две жилы и алтарь лечения на две группы).
    // Такая группа — блок клеток и одна клетка сбоку (у неё один сосед): сбоку стоит жила, в блоке последней группы — алтарь.
    // Как в оригинале: на 2-1 Riverside Path жила выше, на 2-2 Western Forest — левее, чем центр группы, и алтарь есть
    // (раньше лишний объект не ставился — алтаря на этих этажах не было).
    const groups = pts.map(p => ((Cells as any)[map] as number[][][] || []).find(g => g.some(c => c[0] === p[0] && c[1] === p[1])) || [[p[0], p[1]]]);
    const singles: number[][] = [], blocks: number[][] = [], shrineSpots: number[][] = [];
    for (const g of groups) {
        const has = (x: number, z: number) => g.some(c => c[0] === x && c[1] === z);
        const deg = (c: number[]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dz]) => has(c[0] + dx, c[1] + dz)).length;
        const side = g.length >= 3 ? g.filter(c => deg(c) === 1) : [];
        singles.push(...side);
        const block = g.filter(c => !side.includes(c));
        blocks.push(Center(block));
        // алтарь — в клетке блока дальше всего от жилы сбоку
        if (side.length) {
            const far = (c: number[]) => Math.min(...side.map(s => Math.hypot(s[0] - c[0], s[1] - c[1])));
            const best = Math.max(...block.map(far));
            shrineSpots.push(Center(block.filter(c => far(c) === best)));
        }
    }
    // Алтарь — в последней такой группе: на 2-2 Western Forest в оригинале он в нише у скалы (вторая группа),
    // а у первой жилы его нет. Его клетка — не центр блока
    const shrineBlocks = shrineSpots.length ? [...shrineSpots].reverse() : blocks;
    const used: number[][] = [];
    const take = (from: number[][]) => { const c = from.find(c => !used.includes(c)); if (c) used.push(c); return c; };
    const free = () => {
        // свободных мест нет — клетка любой группы, дальше всего от занятых
        let best: number[] | undefined, bestD = -1;
        for (const g of groups) for (const c of g) {
            if (used.some(u => u[0] === c[0] && u[1] === c[1])) continue;
            const d = Math.min(...used.map(u => Math.hypot(u[0] - c[0], u[1] - c[1])), Infinity);
            if (d > bestD) { bestD = d; best = c; }
        }
        if (best) used.push(best);
        return best;
    };
    const place = new Map<number, number[]>();
    for (const e of list) if (Number(e.type) === TYPE.SHRINE) { const c = take(shrineBlocks); if (c) place.set(Number(e.id), c); }
    for (const e of list) if (!place.has(Number(e.id))) { const c = take(singles) || take(blocks) || free(); if (c) place.set(Number(e.id), c); }
    return list.filter(e => place.has(Number(e.id))).map(e => obj(e, place.get(Number(e.id))![0], place.get(Number(e.id))![1]));
}
// ---------- правки из панели («Награды» → «Карта этажа»): перенести, добавить, убрать ----------
// В файлах игры есть только группы клеток, точных мест оригинала нет (у алтарей их нет вовсе) — их можно поправить вручную.
// settings/randomitems.json: { [сцена]: { moved: {key: [x, z]}, removed: [key], added: [{key, type, x, z}] } }
// Добавленный объект берёт запись cscenerandomreward того же вида (по ней игра выбирает модель и размер):
// с этой сцены, иначе из того же мира (12xxx — W1…), иначе любую. key — 700000 + n.
const { ReadSettings, WriteSettings } = require('../../../admin/SettingsFile');
const EDIT_FILE = 'randomitems.json';
type SceneEdit = { moved?: Record<string, number[]>; removed?: number[]; added?: { key: number; type: number; x: number; z: number }[] };
let Edits: Record<string, SceneEdit> = ReadSettings(EDIT_FILE) || {};
function RecordFor(sceneId: number, type: number) {
    const all = rows(RewardTable).filter(r => Number(r.type) === type && Number(r.sceneID) > 0);
    return all.find(r => Number(r.sceneID) === sceneId)
        || all.find(r => String(r.sceneID).slice(0, 2) === String(sceneId).slice(0, 2))
        || all[0];
}
function Layout(sceneId: number) {
    const e = Edits[String(sceneId)];
    const base = BaseLayout(sceneId);
    if (!e) return base;
    const removed = new Set((e.removed || []).map(Number));
    const out = base.filter(o => !removed.has(o.key)).map(o => {
        const m = e.moved?.[String(o.key)];
        return m ? { ...o, x: m[0], z: m[1], edited: true } : o;
    });
    for (const a of e.added || []) {
        const r = RecordFor(Number(sceneId), Number(a.type));
        if (r) out.push({ id: Number(r.id), key: Number(a.key), x: Number(a.x), z: Number(a.z), type: Number(a.type), effect: Number(r.effect), edited: true, added: true } as any);
    }
    return out;
}
function SaveEdits() { WriteSettings(EDIT_FILE, Edits); }
// action: move {key, x, z} | add {type: 3 жила / 2 алтарь, x, z} | remove {key} | reset — вернуть как в разметке игры
export function EditLayout(sceneId: number, req: any): string | null {
    const id = String(Number(sceneId));
    const e: SceneEdit = Edits[id] || (Edits[id] = {});
    const x = Math.round(Number(req.x)), z = Math.round(Number(req.z)), key = Number(req.key);
    const has = Layout(Number(sceneId)).some(o => o.key === key);
    switch (req.action) {
        case 'move':
            if (!has) return 'нет такого объекта';
            if (!Number.isFinite(x) || !Number.isFinite(z) || x < 0 || z < 0) return 'нужна клетка';
            { const a = (e.added || []).find(a => a.key === key); if (a) { a.x = x; a.z = z; } else (e.moved ||= {})[String(key)] = [x, z]; }
            break;
        case 'add': {
            const type = Number(req.type);
            if (type !== TYPE.TREE && type !== TYPE.SHRINE) return 'можно добавить жилу или алтарь';
            if (!Number.isFinite(x) || !Number.isFinite(z) || x < 0 || z < 0) return 'нужна клетка';
            if (!RecordFor(Number(sceneId), type)) return 'в игре нет такого объекта';
            const keys = new Set(Layout(Number(sceneId)).map(o => o.key));
            let k = 700001; while (keys.has(k)) k++;
            (e.added ||= []).push({ key: k, type, x, z });
            break;
        }
        case 'remove':
            if (!has) return 'нет такого объекта';
            if ((e.added || []).some(a => a.key === key)) e.added = e.added!.filter(a => a.key !== key);
            else { e.removed = [...new Set([...(e.removed || []), key])]; if (e.moved) delete e.moved[String(key)]; }
            break;
        case 'reset':
            delete Edits[id];
            break;
        default: return 'неизвестное действие';
    }
    if (Edits[id] && !Object.values(Edits[id]).some(v => Array.isArray(v) ? v.length : v && Object.keys(v).length)) delete Edits[id];
    SaveEdits();
    console.log(`[Этаж] сцена ${id}: расстановка изменена (${req.action})`);
    return null;
}
export const LayoutEdited = (sceneId: number) => !!Edits[String(sceneId)];

// Точка группы: клетка ближе всего к середине; при равенстве — левее, потом ниже (у квадрата 2×2 — левая нижняя)
function Center(cells: number[][]): number[] {
    const mx = cells.reduce((a, c) => a + c[0], 0) / cells.length, mz = cells.reduce((a, c) => a + c[1], 0) / cells.length;
    return [...cells].sort((a, b) => (Math.hypot(a[0] - mx, a[1] - mz) - Math.hypot(b[0] - mx, b[1] - mz)) || (a[0] - b[0]) || (b[1] - a[1]))[0];
}

const Used = (socket: any): Set<string> => (socket.randomUsed ||= new Set<string>());
export function Reset(socket: any) { socket.randomUsed = new Set<string>(); socket.manaPickups = new Map<number, number>(); }

// для senterdungeon.objects.items
export function SceneItems(socket: any, sceneId: number) {
    const used = Used(socket);
    return Layout(sceneId).map(o => ({ id: o.id, key: o.key, x: o.x, z: o.z, status: used.has(`${sceneId}:${o.key}`) ? 1 : 0 }));
}

const Send = (socket: any, name: string, file: string, data: any) => {
    const def = require('../../def/battle/' + file).default;
    for (const k of Object.keys(def.DefaultData)) if (Array.isArray(def.DefaultData[k])) def.DefaultData[k] = [];
    socket.send((CmdID.battle as any)[name], def.Marshal(data));
};

// ctouchdungeonobject
export async function Touch(socket: any, sceneId: number, keys: number[]) {
    const used = Used(socket);
    const layout = new Map(Layout(sceneId).map(o => [o.key, o]));
    const pickups: Map<number, number> = (socket.manaPickups ||= new Map());
    for (const key of keys.map(Number)) {
        const o = layout.get(key);
        if (!o) {
            // кристалл, высыпавшийся из жилы: мана уже выдана при касании жилы
            if (pickups.delete(key)) Send(socket, 'sgetdungeonrandomitem', 'sgetdungeonrandomitem', { sceneId, key });
            continue;
        }
        const tag = `${sceneId}:${key}`;
        if (used.has(tag)) continue;
        used.add(tag);
        if (o.type === TYPE.TREE) {
            const tree = require('../Battle/Rewards').GetRewards().manaTree || {};
            const per = Number(tree.perCrystal) || 0;
            const count = Math.max(1, o.effect > 0 ? o.effect : 5);
            const byScene = Number(tree.byScene?.[String(sceneId)]); // своя мана за жилу на этаже (1-3: 200)
            const total = byScene >= 0 && Number.isFinite(byScene) ? byScene : per * count;
            if (total > 0) {
                // без окна «Items Obtained» (sreceiveitems): в оригинале мана из жилы просто высыпается кристаллами
                const { AddItemInfos } = await require('../Item/AddItem').default(socket, [[MANA, total]], true);
                require('./FloorLoot').Add(socket, [[MANA, total]], AddItemInfos);
                Send(socket, 'srecordexploreaward', 'srecordexploreaward', { records: [{ id: MANA, key: 0, num: total, way: 4 }] });
            }
            const manas = [];
            for (let i = 0; i < count; i++) {
                const k = 900000 + (socket.manaPickupSeq = ((socket.manaPickupSeq || 0) + 1) % 90000);
                pickups.set(k, sceneId);
                manas.push({ id: PICKUP_ID, key: k, x: o.x, z: o.z, status: 0 });
            }
            Send(socket, 'stouchmanacollector', 'stouchmanacollector', { sceneId, key, manas });
            console.log(`[Жила маны] сцена ${sceneId}, жила ${key}: +${total} маны`);
        } else {
            if (o.type === TYPE.SHRINE) require('../Battle/DungeonHp').Heal(socket, o.effect); // алтарь лечения
            Send(socket, 'sgetdungeonrandomitem', 'sgetdungeonrandomitem', { sceneId, key });
            console.log(`[Этаж] сцена ${sceneId}: объект ${key} (тип ${o.type}) использован`);
        }
    }
}

// Для панели («Награды» → карта этажа): объекты сцены с местами и типом (3 — жила, 2 — алтарь, 1 — кристалл маны)
export function SceneLayout(sceneId: number) { return Layout(sceneId) as any[]; }

// Для панели («Награды» → жилы маны): жилы на сцене и сколько маны каждая даёт без настройки byScene
export function SceneTrees(sceneId: number): { count: number; crystals: number }[] {
    return Layout(sceneId).filter(o => o.type === TYPE.TREE).map(o => ({ count: 1, crystals: Math.max(1, o.effect > 0 ? o.effect : 5) }));
}
