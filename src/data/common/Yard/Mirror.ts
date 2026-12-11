// Зеркало Иного мира (Mirror of the Otherworld, здание 200 во дворе, «異界之镜») — как ждёт игра (dialog/explore, DM_Explore):
//  • 4 места (cavern.tasks, Id 1–4). Открыто cexplorelvup[уровень].teamNum, остальные — LOCK (0).
//  • Свободное место — UNLOCKING (1) с областью cavernId: случайная запись cexplorearea с unlockCondition ≤ уровня зеркала.
//    «Обновить» (crefreshcaverntask) — другая область, тратит попытку: их cexplorelvup.refreshTimes (3), одна
//    возвращается раз в refreshRate минут (60) → srefreshcaverntaskactive {cavernTask, nums, leftRefreshTime}.
//    csysynchronizationrefreshnums (таймер попыток) → ssysynchronizationrefreshnums {nums, leftRefreshTime}.
//  • cstartcaverntask {id, roles} — отправить отряд (cexplorelvup.roleNum кукол, 3): исследование PROCESSING (4) на time минут.
//    Каждой кукле — costEmotion/1000 энергии (сколько есть). Куклы уходят из домика и лаборатории.
//    Каждые getRate минут — добыча: mainItem × mainItemNum и с шансом 30 % + навыки двора отряда (cyardskill.exploreSecondary)
//    побочная secondaryItem × secondaryItemNum. progress — сколько добычи ждёт, exploreTimes — сколько раз была добыча.
//    leftReceiveTime — до следующей добычи, leftDeadline — до конца (мс). Таймер дошёл — игра шлёт csynchronizationcaverntask.
//  • ccollectproduct {id} — забрать добычу → scollectproduct {items}. По окончании — DEADLINE (3);
//    carrivedeadline {positionId} — «Завершить»: забрать остаток, куклы свободны, место снова свободно с новой областью.
//  • creplacerolesincavern {id, roleIds} — заменить отряд.
// Хранится: PlayerInfo.UserInfo.yard.mirror = { slots: {id: Slot}, refresh, refreshAt }.
import { CmdID } from '../../CmdID';
import AreaCfg from '../../excel/courtyard/cexplorearea.json';
import LvCfg from '../../excel/courtyard/cexplorelvup.json';
import YardSkillCfg from '../../excel/courtyard/cyardskill.json';
import RoleConfig from '../../excel/role/roleconfig.json';

const rows = (t: any) => Object.values(t.Data) as any[];
const Areas = new Map<number, any>(rows(AreaCfg).map(r => [Number(r.id), r]));
const Lvs = new Map<number, any>(rows(LvCfg).map(r => [Number(r.id), r]));
const YardSkills = new Map<number, any>(rows(YardSkillCfg).map(r => [Number(r.id), r]));
const RoleYardSkills = new Map<number, number[]>(rows(RoleConfig).map(r => [Number(r.id), (r.yardskillid || []).map(Number)]));
export const SLOTS = 4;
const MIRROR = 200;
const BASE_SECONDARY = 30; // % — базовый шанс побочной добычи (навыки двора прибавляют к нему)
export const ST = { LOCK: 0, UNLOCKING: 1, UNRECEIVE: 2, DEADLINE: 3, PROCESSING: 4 };

interface Slot { area: number; roles: number[]; start: number; ticks: number; product: Record<string, number> }
interface State { slots: Record<string, Slot>; refresh: number; refreshAt: number }
function Y() { return require('./Yard'); }
const level = (user: any) => Y().Level(Y().GetYard(user), MIRROR);
const lvRec = (user: any) => Lvs.get(level(user)) || Lvs.get(1);

function RandomArea(user: any, except = 0) {
    const lv = level(user);
    const list = [...Areas.values()].filter(a => Number(a.unlockCondition) <= lv && Number(a.id) !== except);
    const pool = list.length ? list : [...Areas.values()].filter(a => Number(a.unlockCondition) <= lv);
    return Number(pool[Math.floor(Math.random() * pool.length)]?.id) || 1;
}

export function StateOf(user: any): State {
    const y = Y().GetYard(user);
    if (!y.mirror || typeof y.mirror !== 'object') y.mirror = {};
    const m = y.mirror, now = Date.now();
    if (!m.slots || typeof m.slots !== 'object') m.slots = {};
    const lv = level(user), rec = lvRec(user);
    const open = lv > 0 ? Number(rec?.teamNum) || 1 : 0;
    for (let i = 1; i <= SLOTS; i++) {
        if (i > open) continue;
        const s = m.slots[i] || (m.slots[i] = { area: 0, roles: [], start: 0, ticks: 0, product: {} });
        if (!Areas.has(Number(s.area))) s.area = RandomArea(user);
        if (!Array.isArray(s.roles)) s.roles = [];
        if (!s.product || typeof s.product !== 'object') s.product = {};
        s.start = Number(s.start) || 0;
        s.ticks = Number(s.ticks) || 0;
    }
    // попытки обновления
    const max = Number(rec?.refreshTimes) || 3, rate = (Number(rec?.refreshRate) || 60) * 60000;
    if (!(m.refresh >= 0)) { m.refresh = max; m.refreshAt = now; }
    if (m.refresh >= max) m.refreshAt = now;
    else {
        const add = Math.floor((now - (Number(m.refreshAt) || now)) / rate);
        if (add > 0) { m.refresh = Math.min(max, m.refresh + add); m.refreshAt = m.refresh >= max ? now : Number(m.refreshAt) + add * rate; }
    }
    return m;
}
function RefreshLeft(user: any, m: State) {
    const rec = lvRec(user), max = Number(rec?.refreshTimes) || 3, rate = (Number(rec?.refreshRate) || 60) * 60000;
    return m.refresh >= max ? 0 : Math.max(1000, m.refreshAt + rate - Date.now());
}

// добыча, накопленная к текущему моменту
function Accrue(user: any, s: Slot) {
    if (!s.start) return;
    const a = Areas.get(s.area);
    if (!a) return;
    const rate = (Number(a.getRate) || 120) * 60000, total = (Number(a.time) || 360) * 60000;
    const maxTicks = Math.ceil(total / rate);
    const due = Math.min(maxTicks, Math.floor(Math.min(Date.now() - s.start, total) / rate));
    let bonus = 0;
    for (const k of s.roles) for (const id of RoleYardSkills.get(Number(k)) || []) {
        const sk = YardSkills.get(id);
        if (sk && Number(sk.functionID) === MIRROR) bonus += Number(sk.exploreSecondary) || 0;
    }
    while (s.ticks < due) {
        s.ticks++;
        s.product[a.mainItem] = (Number(s.product[a.mainItem]) || 0) + (Number(a.mainItemNum) || 0);
        (a.secondaryItem || []).forEach((id: number, i: number) => {
            if (id && Math.random() * 100 < BASE_SECONDARY + bonus) s.product[id] = (Number(s.product[id]) || 0) + (Number(a.secondaryItemNum?.[i]) || 0);
        });
    }
}

function TaskBean(user: any, m: State, id: number) {
    const s = m.slots[id];
    const empty = { statue: ST.LOCK, Id: id, cavernId: 0, progress: 0, leftReceiveTime: 0n, leftDeadline: 0n, exploreTimes: 0, product: [], roles: [] };
    if (!s) return empty;
    if (!s.start) return { ...empty, statue: ST.UNLOCKING, cavernId: s.area };
    Accrue(user, s);
    const a = Areas.get(s.area), now = Date.now();
    const rate = (Number(a?.getRate) || 120) * 60000, total = (Number(a?.time) || 360) * 60000;
    const end = s.start + total, done = now >= end;
    const nextTick = Math.min(end, s.start + (s.ticks + 1) * rate);
    const product = Object.entries(s.product).filter(([, n]) => n > 0).map(([itemId, nums]) => ({ itemId: Number(itemId), nums: Number(nums) }));
    const Energy = require('./Energy');
    return {
        statue: done ? ST.DEADLINE : ST.PROCESSING, Id: id, cavernId: s.area,
        progress: product.reduce((x, p) => x + p.nums, 0),
        leftReceiveTime: BigInt(done ? 0 : Math.max(1000, nextTick - now)), leftDeadline: BigInt(done ? 0 : Math.max(1000, end - now)),
        exploreTimes: s.ticks, product,
        roles: s.roles.map(k => ({ roleId: k, energy: BigInt(Math.round(Energy.Energy(user, k))) })),
    };
}
export function Bean(user: any) {
    const m = StateOf(user);
    const tasks: [number, any][] = [];
    for (let i = 1; i <= SLOTS; i++) tasks.push([i, TaskBean(user, m, i)]);
    return { level: level(user), tasks, refreshNums: m.refresh, leftRefreshTime: BigInt(RefreshLeft(user, m)) };
}
const SendTask = (socket: any, id: number) => socket.send(CmdID.yard.srefreshcaverntask, require('../../def/yard/srefreshcaverntask').default.Marshal({ task: TaskBean(socket.userData, StateOf(socket.userData), id) } as any));
export const Send = (socket: any) => socket.send(CmdID.yard.srefreshcavern, require('../../def/yard/srefreshcavern').default.Marshal({ cavern: Bean(socket.userData) } as any));

// куклы заняты в зеркале — освободить их в домике и лаборатории; и наоборот
function TakeRoles(socket: any, keys: number[]) {
    const user = socket.userData, y = Y().GetYard(user);
    try {
        const C = require('./Cabin');
        const room = C.GetRoom(y, Y().Level(y, Y().B.ROOM));
        for (const [id, fl] of Object.entries<any>(room.floors)) {
            const before = (fl.roles || []).length;
            fl.roles = (fl.roles || []).filter((k: number) => !keys.includes(Number(k)));
            if (fl.roles.length !== before) socket.send(CmdID.yard.srefreshfloor, require('../../def/yard/srefreshfloor').default.Marshal({ floor: C.FloorBean(room, Number(id)) } as any));
        }
    } catch (e) { console.error(e); }
    try { require('./Alchemy').OnRolesMoved(socket, keys); } catch (e) { console.error(e); }
    // из других мест зеркала
    const m = StateOf(user);
    for (const [id, s] of Object.entries(m.slots)) {
        if (!s.roles.some(k => keys.includes(k))) continue;
        s.roles = s.roles.filter(k => !keys.includes(k));
        SendTask(socket, Number(id));
    }
}
export function OnRolesMoved(socket: any, keys: number[]) {
    const m = StateOf(socket.userData);
    for (const [id, s] of Object.entries(m.slots)) {
        if (!s.roles.some(k => keys.map(Number).includes(k))) continue;
        s.roles = s.roles.filter(k => !keys.map(Number).includes(k));
        SendTask(socket, Number(id));
    }
}

function ValidRoles(user: any, keys: number[]) {
    const have = new Set((user.PlayerInfo.Roles || []).map((r: any) => Number(r.id)));
    return [...new Set((keys || []).map(Number))].filter(k => have.has(k) && !require('./Training').IsTraining(user, k)).slice(0, Number(lvRec(user)?.roleNum) || 3);
}

export function StartTask(socket: any, id: number, keys: number[]): string | null {
    const user = socket.userData, m = StateOf(user), s = m.slots[id];
    if (!s) return 'место закрыто';
    if (s.start) return 'уже идёт исследование';
    const roles = ValidRoles(user, keys);
    if (roles.length < (Number(lvRec(user)?.roleNum) || 3)) { SendTask(socket, id); return 'мало кукол'; }
    TakeRoles(socket, roles);
    const Energy = require('./Energy');
    const cost = (Number(Areas.get(s.area)?.costEmotion) || 0) / Energy.RATIO;
    for (const k of roles) { const e = Energy.Energy(user, k) / Energy.RATIO; Energy.Spend(user, k, Math.min(e, cost)); }
    Energy.SendRoles(socket, roles);
    Object.assign(s, { roles, start: Date.now(), ticks: 0, product: {} });
    SendTask(socket, id);
    try { require('../User/Achievement').Count(user, 'mirror'); require('../User/Achievement').Check(socket); } catch {}
    require('../Activity/TaskShop').On(socket, 'mirror'); // Autumn Harvest: исследования зеркала
    require('../Activity/Puzzle').On(socket, 'mirror'); // пазл: исследования зеркала
    require('../Activity/DreamSpiral').On(socket, 'mirror'); // Dream Maelstrom: поручение «исследования зеркала»
    console.log(`[Зеркало] ${user.PlayerInfo.UserInfo.userid}: место ${id}, область ${s.area}, куклы ${roles.join(',')}`);
    return null;
}

export function ReplaceRoles(socket: any, id: number, keys: number[]): string | null {
    const user = socket.userData, s = StateOf(user).slots[id];
    if (!s || !s.start) { SendTask(socket, id); return 'нет исследования'; }
    const roles = ValidRoles(user, keys);
    if (!roles.length) { SendTask(socket, id); return 'нет кукол'; }
    s.roles = [];
    TakeRoles(socket, roles);
    s.roles = roles;
    SendTask(socket, id);
    return null;
}

export function RefreshArea(socket: any, id: number): string | null {
    const user = socket.userData, m = StateOf(user), s = m.slots[id];
    const reply = () => socket.send(CmdID.yard.srefreshcaverntaskactive, require('../../def/yard/srefreshcaverntaskactive').default.Marshal({
        cavernTask: TaskBean(user, m, id), nums: m.refresh, leftRefreshTime: BigInt(RefreshLeft(user, m)) } as any));
    if (!s || s.start) { reply(); return 'место занято'; }
    if (m.refresh <= 0) { reply(); return 'нет попыток'; }
    const rec = lvRec(user);
    if (m.refresh >= (Number(rec?.refreshTimes) || 3)) m.refreshAt = Date.now();
    m.refresh--;
    s.area = RandomArea(user, s.area);
    reply();
    return null;
}
export function SyncRefresh(socket: any) {
    const user = socket.userData, m = StateOf(user);
    socket.send(CmdID.yard.ssysynchronizationrefreshnums, require('../../def/yard/ssysynchronizationrefreshnums').default.Marshal({ nums: m.refresh, leftRefreshTime: BigInt(RefreshLeft(user, m)) } as any));
}
export const Sync = (socket: any, id: number) => SendTask(socket, id);

async function Give(socket: any, s: Slot) {
    Accrue(socket.userData, s);
    const items = Object.entries(s.product).filter(([, n]) => n > 0).map(([i, n]) => [Number(i), Number(n)] as [number, number]);
    s.product = {};
    if (!items.length) return [];
    require('../Activity/SummerBreeze').On(socket, 14); // Summer Breeze: забрать награду зеркала
    const { AddItemInfos } = await require('../Item/AddItem').default(socket, items, true);
    return AddItemInfos || [];
}
export async function Collect(socket: any, id: number) {
    const s = StateOf(socket.userData).slots[id];
    if (!s || !s.start) { SendTask(socket, id); return 'нет исследования'; }
    const items = await Give(socket, s);
    socket.send(CmdID.yard.scollectproduct, require('../../def/yard/scollectproduct').default.Marshal({ items } as any));
    SendTask(socket, id);
    return null;
}
export async function CollectAll(socket: any) {
    const m = StateOf(socket.userData);
    const all: any[] = [];
    for (const [id, s] of Object.entries(m.slots)) if (s.start) { all.push(...await Give(socket, s)); SendTask(socket, Number(id)); }
    socket.send(CmdID.yard.scollectproduct, require('../../def/yard/scollectproduct').default.Marshal({ items: all } as any));
}
export async function Finish(socket: any, id: number) {
    const user = socket.userData, s = StateOf(user).slots[id];
    if (!s || !s.start) { SendTask(socket, id); return 'нет исследования'; }
    const a = Areas.get(s.area);
    if (Date.now() < s.start + (Number(a?.time) || 360) * 60000) { SendTask(socket, id); return 'ещё не закончено'; }
    const items = await Give(socket, s);
    if (items.length) socket.send(CmdID.yard.scollectproduct, require('../../def/yard/scollectproduct').default.Marshal({ items } as any));
    const roles = s.roles;
    Object.assign(s, { area: RandomArea(user), roles: [], start: 0, ticks: 0, product: {} });
    require('./Energy').Settle(user);
    require('./Energy').SendRoles(socket, roles);
    SendTask(socket, id);
    return null;
}
