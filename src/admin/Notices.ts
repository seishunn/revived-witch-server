// Объявления в игре (колокольчик): вкладки «Event Notice» (activity) и «Announcement» (system).
//
// Игра спрашивает адресную книгу  <сервер>/announcement/rw_en.json  -> {publish: {game, activity, system: {url}}}
// и затем списки объявлений по этим адресам. Объявления хранятся в settings/notices.json,
// картинки — в settings/notice-img (игра кэширует картинку по имени файла, поэтому имена уникальные).
import fs from 'fs';
import path from 'path';
import express, { Request, Response } from 'express';
import { SettingsDir, ReadSettings, WriteSettings } from './SettingsFile';

export type NoticeCategory = 'activity' | 'system';
export interface Notice {
    id: number;
    category: NoticeCategory;
    title: string;
    text: string;          // простой текст: пустая строка — абзац, **жирный** — выделение
    image?: string;        // файл в notice-img
    imageW?: number; imageH?: number;
    sort: number;          // меньше — выше в списке
    visible: boolean;
    start: number;         // показывать с (unix, сек); 0 — сразу
    end: number;           // до (unix, сек); 0 — всегда
    created: number;       // дата под заголовком (unix, сек)
    version: number;       // растёт при каждом изменении (по нему игра понимает, что есть новое)
}

export const ImgDir = path.join(SettingsDir, 'notice-img');
const FILE = 'notices.json';
const FAR_FUTURE = 4102444800; // 2100 год
const IMG_WIDTH = 1314;        // ширина картинки в окне объявлений (как у оригинальных)

export const Categories: Record<NoticeCategory, string> = { activity: 'Event Notice (события)', system: 'Announcement (объявления)' };

export function LoadNotices(): Notice[] {
    const list = ReadSettings<Notice[]>(FILE);
    return Array.isArray(list) ? list : DefaultNotices();
}
export function SaveNotices(list: Notice[]) { WriteSettings(FILE, list); }

function DefaultNotices(): Notice[] {
    const now = Math.floor(Date.now() / 1000);
    return [{
        id: 1, category: 'system', title: 'Добро пожаловать!', sort: 1, visible: true, start: 0, end: 0, created: now, version: 1,
        text: 'Сервер работает.\n\nОбъявления можно менять в веб-панели на вкладке **Новости**.',
    }];
}

// ---------- текст -> HTML, который понимает игра ----------
const WHITE = 'rgb(255, 255, 255)', ACCENT = 'rgb(255, 153, 0)';
function Inline(s: string) {
    // игра не понимает HTML-сущности (кроме &nbsp;), а «<» ломает её разбор — заменяем похожими символами
    s = s.replace(/</g, '‹').replace(/>/g, '›').replace(/"/g, '”');
    const parts = s.split(/\*\*(.+?)\*\*/g);
    return parts.map((p, i) => p === '' ? '' : i % 2
        ? `<strong style="color: ${ACCENT};">${p}</strong>`
        : `<span style="color: ${WHITE};">${p}</span>`).join('');
}
export function ToHtml(n: Notice, base: string) {
    let html = '';
    const img = n.image ? `<img src="${base}/announcement/img/${n.image}?width=${IMG_WIDTH}+height=${Math.round((n.imageH || 1) * IMG_WIDTH / (n.imageW || IMG_WIDTH))}">` : '';
    html += `<h1>${img}<strong style="color: ${ACCENT};">${Inline(n.title).replace(/<\/?span[^>]*>/g, '')}</strong></h1>`;
    for (const line of String(n.text || '').replace(/\r/g, '').split('\n')) {
        html += line.trim() ? `<p>${Inline(line)}</p>` : '<p><br></p>';
    }
    return html;
}

function Piece(n: Notice, base: string) {
    return {
        ID: n.id, title: n.title.replace(/</g, '‹').replace(/>/g, '›'), content: ToHtml(n, base), type: '', version: n.version, platform: 'Any', channel: '',
        check: false, visible: true, sortindex: n.sort,
        effectivedate: n.start || 1, whendisplay: n.end || FAR_FUTURE, displaytime: n.created,
    };
}

function Placeholder(category: NoticeCategory, base: string) {
    // пустую вкладку окно игры не переживает — показываем заглушку
    const n: Notice = { id: 0, category, title: 'Новостей пока нет', text: 'Здесь будут новости сервера.', sort: 999, visible: true, start: 0, end: 0, created: 1, version: 1 };
    return Piece(n, base);
}

export function ListFor(category: NoticeCategory, base: string) {
    const now = Math.floor(Date.now() / 1000);
    const list = LoadNotices().filter(n => n.category === category && n.visible && (!n.start || n.start < now) && (!n.end || now < n.end));
    return list.length ? list.map(n => Piece(n, base)) : [Placeholder(category, base)];
}

// ---------- адреса для игры ----------
export function GameRouter() {
    const r = express.Router();
    const base = (req: Request) => `http://${req.headers.host}`;
    r.get('/list/:type.json', (req: Request, res: Response) => {
        const t = req.params.type;
        if (t === 'game') return res.json([]); // окно при входе (техработы/обновление) — не используем
        if (t !== 'activity' && t !== 'system') return res.json([]);
        res.json(ListFor(t, base(req)));
    });
    r.use('/img', express.static(ImgDir, { fallthrough: false, maxAge: '30d' }));
    // адресная книга: /announcement/rw_en.json (rw_kr, rw_jp)
    r.get('/:id.json', (req: Request, res: Response) => {
        const b = base(req) + '/announcement/list';
        const urls = { game: { url: b + '/game.json' }, activity: { url: b + '/activity.json' }, system: { url: b + '/system.json' } };
        res.json({ publish: urls, test: urls });
    });
    return r;
}

// ---------- для панели ----------
const IMG_TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg' };

export function SaveImage(dataUrl: string): string {
    const m = /^data:(image\/(?:png|jpeg));base64,(.+)$/.exec(dataUrl || '');
    if (!m) throw new Error('картинка должна быть PNG или JPG');
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > 5 * 1024 * 1024) throw new Error('картинка больше 5 МБ');
    fs.mkdirSync(ImgDir, { recursive: true });
    const name = `n${Date.now()}.${IMG_TYPES[m[1]]}`;
    fs.writeFileSync(path.join(ImgDir, name), buf);
    return name;
}

export function Validate(b: any): string | null {
    if (!b || typeof b !== 'object') return 'нет данных';
    if (b.category !== 'activity' && b.category !== 'system') return 'неизвестная вкладка';
    if (!String(b.title || '').trim()) return 'нужен заголовок';
    if (String(b.title).length > 100) return 'заголовок длиннее 100 символов';
    if (String(b.text || '').length > 20000) return 'текст слишком длинный';
    for (const k of ['sort', 'start', 'end']) if (b[k] !== undefined && !Number.isFinite(Number(b[k]))) return `${k}: нужно число`;
    if (b.start && b.end && Number(b.end) <= Number(b.start)) return 'конец показа раньше начала';
    return null;
}

export function Upsert(b: any): Notice {
    const list = LoadNotices();
    const now = Math.floor(Date.now() / 1000);
    let n = list.find(x => x.id === Number(b.id));
    let image = n?.image, imageW = n?.imageW, imageH = n?.imageH;
    if (b.imageData) {
        image = SaveImage(b.imageData);
        imageW = Number(b.imageW) || IMG_WIDTH; imageH = Number(b.imageH) || 400;
    }
    if (b.removeImage) image = imageW = imageH = undefined;
    const fields = {
        category: b.category, title: String(b.title).trim(), text: String(b.text || ''), image, imageW, imageH,
        sort: Number(b.sort) || 0, visible: b.visible !== false, start: Number(b.start) || 0, end: Number(b.end) || 0,
    };
    if (n) {
        Object.assign(n, fields, { version: n.version + 1 });
    } else {
        n = { id: Math.max(0, ...list.map(x => x.id)) + 1, created: now, version: 1, ...fields } as Notice;
        list.push(n);
    }
    SaveNotices(list);
    return n;
}

export function Remove(id: number): boolean {
    const list = LoadNotices();
    const i = list.findIndex(x => x.id === id);
    if (i < 0) return false;
    list.splice(i, 1);
    SaveNotices(list);
    return true;
}
