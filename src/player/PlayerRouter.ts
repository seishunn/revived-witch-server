// Страница для игроков: http://<адрес сервера>:5000/ — скачать игру и выдать себе предметы по почте.
// Открывается с любого устройства (в отличие от панели /admin). Вход: UID из игры + код, который приходит в игровую почту.
import express, { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { ReadSettings, WriteSettings } from '../admin/SettingsFile';
import { UpdateDir } from '../http/UpdateServer';

const router = express.Router();
router.use(express.json({ limit: '1mb' }));
const ok = (res: Response, data: any = {}) => res.json({ ok: true, ...data });
const fail = (res: Response, error: string, code = 400) => res.status(code).json({ ok: false, error });

// ---------- аккаунты (через пул сервера, как в панели) ----------
function Pool(): any { return require('../index').default; }
function Accounts(): Record<string, any> { return Pool()?.AccountData || {}; }
function AccountByUid(uid: number): string | null {
    for (const [account, acc] of Object.entries<any>(Accounts())) if (Number(acc?.PlayerInfo?.UserInfo?.userid) === uid) return account;
    return null;
}
function SocketFor(account: string): any {
    const online = Object.values<any>(Pool()?.clients || {}).map(c => c.socket).find(s => s && s.account === account && s.userData);
    if (online) return online;
    const acc = Accounts()[account];
    return acc ? { account, userData: acc, send: () => { /* игрок не в сети */ }, offline: true } : null;
}

// ---------- вход по коду из игровой почты ----------
// сессии хранятся по хешу ключа: сам ключ есть только в браузере игрока
const SESSIONS_FILE = 'player_sessions.json';
const sessions: Record<string, { uid: number; created: number; used: number }> = ReadSettings(SESSIONS_FILE) || {};
let sessionsDirty = false;
setInterval(() => { if (sessionsDirty) { sessionsDirty = false; WriteSettings(SESSIONS_FILE, sessions); } }, 10000).unref();
const hash = (t: string) => crypto.createHash('sha256').update(t).digest('hex');
const SESSION_DAYS = 90;

const codes = new Map<number, { code: string; expires: number; tries: number; sent: number }>();
const ipHits = new Map<string, number[]>();
function RateLimited(ip: string, limit: number, windowMs: number): boolean {
    const now = Date.now();
    const list = (ipHits.get(ip) || []).filter(t => now - t < windowMs);
    list.push(now);
    ipHits.set(ip, list);
    return list.length > limit;
}

router.post('/api/code', (req, res) => {
    const uid = Number(req.body?.uid);
    if (!Number.isInteger(uid) || uid <= 0) return fail(res, 'bad_uid');
    if (RateLimited(String(req.socket.remoteAddress), 10, 10 * 60000)) return fail(res, 'too_many', 429);
    const account = AccountByUid(uid);
    if (!account) return fail(res, 'no_player', 404);
    const prev = codes.get(uid);
    if (prev && Date.now() - prev.sent < 60000) return fail(res, 'wait', 429);
    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    codes.set(uid, { code, expires: Date.now() + 15 * 60000, tries: 0, sent: Date.now() });
    const socket = SocketFor(account);
    const { PutMail } = require('../data/common/Mail/Mail');
    PutMail(socket, {
        title: `Код для сайта: ${code}`,
        content: `Код для входа на страницу сервера: ${code}\nДействует 15 минут. Никому его не сообщайте. Если вы не запрашивали код, просто удалите это письмо.\n\nWebsite login code: ${code}\nValid for 15 minutes. Do not share it. If you did not request it, just delete this mail.`,
        signature: 'Сервер', days: 1,
    });
    console.log(`[Player] код для входа на сайт отправлен игроку ${uid} (${account})`);
    ok(res, { online: !socket.offline });
});

router.post('/api/login', (req, res) => {
    const uid = Number(req.body?.uid), code = String(req.body?.code || '').trim();
    const c = codes.get(uid);
    if (!c || Date.now() > c.expires) return fail(res, 'code_expired');
    if (++c.tries > 5) { codes.delete(uid); return fail(res, 'code_expired'); }
    if (c.code !== code) return fail(res, 'bad_code');
    codes.delete(uid);
    const token = crypto.randomBytes(32).toString('hex');
    sessions[hash(token)] = { uid, created: Date.now(), used: Date.now() };
    sessionsDirty = true;
    console.log(`[Player] игрок ${uid} вошёл на сайт`);
    ok(res, { token });
});

interface Authed extends Request { uid?: number; account?: string }
function Auth(req: Authed, res: Response, next: NextFunction) {
    const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const s = token && sessions[hash(token)];
    if (!s || Date.now() - s.used > SESSION_DAYS * 86400000) return fail(res, 'login', 401);
    const account = AccountByUid(s.uid);
    if (!account) return fail(res, 'login', 401);
    if (Date.now() - s.used > 3600000) { s.used = Date.now(); sessionsDirty = true; }
    req.uid = s.uid; req.account = account;
    next();
}

router.post('/api/logout', (req, res) => {
    const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (token && sessions[hash(token)]) { delete sessions[hash(token)]; sessionsDirty = true; }
    ok(res);
});

router.get('/api/me', Auth, (req: Authed, res) => {
    const u = Accounts()[req.account!]?.PlayerInfo?.UserInfo || {};
    ok(res, { uid: req.uid, name: u.username || '', level: u.userlevel || 0, online: !SocketFor(req.account!)?.offline });
});

// ---------- что можно выдать ----------
let catalogView: any = null;
router.get('/api/catalog', Auth, async (_req, res) => {
    const A = require('../admin/AdminRouter');
    if (!(await A.EnsureCatalog())) return fail(res, 'no_catalog', 500);
    if (!catalogView) {
        const c = A.Catalog();
        let icons: any = {};
        try { icons = JSON.parse(fs.readFileSync(path.join(__dirname, '../admin/img/items/index.json'), 'utf8')).items || {}; } catch { /* без картинок */ }
        const { GiftRoles } = require('../data/common/Mail/Mail');
        const items: any[] = [];
        for (const [id, it] of Object.entries<any>(c.items)) {
            if (!it.server && Number(id) !== 35003) continue;
            items.push([Number(id), it.name || '', it.type || 0, it.rank || 0, icons[id] || 0]);
        }
        const roles = GiftRoles.map((r: number) => [r, c.roles[r]?.name || '', c.roles[r]?.title || '', c.roles[r]?.rarity || 0]);
        catalogView = { items, roles };
    }
    ok(res, catalogView);
});

router.post('/api/mail', Auth, (req: Authed, res) => {
    const b = req.body || {};
    const A = require('../admin/AdminRouter');
    const c = A.Catalog();
    const items: [number, number][] = [];
    for (const it of Array.isArray(b.items) ? b.items : []) {
        const id = Number(it?.[0]), n = Number(it?.[1]);
        if (!Number.isInteger(id) || !Number.isInteger(n) || n <= 0 || n > 999999999) return fail(res, 'bad_items');
        if (id !== 35003 && c && !c.items[id]?.server) return fail(res, 'bad_items');
        items.push([id, n]);
    }
    const { PutMail, GiftRoles } = require('../data/common/Mail/Mail');
    const roles: number[] = (Array.isArray(b.roles) ? b.roles : []).map(Number);
    if (roles.some(r => !GiftRoles.includes(r))) return fail(res, 'bad_roles');
    if (!items.length && !roles.length) return fail(res, 'empty');
    if (items.length > 50 || roles.length > 50) return fail(res, 'too_big');
    const socket = SocketFor(req.account!);
    PutMail(socket, { title: 'Подарок с сайта', content: 'Предметы, которые вы выдали себе на странице сервера.\nItems you sent yourself from the server website.', signature: 'Сервер', items, roles });
    console.log(`[Player] игрок ${req.uid} выдал себе по почте: предметы ${JSON.stringify(items)}, персонажи ${JSON.stringify(roles)}`);
    ok(res, { online: !socket.offline });
});

// ---------- игра ----------
router.get('/api/info', (_req, res) => {
    let apk: any = null;
    try {
        const j = JSON.parse(fs.readFileSync(path.join(UpdateDir, 'apk.json'), 'utf8'));
        if (fs.existsSync(path.join(UpdateDir, 'RevivedWitch.apk'))) apk = { size: j.size, time: j.time };
    } catch { /* нет */ }
    let data = 0;
    try { data = Object.values<any>(JSON.parse(fs.readFileSync(path.join(UpdateDir, 'build.json'), 'utf8')).packages || {}).reduce((s, p) => s + (p.size || 0), 0); } catch { /* нет */ }
    ok(res, { apk, data });
});

// картинки предметов и персонажей — те же, что в панели
router.use('/img', express.static(path.join(__dirname, '../admin/img'), { maxAge: '1d', fallthrough: false }));
router.get(['/', '/index.html'], (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));

export default router;
