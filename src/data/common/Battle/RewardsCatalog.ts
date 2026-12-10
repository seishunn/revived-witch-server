// Справочник для панели («Награды» → сюжет): бои, сундуки и жилы маны на этажах сюжета — с подписями,
// чтобы награду можно было задать, не зная номеров из таблиц.
import fs from 'fs';
import path from 'path';
import { TranslationDir } from '../../../admin/SettingsFile';

const rows = (t: any): any[] => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data));
// текст игры с учётом перевода из панели (settings/translation/<таблица>.json)
function Words(table: string): Map<number, string> {
    const m = new Map<number, string>(rows(require(`../../excel/word/${table}.json`)).map((w: any) => [Number(w.id), String(w.text)]));
    try {
        const tr = JSON.parse(fs.readFileSync(path.join(TranslationDir, table + '.json'), 'utf8'));
        for (const [id, t] of Object.entries<any>(tr)) if (t) m.set(Number(id), String(t));
    } catch { /* перевода нет */ }
    return m;
}

let cache: any = null;
export function StoryCatalog() {
    if (cache) return cache;
    const P = require('../Progress/Progress');
    const { SceneLabel } = require('../Dev/Snapshots');
    const battleWords = Words('cwordbattle_en');
    const monsters = new Map<number, any>(rows(require('../../excel/npc/cmonsterconfig.json')).map((m: any) => [Number(m.id), m]));
    const battleInfo = new Map<number, any>(rows(require('../../excel/battle/cbattleinfo.json')).map((b: any) => [Number(b.id), b]));
    // сцены сюжета: этажи основной линии + сцены воспоминаний и катсцен с боями (11xxx — воспоминания)
    const isStory = (scene: number) => !!P.FloorByScene(scene) || (scene >= 11000 && scene < 12000);
    const sceneOrder = (scene: number) => { const f = P.FloorByScene(scene); return f ? f.sort * 100000 + scene : 99 * 100000 + scene; };

    const byBattle = new Map<number, { battleId: number; scenes: Set<number>; enemies: string[] }>();
    for (const d of rows(require('../../excel/dungeonbattle/cdungeonbattleconfig.json'))) {
        const scene = Number(d.Sceneid), id = Number(d.BattleID);
        if (!id || !isStory(scene)) continue;
        const b = byBattle.get(id) || { battleId: id, scenes: new Set<number>(), enemies: [] };
        b.scenes.add(scene);
        if (!b.enemies.length) {
            const names = new Map<string, number>();
            for (const pos of battleInfo.get(id)?.enemyPositions || []) {
                const mid = Number(String(pos).split('@')[0]);
                const m = monsters.get(mid);
                if (!m) continue;
                const name = battleWords.get(Number(m.nameTextID)) || String(m.name || mid);
                names.set(name, (names.get(name) || 0) + 1);
            }
            b.enemies = [...names].map(([n, c]) => c > 1 ? `${n} ×${c}` : n);
        }
        byBattle.set(id, b);
    }
    const battles = [...byBattle.values()]
        .map(b => ({ battleId: b.battleId, scenes: [...b.scenes].sort((x, y) => sceneOrder(x) - sceneOrder(y)), enemies: b.enemies }))
        .sort((a, b) => sceneOrder(a.scenes[0]) - sceneOrder(b.scenes[0]) || a.battleId - b.battleId)
        .map(b => ({ ...b, where: b.scenes.map(s => SceneLabel(s)).join('; ') }));

    const R = require('./Rewards');
    const boxes = rows(require('../../excel/sceneinteractive/cboxconfig.json'))
        .filter((b: any) => isStory(Number(b.SceneID)))
        .map((b: any) => ({
            boxId: Number(b.id), scene: Number(b.SceneID), where: SceneLabel(Number(b.SceneID)), position: String(b.position || ''),
            model: String(b.assetName || ''), breakable: Number(b.reward_id) === 2784,
            table: R.TableChestItems(Number(b.id)) || [],
        }))
        .sort((a: any, b: any) => sceneOrder(a.scene) - sceneOrder(b.scene) || a.boxId - b.boxId);

    const RI = require('../Progress/RandomItems');
    const scenes = new Set<number>();
    for (const f of P.Floors) for (const s of [f.sceneid, ...(f.smallnodeid || [])]) scenes.add(Number(s));
    const veins = [...scenes].sort((a, b) => sceneOrder(a) - sceneOrder(b))
        .map(s => ({ scene: s, where: SceneLabel(s), trees: RI.SceneTrees(s) }))
        .filter(v => v.trees.length)
        .map(v => ({ scene: v.scene, where: v.where, count: v.trees.length, crystals: v.trees[0].crystals }));

    // сцены для карты: этажи сюжета (по порядку) и воспоминания
    const mapScenes = [...new Set([...scenes, ...battles.flatMap(b => b.scenes), ...boxes.map((b: any) => b.scene)])]
        .filter(isStory).sort((a, b) => sceneOrder(a) - sceneOrder(b))
        .map(s => ({ scene: s, where: SceneLabel(s), hasMap: !!Grid(s) }));

    cache = { battles, boxes, veins, scenes: mapScenes };
    return cache;
}

// ---------- карта этажа ----------
// Сетка — data/excel/scene/mapgrids.json (выгрузка tools/export_maps.py из mapdata игры: <карта>_block.xml),
// rows[z][x]: «#» — стена, «.» — пол. Координаты объектов в таблицах игры — те же клетки «x,z».
let grids: any = null, sceneRows: Map<number, any> | null = null;
function SceneRow(sceneId: number) {
    if (!sceneRows) sceneRows = new Map(rows(require('../../excel/scene/csceneinfostatic.json')).map((s: any) => [Number(s.id), s]));
    return sceneRows.get(Number(sceneId));
}
function Grid(sceneId: number) {
    if (!grids) { try { grids = require('../../excel/scene/mapgrids.json'); } catch { grids = {}; } }
    return grids[SceneRow(sceneId)?.mapAsset] || null;
}
const xz = (s: any) => { const [x, z] = String(s || '').split(',').map(Number); return Number.isFinite(x) && Number.isFinite(z) ? { x, z } : null; };

export function StoryMap(sceneId: number) {
    const cat = StoryCatalog();
    const { SceneLabel } = require('../Dev/Snapshots');
    const objects: any[] = [];
    const enemies = new Map<number, string[]>(cat.battles.map((b: any) => [b.battleId, b.enemies]));
    for (const d of rows(require('../../excel/dungeonbattle/cdungeonbattleconfig.json'))) {
        if (Number(d.Sceneid) !== sceneId || !Number(d.BattleID)) continue;
        const p = xz(d.Situation); if (!p) continue;
        objects.push({ kind: 'battle', id: Number(d.BattleID), ...p, moving: Number(d.Ismoved) > 0 || Number(d.chasingRoute) > 0, enemies: enemies.get(Number(d.BattleID)) || [] });
    }
    for (const b of cat.boxes) if (b.scene === sceneId) { const p = xz(b.position); if (p) objects.push({ kind: b.breakable ? 'break' : 'box', id: b.boxId, ...p, model: b.model }); }
    const KIND: Record<number, string> = { 3: 'tree', 2: 'shrine', 1: 'crystal' };
    for (const o of require('../Progress/RandomItems').SceneLayout(sceneId)) objects.push({ kind: KIND[o.type] || 'item', id: o.id, key: o.key, x: o.x, z: o.z, crystals: o.effect > 0 ? o.effect : 5, edited: !!o.edited, added: !!o.added });
    const jump = rows(require('../../excel/scene/cscenejump.json')).find((j: any) => Number(j.id) === sceneId);
    if (jump) {
        const p = xz(jump.enterID); if (p) objects.push({ kind: 'enter', id: 0, ...p });
        (jump.exitSituation || []).forEach((s: string, i: number) => {
            const [x, z, w, h] = String(s).split(',').map(Number);
            const to = Number(jump.aimSceneID?.[i]) || 0;
            if (Number.isFinite(x)) objects.push({ kind: 'exit', id: to, x, z, w: w || 1, h: h || 1, to: to ? SceneLabel(to) : '' });
        });
    }
    return { scene: sceneId, where: SceneLabel(sceneId), map: Grid(sceneId), objects, layoutEdited: require('../Progress/RandomItems').LayoutEdited(sceneId) };
}
