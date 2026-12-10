// Энергия (精力) кукол во дворе — как ждёт игра (Role:GetEnergy, DM_Cabin, luadatacommon):
//  • role.energy — энергия ×1000 (DataCommon.RoleEnergyRatio), максимум cemotioncfg.total (10 → 10000).
//  • Тратится на работу во дворе: алхимия (calchemyformula.emotionCost × количество), зеркало (исследования).
//  • Восстанавливается только в Домике ведьмы: раз в cdormcomfortrate.rate минут (60) кукла на этаже получает
//    emotion этажа (cdormcomfortlv по уюту: 800…). До следующего «тика» — rolesLeftRecoveryTime (мс) в данных этажа;
//    когда он доходит до нуля, игра шлёт crecoveryenergy, сервер начисляет и отвечает srefreshrole + srefreshfloor.
//  • Новые куклы (и куклы старых аккаунтов, у которых энергии ещё не было) — с полной энергией.
// Хранится: role.energy, role.energyAt (время последнего начисления), yard.room.recovery {кукла: время следующего тика}.
import { CmdID } from '../../CmdID';
import EmotionCfg from '../../excel/courtyard/cemotioncfg.json';
import RateCfg from '../../excel/courtyard/cdormcomfortrate.json';

const first = (t: any) => (Object.values(t.Data) as any[])[0] || {};
export const RATIO = 1000;
export const MAX = (Number(first(EmotionCfg).total) || 10) * RATIO;
export const PERIOD = (Number(first(RateCfg).rate) || 60) * 60 * 1000;

const roles = (user: any) => (user?.PlayerInfo?.Roles || []) as any[];
const roleOf = (user: any, key: number) => roles(user).find(r => Number(r.id) === Number(key));

// уют этажа → сколько энергии за тик (Cabin.ts)
function CabinRates(user: any): Map<number, number> {
    const out = new Map<number, number>();
    try {
        const Y = require('./Yard'), C = require('./Cabin');
        const y = Y.GetYard(user), lv = Y.Level(y, Y.B.ROOM);
        if (lv <= 0) return out;
        const room = C.GetRoom(y, lv);
        for (const id of Object.keys(room.floors)) {
            const bean = C.FloorBean(room, Number(id));
            for (const k of room.floors[id].roles || []) out.set(Number(k), Number(bean.recovery) || 0);
        }
    } catch (e) { console.error(e); }
    return out;
}

// Начислить восстановление по времени (и выдать энергию тем, у кого её ещё не было). Возвращает изменившихся кукол.
export function Settle(user: any, now = Date.now()): number[] {
    const changed: number[] = [];
    const rates = CabinRates(user);
    let rec: Record<string, number> | null = null;
    try { const Y = require('./Yard'); const y = Y.GetYard(user); if (y.room) { if (!y.room.recovery || typeof y.room.recovery !== 'object') y.room.recovery = {}; rec = y.room.recovery; } } catch {}
    if (rec) for (const k of Object.keys(rec)) if (!rates.has(Number(k))) delete rec[k];
    for (const r of roles(user)) {
        if (r.energyInit !== 1) { r.energyInit = 1; r.energy = MAX; r.energyAt = now; changed.push(Number(r.id)); }
        const e0 = Math.max(0, Math.min(MAX, Number(r.energy) || 0));
        const at = Number(r.energyAt) || now;
        const per = rates.get(Number(r.id)) || 0;
        if (per > 0 && e0 < MAX) {
            const ticks = Math.floor((now - at) / PERIOD);
            const e = Math.min(MAX, e0 + ticks * per);
            if (e !== e0) changed.push(Number(r.id));
            r.energy = e;
            r.energyAt = e >= MAX ? now : at + ticks * PERIOD;
            if (rec) rec[r.id] = e >= MAX ? 0 : r.energyAt + PERIOD;
        } else {
            r.energy = e0;
            r.energyAt = now;
            if (rec && rates.has(Number(r.id))) rec[r.id] = 0;
        }
    }
    return [...new Set(changed)];
}

export const Energy = (user: any, key: number) => { Settle(user); return Number(roleOf(user, key)?.energy) || 0; };

// Потратить n единиц (как в таблицах: 4 → 4000). false — не хватает.
export function Spend(user: any, key: number, n: number): boolean {
    Settle(user);
    const r = roleOf(user, key);
    if (!r) return false;
    const cost = Math.round(n * RATIO);
    if ((Number(r.energy) || 0) < cost) return false;
    r.energy = (Number(r.energy) || 0) - cost;
    r.energyAt = Date.now();
    return true;
}

// srefreshrole — новые данные кукол (энергия)
export function SendRoles(socket: any, keys: number[]) {
    const list = [...new Set(keys.map(Number))].map(k => roleOf(socket.userData, k)).filter(Boolean);
    if (!list.length) return;
    socket.send(CmdID.yard.srefreshrole, require('../../def/yard/srefreshrole').default.Marshal({ list } as any));
}

// crecoveryenergy: у кукол в домике дошёл таймер — начислить и обновить этажи
export function OnRecovery(socket: any) {
    const changed = Settle(socket.userData);
    SendRoles(socket, changed);
    try {
        const Y = require('./Yard'), C = require('./Cabin');
        const y = Y.GetYard(socket.userData), lv = Y.Level(y, Y.B.ROOM);
        const room = C.GetRoom(y, lv);
        for (const id of Object.keys(room.floors))
            socket.send(CmdID.yard.srefreshfloor, require('../../def/yard/srefreshfloor').default.Marshal({ floor: C.FloorBean(room, Number(id)) } as any));
    } catch (e) { console.error(e); }
}
