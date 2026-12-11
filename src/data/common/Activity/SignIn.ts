// Подарки за вход (окно «Gift» / welfare): 7-day Login (3001), Kickstart 2022 (7005), Chapter 5 Warmup Sign-in (7001),
// Relaxing Holiday (7002 — шёл вместе с Isle Adventure: виден, пока открыт баннер 21, срок — конец события).
// Как ждёт игра (dm_sign.lua, sevendaysignactivitytabcell.lua):
//  • ssignactivity {actId, deadline, awards[{itemId, itemNum, receive}], totalSignNum} — награды по дням из
//    ctotalloginactivity.reward ("предмет@кол-во"), totalSignNum — сколько дней игрок уже отметился;
//  • игрок жмёт на день → creceiveaward {actId} → сервер выдаёт все отмеченные, но не полученные дни →
//    sreceiveaward {actId, index — номера дней (с 1), itemInfo} (игра показывает окно полученных предметов).
//  • Вход в новый день (по дате сервера) — +1 отмеченный день в каждом подарке, пока дни не кончились.
//  • Кукла за день (Аркана 40029 в 7-day Login) — как в призыве: новая кукла или, если есть, её камни души.
// Хранится: PlayerInfo.UserInfo.signIn = { [actId]: { days, last: 'ГГГГ-ММ-ДД', received: [номера дней] } }.
import { CmdID } from '../../CmdID';
import RoleItemTable from '../../excel/item/croleitem.json';
import returnActivity from '../../excel/welfare/cbackactivity.json';

export const ACTS = [3001, 7005, 7001, 7002];
// подарки, которые идут вместе с событием (баннер): виден и отмечается, только пока событие открыто
const LINKED: Record<number, number> = { 7002: 21 };
const Events = () => require('./Events');
const IsActive = (id: number) => !LINKED[id] || Events().IsEventOpen(LINKED[id]);
const Deadline = (id: number) => LINKED[id] ? BigInt(Date.now() + Events().LeftMs(LINKED[id])) : DEADLINE;
export const ActiveActs = () => ACTS.filter(IsActive);
const DEADLINE = 4102444800000n; // 2100-01-01 — подарки не кончаются
const RETURN_ACT = 8004;
const DAY = 86_400_000;
const ReturnActive = (user: any) => Number(user.PlayerInfo.UserInfo.returnSignUntil) > Date.now();
const ActsFor = (user: any) => ReturnActive(user) ? [...ActiveActs(), RETURN_ACT] : ActiveActs();
const rows = (t: any): any[] => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data));
// Награды по дням — из таблицы самой игры (клиент 0.2.2 с обновлением: res/luacode, ctotalloginactivity.lua).
// Серверная копия excel/welfare/ctotalloginactivity.json — из другой версии: там 7001 — «Qixi Gift», а 7005 нет.
const Rewards = new Map<number, [number, number][]>(Object.entries({
    3001: ['31038@1', '30076@5', '40029@1', '31038@1', '31038@2', '31038@2', '30077@2'],   // 7-day Login (3-й день — Аркана)
    7005: ['35002@200000', '30077@1', '74001@20', '31038@1', '70001@20', '74002@20', '30076@2'], // Kickstart 2022
    7001: ['31037@1', '30076@1', '74001@40', '70001@5', '31038@1', '74002@40', '30076@1'],      // Chapter 5 Warmup Sign-in
    7002: ['70001@2', '74002@20', '70001@2', '31037@1', '70002@2', '31038@1', '90011@1'],      // Relaxing Holiday (7-й день — наряд 90011)
}).map(([id, list]) => [Number(id), list.map(s => s.split('@').map(Number) as [number, number])]));
const RoleOfItem = new Map<number, number>(rows(RoleItemTable).map(r => [Number(r.id), Number(r.roleid)]));
Rewards.set(RETURN_ACT, returnActivity.Data['8004'].reward.map(value => value.split('@').map(Number) as [number, number]));

const Today = () => { const d = new Date(Date.now()); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function State(user: any, actId: number) {
    const all = (user.PlayerInfo.UserInfo.signIn ||= {});
    return (all[actId] ||= { days: 0, last: '', received: [] as number[] });
}

// при входе: отметить сегодняшний день
export function CheckIn(user: any) {
    const info = user.PlayerInfo.UserInfo;
    const now = Date.now();
    const previous = Math.max(Number(info.lastSignInAt) || 0, Number(user.AccountInfo?.lastLogoutTime) || 0);
    info.lastSignInAt = now;
    // Условия возвращения для этого сервера: 14 дней отсутствия, затем 14 дней на отметки.
    if (previous > 0 && now - previous >= 14 * DAY && !ReturnActive(user)) {
        info.returnSignUntil = now + 14 * DAY;
        (info.signIn ??= {})[RETURN_ACT] = { days: 0, last: '', received: [] };
    }
    const today = Today();
    for (const id of ActsFor(user)) {
        const st = State(user, id), total = (Rewards.get(id) || []).length;
        if (st.last === today) continue;
        st.last = today;
        if (st.days < total) st.days++;
    }
}

export function Send(socket: any, actId?: number) {
    const def = require('../../def/activity/ssignactivity').default;
    const user = socket.userData;
    for (const id of actId ? [actId] : ActsFor(user)) {
        if (id === RETURN_ACT && !ReturnActive(user)) continue;
        const st = State(socket.userData, id);
        def.DefaultData.awards = [];
        socket.send(CmdID.activity.ssignactivity, def.Marshal({
            actId: id, deadline: id === RETURN_ACT ? BigInt(user.PlayerInfo.UserInfo.returnSignUntil) : Deadline(id), totalSignNum: st.days,
            awards: (Rewards.get(id) || []).map(([itemId, itemNum], i) => ({ itemId, itemNum, receive: st.received.includes(i + 1) ? 1 : 0 })),
        }));
    }
}

// creceiveaward
export async function Receive(socket: any, actId: number) {
    const user = socket.userData, list = Rewards.get(Number(actId));
    const reply = (index: number[], itemInfo: any[]) => {
        const def = require('../../def/activity/sreceiveaward').default;
        def.DefaultData.index = []; def.DefaultData.itemInfo = [];
        socket.send(CmdID.activity.sreceiveaward, def.Marshal({ actId, index, itemInfo }));
    };
    if (!list || !ActsFor(user).includes(Number(actId))) { reply([], []); return; }
    const st = State(user, actId);
    const days: number[] = [];
    for (let d = 1; d <= Math.min(st.days, list.length); d++) if (!st.received.includes(d)) days.push(d);
    if (!days.length) { reply([], []); return; }
    st.received.push(...days);
    const itemInfo = await GrantItems(socket, days.map(d => list[d - 1]));
    console.log(`[Подарки] ${actId}: дни ${days.join(',')} получены`);
    reply(days, itemInfo);
}

// Выдать награды подарка: кукла (как в призыве: новая кукла или её камни души), остальное — предметами.
// Возвращает список для окна полученных предметов.
export async function GrantItems(socket: any, items: [number, number][]): Promise<any[]> {
    const user = socket.userData;
    const AddItem = require('../Item/AddItem').default;
    const itemInfo: any[] = [];
    let newRole = false;
    for (const [id, n] of items) {
        const roleId = RoleOfItem.get(id);
        if (roleId) {
            const owned = (user.PlayerInfo.Roles || []).some((r: any) => Number(r.id) === roleId);
            if (!owned) {
                await require('../Role/AddRole').default(socket, roleId);
                await require('../Gacha/DrawWeapon').AwakenFromBag(socket, roleId);
                newRole = true;
            } else {
                const extra = require('../Gacha/GachaConfig').ResolveItems(roleId);
                if (extra.length) itemInfo.push(...(await AddItem(socket, extra, true)).AddItemInfos);
            }
            itemInfo.push({ gain: 0, id, itemtype: 1, bagtype: 5, number: n, delTime: [] });
            continue;
        }
        itemInfo.push(...((await AddItem(socket, [[id, n]], true)).AddItemInfos || []));
    }
    if (newRole) {
        await require('../../../server/import/login/srolelist').default(socket);
        await require('../../../server/import/login/slineupinfo').default(socket);
    }
    return itemInfo;
}
