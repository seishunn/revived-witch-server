// Веб-панель: http://localhost:5000/admin
// Открывается только с этого ПК (localhost) — с других устройств сети доступа нет.
import express, { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';

import Config from '../../config.json';
import { CacheDir, TranslationDir, ToolsDir, ReadSettings, WriteSettings } from './SettingsFile';
import { Shops, DefaultShops, ValidateShops, SaveShops, ResetShops, GetItemCount, ShopHeaderCurrencies, FURNITURE_SHOP } from '../data/common/Shop/ShopConfig';
import { Gacha, DefaultGacha, ValidateGacha, SaveGacha, ResetGacha, AllPools, ActivePools, RolesByRarity, UpRole } from '../data/common/Gacha/GachaConfig';
import { GetHotDeals, DefaultHotDeals, ValidateHotDeals, SaveHotDeals } from '../data/common/Shop/HotDeals';
import ServerItemAttr from '../data/excel/item/citemattr.json';

const router = express.Router();
const GameDataDir: string = (Config as any).GameDataDir;
const Adb: string = (Config as any).Adb || 'D:/LDPlayer/LDPlayer14/adb.exe';
const Python = process.env.PYTHON_EXECUTABLE || 'python';

// ---------- доступ только с этого компьютера ----------
router.use((req: Request, res: Response, next: NextFunction) => {
    const ip = (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
    if (ip === '127.0.0.1' || ip === '::1') return next();
    // в Docker все подключения приходят «снаружи» — там панель открывается по паролю ADMIN_PASSWORD (логин admin)
    const pass = process.env.ADMIN_PASSWORD;
    if (pass) {
        const [, b64] = String(req.headers.authorization || '').split(' ');
        if (b64 && Buffer.from(b64, 'base64').toString() === 'admin:' + pass) return next();
        res.set('WWW-Authenticate', 'Basic realm="admin"');
        return res.status(401).send('Нужен пароль панели');
    }
    res.status(403).send('Панель доступна только с компьютера, где запущен сервер (http://localhost:5000/admin)');
});
router.use(express.json({ limit: '50mb' }));

const ok = (res: Response, data: any = {}) => res.json({ ok: true, ...data });
const fail = (res: Response, error: string, code = 400) => res.status(code).json({ ok: false, error });

// ---------- справочник (из клиента) ----------
const restoredRoleCatalog = require('./restored-role-catalog.json') as Record<string, { name: string; title: string; rarity: number }>;
const serverItems = new Set<number>(Object.values((ServerItemAttr as any).Data ?? ServerItemAttr).map((r: any) => r.id));
let catalogCache: any = null;
export function Catalog() {
    if (catalogCache) return catalogCache;
    const file = path.join(CacheDir, 'catalog.json');
    if (!fs.existsSync(file)) return null;
    catalogCache = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const [id, fallback] of Object.entries(restoredRoleCatalog)) {
        const role = (catalogCache.roles[id] ??= {});
        role.name = role.name?.trim() || fallback.name;
        role.title = role.title?.trim() || fallback.title;
        role.rarity ||= fallback.rarity;
    }
    // предмет можно выдать/продавать, только если он есть и в таблицах сервера
    for (const [id, it] of Object.entries<any>(catalogCache.items)) it.server = serverItems.has(Number(id));
    return catalogCache;
}

// Правки клиента (перевод, шрифты, анимации, правка скорости) заливаются только в эмулятор. Когда по USB подключён ещё
// и телефон, adb без номера устройства отказывается работать, а телефону так заливать нельзя (без прав — чёрный экран,
// см. tools/phone_sync.py). Поэтому номер эмулятора задаётся явно: найденный emulator-*/127.0.0.1:*, иначе AdbSerial из
// config.json или emulator-5554 — тогда при выключенном эмуляторе инструмент честно скажет «устройство не найдено».
function EmulatorSerial(): string {
    try {
        const text = require('child_process').execFileSync(Adb, ['devices'], { timeout: 15000, encoding: 'utf8' }) as string;
        const found = text.split(/\r?\n/).slice(1).map(l => l.split(/\s+/)).find(p => p[1] === 'device' && /^(emulator-|127\.0\.0\.1:|localhost:)/.test(p[0]));
        if (found) return found[0];
    } catch { /* adb не запустился — инструмент сам сообщит */ }
    return (Config as any).AdbSerial || 'emulator-5554';
}
function RunTool(args: string[], timeout = 180000, script = 'rwtext.py'): Promise<any> {
    const env = args.includes(Adb) ? { ...process.env, ANDROID_SERIAL: EmulatorSerial() } : process.env;
    return new Promise(resolve => {
        execFile(Python, [path.join(ToolsDir, script), ...args], { timeout, maxBuffer: 64 * 1024 * 1024, env }, (err, stdout, stderr) => {
            const last = String(stdout).trim().split(/\r?\n/).pop() || '';
            try { resolve(JSON.parse(last)); }
            catch { resolve({ ok: false, error: (stderr || err?.message || last || 'неизвестная ошибка').toString().slice(-2000) }); }
        });
    });
}

export async function EnsureCatalog() {
    if (Catalog()) return true;
    const r = await RunTool(['export', GameDataDir, CacheDir]);
    if (!r.ok) console.log('[Admin] не удалось выгрузить данные клиента:', r.error);
    return !!Catalog();
}

router.get('/api/catalog', async (_req, res) => {
    if (!(await EnsureCatalog())) return fail(res, 'Не удалось прочитать данные игры (tools/rwtext.py export)', 500);
    const c = Catalog();
    ok(res, { items: c.items, roles: c.roles, pools: c.pools });
});

// ---------- игроки (онлайн-сессии и сохранённые аккаунты) ----------
function Pool(): any {
    // index.ts импортирует этот файл через http.ts, поэтому берём пул лениво
    return require('../index').default;
}
function OnlineSocket(account: string): any {
    const clients = Object.values<any>(Pool()?.clients || {});
    return clients.map(c => c.socket).find(s => s && s.account === account && s.userData) || null;
}
function Accounts(): Record<string, any> {
    return Pool()?.AccountData || {};
}

// ---------- магазин ----------
router.get('/api/shop', (_req, res) => ok(res, { shops: Shops, defaults: DefaultShops, headerCurrencies: ShopHeaderCurrencies }));
router.put('/api/shop', (req, res) => {
    const err = ValidateShops(req.body?.shops);
    if (err) return fail(res, err);
    const c = Catalog();
    if (c) {
        for (const [id, shop] of Object.entries<any>(req.body.shops)) for (const g of shop.goods) {
            if (Number(id) !== FURNITURE_SHOP && !c.items[g.itemId]?.server && g.itemId !== 35003)
                return fail(res, `предмета ${g.itemId} нет в игре или на сервере`);
            if (!c.items[g.moneyType]) return fail(res, `валюты ${g.moneyType} нет в игре`);
        }
    }
    SaveShops(req.body.shops);
    console.log('[Admin] магазин сохранён');
    ok(res, { shops: Shops });
});
router.post('/api/shop/reset', (_req, res) => { ResetShops(); ok(res, { shops: Shops }); });

router.get('/api/hot-deals', (_req, res) => ok(res, { config: GetHotDeals() }));
router.put('/api/hot-deals', (req, res) => {
    const config = req.body?.config;
    const err = ValidateHotDeals(config);
    if (err) return fail(res, err);
    SaveHotDeals(config);
    ok(res, { config: GetHotDeals() });
});
router.post('/api/hot-deals/reset', (_req, res) => {
    SaveHotDeals(DefaultHotDeals);
    ok(res, { config: GetHotDeals() });
});

// ---------- платный магазин: алмазы и наборы (Shop/PaidShop.ts) ----------
const PACK_LABELS = [31059, 31060, 31061, 31111, 31112, 31072, 31073, 31074, 31075, 31076, 31077, 31078, 31079, 31080, 31081, 31082,
    31039, 31040, 31041, 31042, 31043, 31044, 31045, 31046, 31047, 31048, 31049, 31050, 31051, 31052, 31053, 31054, 31055, 31056, 31057, 31058,
    31399, 31400, 31401, 31402, 31407];
// Доступные наряды: название, кукла и штатный способ получения.
let shopSkinsCache: any[] | null = null;
function ShopSkinsView() {
    if (shopSkinsCache) return shopSkinsCache;
    const words = new Map<number, string>((Object.values(require('../data/excel/word/cwordrole_en.json').Data) as any[]).map(r => [Number(r.id), String(r.text)]));
    // тексты из клиента (выгрузка rwtext.py export) полнее серверных
    try {
        const client = JSON.parse(fs.readFileSync(path.join(CacheDir, 'texts', 'cwordrole_en.json'), 'utf8'));
        for (const [id, t] of Object.entries<any>(client)) if (t) words.set(Number(id), String(t));
    } catch { /* выгрузки нет */ }
    const cfg = new Map<number, any>((Object.values(require('../data/excel/role/cskin.json').Data) as any[]).map(r => [Number(r.id), r]));
    return (shopSkinsCache = require('../data/common/Shop/PaidShop').ShopSkinList().map((id: number) => ({
        id, roleId: Number(cfg.get(id)?.roleid), name: (words.get(Number(cfg.get(id)?.skinNameTextID)) || '').replace(/<[^>]+>/g, '').trim() || `наряд ${id}`,
        source: (words.get(Number(cfg.get(id)?.getwayID)) || '').replace(/<[^>]+>/g, '').trim(),
    })));
}
function PaidView() {
    const P = require('../data/common/Shop/PaidShop');
    return { config: P.Config, defaults: P.DefaultPaidShop, labels: PACK_LABELS, skins: ShopSkinsView(), skinSlots: P.SKIN_SLOTS };
}
router.get('/api/paid-shop', (_req, res) => ok(res, PaidView()));
router.put('/api/paid-shop', (req, res) => {
    const P = require('../data/common/Shop/PaidShop');
    const cfg = req.body?.config;
    const err = P.ValidatePaidShop(cfg);
    if (err) return fail(res, err);
    const c = Catalog();
    if (c) for (const p of cfg.packs) for (const [id] of p.items)
        if (!c.items[id]?.server && id !== 35003) return fail(res, `предмета ${id} нет в игре или на сервере`);
    P.SavePaidShop(cfg);
    console.log('[Admin] платный магазин сохранён');
    ok(res, PaidView());
});
router.post('/api/paid-shop/reset', (_req, res) => { require('../data/common/Shop/PaidShop').ResetPaidShop(); ok(res, PaidView()); });
// Сбросить игроку покупки (снова x2 на алмазах, лимиты наборов, награды первого пополнения)
router.post('/api/paid-shop/reset-player/:account', (req, res) => {
    const socket = SocketFor(req.params.account);
    if (!socket) return fail(res, 'игрок не найден');
    if (socket.userData?.PlayerInfo?.UserInfo) delete socket.userData.PlayerInfo.UserInfo.paidShop;
    if (!socket.offline) require('../data/common/Shop/PaidShop').SendFirstRechargeState(socket);
    console.log(`[Admin] покупки в платном магазине сброшены: ${req.params.account}`);
    ok(res, {});
});

// ---------- призыв ----------
function GachaView() {
    return {
        settings: Gacha,
        defaults: DefaultGacha,
        allPools: AllPools(),
        active: ActivePools().map(id => ({ id, up: UpRole(id) })),
        roles: RolesByRarity,
    };
}
async function PushGachaToOnline() {
    const SRefreshCardUI = require('../server/import/card/srefreshcardui').default;
    for (const c of Object.values<any>(Pool()?.clients || {})) {
        if (c.socket?.userData) { try { await SRefreshCardUI(c.socket); } catch { /* игрок мог отключиться */ } }
    }
}
router.get('/api/gacha', (_req, res) => ok(res, GachaView()));
router.put('/api/gacha', async (req, res) => {
    const g = { ...Gacha, ...req.body?.settings, rates: { ...Gacha.rates, ...(req.body?.settings?.rates || {}) } };
    const err = ValidateGacha(g);
    if (err) return fail(res, err);
    SaveGacha(g);
    await PushGachaToOnline();
    console.log('[Admin] призыв сохранён');
    ok(res, GachaView());
});
router.post('/api/gacha/reset', async (_req, res) => { ResetGacha(); await PushGachaToOnline(); ok(res, GachaView()); });

// ---------- призыв оружия ----------
function WeaponGachaView() {
    const W = require('../data/common/Gacha/WeaponGacha');
    return {
        settings: W.WeaponGacha,
        defaults: W.DefaultWeaponGacha,
        allPools: W.AllWeaponPools(),
        active: W.ActiveWeaponPools().map((id: number) => ({ id, ...W.PoolContents(id) })),
    };
}
router.get('/api/weapon-gacha', (_req, res) => ok(res, WeaponGachaView()));
router.put('/api/weapon-gacha', async (req, res) => {
    const W = require('../data/common/Gacha/WeaponGacha');
    const s = req.body?.settings || {};
    const g = { ...W.WeaponGacha, ...s, rates: { ...W.WeaponGacha.rates, ...(s.rates || {}) }, materials: s.materials || W.WeaponGacha.materials };
    const err = W.ValidateWeaponGacha(g);
    if (err) return fail(res, err);
    W.SaveWeaponGacha(g);
    await PushGachaToOnline();
    console.log('[Admin] призыв оружия сохранён');
    ok(res, WeaponGachaView());
});
router.post('/api/weapon-gacha/reset', async (_req, res) => {
    require('../data/common/Gacha/WeaponGacha').ResetWeaponGacha();
    await PushGachaToOnline();
    ok(res, WeaponGachaView());
});

// ---------- игрок ----------
const Currencies = [35001, 35002, 35011, 35012];
function PlayerView(account: string) {
    const acc = Accounts()[account];
    const pi = acc?.PlayerInfo;
    if (!pi) return null;
    const online = OnlineSocket(account);
    const data = online ? online.userData : acc;
    return {
        account,
        name: pi.UserInfo?.username,
        uid: String(pi.UserInfo?.userid ?? ''),
        online: !!online,
        spirit: data.PlayerInfo.SpiritInfo?.spirit ?? 0,
        strengthLimit: data.PlayerInfo.UserInfo?.strengthLimit ?? 0,
        level: Number(data.PlayerInfo.UserInfo?.userlevel) || 1,
        exp: Number(data.PlayerInfo.UserInfo?.userexp) || 0,
        maxLevel: require('../data/common/Battle/Rewards').MaxPlayerLevel,
        admin: require('../data/common/User/AdminAccess').HasAdminAccess(data),
        unlockAllSkins: require('../data/common/Role/Skins').AllSkinsUnlocked(data),
        currencies: Currencies.map(id => ({ id, number: GetItemCount(data, id) })),
        roles: (data.PlayerInfo.Roles || []).map((r: any) => ({ id: r.id, lv: r.lv })),
        items: (data.PlayerInfo.Bags || []).flatMap(([type, bag]: any) => (bag.items || []).map((i: any) => ({ bag: type, id: i.id, number: Number(i.number) || 0 }))),
    };
}
router.get('/api/players', (_req, res) => {
    const list = Object.keys(Accounts())
        .filter(a => Accounts()[a]?.PlayerInfo?.UserInfo)
        .map(a => ({ account: a, name: Accounts()[a].PlayerInfo.UserInfo.username, online: !!OnlineSocket(a), roles: (Accounts()[a].PlayerInfo.Roles || []).length }));
    ok(res, { players: list });
});
router.get('/api/player/:account', (req, res) => {
    const v = PlayerView(req.params.account);
    v ? ok(res, { player: v }) : fail(res, 'игрок не найден', 404);
});

// Изменения идут через те же функции, что и в игре. Если игрок не в игре — через «пустой» сокет.
function SocketFor(account: string): any {
    const online = OnlineSocket(account);
    if (online) return online;
    const acc = Accounts()[account];
    return acc ? { account, userData: acc, send: () => { /* игрок не в сети */ }, offline: true } : null;
}
function SyncOffline(socket: any, account: string) {
    // функции заменяют socket.userData обёрткой — переносим изменения обратно в аккаунт
    if (socket.offline) {
        const acc = Accounts()[account];
        if (socket.userData !== acc && socket.userData?.PlayerInfo) acc.PlayerInfo = socket.userData.PlayerInfo;
    }
}

router.post('/api/player/:account/item', async (req, res) => {
    const account = req.params.account;
    const socket = SocketFor(account);
    if (!socket) return fail(res, 'игрок не найден', 404);
    const id = Number(req.body?.id), target = Number(req.body?.number);
    const mode = req.body?.mode === 'add' ? 'add' : 'set';
    if (!Number.isInteger(id) || !Number.isInteger(target)) return fail(res, 'нужны целые числа');
    const c = Catalog();
    if (id !== 35003 && c && !c.items[id]?.server) return fail(res, `предмета ${id} нет в игре или на сервере`);
    try {
        if (id === 35003) {
            // энергия хранится отдельно от сумки
            const { AddSpirit } = require('../data/common/Spirit/Spirit');
            const SResSpirit = require('../server/import/item/sresspirit').default;
            const cur = socket.userData.PlayerInfo.SpiritInfo?.spirit ?? 0;
            const delta = mode === 'add' ? target : target - cur;
            if (cur + delta < 0) return fail(res, 'энергия не может быть меньше 0');
            AddSpirit(socket.userData, delta);
            if (!socket.offline) await SResSpirit(socket);
        } else {
            const AddItem = require('../data/common/Item/AddItem').default;
            const UseItem = require('../data/common/Item/UseItem').default;
            const cur = GetItemCount(socket.userData, id);
            const delta = mode === 'add' ? target : target - cur;
            if (cur + delta < 0) return fail(res, 'количество не может быть меньше 0');
            if (delta > 0) {
                await AddItem(socket, [[id, delta]], !!req.body?.silent);
                const owner = require('../data/common/Equip/Equip').UniqueEquipOwner(id);
                if (owner) await require('../data/common/Gacha/DrawWeapon').AwakenFromBag(socket, owner);
            }
            if (delta < 0) await UseItem(socket, id, -delta);
        }
        SyncOffline(socket, account);
    } catch (e: any) {
        return fail(res, `ошибка: ${e?.message || e}`, 500);
    }
    console.log(`[Admin] игрок ${account}: предмет ${id} ${mode === 'add' ? '+' : '='}${target}`);
    ok(res, { player: PlayerView(account) });
});

// Удаление аккаунта. body: { confirm: <аккаунт> } — защита от случайного нажатия.
// Копия аккаунта сохраняется в settings/deleted/. Если игрок в игре — его отключает.
// При следующем входе с этим аккаунтом игра создаст его заново, с самого начала.
router.delete('/api/player/:account', async (req, res) => {
    const account = req.params.account;
    const all = Accounts();
    if (!(account in all)) return fail(res, 'игрок не найден', 404);
    if (req.body?.confirm !== account) return fail(res, 'нужно подтверждение: confirm = имя аккаунта');
    const fs = require('fs'), path = require('path');
    const { SettingsDir } = require('./SettingsFile');
    try {
        const dir = path.join(SettingsDir, 'deleted');
        fs.mkdirSync(dir, { recursive: true });
        const safe = account.replace(/[^\w.-]+/g, '_') || 'account';
        const { stringify } = require('json-bigint');
        fs.writeFileSync(path.join(dir, `${safe}-${Date.now()}.json`), stringify({ account, data: all[account] }, null, 2), 'utf8');
    } catch (e: any) {
        return fail(res, `не удалось сохранить копию, аккаунт не удалён: ${e?.message || e}`, 500);
    }
    const online = OnlineSocket(account);
    delete all[account];
    if (online) {
        try { online.userData = { ...online.userData }; online.destroy?.(); } catch { /* уже отключился */ }
    }
    try { await require('../data/LoadConfig').writeJson('src/data/Accounts.json', all); } catch (e) { console.log('[Admin] не удалось сохранить Accounts.json:', e); }
    console.log(`[Admin] аккаунт ${account} удалён${online ? ' (игрок отключён)' : ''}`);
    ok(res, { deleted: account, wasOnline: !!online });
});

// Доступ к GM-панели в игре (кнопка «Game Manager» и команды //go, //additem …)
router.post('/api/player/:account/admin', (req, res) => {
    const account = req.params.account;
    const socket = SocketFor(account);
    if (!socket) return fail(res, 'игрок не найден', 404);
    if (typeof req.body?.admin !== 'boolean') return fail(res, 'admin: true или false');
    require('../data/common/User/AdminAccess').SetAdminAccess(socket.userData, req.body.admin);
    SyncOffline(socket, account);
    console.log(`[Admin] игрок ${account}: доступ к GM-панели ${req.body.admin ? 'выдан' : 'снят'}`);
    ok(res, { player: PlayerView(account) });
});

router.post('/api/player/:account/unlock-skins', (req, res) => {
    const account = req.params.account;
    const socket = SocketFor(account);
    if (!socket?.userData?.PlayerInfo?.UserInfo) return fail(res, 'игрок не найден', 404);
    const enabled = req.body?.enabled;
    if (typeof enabled !== 'boolean') return fail(res, 'enabled: true или false');
    require('../data/common/Role/Skins').SetAllSkinsUnlocked(socket, enabled);
    SyncOffline(socket, account);
    ok(res, { player: PlayerView(account) });
});

// Уровень игрока (от него зависят этажи сюжета и предел уровня героев). В игре виден после перезахода.
router.post('/api/player/:account/level', (req, res) => {
    const account = req.params.account;
    const socket = SocketFor(account);
    if (!socket) return fail(res, 'игрок не найден', 404);
    const R = require('../data/common/Battle/Rewards');
    const lv = Number(req.body?.level);
    if (!Number.isInteger(lv) || lv < 1 || lv > R.MaxPlayerLevel) return fail(res, `уровень — целое число от 1 до ${R.MaxPlayerLevel}`);
    R.SetPlayerLevel(socket.userData, lv);
    R.SendLevelUp(socket);
    SyncOffline(socket, account);
    console.log(`[Admin] игрок ${account}: уровень ${lv}`);
    ok(res, { player: PlayerView(account) });
});

// ---------- награды за бои, сундуки и этажи ----------
function RewardsView() {
    const R = require('../data/common/Battle/Rewards');
    return { settings: R.GetRewards(), defaults: R.DefaultRewards, maxLevel: R.MaxPlayerLevel };
}
router.get('/api/rewards', (_req, res) => ok(res, RewardsView()));
router.put('/api/rewards', (req, res) => {
    const R = require('../data/common/Battle/Rewards');
    const s = req.body?.settings;
    const err = R.ValidateRewards(s);
    if (err) return fail(res, err);
    for (const k of ['battle', 'boss', 'resource', 'lose', 'chest', 'floor']) {
        if (s[k]) { const e = CheckItems(s[k].items, k); if (e) return fail(res, e); }
    }
    for (const [id, b] of Object.entries<any>(s.byBattle || {})) if (b?.items) { const e = CheckItems(b.items, `бой ${id}`); if (e) return fail(res, e); }
    for (const [id, l] of Object.entries<any>(s.byBox || {})) { const e = CheckItems(l, `сундук ${id}`); if (e) return fail(res, e); }
    if (s.breakable) { const e = CheckItems(s.breakable, 'коробки и вазы'); if (e) return fail(res, e); }
    R.SaveRewards(s);
    console.log('[Admin] награды:', JSON.stringify(R.GetRewards()));
    ok(res, RewardsView());
});
// бои, сундуки и жилы на этажах сюжета — с подписями (data/common/Battle/RewardsCatalog.ts)
router.get('/api/rewards/story', (_req, res) => {
    try { ok(res, require('../data/common/Battle/RewardsCatalog').StoryCatalog()); }
    catch (e: any) { fail(res, `не удалось собрать список: ${e?.message || e}`, 500); }
});
// схема этажа: сетка клеток и объекты (сундуки, враги, жилы, входы и выходы) — «Награды» → «Карта»
router.get('/api/rewards/map/:scene', (req, res) => {
    const scene = Number(req.params.scene);
    if (!Number.isInteger(scene) || scene <= 0) return fail(res, 'нет такой сцены');
    try { ok(res, require('../data/common/Battle/RewardsCatalog').StoryMap(scene)); }
    catch (e: any) { fail(res, `не удалось собрать карту: ${e?.message || e}`, 500); }
});
// расстановка жил и алтарей на этаже: {action: move|add|remove|reset, key, type, x, z} (RandomItems.ts EditLayout)
router.post('/api/rewards/map/:scene/items', (req, res) => {
    const scene = Number(req.params.scene);
    if (!Number.isInteger(scene) || scene <= 0) return fail(res, 'нет такой сцены');
    const err = require('../data/common/Progress/RandomItems').EditLayout(scene, req.body || {});
    if (err) return fail(res, err);
    ok(res, require('../data/common/Battle/RewardsCatalog').StoryMap(scene));
});
// где сейчас ведьма у игроков в игре (последний шаг — crolemove): {witches: [{account, name, scene, x, z}]}
router.get('/api/rewards/witch', (_req, res) => {
    const clients = Object.values<any>(Pool()?.clients || {}).map(c => c.socket).filter(s => s?.userData && s.lastMove);
    ok(res, { witches: clients.map(s => ({ account: s.account, name: s.userData.PlayerInfo?.UserInfo?.username || s.account, scene: s.lastMove.scene, x: s.lastMove.x, z: s.lastMove.z })) });
});
router.post('/api/rewards/reset', (_req, res) => {
    require('../data/common/Battle/Rewards').ResetRewards();
    ok(res, RewardsView());
});

router.post('/api/player/:account/role', async (req, res) => {
    const account = req.params.account;
    const socket = SocketFor(account);
    if (!socket) return fail(res, 'игрок не найден', 404);
    const id = Number(req.body?.id);
    const all = new Set<number>([...RolesByRarity.ur, ...RolesByRarity.ssr, ...RolesByRarity.sr, ...RolesByRarity.r]);
    if (!all.has(id)) return fail(res, 'этого персонажа нельзя выдать (нет в игре или на сервере)');
    if ((socket.userData.PlayerInfo.Roles || []).some((r: any) => r.id === id)) return fail(res, 'этот персонаж уже есть');
    try {
        const AddRole = require('../data/common/Role/AddRole').default;
        await AddRole(socket, id);
        await require('../data/common/Gacha/DrawWeapon').AwakenFromBag(socket, id);
        if (!socket.offline) {
            await require('../server/import/login/srolelist').default(socket);
            await require('../server/import/login/slineupinfo').default(socket);
        }
        SyncOffline(socket, account);
    } catch (e: any) {
        return fail(res, `ошибка: ${e?.message || e}`, 500);
    }
    console.log(`[Admin] игрок ${account}: выдан персонаж ${id}`);
    ok(res, { player: PlayerView(account) });
});

// ---------- прогресс сюжета ----------
function ProgressView(account: string) {
    const P = require('../data/common/Progress/Progress');
    const socket = SocketFor(account);
    if (!socket) return null;
    return {
        progress: P.GetProgress(socket.userData),
        max: P.MaxProgress,
        floors: P.Floors.map((f: any) => ({ sort: f.sort, id: f.id, floor: f.floor })),
        functions: P.FunctionSchedule(),
        unlocked: P.UnlockedFunctions(P.GetProgress(socket.userData), socket.userData),
        resourceCleared: P.ResourceCleared(socket.userData).length,
        online: !socket.offline,
    };
}
router.get('/api/player/:account/progress', (req, res) => {
    const v = ProgressView(req.params.account);
    v ? ok(res, { progress: v }) : fail(res, 'игрок не найден', 404);
});
// body: { progress: число пройденных этажей по порядку (0 — ничего), resetResources?: true }
router.put('/api/player/:account/progress', async (req, res) => {
    const account = req.params.account;
    const socket = SocketFor(account);
    if (!socket) return fail(res, 'игрок не найден', 404);
    const P = require('../data/common/Progress/Progress');
    const n = Number(req.body?.progress);
    if (!Number.isInteger(n) || n < 0 || n > P.MaxProgress) return fail(res, `прогресс: целое число от 0 до ${P.MaxProgress}`);
    P.SetProgress(socket.userData, n);
    // сюжетные события непройденных этажей — забыть, иначе одноразовые сцены (и босс на 1-2) не повторятся
    const scenes = P.Floors.filter((f: any) => f.sort > n).flatMap((f: any) => [f.sceneid, ...f.smallnodeid, ...(f.floor === P.VILLAGE.floor ? P.VILLAGE.houses : [])]);
    const forgot = require('../data/common/Progress/DungeonEvents').ForgetScenes(socket.userData, scenes);
    if (forgot.length) console.log(`[Admin] игрок ${account}: забыты события этажей ${JSON.stringify(forgot)}`);
    if (req.body?.resetResources) P.ResourceCleared(socket.userData).length = 0;
    if (!socket.offline) {
        try {
            await require('../server/import/notify/sallunlockfunc').default(socket);
            await require('../server/import/battle/sopendungeonlist').default(socket);
            await require('../server/import/battle/sresourcepanel').default(socket);
        } catch { /* игрок мог отключиться */ }
    }
    SyncOffline(socket, account);
    console.log(`[Admin] игрок ${account}: прогресс сюжета ${n}`);
    ok(res, { progress: ProgressView(account) });
});

// Сюжетные события этажей, которые уже случились у игрока (DungeonEvents.ts).
// body: { add?: [номера], remove?: [номера], clear?: true }
router.post('/api/player/:account/events', (req, res) => {
    const account = req.params.account;
    const socket = SocketFor(account);
    if (!socket) return fail(res, 'игрок не найден', 404);
    const D = require('../data/common/Progress/DungeonEvents');
    const list: number[] = D.FinishedEvents(socket.userData);
    const nums = (x: any) => Array.isArray(x) && x.every((n: any) => Number.isInteger(n) && n > 0);
    if (req.body?.add !== undefined && !nums(req.body.add)) return fail(res, 'add: список номеров событий');
    if (req.body?.remove !== undefined && !nums(req.body.remove)) return fail(res, 'remove: список номеров событий');
    if (req.body?.clear) list.length = 0;
    for (const id of req.body?.remove || []) { const i = list.indexOf(id); if (i >= 0) list.splice(i, 1); }
    for (const id of req.body?.add || []) D.FinishEvent(socket.userData, id);
    SyncOffline(socket, account);
    console.log(`[Admin] игрок ${account}: завершённые события ${JSON.stringify(list)}`);
    ok(res, { finishedEvents: list });
});

// ---------- точки сохранения (data/common/Dev/Snapshots.ts) ----------
const Snap = () => require('../data/common/Dev/Snapshots');
// актуальные данные игрока: в игре — из сокета (там могут быть свежие изменения), иначе — из аккаунтов
const LiveData = (account: string) => { const s = OnlineSocket(account); return s ? s.userData : Accounts()[account]; };
router.get('/api/player/:account/snapshots', (req, res) => {
    if (!Accounts()[req.params.account]) return fail(res, 'игрок не найден', 404);
    ok(res, { snapshots: Snap().List(req.params.account), autoKeep: Snap().AUTO_KEEP });
});
// body: { label }
router.post('/api/player/:account/snapshots', (req, res) => {
    const account = req.params.account;
    const data = LiveData(account);
    if (!data) return fail(res, 'игрок не найден', 404);
    const label = String(req.body?.label || '').trim() || `Точка ${new Date().toLocaleString('ru')}`;
    const meta = Snap().Save(account, Snap().Capture(data), label, false);
    console.log(`[Admin] игрок ${account}: точка сохранения «${meta.label}»`);
    ok(res, { snapshot: meta, snapshots: Snap().List(account) });
});
// Заменить аккаунт готовыми данными; игрока в игре — отключить (игра переподключится). true — был в игре
async function ReplaceAccount(account: string, data: any): Promise<boolean> {
    const all = Accounts(), online = OnlineSocket(account);
    if (data.AccountInfo) data.AccountInfo.online = false;
    all[account] = data;
    if (online) {
        // старый сокет больше не должен трогать аккаунт: отдаём ему отдельную копию и отключаем
        try { online.userData = JSON.parse(Snap().Capture(online.userData)); online.destroy?.(); } catch { /* уже отключился */ }
    }
    try { await require('../data/LoadConfig').writeJson('src/data/Accounts.json', all); } catch (e) { console.log('[Admin] не удалось сохранить Accounts.json:', e); }
    return !!online;
}
// Вернуться к точке. Текущее состояние сначала сохраняется автоточкой «Перед возвратом…» — откат можно отменить.
// Если игрок в игре — его отключает: игра переподключится и загрузит аккаунт заново.
router.post('/api/player/:account/snapshots/:id/restore', async (req, res) => {
    const { account, id } = req.params;
    const all = Accounts();
    if (!all[account]) return fail(res, 'игрок не найден', 404);
    const meta = Snap().List(account).find((m: any) => m.id === id);
    const data = Snap().Read(account, id);
    if (!meta || !data?.PlayerInfo) return fail(res, 'точка не найдена', 404);
    try { Snap().Save(account, Snap().Capture(LiveData(account)), `Перед возвратом к «${meta.label}»`, true); }
    catch (e: any) { return fail(res, `не удалось сохранить текущее состояние, ничего не изменено: ${e?.message || e}`, 500); }
    const online = await ReplaceAccount(account, data);
    console.log(`[Admin] игрок ${account}: возврат к точке «${meta.label}»${online ? ' (игрок отключён)' : ''}`);
    ok(res, { restored: meta, wasOnline: !!online, snapshots: Snap().List(account) });
});
// body: { label } — переименованная точка становится ручной (не удаляется)
// ---------- перемотка сюжета (data/common/Dev/Rewind.ts) ----------
const Rew = () => require('../data/common/Dev/Rewind');
router.get('/api/player/:account/story', (req, res) => {
    const data = LiveData(req.params.account);
    if (!data?.PlayerInfo) return fail(res, 'игрок не найден', 404);
    ok(res, { story: Rew().View(JSON.parse(Snap().Capture(data))) });
});
// body: { scene, city?, cutscene?, boxes? } — собрать состояние «перед сценой»
// или { changes: [{ kind, id, value }] } — отметить/забыть отдельные сценки, бои, задания, обучения
// Работаем с копией: при ошибке аккаунт не меняется. Текущее состояние — в автоточку.
router.post('/api/player/:account/story', async (req, res) => {
    const account = req.params.account, b = req.body || {};
    const live = LiveData(account);
    if (!live?.PlayerInfo) return fail(res, 'игрок не найден', 404);
    const text = Snap().Capture(live);
    const changes: any[] | null = Array.isArray(b.changes) ? b.changes : null;
    if (changes ? !changes.length || changes.length > 300 || !changes.every(c => Number.isInteger(c?.id) && typeof c?.kind === 'string') : !Number.isInteger(b.scene)) return fail(res, 'нужна сцена или список изменений');
    let data = JSON.parse(text);
    try {
        if (changes) {
            const socket: any = { userData: data, send: () => { /* без игры */ }, noRewards: true };
            for (const c of changes) await Rew().SetOne(socket, c.kind, c.id, c.value);
            data.PlayerInfo = socket.userData.PlayerInfo;
        } else {
            const u = await Rew().Rewind(data, { scene: b.scene, city: !!b.city, cutscene: !!b.cutscene, boxes: b.boxes !== false });
            data.PlayerInfo = u.PlayerInfo; data.BattleInfo = u.BattleInfo;
        }
        data = JSON.parse(Snap().Capture(data));
    } catch (e: any) { console.error(e); return fail(res, `ничего не изменено: ${e?.message || e}`, 400); }
    const label = changes ? `Перед правкой сюжета (${changes.length})` : `Перед перемоткой на ${Snap().SceneLabel(b.scene)}`;
    try { Snap().Save(account, text, label, true); }
    catch (e: any) { return fail(res, `не удалось сохранить текущее состояние, ничего не изменено: ${e?.message || e}`, 500); }
    const wasOnline = await ReplaceAccount(account, data);
    console.log(`[Admin] игрок ${account}: ${label.replace('Перед ', '')}${wasOnline ? ' (игрок отключён)' : ''}`);
    ok(res, { wasOnline, story: Rew().View(JSON.parse(Snap().Capture(data))), snapshots: Snap().List(account) });
});
router.patch('/api/player/:account/snapshots/:id', (req, res) => {
    const m = Snap().Rename(req.params.account, req.params.id, String(req.body?.label || '').trim());
    m ? ok(res, { snapshot: m, snapshots: Snap().List(req.params.account) }) : fail(res, 'точка не найдена', 404);
});
router.delete('/api/player/:account/snapshots/:id', (req, res) => {
    Snap().Remove(req.params.account, req.params.id) ? ok(res, { snapshots: Snap().List(req.params.account) }) : fail(res, 'точка не найдена', 404);
});

// ---------- общие настройки игры ----------
router.get('/api/game-settings', (_req, res) => {
    const P = require('../data/common/Progress/Progress');
    ok(res, { settings: P.GameSettings, defaults: P.DefaultGameSettings, visual: Visual() });
});
// Визуальные дополнения клиента (tools/clientvisual): тыквы Хэллоуина в лобби, пока идёт Halloween Carnival.
// Ставятся / убираются из пакета игры (rwtext.py visual on|off); состояние — settings/client_visual.json.
const VISUAL_FILE = 'client_visual.json';
function Visual(): { lobbyDecor: boolean } { return { lobbyDecor: !!(ReadSettings<any>(VISUAL_FILE) || {}).lobbyDecor }; }
async function ApplyVisual(on: boolean) {
    const r = await RunTool(['visual', GameDataDir, Adb, on ? 'on' : 'off']);
    if (r.ok) WriteSettings(VISUAL_FILE, { lobbyDecor: on });
    console.log('[Admin] украшения в лобби:', JSON.stringify(r));
    return r;
}
router.post('/api/game-settings/visual', async (req, res) => {
    if (applying) return fail(res, 'уже идёт правка файлов игры, подождите');
    applying = true;
    try {
        const r = await ApplyVisual(!!req.body?.lobbyDecor);
        r.ok ? ok(res, Visual()) : fail(res, r.error, 500);
    } finally { applying = false; }
});
const CLIENT_PATCHES = [
    'logic/scene/scenecontrollers/trapcontroller.lua',
    'logic/newbattle/utility/utility.lua',
    'logic/protocolhandler/protocol/notify/sallunlockfunc.lua',
    'logic/protocolhandler/protocol/chat/schangesubchannel.lua',
    'data/exceldata/recharge/ccommoditclothes.lua',
];
router.post(['/api/game-settings/run-speed/install', '/api/game-settings/client-patch/install'], async (_req, res) => {
    if (applying) return fail(res, 'уже идёт правка файлов игры, подождите');
    applying = true;
    try {
        const r = await RunTool(['overlay', GameDataDir, Adb, ...CLIENT_PATCHES]);
        console.log('[Admin] правки клиента:', JSON.stringify(r));
        r.ok ? ok(res, r) : fail(res, r.error, 500);
    } finally { applying = false; }
});
// ---------- игра на телефоне: данные по USB (tools/phone_sync.py) ----------
// Через проводник нельзя — у игры не будет прав на свои файлы и чёрный экран. Заливается только изменившееся.
interface PhoneJob { serial: string; model: string; running: boolean; started: number; progress: any; result: any }
let phoneJob: PhoneJob | null = null;
router.get('/api/phone', async (_req, res) => {
    const r = await RunToolRaw(['devices', Adb], 60000, 'phone_sync.py');
    // в Docker нет ни python, ни adb, ни USB — заливка возможна, только когда сервер запущен прямо на ПК
    const error = r.ok ? '' : /ENOENT/.test(String(r.error)) ? 'заливка на телефон работает, только когда сервер запущен прямо на ПК (не в Docker)' : r.error;
    ok(res, { devices: r.ok ? r.devices : [], error, job: phoneJob });
});
router.post('/api/phone/sync', (req, res) => {
    const serial = String(req.body?.serial || '');
    if (!/^[\w.:-]+$/.test(serial)) return fail(res, 'не выбран телефон');
    if (phoneJob?.running) return fail(res, 'заливка уже идёт');
    if (applying) return fail(res, 'идёт правка файлов игры, подождите');
    const job: PhoneJob = { serial, model: String(req.body?.model || ''), running: true, started: Date.now(), progress: null, result: null };
    phoneJob = job;
    const manifest = path.join(CacheDir, `phone_${serial.replace(/[^\w]/g, '_')}.json`);
    fs.mkdirSync(CacheDir, { recursive: true });
    const p = require('child_process').spawn(Python, [path.join(ToolsDir, 'phone_sync.py'), 'sync', GameDataDir, Adb, serial, manifest]);
    let buf = '', last: any = null, errText = '';
    p.stdout.on('data', (d: Buffer) => {
        buf += d.toString('utf8');
        const lines = buf.split(/\r?\n/); buf = lines.pop() || '';
        for (const l of lines) { try { const j = JSON.parse(l); if (j.progress) job.progress = j.progress; else last = j; } catch { /* не JSON */ } }
    });
    p.stderr.on('data', (d: Buffer) => { errText = (errText + d.toString('utf8')).slice(-2000); });
    p.on('close', () => {
        try { if (buf.trim()) last = JSON.parse(buf.trim()); } catch { /* */ }
        job.result = last || { ok: false, error: errText || 'заливка прервалась' };
        job.running = false;
        console.log('[Admin] данные игры на телефон:', JSON.stringify(job.result));
    });
    console.log(`[Admin] заливка данных игры на телефон ${serial}…`);
    ok(res, { job });
});
// ---------- загрузка данных «как в оригинале»: игра сама качает данные с сервера (tools/update_build.py) ----------
// патчи собираются из слоёв base/res папки данных, APK — из xapk с адресом этого сервера
interface UpdateJob { kind: 'patches' | 'apk'; running: boolean; started: number; progress: any; result: any }
let updateJob: UpdateJob | null = null;
function XapkPath(): string {
    if ((Config as any).XapkPath) return (Config as any).XapkPath;
    // ищем рядом с проектом и в нём самом
    for (const dir of [path.resolve(ToolsDir, '../..'), path.resolve(ToolsDir, '..')]) {
        try { const f = fs.readdirSync(dir).find(n => n.toLowerCase().endsWith('.xapk')); if (f) return path.join(dir, f); } catch { /* нет папки */ }
    }
    return '';
}
function DefaultAddress(): { ip: string; port: number } {
    const { UpdateDir } = require('../http/UpdateServer');
    for (const f of ['build.json', 'apk.json']) {
        try { const j = JSON.parse(fs.readFileSync(path.join(UpdateDir, f), 'utf8')); if (j.ip) return { ip: j.ip, port: j.port }; } catch { /* нет */ }
    }
    try {
        const vm = JSON.parse(fs.readFileSync(path.join(GameDataDir, 'main', 'res', 'version.meta'), 'utf8').replace(/^﻿/, ''));
        const m = String(vm.versionserver?.[0] || '').match(/^https?:\/\/([^/:]+)(?::(\d+))?/);
        if (m) return { ip: m[1], port: Number(m[2] || 80) };
    } catch { /* нет */ }
    return { ip: process.env.PUBLIC_IP || '', port: (Config as any).SdkServer?.port || 5000 };
}
router.get('/api/update', async (_req, res) => {
    const { UpdateDir } = require('../http/UpdateServer');
    const r = await RunToolRaw(['status', GameDataDir, UpdateDir], 60000, 'update_build.py');
    const error = r.ok ? '' : /ENOENT/.test(String(r.error)) ? 'сборка патчей и APK работает, только когда сервер запущен прямо на ПК (не в Docker)' : r.error;
    ok(res, { ...(r.ok ? r : {}), error, job: updateJob, address: DefaultAddress(), xapk: XapkPath() ? path.basename(XapkPath()) : '' });
});
router.post('/api/update/:kind(patches|apk)', (req, res) => {
    const kind = req.params.kind as 'patches' | 'apk';
    const ip = String(req.body?.ip || '').trim(), port = Number(req.body?.port);
    if (!/^[\w.-]+$/.test(ip)) return fail(res, 'адрес сервера: IP или домен, например 192.168.0.240');
    if (!(Number.isInteger(port) && port > 0 && port < 65536)) return fail(res, 'порт: число от 1 до 65535');
    if (updateJob?.running) return fail(res, 'сборка уже идёт');
    if (kind === 'patches' && applying) return fail(res, 'идёт правка файлов игры, подождите');
    const { UpdateDir } = require('../http/UpdateServer');
    const xapk = XapkPath();
    if (kind === 'apk' && !xapk) return fail(res, 'не найден файл .xapk игры (положите его рядом с папкой tools или укажите XapkPath в config.json)');
    fs.mkdirSync(UpdateDir, { recursive: true });
    const args = kind === 'patches'
        ? ['patches', GameDataDir, UpdateDir, ip, String(port)]
        : ['apk', xapk, path.join(UpdateDir, 'RevivedWitch.apk'), ip, String(port), path.join(UpdateDir, '..', 'apk_key')];
    const job: UpdateJob = { kind, running: true, started: Date.now(), progress: null, result: null };
    updateJob = job;
    const p = require('child_process').spawn(Python, [path.join(ToolsDir, 'update_build.py'), ...args]);
    let buf = '', last: any = null, errText = '';
    p.stdout.on('data', (d: Buffer) => {
        buf += d.toString('utf8');
        const lines = buf.split(/\r?\n/); buf = lines.pop() || '';
        for (const l of lines) { try { const j = JSON.parse(l); if (j.progress) job.progress = j.progress; else last = j; } catch { /* не JSON */ } }
    });
    p.stderr.on('data', (d: Buffer) => { errText = (errText + d.toString('utf8')).slice(-2000); });
    p.on('error', (e: any) => { errText = String(e?.message || e); });
    p.on('close', () => {
        try { if (buf.trim()) last = JSON.parse(buf.trim()); } catch { /* */ }
        job.result = last || { ok: false, error: errText || 'сборка прервалась' };
        job.running = false;
        console.log(`[Admin] сборка (${kind}):`, JSON.stringify(job.result));
    });
    console.log(`[Admin] сборка (${kind}) для ${ip}:${port}…`);
    ok(res, { job });
});
function RunToolRaw(args: string[], timeout: number, script: string): Promise<any> {
    return new Promise(resolve => {
        execFile(Python, [path.join(ToolsDir, script), ...args], { timeout, maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) => {
            const lastLine = String(stdout).trim().split(/\r?\n/).pop() || '';
            try { resolve(JSON.parse(lastLine)); } catch { resolve({ ok: false, error: String(stderr || err?.message || lastLine || 'ошибка').slice(-1000) }); }
        });
    });
}
router.put('/api/game-settings', (req, res) => {
    const P = require('../data/common/Progress/Progress');
    const s = req.body?.settings || {};
    if ('monsters' in s && typeof s.monsters !== 'boolean') return fail(res, 'monsters: true или false');
    if ('spiritRegenSec' in s && !(Number.isInteger(s.spiritRegenSec) && s.spiritRegenSec >= 1 && s.spiritRegenSec <= 86400))
        return fail(res, 'время восстановления энергии: целое число секунд от 1 до 86400');
    if ('immortal' in s && typeof s.immortal !== 'boolean') return fail(res, 'immortal: true или false');
    if ('runSpeed' in s && !P.RunSpeedOk(s.runSpeed)) return fail(res, 'скорость ведьмы: целое число процентов от 100 до 300');
    const { UpdateSpirit } = require('../data/common/Spirit/Spirit');
    const speedChanged = 'spiritRegenSec' in s && s.spiritRegenSec !== P.GameSettings.spiritRegenSec;
    // накопленное до смены скорости начисляется по старой скорости
    if (speedChanged) for (const acc of Object.values<any>(Accounts())) if (acc?.PlayerInfo?.SpiritInfo) UpdateSpirit(acc);
    P.SaveGameSettings(s);
    if (speedChanged) {
        const SResSpirit = require('../server/import/item/sresspirit').default;
        for (const c of Object.values<any>(Pool()?.clients || {})) if (c?.socket?.userData && !c.socket.offline) SResSpirit(c.socket).catch(() => {});
    }
    console.log('[Admin] настройки игры:', JSON.stringify(P.GameSettings));
    ok(res, { settings: P.GameSettings });
});

// ---------- почта ----------
router.get('/api/player-reports', (_req, res) => {
    const reports = Object.values(Accounts()).flatMap((account: any) => {
        const info = account.PlayerInfo.UserInfo;
        return (info.playerReports ?? []).map((report: any) => ({ ...report, reporterId: info.userid }));
    });
    reports.sort((a, b) => b.time - a.time);
    ok(res, { reports });
});

function MailView(m: any) {
    const { HasGifts } = require('../data/common/Mail/Mail');
    return { uniqueId: String(m.uniqueId), title: m.title, content: m.content, signature: m.signature, items: m.items || [], roles: m.roles || [],
        receiveTime: m.receiveTime, deleteTime: m.deleteTime, status: m.status, gifts: HasGifts(m), questId: m.questId || 0, surveyAnswer: m.surveyAnswer };
}
router.get('/api/mail/:account', (req, res) => {
    const acc = Accounts()[req.params.account];
    if (!acc) return fail(res, 'игрок не найден', 404);
    const { MailBox, GiftRoles } = require('../data/common/Mail/Mail');
    ok(res, { mails: MailBox(acc).map(MailView).reverse(), giftRoles: GiftRoles });
});
router.post('/api/mail', (req, res) => {
    const b = req.body || {};
    const title = String(b.title || '').trim(), content = String(b.content || '').trim();
    if (!title) return fail(res, 'нужен заголовок письма');
    if (!content) return fail(res, 'нужен текст письма');
    const items: [number, number][] = [];
    const c = Catalog();
    for (const it of Array.isArray(b.items) ? b.items : []) {
        const id = Number(Array.isArray(it) ? it[0] : it?.id), n = Number(Array.isArray(it) ? it[1] : it?.number);
        if (!Number.isInteger(id) || !Number.isInteger(n) || n <= 0) return fail(res, 'предметы: нужны id и количество больше 0');
        if (id !== 35003 && c && !c.items[id]?.server) return fail(res, `предмета ${id} нет в игре или на сервере`);
        items.push([id, n]);
    }
    if (items.length > 50) return fail(res, 'не больше 50 предметов в письме');
    const { PutMail, GiftRoles } = require('../data/common/Mail/Mail');
    const questId = Number(b.questId) || 0;
    if (questId && !require('../data/excel/mail/csurveyconfig.json').Data.some((survey: any) => survey.id === questId)) return fail(res, 'опрос не найден');
    const roles: number[] = (Array.isArray(b.roles) ? b.roles : []).map(Number);
    const bad = roles.find(r => !GiftRoles.includes(r));
    if (bad !== undefined) return fail(res, `персонажа ${bad} нельзя подарить`);
    if (questId && !items.length && !roles.length) return fail(res, 'к письму с опросом нужно приложить награду');
    const days = Number(b.days) || 0;
    const to: string[] = b.to === 'all' ? Object.keys(Accounts()) : [String(b.to || '')];
    if (!to.length || !Accounts()[to[0]]) return fail(res, 'получатель не найден', 404);
    const sent: any[] = [];
    for (const account of to) {
        const socket = SocketFor(account);
        if (!socket) continue;
        const m = PutMail(socket, { title, content, signature: b.signature, items, roles, days, questId });
        sent.push({ account, online: !socket.offline, uniqueId: String(m.uniqueId) });
    }
    ok(res, { sent });
});
router.delete('/api/mail/:account/:uniqueId', (req, res) => {
    const account = req.params.account;
    const socket = SocketFor(account);
    if (!socket) return fail(res, 'игрок не найден', 404);
    const { Delete } = require('../data/common/Mail/Mail');
    const n = Delete(socket, [Number(req.params.uniqueId)], true);
    if (!n) return fail(res, 'письмо не найдено', 404);
    ok(res);
});

// ---------- события ----------
// Названия: перевод из панели → английский текст игры → китайское имя из таблицы
const textCache: Record<string, Record<string, string>> = {};
function GameText(table: string, id: number): string {
    if (!id || id < 0) return '';
    if (!textCache[table]) {
        let en: Record<string, string> = {};
        try { en = JSON.parse(fs.readFileSync(path.join(CacheDir, 'texts', table + '.json'), 'utf8')); } catch {}
        textCache[table] = { ...en, ...ReadTr(table) };
    }
    return textCache[table][id] || '';
}
const EVENT_KINDS: Record<number, string> = { 1: 'Сюжетное событие', 2: 'Призыв', 3: 'Магазин', 6: 'Призыв (спираль)', 18: 'Дары времени' };
// события, которые сервер умеет проводить целиком: баннер -> модуль (проверку в игре отмечают в панели, events.json → checks)
const WORKING_EVENTS = new Map<number, string>([
    [48, 'Activity/Christmas.ts'], [125, 'Activity/Halloween.ts'], [100, 'Activity/SummerBreeze.ts'],
    [1, 'Activity/StarMirage.ts'], [157, 'Activity/StarMirage.ts'], [161, 'Activity/SummerEcho.ts'], [21, 'Activity/IsleAdventure.ts'], [168, 'Activity/TaskShop.ts'], [143, 'Activity/TaskShop.ts'], [105, 'Activity/EggCollection.ts'], [63, 'Activity/SpringFestival.ts'], [104, 'Activity/SecretStroll.ts'],
    [89, 'Activity/Puzzle.ts'], [90, 'Activity/Puzzle.ts'], [160, 'Activity/Puzzle.ts'], [170, 'Activity/Puzzle.ts'],
    [66, 'Activity/Lunia.ts'], [85, 'Activity/FoolsGarden.ts'], [56, 'Activity/Birthday.ts'], [19002, 'Activity/DoubleEleven.ts'], [46, 'Activity/DoubleEleven.ts'], [8, 'User/Invite.ts'], [9, 'User/Invite.ts'],
    ...[124, 140, 144, 158, 159, 162, 163, 171, 172, 173, 174, 175, 176, 177, 178, 179].map(b => [b, 'Activity/ChronoGifts.ts'] as [number, string]),
]);
function EventsView() {
    const E = require('../data/common/Activity/Events');
    const SB = require('../data/common/Gacha/SummonBanners');
    const cur = E.GetEvents().events;
    return E.BannerList.map((b: any) => ({
        id: b.id, eventid: b.eventid, fn: b.fn, kind: EVENT_KINDS[b.fn] || `Другое (${b.fn})`, order: b.order,
        name: GameText('cwordclientstring_en', b.textId) || b.name, original: b.name,
        tableStart: b.start, tableEnd: b.end, working: WORKING_EVENTS.has(b.id) || SB.IsSummonBanner(b.id), module: WORKING_EVENTS.get(b.id) || (SB.IsSummonBanner(b.id) ? `Gacha/SummonBanners.ts (пул ${SB.BANNER_POOLS[b.id]})` : ''),
        check: E.Checks()[b.id] || null,
        setting: cur[b.id] || null, state: E.EventState(b.id),
    }));
}
function ChristmasView() {
    const E = require('../data/common/Activity/Events'), X = require('../data/common/Activity/Christmas');
    const steps = X.EditorSteps().map((s: any) => ({
        ...s, name: GameText('cworddungeonselect_en', s.tagName) || GameText('cworddungeonselect_en', s.entryName) || `Этап ${s.fid}`,
        place: GameText('cworddungeonselect_en', s.entryName),
    }));
    return { settings: E.ChristmasSettings(), defaults: { scorePerDifficulty: X.DEFAULT_SCORE_PER_DIFFICULTY, collects: X.DefaultCollectList() },
        scoreItems: X.SCORE_ITEMS, steps };
}
async function PushEvents() {
    const E = require('../data/common/Activity/Events');
    await E.PushToOnline(Object.values<any>(Pool()?.clients || {}).map(c => c.socket));
    await PushGachaToOnline(); // баннеры призыва меняют пулы на экране призыва (Gacha/SummonBanners.ts)
}
// список предметов [[id, n]]: целые, есть в игре и на сервере (энергия — тоже можно)
function CheckItems(list: any, where: string): string | null {
    if (!Array.isArray(list)) return `${where}: нужен список предметов`;
    const c = Catalog();
    for (const x of list) {
        if (!Array.isArray(x) || !Number.isInteger(x[0]) || !Number.isInteger(x[1]) || x[1] <= 0) return `${where}: предмет и количество — целые числа больше 0`;
        if (x[0] !== 35003 && c && !c.items[x[0]]?.server) return `${where}: предмета ${x[0]} нет в игре или на сервере`;
    }
    return null;
}

router.get('/api/events', (_req, res) => ok(res, { events: EventsView(), christmas: ChristmasView(), now: Math.floor(Date.now() / 1000) }));
router.put('/api/events', async (req, res) => {
    const E = require('../data/common/Activity/Events');
    const next = { events: req.body?.events };
    const err = E.ValidateEvents(next);
    if (err) return fail(res, err);
    E.SaveEvents(next);
    await PushEvents();
    console.log('[Admin] события:', JSON.stringify(next.events));
    ok(res, { events: EventsView() });
});
// проверка события в игре: status ok — работает, bug — есть ошибки (note — что не так), todo — нужно проверить
router.put('/api/events/:id/check', (req, res) => {
    const E = require('../data/common/Activity/Events');
    const id = Number(req.params.id), status = String(req.body?.status || 'todo');
    if (!E.BannerList.some((b: any) => b.id === id)) return fail(res, `неизвестное событие ${req.params.id}`);
    if (!['ok', 'bug', 'todo'].includes(status)) return fail(res, 'status — ok, bug или todo');
    E.SaveCheck(id, status, req.body?.note || '');
    console.log(`[Admin] проверка события ${id}: ${status}${req.body?.note ? ' — ' + req.body.note : ''}`);
    ok(res, { events: EventsView() });
});
router.put('/api/events/christmas', async (req, res) => {
    const E = require('../data/common/Activity/Events'), X = require('../data/common/Activity/Christmas');
    const s = req.body?.settings || {};
    const out: any = {};
    if ('scorePerDifficulty' in s) {
        if (!Number.isInteger(s.scorePerDifficulty) || s.scorePerDifficulty < 0 || s.scorePerDifficulty > 100000) return fail(res, 'очки за бой — целое число от 0');
        out.scorePerDifficulty = s.scorePerDifficulty;
    }
    if ('dinner' in s) { if (typeof s.dinner !== 'boolean') return fail(res, 'ужин: true или false'); out.dinner = s.dinner; }
    const steps = new Map<number, any>(X.EditorSteps().map((x: any) => [x.fid, x]));
    const collectIds = new Set<number>(X.DefaultCollectList().map((c: any) => c.id));
    if (s.collects) {
        out.collects = {};
        for (const [id, items] of Object.entries<any>(s.collects)) {
            if (!collectIds.has(Number(id))) return fail(res, `нет награды за очки ${id}`);
            const e = CheckItems(items, `награда за очки ${id}`); if (e) return fail(res, e);
            out.collects[id] = items;
        }
    }
    if (s.battles) {
        out.battles = {};
        for (const [fid, b] of Object.entries<any>(s.battles)) {
            if (steps.get(Number(fid))?.kind !== 'battle') return fail(res, `нет боя ${fid}`);
            for (const k of ['first', 'drops', 'random']) { const e = CheckItems(b?.[k], `бой ${fid}`); if (e) return fail(res, e); }
            out.battles[fid] = { first: b.first, drops: b.drops, random: b.random };
        }
    }
    if (s.plots) {
        out.plots = {};
        for (const [fid, items] of Object.entries<any>(s.plots)) {
            if (steps.get(Number(fid))?.kind !== 'plot') return fail(res, `нет сцены ${fid}`);
            const e = CheckItems(items, `сцена ${fid}`); if (e) return fail(res, e);
            out.plots[fid] = items;
        }
    }
    E.SaveChristmas(out);
    console.log('[Admin] настройки «Рождества» сохранены');
    ok(res, { christmas: ChristmasView() });
});
router.get('/api/events/christmas/player/:account', (req, res) => {
    const socket = SocketFor(req.params.account);
    if (!socket) return fail(res, 'игрок не найден', 404);
    ok(res, { player: require('../data/common/Activity/Christmas').PlayerSummary(socket.userData) });
});
router.post('/api/events/christmas/player/:account', (req, res) => {
    const account = req.params.account;
    const socket = SocketFor(account);
    if (!socket) return fail(res, 'игрок не найден', 404);
    const X = require('../data/common/Activity/Christmas');
    if (req.body?.reset) X.ResetPlayer(socket.userData);
    for (const [t, v] of Object.entries<any>(req.body?.scores || {})) {
        if (!Number.isInteger(v) || v < 0) return fail(res, 'очки — целое число от 0');
        X.SetScore(socket.userData, Number(t), v);
    }
    if (!socket.offline) X.SendScore(socket);
    SyncOffline(socket, account);
    console.log(`[Admin] игрок ${account}: «Рождество» ${req.body?.reset ? 'сброшено' : 'очки изменены'}`);
    ok(res, { player: X.PlayerSummary(socket.userData) });
});

// ---------- объявления (колокольчик) ----------
router.get('/api/notices', (_req, res) => {
    const N = require('./Notices');
    ok(res, { notices: N.LoadNotices(), categories: N.Categories });
});
router.post('/api/notices', (req, res) => {
    const N = require('./Notices');
    const err = N.Validate(req.body);
    if (err) return fail(res, err);
    try { ok(res, { notice: N.Upsert(req.body) }); } catch (e: any) { fail(res, e.message); }
});
router.delete('/api/notices/:id', (req, res) => {
    const N = require('./Notices');
    if (!N.Remove(Number(req.params.id))) return fail(res, 'объявление не найдено', 404);
    ok(res);
});
router.use('/api/notices/img', (req, res, next) => express.static(require('./Notices').ImgDir)(req, res, next));

// ---------- перевод ----------
function TableNames(): string[] {
    const c = Catalog();
    return c ? c.tables.map((t: any) => t.name) : [];
}
function ReadTr(table: string): Record<string, string> {
    try { return JSON.parse(fs.readFileSync(path.join(TranslationDir, table + '.json'), 'utf8')); } catch { return {}; }
}
function WriteTr(table: string, tr: Record<string, string>) {
    fs.mkdirSync(TranslationDir, { recursive: true });
    const file = path.join(TranslationDir, table + '.json');
    fs.writeFileSync(file + '.tmp', JSON.stringify(tr, null, 1), 'utf8');
    fs.renameSync(file + '.tmp', file);
}
const TableTitles: Record<string, string> = {
    cwordclientstring_en: 'Интерфейс (кнопки, окна)', cwordclienttip_en: 'Подсказки', cworddialogue_en: 'Диалоги сюжета',
    cworddungeonselect_en: 'Главы и уровни', cwordhandbook_en: 'Справочник', cworditem_en: 'Предметы', cwordrole_en: 'Персонажи',
    cwordskill_en: 'Навыки', cwordtask_en: 'Задания', cwordbattle_en: 'Бой', cwordbuff_en: 'Эффекты', cwordequip_en: 'Снаряжение',
    cwordguide_en: 'Обучение', cwordhead_en: 'Аватары', cwordnpc_en: 'NPC', cwordshop_en: 'Магазин', cwordtopup_en: 'Пополнение',
    cwordyard_en: 'Двор',
};

router.get('/api/texts', async (_req, res) => {
    if (!(await EnsureCatalog())) return fail(res, 'Не удалось прочитать тексты игры', 500);
    const state = ReadSettings<any>('translation_state.json') || {};
    const tables = Catalog().tables.map((t: any) => {
        const tr = ReadTr(t.name);
        return { name: t.name, title: TableTitles[t.name] || t.name, count: t.count, translated: Object.values(tr).filter(v => String(v).trim()).length };
    });
    ok(res, { tables, state });
});
router.get('/api/texts/:table', (req, res) => {
    const table = req.params.table;
    if (!TableNames().includes(table)) return fail(res, 'нет такой таблицы', 404);
    const en = JSON.parse(fs.readFileSync(path.join(CacheDir, 'texts', table + '.json'), 'utf8'));
    ok(res, { en, tr: ReadTr(table) });
});
// body: { texts: {id: перевод} } — пустая строка удаляет перевод
router.put('/api/texts/:table', (req, res) => {
    const table = req.params.table;
    if (!TableNames().includes(table)) return fail(res, 'нет такой таблицы', 404);
    const texts = req.body?.texts;
    if (!texts || typeof texts !== 'object') return fail(res, 'нет текстов');
    const tr = ReadTr(table);
    for (const [id, v] of Object.entries(texts)) {
        if (!/^\d+$/.test(id)) continue;
        if (typeof v === 'string' && v.trim()) tr[id] = v; else delete tr[id];
    }
    WriteTr(table, tr);
    ok(res, { translated: Object.keys(tr).length });
});
// Весь перевод одним файлом (для перевода во внешних программах)
router.get('/api/translation/export', (_req, res) => {
    const all: Record<string, any> = {};
    for (const t of TableNames()) all[t] = ReadTr(t);
    res.setHeader('Content-Disposition', 'attachment; filename="translation.json"');
    res.json(all);
});
router.get('/api/translation/source', (_req, res) => {
    const all: Record<string, any> = {};
    for (const t of TableNames()) all[t] = JSON.parse(fs.readFileSync(path.join(CacheDir, 'texts', t + '.json'), 'utf8'));
    res.setHeader('Content-Disposition', 'attachment; filename="english_texts.json"');
    res.json(all);
});
router.post('/api/translation/import', (req, res) => {
    const all = req.body;
    if (!all || typeof all !== 'object') return fail(res, 'нет данных');
    let count = 0;
    for (const [table, texts] of Object.entries<any>(all)) {
        if (!TableNames().includes(table) || !texts || typeof texts !== 'object') continue;
        const tr = ReadTr(table);
        for (const [id, v] of Object.entries(texts)) {
            if (/^\d+$/.test(id) && typeof v === 'string' && v.trim()) { tr[id] = v; count++; }
        }
        WriteTr(table, tr);
    }
    ok(res, { imported: count });
});

let applying = false;
// Перевод в игре целиком: тексты таблиц (luacode, rwtext.py) и подписи окон (ui.nekodata / en_ui.nekodata, rwfont.py).
// Шрифт с кириллицей стоит в обоих состояниях: английский текст он не меняет.
router.post('/api/translation/apply', async (_req, res) => {
    if (applying) return fail(res, 'уже применяется, подождите');
    applying = true;
    try {
        let r = await RunTool(['apply', GameDataDir, TranslationDir, Adb]);
        if (r.ok && Visual().lobbyDecor) await ApplyVisual(true); // пакет собран заново — вернуть украшения
        if (r.ok) {
            const ui = await RunTool(['apply', GameDataDir, Adb], 900000, 'rwfont.py');
            r = ui.ok ? { ...r, ui: ui.en_ui_texts, fonts: ui.fonts } : { ok: false, error: 'подписи окон: ' + ui.error };
        }
        // при ошибке на полпути в игре может стоять смесь — так и пишем, чтобы статус не врал
        WriteSettings('translation_state.json', r.ok ? { applied: Date.now(), changed: r.changed } : { partial: Date.now(), error: r.error });
        console.log('[Admin] применение перевода:', JSON.stringify(r));
        r.ok ? ok(res, r) : fail(res, r.error, 500);
    } finally { applying = false; }
});
router.post('/api/translation/restore', async (_req, res) => {
    if (applying) return fail(res, 'идёт применение, подождите');
    applying = true;
    try {
        let r = await RunTool(['restore', GameDataDir, Adb]);
        if (r.ok && Visual().lobbyDecor) await ApplyVisual(true);
        const ui = await RunTool(['english', GameDataDir, Adb], 900000, 'rwfont.py');
        if (!ui.ok) r = { ok: false, error: (r.ok ? '' : r.error + '; ') + 'подписи окон: ' + ui.error };
        WriteSettings('translation_state.json', r.ok ? { restored: Date.now() } : { partial: Date.now(), error: r.error });
        console.log('[Admin] откат перевода:', JSON.stringify(r));
        r.ok ? ok(res, r) : fail(res, r.error, 500);
    } finally { applying = false; }
});

// ---------- страница ----------
// портреты персонажей: img/role_<id>.png (делает tools/export_portraits.py)
router.use('/img', express.static(path.join(__dirname, 'img'), { maxAge: '1d', fallthrough: false }));
// словарь английского вида панели (tools/panel_i18n.py)
router.use('/i18n', express.static(path.join(__dirname, 'i18n'), { fallthrough: false }));
router.get(['/', '/index.html'], (_req, res) => res.sendFile(path.join(__dirname, 'panel.html')));
// описание API (Swagger): http://localhost:5000/admin/docs
router.get('/api/openapi.json', (_req, res) => res.json(require('./OpenApi').OpenApi));
router.get('/docs', (_req, res) => res.sendFile(path.join(__dirname, 'docs.html')));

export default router;
