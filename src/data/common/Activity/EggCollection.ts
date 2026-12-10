// Событие «Egg Collection» (彩蛋收集): баннер 105, событие 12002 (EN: сбор 15–22 апреля 2022, обмен до 29 апреля).
// В клиенте — движок китайского Праздника середины осени (папка midautumn, «общее событие сбора и обмена»,
// bannerfunction 9), окна — ui/layouts.activityeasterday (activity.cactivitymidautumnre 12002).
//
// Что ждёт клиент (lua-код клиента 0.2.2):
//   - баннер открыт всё событие (с обменом); первый вход — сценка 2038 (клиент сам);
//   - activity.sgetmidautumninfo { leftTime } — сколько мс ещё собирают яйца (Easter Egg, 35057). 0 — сбор кончился:
//     кот спит, «Go» неактивна, при остатке < 30 яиц вместо «Redeem» — «Recycle». Когда время выходит, клиент сам
//     спрашивает activity.cacttimerefresh { activityId };
//   - яйца — из ресурсных миссий («Go» ведёт туда); пока идёт сбор, в списке этапов (sresourcepanel) у этапов
//     activityItems = яйцо — клиент рисует его среди добычи;
//   - обмен: activity.cactivityexchange { activityId, exchangeNum, exchangeType 1 } — exchangeNum раз по 30 яиц
//     (cvarconfig 111 = item.cactivityjackpot[7].neednum) из копилки cactivityjackpot 7 («предмет@кол-во@вес»,
//     resetJackpot 1 — копилка пустеет и наполняется заново); ответ item.sexchangeitems { activityId, itemList };
//   - сдать остаток после сбора: cactivityexchange { exchangeType 2 } (справка 701305: несданные яйца пропадают
//     после конца обмена).
//
// Выбрано здесь (на сервере оригинала не сохранилось), меняется в settings/events.json → eggCollection:
//   perSpirit (1) — яиц за единицу энергии победного ресурсного боя; collectDays (7) — дней сбора от начала события
//   (событие без даты — сбор всё время); recycle ([35002, 2000]) — что даётся за каждое сданное яйцо.
// Хранится в PlayerInfo.UserInfo.eggCollection = { key (начало события), box (что осталось в копилке) }.
import { CmdID } from '../../CmdID';
import AddItem from '../Item/AddItem';
import { IsEventOpen, EventState, LeftMs, GetEvents } from './Events';

export const ACT_ID = 12002;
export const BANNER = 105;
export const EGG = 35057;
const EXCHANGE = 1, RECYCLE = 2;
const DAY = 86400000;

const JackpotRow: any = Object.values<any>(require('../../excel/item/cactivityjackpot.json').Data).find((r: any) => Number(r.activityId) === ACT_ID);
// копилка: [предмет, кол-во, вес]
export const Jackpot: [number, number, number][] = (JackpotRow?.items || []).map((s: string) => String(s).split('@').map(Number) as [number, number, number]);
export const COST = Number(JackpotRow?.neednum) || 30;

export function Settings(): any { return (GetEvents() as any).eggCollection || {}; }
const PerSpirit = () => Settings().perSpirit === undefined ? 1 : Math.max(0, Number(Settings().perSpirit) || 0);
const CollectDays = () => Number(Settings().collectDays) > 0 ? Number(Settings().collectDays) : 7;
function RecycleItem(): [number, number] {
    const r = Settings().recycle;
    return Array.isArray(r) && Number(r[0]) > 0 && Number(r[1]) >= 0 ? [Number(r[0]), Number(r[1])] : [35002, 2000];
}

// ---------- время ----------
const StartSec = () => Number(GetEvents().events?.[BANNER]?.start) || 0;
// сколько мс ещё собирают яйца
export function CollectLeftMs(now = Date.now()): number {
    const left = LeftMs(BANNER, now);
    if (!left || !StartSec()) return left;
    return Math.max(0, Math.min(left, StartSec() * 1000 + CollectDays() * DAY - now));
}
export const Collecting = (now = Date.now()) => CollectLeftMs(now) > 0;

function GetState(user: any) {
    const info = user.PlayerInfo.UserInfo;
    const key = StartSec();
    if (!info.eggCollection || typeof info.eggCollection !== 'object' || info.eggCollection.key !== key) info.eggCollection = { key };
    const s = info.eggCollection;
    if (!Array.isArray(s.box) || !s.box.length || s.box.some((i: any) => !Jackpot[i])) s.box = Jackpot.map((_, i) => i);
    return s as { key: number; box: number[] };
}

const Count = (user: any) => require('../Shop/ShopConfig').GetItemCount(user, EGG);

export function Send(socket: any) {
    socket.send(CmdID.activity.sgetmidautumninfo, require('../../def/activity/sgetmidautumninfo').default.Marshal({ leftTime: BigInt(CollectLeftMs()) }));
}

// ---------- яйца из ресурсных миссий ----------
// этапы в sresourcepanel: activityItems — яйцо, пока идёт сбор
export function PanelItems(): any[] {
    return Collecting() ? [{ gain: 0, id: EGG, itemtype: 0, bagtype: 0, number: 0, delTime: [] }] : [];
}
// победа в ресурсном бою: яиц = энергия этапа × perSpirit (попадают в итоги боя)
export function BattleDrops(stageId: number): [number, number][] {
    if (!Collecting() || !stageId) return [];
    const st = Object.values<any>(require('../../excel/dungeonselect/cresourcedungeonstage.json').Data).find((r: any) => Number(r.id) === Number(stageId));
    const n = Math.floor((Number(st?.spirit) || 0) * PerSpirit());
    return n > 0 ? [[EGG, n]] : [];
}

// ---------- обмен ----------
function Draw(s: { box: number[] }): [number, number] {
    const total = s.box.reduce((n, i) => n + Math.max(0, Jackpot[i][2]), 0);
    let r = Math.random() * total, pick = s.box.length - 1;
    for (let k = 0; k < s.box.length; k++) { r -= Math.max(0, Jackpot[s.box[k]][2]); if (r < 0) { pick = k; break; } }
    const [i] = s.box.splice(pick, 1);
    if (!s.box.length) s.box = Jackpot.map((_, j) => j); // копилка пуста — наполняется заново (resetJackpot 1)
    return [Jackpot[i][0], Jackpot[i][1]];
}
function Reply(socket: any, itemList: any[]) {
    const P = require('../../def/item/sexchangeitems').default;
    P.DefaultData.itemList = [];
    socket.send(CmdID.item.sexchangeitems, P.Marshal({ activityId: ACT_ID, itemList }));
}

export async function Exchange(socket: any, activityId: number, num: number, type: number) {
    const user = socket.userData;
    if (activityId !== ACT_ID || !IsEventOpen(BANNER)) { console.log(`[Egg Collection] обмен ${activityId}: событие не идёт`); Send(socket); return; }
    if (type === RECYCLE) {
        const have = Count(user);
        if (Collecting() || have <= 0) { console.log('[Egg Collection] сдать: нельзя (идёт сбор или нет яиц)'); Send(socket); return; }
        await require('../Item/UseItem').default(socket, EGG, have);
        const [id, per] = RecycleItem();
        const { AddItemInfos } = per > 0 ? await AddItem(socket, [[id, per * have]], true) : { AddItemInfos: [] };
        Reply(socket, AddItemInfos || []);
        console.log(`[Egg Collection] сдано ${have} яиц → ${id} ×${per * have}`);
        return;
    }
    const n = Math.floor(Number(num));
    if (type !== EXCHANGE || !(n >= 1 && n <= 999) || !Jackpot.length || Count(user) < n * COST) {
        console.log(`[Egg Collection] обмен ×${num} (тип ${type}) отклонён, яиц ${Count(user)}`); Send(socket); return;
    }
    await require('../Item/UseItem').default(socket, EGG, n * COST);
    const s = GetState(user);
    const got: [number, number][] = [];
    for (let k = 0; k < n; k++) got.push(Draw(s));
    const merged = new Map<number, number>();
    for (const [id, c] of got) merged.set(id, (merged.get(id) || 0) + c);
    const { AddItemInfos } = await AddItem(socket, [...merged], true);
    Reply(socket, AddItemInfos || []);
    console.log(`[Egg Collection] обмен ×${n} (${n * COST} яиц) → ${JSON.stringify([...merged])}`);
}

// ---------- вход в игру ----------
export function OnLogin(socket: any) {
    try {
        // обмен кончился (дата конца прошла) — несданные яйца пропадают (справка 701305)
        if (EventState(BANNER) === 'over') {
            const have = Count(socket.userData);
            if (have > 0) { require('../Item/UseItem').default(socket, EGG, have); console.log(`[Egg Collection] событие кончилось: ${have} яиц убрано`); }
            return;
        }
        if (IsEventOpen(BANNER)) Send(socket);
    } catch (e) { console.log('[Egg Collection] ошибка при входе:', e); }
}
