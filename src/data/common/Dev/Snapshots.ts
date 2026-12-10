// Точки сохранения аккаунта — чтобы проверять исправления, не проходя игру заново.
//
// Точка — полная копия аккаунта (как в Accounts.json) с подписью. Хранятся в settings/snapshots/<аккаунт>/:
//   index.json      — список точек (без данных), новые первыми
//   <id>.json       — сама копия
// Ручные точки — кнопкой в панели (вкладка «Игрок»), их сервер не удаляет.
// Автоматические — после каждой сценки этажа и выигранного сюжетного боя (AutoSaveNow), а также при каждом входе на этаж/сцену (centerdungeon, centerjumppoint, cjumptoscene): состояние ДО входа,
// подпись — куда входили. Хранятся последние AUTO_KEEP.
// Возврат к точке — AdminRouter.ts (/api/player/:account/snapshots/:id/restore): игрока отключает, аккаунт заменяет копией.
import fs from 'fs';
import path from 'path';
import { stringify } from 'json-bigint';
import { SettingsDir } from '../../../admin/SettingsFile';

export const AUTO_KEEP = 60;
const Root = path.join(SettingsDir, 'snapshots');

export interface SnapshotMeta {
    id: string; time: number; auto: boolean; label: string;
    name: string; level: number; passed: string; scene: string;
}

const safe = (s: string) => String(s).replace(/[^\w.-]+/g, '_') || 'account';
const Dir = (account: string) => path.join(Root, safe(account));
const IndexFile = (account: string) => path.join(Dir(account), 'index.json');

export function List(account: string): SnapshotMeta[] {
    try { return JSON.parse(fs.readFileSync(IndexFile(account), 'utf8')); } catch { return []; }
}
function WriteIndex(account: string, list: SnapshotMeta[]) {
    fs.mkdirSync(Dir(account), { recursive: true });
    fs.writeFileSync(IndexFile(account), JSON.stringify(list, null, 1), 'utf8');
}

// ---------- подписи ----------
const rows = (t: any): any[] => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data));
let sceneNames: Map<number, string> | null = null;
export function SceneLabel(sceneId: number): string {
    if (!sceneNames) {
        sceneNames = new Map();
        try {
            const words = new Map<number, string>(rows(require('../../excel/word/cwordscene_en.json')).map((w: any) => [Number(w.id), String(w.text)]));
            for (const s of rows(require('../../excel/scene/csceneinfostatic.json'))) sceneNames.set(Number(s.id), words.get(Number(s.nameTextID)) || String(s.name || ''));
        } catch { /* без названий */ }
    }
    const id = Number(sceneId) || 0;
    if (!id) return '';
    const floor = require('../Progress/Progress').FloorByScene(id);
    const name = sceneNames.get(id) || '';
    return [floor ? floor.floor : '', name, `(${id})`].filter(Boolean).join(' · ');
}
function Summary(data: any) {
    const info = data?.PlayerInfo?.UserInfo || {};
    const P = require('../Progress/Progress');
    const n = P.GetProgress(data);
    return {
        name: String(info.username || ''),
        level: Number(info.userlevel) || 0,
        passed: n ? (P.Floors.find((f: any) => f.sort === n)?.floor || String(n)) : '—',
        scene: SceneLabel(Number(data?.BattleInfo?.DungeonInfo?.id) || 0),
    };
}

// ---------- сохранение ----------
// Снять копию сейчас (текст), записать — потом (Save): так автоточка хранит состояние до входа на этаж
export function Capture(data: any): string { return stringify(data); }

export function Save(account: string, text: string, label: string, auto: boolean): SnapshotMeta {
    const time = Date.now();
    const id = `${time}-${auto ? 'a' : 'm'}`;
    const meta: SnapshotMeta = { id, time, auto, label: String(label || '').slice(0, 120) || (auto ? 'Автосохранение' : 'Точка'), ...Summary(JSON.parse(text)) };
    fs.mkdirSync(Dir(account), { recursive: true });
    fs.writeFileSync(path.join(Dir(account), id + '.json'), text, 'utf8');
    let list = [meta, ...List(account)];
    // лишние автоточки — удалить (ручные остаются)
    const autos = list.filter(m => m.auto);
    for (const old of autos.slice(AUTO_KEEP)) {
        try { fs.unlinkSync(path.join(Dir(account), old.id + '.json')); } catch { /* уже нет */ }
        list = list.filter(m => m.id !== old.id);
    }
    WriteIndex(account, list);
    return meta;
}

// Автоточка перед входом на сцену: text — Capture до входа
export function AutoSave(socket: any, text: string, sceneId: number) {
    try {
        if (!socket?.account || !text) return;
        Save(socket.account, text, 'Перед входом: ' + (SceneLabel(sceneId) || `сцена ${sceneId}`), true);
    } catch (e) { console.log('[Точки] не удалось сохранить автоточку:', e); }
}

// Автоточка «после …»: состояние сейчас
export function AutoSaveNow(socket: any, label: string) {
    try { if (socket?.account && socket.userData) Save(socket.account, Capture(socket.userData), label, true); }
    catch (e) { console.log('[Точки] не удалось сохранить автоточку:', e); }
}

export function Read(account: string, id: string): any | null {
    if (!List(account).some(m => m.id === id)) return null;
    try { return JSON.parse(fs.readFileSync(path.join(Dir(account), safe(id) + '.json'), 'utf8')); } catch { return null; }
}

export function Remove(account: string, id: string): boolean {
    const list = List(account);
    if (!list.some(m => m.id === id)) return false;
    try { fs.unlinkSync(path.join(Dir(account), safe(id) + '.json')); } catch { /* уже нет */ }
    WriteIndex(account, list.filter(m => m.id !== id));
    return true;
}

export function Rename(account: string, id: string, label: string): SnapshotMeta | null {
    const list = List(account);
    const m = list.find(x => x.id === id);
    if (!m) return null;
    m.label = String(label || '').slice(0, 120) || m.label;
    m.auto = false; // переименованная — значит нужная: больше не удаляется как автоточка
    WriteIndex(account, list);
    return m;
}
