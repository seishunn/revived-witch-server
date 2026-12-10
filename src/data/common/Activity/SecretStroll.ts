// Событие «Secret Stroll» (秘境漫步, китайский Праздник драконьих лодок): баннер 104, событие 35001.
// EN: баннер 07.06 – 28.06.2022 (21 день): «Secret Wish» — 14 дней, потом 7 дней «расчёта».
// В клиенте — папка dragonboatfestival (окна ui/layouts.activityspringouting), менеджер события 17.
//
// Что ждёт клиент (lua-код клиента 0.2.2):
//   - activity.sdragonboatfestivalinfo { leftTime (мс до конца), actOpen, wishTime (мс до конца желаний), wishOpen,
//     shopOpen, redpoint [1 — точка на вкладке магазина] }. Получив его при открытом событии, клиент сам спрашивает
//     activity.cdragonboatfestivalwish -> sdragonboatfestivalwish { currPoolId, dragonBoatItemPool [{ poolId,
//     itemId[], itemNum[] }] } — копилки; itemNum 0 = «уже получено». Окно копилок листает poolId ±1 от
//     меньшего к большему, поэтому шлём только непрерывный ряд (раунды 3–5 или одну бесконечную 8);
//   - «Lucky Copper Coin» (35056) — справка 701904: все бои Dream World (ресурсные миссии, открываются после 2-2)
//     дают монеты; пока идут желания, у этапов в sresourcepanel activityItems = монета;
//   - «Make a Wish»: activity.cactivityexchange { activityId 35001, exchangeType 1, exchangeNum } — по 30 монет
//     (cactivityjackpot.neednum) за предмет из копилки (без возврата, «предмет@кол-во@вес»). Раунды 1–3
//     (cactivityjackpot 3 -> 4 -> 5, resetJackpotNum 1) — разовые: опустела — следующая (resetJackpotId); 8 —
//     бесконечная (resetJackpotNum -1): опустела — наполняется заново (справка 701912). Ответ item.sexchangeitems;
//   - после желаний «Redeem for Mana»: cactivityexchange { exchangeType 2, exchangeNum 0 } — все монеты по
//     cactivityspringoutingmanacfg (1 монета = 1000 маны);
//   - вкладка «Secret Shop» (магазин 42) — Activity/SecretStrollPacks.ts.
// Копилка 6 («Round 4») в цепочку не входит (ссылается сама на себя) — не используется.
//
// Выбрано здесь (на сервере оригинала не сохранилось), меняется в settings/events.json → secretStroll:
//   perSpirit (1) — монет за единицу энергии победного ресурсного боя; wishDays (14) — дней желаний от начала
//   (событие без даты — желания всё время). Монеты, не сданные до конца события, превращаются в ману письмом.
// Хранится в PlayerInfo.UserInfo.secretStroll = { key (начало события), pool, box (что осталось в копилке), shop }.
import { CmdID } from '../../CmdID';
import AddItem from '../Item/AddItem';
import { IsEventOpen, EventState, LeftMs, GetEvents } from './Events';

export const ACT_ID = 35001;
export const BANNER = 104;
export const COIN = 35056;
const EXCHANGE = 1, RECYCLE = 2;
const DAY = 86400000;

interface Pool { id: number; next: number; endless: boolean; items: [number, number, number][]; cost: number }
export const Pools: Pool[] = Object.values<any>(require('../../excel/item/cactivityjackpot.json').Data)
    .filter((r: any) => Number(r.activityId) === ACT_ID)
    .map((r: any) => ({
        id: Number(r.id), next: Number(r.resetJackpotId) || 0, endless: Number(r.resetJackpotNum) === -1,
        items: (r.items || []).map((s: string) => String(s).split('@').map(Number) as [number, number, number]),
        cost: Number(r.neednum) || 30,
    }))
    .sort((a, b) => a.id - b.id);
const PoolOf = (id: number) => Pools.find(p => p.id === id);
// первая копилка — та, на которую никто не ссылается (3)
export const FIRST = (Pools.find(p => !Pools.some(q => q !== p && q.next === p.id)) || Pools[0])?.id || 0;
export const COST = PoolOf(FIRST)?.cost || 30;
const ManaRow: any = require('../../excel/activity/cactivityspringoutingmanacfg.json').Data?.[ACT_ID] || {};
const MANA = Number(ManaRow.targetItem) || 35002, MANA_PER = Number(ManaRow.targetNum) || 1000;

export function Settings(): any { return (GetEvents() as any).secretStroll || {}; }
const PerSpirit = () => Settings().perSpirit === undefined ? 1 : Math.max(0, Number(Settings().perSpirit) || 0);
const WishDays = () => Number(Settings().wishDays) > 0 ? Number(Settings().wishDays) : 14;

// ---------- время ----------
const StartSec = () => Number(GetEvents().events?.[BANNER]?.start) || 0;
export function WishLeftMs(now = Date.now()): number {
    const left = LeftMs(BANNER, now);
    if (!left || !StartSec()) return left;
    return Math.max(0, Math.min(left, StartSec() * 1000 + WishDays() * DAY - now));
}
export const Wishing = (now = Date.now()) => IsEventOpen(BANNER) && WishLeftMs(now) > 0;

// ---------- игрок ----------
export function GetState(user: any) {
    const info = user.PlayerInfo.UserInfo;
    const key = StartSec();
    if (!info.secretStroll || typeof info.secretStroll !== 'object' || info.secretStroll.key !== key) info.secretStroll = { key };
    const s = info.secretStroll;
    if (!PoolOf(Number(s.pool))) { s.pool = FIRST; s.box = null; }
    const pool = PoolOf(s.pool)!;
    if (!Array.isArray(s.box) || s.box.some((i: any) => !pool.items[i])) s.box = pool.items.map((_, i) => i);
    if (!s.box.length) Refill(s);
    return s as { key: number; pool: number; box: number[]; shop?: any };
}
function Refill(s: any) {
    const pool = PoolOf(s.pool)!;
    if (!pool.endless && PoolOf(pool.next)) s.pool = pool.next; // раунд пройден — следующая копилка
    s.box = PoolOf(s.pool)!.items.map((_, i) => i);
}

const Count = (user: any) => require('../Shop/ShopConfig').GetItemCount(user, COIN);

// ---------- пакеты ----------
export function SendInfo(socket: any) {
    const open = IsEventOpen(BANNER);
    const left = LeftMs(BANNER);
    const red = open && require('./SecretStrollPacks').FreeAvailable(socket.userData) ? [1] : [];
    const P = require('../../def/activity/sdragonboatfestivalinfo').default;
    P.DefaultData.redpoint = [];
    socket.send(CmdID.activity.sdragonboatfestivalinfo, P.Marshal({
        leftTime: BigInt(open && left > 0 && left < 365 * DAY ? left : 0), actOpen: open ? 1 : 0,
        wishTime: BigInt(open ? Math.min(WishLeftMs(), 365 * DAY) : 0), wishOpen: Wishing() ? 1 : 0,
        shopOpen: open ? 1 : 0, redpoint: red,
    }));
}
// копилки для окна: раунды подряд (3–5) или одна бесконечная
function PoolsToShow(cur: number): number[] {
    const chain: number[] = [];
    for (let id = FIRST; PoolOf(id) && !chain.includes(id); id = PoolOf(id)!.next) chain.push(id);
    const rounds = chain.filter(id => !PoolOf(id)!.endless);
    return rounds.includes(cur) ? rounds : [cur];
}
export function SendWish(socket: any) {
    const s = GetState(socket.userData);
    const list = PoolsToShow(s.pool).map(id => {
        const p = PoolOf(id)!;
        const idx = Pools.indexOf(p), curIdx = Pools.indexOf(PoolOf(s.pool)!);
        // прошлые раунды — всё получено, будущие — полные
        const left = (i: number) => id === s.pool ? s.box.includes(i) : idx > curIdx;
        return { poolId: id, itemId: p.items.map(i => i[0]), itemNum: p.items.map((it, i) => left(i) ? it[1] : 0) };
    });
    const P = require('../../def/activity/sdragonboatfestivalwish').default;
    P.DefaultData.dragonBoatItemPool = [];
    socket.send(CmdID.activity.sdragonboatfestivalwish, P.Marshal({ currPoolId: s.pool, dragonBoatItemPool: list }));
}

// ---------- монеты из ресурсных миссий ----------
export function PanelItems(): any[] {
    return Wishing() ? [{ gain: 0, id: COIN, itemtype: 0, bagtype: 0, number: 0, delTime: [] }] : [];
}
export function BattleDrops(stageId: number): [number, number][] {
    if (!Wishing() || !stageId) return [];
    const st = Object.values<any>(require('../../excel/dungeonselect/cresourcedungeonstage.json').Data).find((r: any) => Number(r.id) === Number(stageId));
    const n = Math.floor((Number(st?.spirit) || 0) * PerSpirit());
    return n > 0 ? [[COIN, n]] : [];
}

// ---------- желания ----------
function Draw(s: { pool: number; box: number[] }): [number, number] {
    const items = PoolOf(s.pool)!.items;
    const total = s.box.reduce((n, i) => n + Math.max(0, items[i][2]), 0);
    let r = Math.random() * total, pick = s.box.length - 1;
    for (let k = 0; k < s.box.length; k++) { r -= Math.max(0, items[s.box[k]][2]); if (r < 0) { pick = k; break; } }
    const [i] = s.box.splice(pick, 1);
    const got: [number, number] = [items[i][0], items[i][1]];
    if (!s.box.length) Refill(s);
    return got;
}
function Reply(socket: any, itemList: any[]) {
    const P = require('../../def/item/sexchangeitems').default;
    P.DefaultData.itemList = [];
    socket.send(CmdID.item.sexchangeitems, P.Marshal({ activityId: ACT_ID, itemList }));
}

export async function Exchange(socket: any, num: number, type: number) {
    const user = socket.userData;
    if (!IsEventOpen(BANNER)) { console.log('[Secret Stroll] обмен: событие не идёт'); SendInfo(socket); return; }
    if (type === RECYCLE) {
        const have = Count(user);
        if (Wishing() || have <= 0) { console.log('[Secret Stroll] в ману: нельзя (идут желания или нет монет)'); SendInfo(socket); return; }
        await require('../Item/UseItem').default(socket, COIN, have);
        const { AddItemInfos } = await AddItem(socket, [[MANA, MANA_PER * have]], true);
        Reply(socket, AddItemInfos || []);
        console.log(`[Secret Stroll] ${have} монет → ${MANA_PER * have} маны`);
        return;
    }
    const n = Math.floor(Number(num));
    if (type !== EXCHANGE || !Wishing() || !(n >= 1 && n <= 999) || !Pools.length || Count(user) < n * COST) {
        console.log(`[Secret Stroll] желание ×${num} (тип ${type}) отклонено, монет ${Count(user)}`); SendInfo(socket); return;
    }
    await require('../Item/UseItem').default(socket, COIN, n * COST);
    const s = GetState(user);
    const from = s.pool;
    const merged = new Map<number, number>();
    for (let k = 0; k < n; k++) { const [id, c] = Draw(s); merged.set(id, (merged.get(id) || 0) + c); }
    const { AddItemInfos } = await AddItem(socket, [...merged], true);
    Reply(socket, AddItemInfos || []);
    SendWish(socket);
    console.log(`[Secret Stroll] ${user.PlayerInfo.UserInfo.userid}: желание ×${n} (${n * COST} монет), копилка ${from}${from !== s.pool ? ' → ' + s.pool : ''} → ${JSON.stringify([...merged])}`);
}

// ---------- вход в игру ----------
export function OnLogin(socket: any) {
    try {
        // событие кончилось: оставшиеся монеты — маной письмом (справка 701904)
        if (EventState(BANNER) === 'over') {
            const have = Count(socket.userData);
            if (have > 0) {
                require('../Item/UseItem').default(socket, COIN, have);
                require('../Mail/Mail').PutMail(socket, { title: 'Secret Stroll', content: `${have} unused Lucky Copper Coins have been exchanged for Mana.`, signature: 'Revived Witch', items: [[MANA, MANA_PER * have]] });
                console.log(`[Secret Stroll] событие кончилось: ${have} монет → мана письмом`);
            }
            return;
        }
        if (IsEventOpen(BANNER)) SendInfo(socket);
    } catch (e) { console.log('[Secret Stroll] ошибка при входе:', e); }
}
