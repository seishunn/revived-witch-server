// «Adventure Journey» — награды за главы сюжета (окно заданий, вкладка task/mainline/mainlinetaskdialog.lua).
//  • task.smainlinereward {mainLineRewardStates: [{mainLineId — мир cdungeonselectworld 1–9, mainLineState}]} при входе;
//    состояние: 1 — не пройдено, 2 — можно забрать, 3 — получено (protocol.task.mainlinerewardstatus).
//  • Награды: mission/cadventuremissionreward (id = мир): «Clear Chapter 1 Chrono Tower», «Clear Intermission of Chapter 2»…
//    Мир пройден, когда пройден последний этаж его floorlist (прогресс сюжета Progress.GetProgress).
//  • task.cmainlinereward {mainLineId} → награда, затем smainlinerewardrefreshed (клиент обновит вкладку и красную точку).
//  • После прохождения этажа, если открылась новая награда, — тоже smainlinerewardrefreshed.
// Хранится: PlayerInfo.UserInfo.mainlineReward = [полученные id].
import CAdventureReward from '../../excel/mission/cadventuremissionreward.json';
import CWorld from '../../excel/dungeonselect/cdungeonselectworld.json';
import { CmdID } from '../../CmdID';
import { FloorById, GetProgress } from './Progress';

const values = (t: any) => Object.values(t.Data ?? t) as any[];
const rewards = values(CAdventureReward).sort((a, b) => a.id - b.id);
const worlds = new Map<number, any>(values(CWorld).map(w => [Number(w.id), w]));
export const ST = { UNFINISHED: 1, AVAILABLE: 2, RECEIVED: 3 };

// номер этажа в сюжете, после которого мир пройден
function NeedSort(worldId: number) {
    const list: number[] = worlds.get(worldId)?.floorlist || [];
    return Math.max(0, ...list.map(id => Number(FloorById(id)?.sort) || 0));
}
function Received(user: any): number[] {
    const info = user.PlayerInfo.UserInfo;
    if (!Array.isArray(info.mainlineReward)) info.mainlineReward = [];
    return info.mainlineReward;
}
export function StateOf(user: any, id: number) {
    if (Received(user).includes(id)) return ST.RECEIVED;
    const need = NeedSort(id);
    return need > 0 && GetProgress(user) >= need ? ST.AVAILABLE : ST.UNFINISHED;
}
const States = (user: any, ids = rewards.map(r => Number(r.id))) => ids.map(id => ({ mainLineId: id, mainLineState: StateOf(user, id) }));

export function Send(socket: any) {
    const D = require('../../def/task/smainlinereward').default;
    D.DefaultData.mainLineRewardStates = [];
    socket.send(CmdID.task.smainlinereward, D.Marshal({ mainLineRewardStates: States(socket.userData) }));
}
function Refresh(socket: any, ids?: number[]) {
    const D = require('../../def/task/smainlinerewardrefreshed').default;
    D.DefaultData.mainLineRewardStates = [];
    socket.send(CmdID.task.smainlinerewardrefreshed, D.Marshal({ mainLineRewardStates: States(socket.userData, ids) }));
}

// прогресс сюжета вырос (before → after): прислать главы, которые стали доступны
export function OnProgress(socket: any, before: number, after: number) {
    const opened = rewards.map(r => Number(r.id)).filter(id => { const n = NeedSort(id); return n > before && n <= after; });
    if (opened.length) Refresh(socket, opened);
}

export async function Receive(socket: any, id: number) {
    const user = socket.userData;
    const r = rewards.find(x => Number(x.id) === Number(id));
    const st = r ? StateOf(user, r.id) : 0;
    if (!r || st !== ST.AVAILABLE) { console.log(`[Adventure Journey] награда ${id}: ${!r ? 'нет такой' : st === ST.RECEIVED ? 'уже получена' : 'глава не пройдена'}`); return Refresh(socket, r ? [r.id] : undefined); }
    Received(user).push(r.id);
    const items: [number, number][] = (r.rewarditem || []).map((it: number, i: number) => [Number(it), Number(r.rewardquantity?.[i]) || 0] as [number, number]).filter(([a, n]: any) => a > 0 && n > 0);
    const itemInfo = await require('../Activity/SignIn').GrantItems(socket, items);
    if (itemInfo.length) socket.send(CmdID.item.sreceiveitems, require('../../def/item/sreceiveitems').default.Marshal({ itemList: itemInfo }));
    console.log(`[Adventure Journey] ${user.PlayerInfo.UserInfo.userid}: глава ${r.id} → ${JSON.stringify(items)}`);
    Refresh(socket, [r.id]);
}
