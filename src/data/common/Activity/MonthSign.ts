// «30-Day Login Event» (окно Gift, вкладка 7, welfare/monthsign; в оригинале — май 2022, вместе с Isle Adventure).
// Как ждёт игра (dm_welfare.lua OnSMonthSignInfo, monthsigncell.lua, monthsignbuydialog.lua):
//  • login.smonthsigninfo {signTotalNum — сколько дней игрок вошёл, receives — номера полученных наград};
//    вкладка видна, пока получены не все награды (BM_Welfare.IsMonthSignOpen);
//  • награды — welfare.c30daybenefitsignin {cumulativeDays, rewardId, nums}: 1, 3, 7 (кукла Nocturna: Scarlet Moon 40046),
//    10, 14, 20, 30 (летний наряд Nocturna 90035);
//  • creceivesignmonthreward {signNum — id награды} → выдать и прислать smonthsigninfo (игра обновит вкладку);
//  • «Unlock More Login Days»: cbuymonthsignnum {num} — докупить дни, по c30daybenefitsign (5 алмазов за день),
//    не больше, чем осталось до последней награды; затем smonthsigninfo (игра закроет окно покупки).
// Вход в новый день (по дате сервера) — +1 день. Хранится: PlayerInfo.UserInfo.monthSign = { days, last, received }.
import { CmdID } from '../../CmdID';

const REWARDS: { id: number; days: number; item: number; num: number }[] = [
    { id: 1, days: 1, item: 31038, num: 2 }, { id: 2, days: 3, item: 30076, num: 2 }, { id: 3, days: 7, item: 40046, num: 1 },
    { id: 4, days: 10, item: 30076, num: 3 }, { id: 5, days: 14, item: 30077, num: 1 }, { id: 6, days: 20, item: 30076, num: 5 },
    { id: 7, days: 30, item: 90035, num: 1 },
];
const DAY_PRICE: [number, number] = [35001, 5]; // c30daybenefitsign: 5 алмазов за день
const MAX_DAYS = Math.max(...REWARDS.map(r => r.days));
const Today = () => { const d = new Date(Date.now()); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

export function State(user: any) {
    const info = user.PlayerInfo.UserInfo;
    if (!info.monthSign || typeof info.monthSign !== 'object') info.monthSign = {};
    const s = info.monthSign;
    s.days = Math.max(0, Math.min(MAX_DAYS, Number(s.days) || 0));
    if (typeof s.last !== 'string') s.last = '';
    if (!Array.isArray(s.received)) s.received = [];
    return s as { days: number; last: string; received: number[] };
}
// при входе: отметить сегодняшний день
export function CheckIn(user: any) {
    const s = State(user), today = Today();
    if (s.last === today) return;
    s.last = today;
    if (s.days < MAX_DAYS) s.days++;
}
export function Send(socket: any) {
    const s = State(socket.userData);
    const D = require('../../def/login/smonthsigninfo').default;
    D.DefaultData.receives = [];
    socket.send(CmdID.login.smonthsigninfo, D.Marshal({ signTotalNum: s.days, receives: s.received.slice() }));
}
export async function Receive(socket: any, id: number): Promise<string | null> {
    const s = State(socket.userData);
    const r = REWARDS.find(x => x.id === Number(id));
    let err: string | null = null;
    if (!r) err = `нет награды ${id}`;
    else if (s.received.includes(r.id)) err = 'уже получена';
    else if (s.days < r.days) err = `нужно ${r.days} дн., отмечено ${s.days}`;
    if (!err) {
        s.received.push(r!.id);
        const itemInfo = await require('./SignIn').GrantItems(socket, [[r!.item, r!.num]]);
        if (itemInfo.length) socket.send(CmdID.item.sreceiveitems, require('../../def/item/sreceiveitems').default.Marshal({ itemList: itemInfo }));
    }
    console.log(`[30-Day Login] награда ${id}: ${err || 'получена'}`);
    Send(socket);
    return err;
}
export async function BuyDays(socket: any, num: number): Promise<string | null> {
    const s = State(socket.userData);
    const n = Math.floor(Number(num) || 0);
    const cost = DAY_PRICE[1] * n;
    let err: string | null = null;
    if (n < 1 || s.days + n > MAX_DAYS) err = `нельзя докупить ${num} дн. (отмечено ${s.days} из ${MAX_DAYS})`;
    else if (require('../Shop/ShopConfig').GetItemCount(socket.userData, DAY_PRICE[0]) < cost) err = 'не хватает алмазов';
    if (!err) {
        await require('../Item/UseItem').default(socket, DAY_PRICE[0], cost);
        s.days += n;
    }
    console.log(`[30-Day Login] докупка ${num} дн.: ${err || `за ${cost} алмазов, теперь ${s.days}`}`);
    Send(socket);
    return err;
}
