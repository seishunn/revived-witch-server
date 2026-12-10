// Светильник светлячков (Firefly Lampstand, здание 300 во дворе) — как ждёт игра (dialog/firefly, DM_Firefly, BM_Firefly):
//  • Три сборщика (lampTask): 1 — белый свет 35014, 2 — тёмный 35015, 3 — цветной 35016.
//    Уровень сборщика — ctreelvup[уровень дерева].light{N}Lv (не выше clampstandlvup.light{N}MaxLv); 0 — закрыт.
//    Запись ccollectorlvup (type, level): fireflyordernum — сколько светлячков на 1 свет в минуту, lightMaxNum — предел запаса,
//    fireflyMaxNum — сколько светлячков можно поставить.
//  • Светлячков всего — cfireflylvup[glowwormLevel].num; уровень вместимости поднимает cglowwormcapacitylv
//    (стоимость — items следующего уровня, «35014@300»; не выше clampstandlvup.fireflyMaxLv). Начальный уровень — 1.
//  • caddglowworm {taskId, addNums} — поставить/убрать светлячков → saddglowworm {taskId, glowwormTotalNums}.
//  • Сбор: раз в clampstandlvup.getRate минут каждый сборщик даёт floor(светлячки / fireflyordernum) света (до lightMaxNum).
//    leftRefreshTime — до следующего сбора (мс); когда доходит до нуля, игра шлёт ccollectlampstand → srefreshlampstand.
//    Пока игрок не в игре — тоже копится.
//  • Световые точки во дворе (clightclick): раз в showRate секунд появляется точка (не больше maxNum), crandomlightspot →
//    srandomlightspot {light {key, itemId}, leftNextRandomLightSpotTime}; нажатие — ccollectlightspot {key} → свет
//    (items «35014@100», выбор по весам num) и scollectlightspot.
// Хранится: PlayerInfo.UserInfo.yard.lamp = { glow, flies: {1: n, 2: n, 3: n}, collectAt, lights: {key: itemId}, lightAt, lightSeq }.
import { CmdID } from '../../CmdID';
import CollectorCfg from '../../excel/courtyard/ccollectorlvup.json';
import FireflyCfg from '../../excel/courtyard/cfireflylvup.json';
import LampLvCfg from '../../excel/courtyard/clampstandlvup.json';
import TreeLvCfg from '../../excel/courtyard/ctreelvup.json';
import LightClickCfg from '../../excel/courtyard/clightclick.json';

const rows = (t: any) => Object.values(t.Data) as any[];
const Collectors = rows(CollectorCfg);
const Fireflies = new Map<number, any>(rows(FireflyCfg).map(r => [Number(r.id), r]));
const LampLvs = new Map<number, any>(rows(LampLvCfg).map(r => [Number(r.id), r]));
const TreeLvs = new Map<number, any>(rows(TreeLvCfg).map(r => [Number(r.id), r]));
const Click = rows(LightClickCfg)[0] || { maxNum: 5, num: [1], items: ['35014@100'], showRate: 120 };
export const LIGHTS: Record<number, number> = { 1: 35014, 2: 35015, 3: 35016 };
const LAMP = 300, TREE = 100;
const parseItems = (s: any): [number, number][] => String(s || '').split(';').filter(Boolean).map(p => p.split('@').map(Number) as [number, number]).filter(([i, n]) => i && n > 0);

function Y() { return require('./Yard'); }
interface State { glow: number; flies: Record<string, number>; collectAt: number; lights: Record<string, number>; lightAt: number; lightSeq: number }
export function StateOf(user: any): State {
    const y = Y().GetYard(user);
    if (!y.lamp || typeof y.lamp !== 'object') y.lamp = {};
    const l = y.lamp, now = Date.now();
    l.glow = Math.max(1, Math.min(Math.max(...Fireflies.keys()), Number(l.glow) || 1));
    if (!l.flies || typeof l.flies !== 'object') l.flies = {};
    for (const k of [1, 2, 3]) l.flies[k] = Math.max(0, Number(l.flies[k]) || 0);
    if (!l.lights || typeof l.lights !== 'object') l.lights = {};
    l.collectAt = Number(l.collectAt) || now;
    l.lightAt = Number(l.lightAt) || now;
    l.lightSeq = Number(l.lightSeq) || 0;
    return l;
}
const lampLevel = (user: any) => Y().Level(Y().GetYard(user), LAMP);
const lampRec = (user: any) => LampLvs.get(lampLevel(user));
const period = (user: any) => (Number(lampRec(user)?.getRate) || 1) * 60 * 1000;
function CollectorLevel(user: any, id: number) {
    if (lampLevel(user) <= 0) return 0;
    const tree = TreeLvs.get(Y().Level(Y().GetYard(user), TREE));
    const max = Number(lampRec(user)?.[`light${id}MaxLv`]) || 0;
    return Math.min(Number(tree?.[`light${id}Lv`]) || 0, max || Infinity);
}
const CollectorRec = (type: number, level: number) => Collectors.find(r => Number(r.type) === type && Number(r.level) === level);
const MaxFlies = (user: any) => Number(Fireflies.get(StateOf(user).glow)?.num) || 0;
const Working = (st: State) => [1, 2, 3].reduce((s, k) => s + (st.flies[k] || 0), 0);
const { GetItemCount } = require('../Shop/ShopConfig');

// накопленный свет (до текущей минуты); возвращает начисленное
async function Collect(socket: any, silent = true) {
    const user = socket.userData, st = StateOf(user), now = Date.now(), per = period(user);
    if (lampLevel(user) <= 0) { st.collectAt = now; return [] as [number, number][]; }
    const ticks = Math.floor((now - st.collectAt) / per);
    if (ticks <= 0) return [];
    st.collectAt += ticks * per;
    const add: [number, number][] = [];
    for (const id of [1, 2, 3]) {
        const rec = CollectorRec(id, CollectorLevel(user, id));
        if (!rec || !st.flies[id]) continue;
        const perTick = Math.floor(st.flies[id] / (Number(rec.fireflyordernum) || 1));
        const room = (Number(rec.lightMaxNum) || 0) - GetItemCount(user, LIGHTS[id]);
        const n = Math.min(perTick * ticks, Math.max(0, room));
        if (n > 0) add.push([LIGHTS[id], n]);
    }
    if (add.length) await require('../Item/AddItem').default(socket, add, silent);
    return add;
}

export function Bean(user: any) {
    const st = StateOf(user), now = Date.now(), per = period(user), lv = lampLevel(user);
    const lampTask: [number, any][] = [1, 2, 3].map(id => [id, { id, level: CollectorLevel(user, id), glowwormNums: st.flies[id] || 0 }]);
    const nextLight = st.lightAt + (Number(Click.showRate) || 120) * 1000;
    return {
        id: LAMP, level: lv,
        leftRefreshTime: BigInt(lv > 0 ? Math.max(1000, st.collectAt + per - now) : 0),
        lampTask: lv > 0 ? lampTask : [],
        LightSpots: Object.entries(st.lights).map(([k, itemId]) => ({ key: Number(k), itemId: Number(itemId) })),
        leftRefreshLightSpotTime: BigInt(lv > 0 ? Math.max(1000, nextLight - now) : 0),
        glowwormLevel: lv > 0 ? st.glow : 0, speed: 1,
        white: BigInt(GetItemCount(user, 35014)), dark: BigInt(GetItemCount(user, 35015)), mix: BigInt(GetItemCount(user, 35016)),
    };
}
export function Send(socket: any) {
    socket.send(CmdID.yard.srefreshlampstand, require('../../def/yard/srefreshlampstand').default.Marshal({ lampStand: Bean(socket.userData) } as any));
}

// ccollectlampstand — таймер сбора дошёл до нуля
export async function OnCollect(socket: any) { await Collect(socket, true); Send(socket); }

export async function AddFlies(socket: any, taskId: number, n: number): Promise<string | null> {
    const user = socket.userData, st = StateOf(user);
    const rec = CollectorRec(taskId, CollectorLevel(user, taskId));
    const send = () => socket.send(CmdID.yard.saddglowworm, require('../../def/yard/saddglowworm').default.Marshal({ taskId, glowwormTotalNums: st.flies[taskId] || 0 } as any));
    if (!rec) { send(); return 'сборщик закрыт'; }
    await Collect(socket, true); // сначала — то, что уже набрано
    const free = MaxFlies(user) - Working(st);
    let next = (st.flies[taskId] || 0) + Math.trunc(Number(n) || 0);
    next = Math.max(0, Math.min(next, (st.flies[taskId] || 0) + free, Number(rec.fireflyMaxNum) || Infinity));
    st.flies[taskId] = next;
    send();
    Send(socket);
    return null;
}

export async function CapacityUp(socket: any): Promise<string | null> {
    const user = socket.userData, st = StateOf(user);
    const max = Number(lampRec(user)?.fireflyMaxLv) || 0;
    const next = Fireflies.get(st.glow + 1);
    if (!next || st.glow >= max) return 'максимальный уровень';
    const cost = parseItems(next.items);
    for (const [id, n] of cost) if (GetItemCount(user, id) < n) return 'не хватает света';
    const UseItem = require('../Item/UseItem').default;
    for (const [id, n] of cost) await UseItem(socket, id, n);
    st.glow++;
    socket.send(CmdID.yard.sglowwormcapacitylv, require('../../def/yard/sglowwormcapacitylv').default.Marshal({ glowwormLevel: st.glow } as any));
    Send(socket);
    return null;
}

// ---------- подсказки во дворе (обучения 16 → 55 «Collect the Light of Fireflies» → 56…59) ----------
// Обучение 55 ждёт отметку COLLECT_LIGHT_SPOT (8) = 0, следующие — 8 = 1. Игра сама их не ставит — ставил сервер: 0, когда
// светильник открыт, 1 — когда собрана первая точка. Точка должна уже быть во дворе: подсказка показывает на неё, без точки
// игра падает (guide/stagestarthandlers/16.lua). В оригинале первая точка синяя (тёмный свет, 50).
const LIGHT_GUIDE = 8, FIRST_LIGHT = 35015, LIGHT_PROCEDURE = 55, YARD_GUIDES_UNTIL = 9; // 9 — FinalEndCondition обучений двора
// Вызывать до syardinfo / srefreshlampstand, а после них — StartLightGuide
export function PrepareFirstLight(user: any): boolean {
    const ui = user?.PlayerInfo?.UserInfo;
    if (!ui || lampLevel(user) <= 0) return false;
    const tag = (ui.guides || []).find(([id]: any) => Number(id) === LIGHT_GUIDE);
    if (tag && Number(tag[1]) === 1) return false;
    if (!tag && ((ui.procedures || []).some(([id]: any) => Number(id) === LIGHT_PROCEDURE)
        || require('../Progress/Progress').GetProgress(user) >= YARD_GUIDES_UNTIL)) return false;
    const st = StateOf(user);
    if (!Object.keys(st.lights).length) st.lights[++st.lightSeq] = FIRST_LIGHT;
    return true;
}
// inYard — светильник открыли, стоя во дворе: сначала поставить точку на сцену (уже стоящую игра пропустит)
export function StartLightGuide(socket: any, inYard = false) {
    const st = StateOf(socket.userData), first = Object.entries(st.lights)[0];
    if (inYard && first) socket.send(CmdID.yard.srandomlightspot, require('../../def/yard/srandomlightspot').default.Marshal({
        light: { key: Number(first[0]), itemId: Number(first[1]) },
        leftNextRandomLightSpotTime: BigInt(Math.max(1000, st.lightAt + (Number(Click.showRate) || 120) * 1000 - Date.now())),
    } as any));
    require('../Guide/StartGuide').default(socket, LIGHT_GUIDE);
}

// crandomlightspot — пора появиться новой точке
export function RandomLight(socket: any) {
    const user = socket.userData, st = StateOf(user), now = Date.now(), rate = (Number(Click.showRate) || 120) * 1000;
    let light = { key: -1, itemId: 0 };
    if (lampLevel(user) > 0 && now - st.lightAt >= rate - 2000) {
        st.lightAt = now;
        if (Object.keys(st.lights).length < (Number(Click.maxNum) || 5)) {
            const items = (Click.items || []).map((s: string) => parseItems(s)[0]).filter(Boolean);
            const w = (Click.num || []).map(Number);
            const total = items.reduce((s: number, _: any, i: number) => s + (w[i] || 1), 0);
            let r = Math.random() * total, pick = 0;
            for (let i = 0; i < items.length; i++) { r -= (w[i] || 1); if (r < 0) { pick = i; break; } }
            const key = ++st.lightSeq;
            st.lights[key] = items[pick][0];
            light = { key, itemId: items[pick][0] };
        }
    }
    socket.send(CmdID.yard.srandomlightspot, require('../../def/yard/srandomlightspot').default.Marshal({
        light, leftNextRandomLightSpotTime: BigInt(Math.max(1000, st.lightAt + rate - now)),
    } as any));
}

// ccollectlightspot {key} — нажали на точку
export async function CollectLight(socket: any, key: number) {
    const st = StateOf(socket.userData);
    const itemId = Number(st.lights[key]);
    if (!itemId) return 'нет такой точки';
    delete st.lights[key];
    const items = (Click.items || []).map((s: string) => parseItems(s)[0]).filter(Boolean);
    const n = items.find(([i]: any) => i === itemId)?.[1] || 0;
    // без окна «Получено»: в оригинале свет просто прибавляется сверху, а окно закрыло бы следующую подсказку
    if (n > 0) await require('../Item/AddItem').default(socket, [[itemId, n]], true);
    socket.send(CmdID.yard.scollectlightspot, require('../../def/yard/scollectlightspot').default.Marshal({ light: { key, itemId } } as any));
    Send(socket);
    if ((socket.userData.PlayerInfo.UserInfo.guides || []).some(([id, v]: any) => Number(id) === LIGHT_GUIDE && Number(v) === 0))
        await require('../Guide/FinishGuide').default(socket, LIGHT_GUIDE); // дальше — подсказка про светильник (56)
    return null;
}
