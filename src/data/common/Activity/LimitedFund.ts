// «Limited-time Fund» (限时投资, окно Gift, вкладка 37001; в оригинале — май 2022, вместе с Isle Adventure:
// у обоих на скриншотах «Ends In: 17 ds»). Как ждёт игра (limitedinvestmenttabcell.lua, dm/bm_welfare.lua):
//  • activity.srefreshinvestactinfo {close (1 — убрать вкладку), actId, channel — планы, currentChannel — купленный (0 — нет),
//    leftTimes — сколько раз ещё забрать, actLeftTime (мс), todayFetched (0/1)}; вкладка видна, пока план не куплен
//    или есть что забирать;
//  • планы — welfare.climitedinvestment для actId: 60 алмазов → 7 дней по 5, 128 → 14 дней по 5;
//  • cbuyinvestprogram {channelId} — купить план (игра сама проверяет алмазы); cfetchinvestaward — забрать сегодняшние 5;
//    в последний раз игра пишет «5 + цена плана» — вместе с последней наградой возвращается заплаченное.
// Сервер: фонд открыт, пока идёт Isle Adventure (баннер 21); купленный план можно добирать и после конца события.
// Хранится: PlayerInfo.UserInfo.limitedFund = { actId, channel, left, lastFetch: 'ГГГГ-ММ-ДД' }.
import { CmdID } from '../../CmdID';

export const ACT_ID = 37001;
const BANNER = 21;
const DAY = 86400000;
// welfare.climitedinvestment (activeID 37001)
const PLANS: Record<number, { pay: [number, number]; reward: [number, number]; nums: number }> = {
    1: { pay: [35001, 60], reward: [35001, 5], nums: 7 },
    2: { pay: [35001, 128], reward: [35001, 5], nums: 14 },
};
const Today = () => { const d = new Date(Date.now()); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const Events = () => require('./Events');
const EventOpen = () => Events().IsEventOpen(BANNER);

export function State(user: any) {
    const info = user.PlayerInfo.UserInfo;
    if (!info.limitedFund || typeof info.limitedFund !== 'object') info.limitedFund = {};
    const s = info.limitedFund;
    if (!PLANS[s.channel]) { s.channel = 0; s.left = 0; }
    s.left = Math.max(0, Number(s.left) || 0);
    if (typeof s.lastFetch !== 'string') s.lastFetch = '';
    return s as { channel: number; left: number; lastFetch: string };
}
export function Send(socket: any) {
    const s = State(socket.userData);
    const D = require('../../def/activity/srefreshinvestactinfo').default;
    D.DefaultData.channel = [];
    const bought = s.channel && s.left > 0;
    const open = EventOpen() ? !s.channel || s.left > 0 : bought;
    const todayFetched = s.lastFetch === Today() ? 1 : 0;
    // до конца: у идущего события — его срок, иначе — пока не заберёт остаток
    const leftMs = EventOpen() ? Events().LeftMs(BANNER) : (s.left - (todayFetched ? 0 : 1) + 1) * DAY;
    socket.send(CmdID.activity.srefreshinvestactinfo, D.Marshal({
        close: open ? 0 : 1, actId: ACT_ID, channel: Object.keys(PLANS).map(Number), currentChannel: s.channel,
        leftTimes: s.left, actLeftTime: BigInt(Math.max(1000, Math.min(leftMs, 3650 * DAY))), todayFetched,
    }));
}
export async function Buy(socket: any, channelId: number): Promise<string | null> {
    const s = State(socket.userData);
    const p = PLANS[Number(channelId)];
    let err: string | null = null;
    if (!EventOpen()) err = 'фонд сейчас закрыт (событие Isle Adventure не идёт)';
    else if (!p) err = `нет плана ${channelId}`;
    else if (s.channel) err = 'план уже куплен';
    else if (require('../Shop/ShopConfig').GetItemCount(socket.userData, p.pay[0]) < p.pay[1]) err = 'не хватает алмазов';
    if (!err) {
        await require('../Item/UseItem').default(socket, p!.pay[0], p!.pay[1]);
        s.channel = Number(channelId); s.left = p!.nums; s.lastFetch = '';
    }
    console.log(`[Limited-time Fund] план ${channelId}: ${err || `куплен за ${p!.pay[1]} алмазов`}`);
    Send(socket);
    return err;
}
export async function Fetch(socket: any): Promise<string | null> {
    const s = State(socket.userData);
    const p = PLANS[s.channel];
    let err: string | null = null;
    if (!p || s.left <= 0) err = 'план не куплен или всё забрано';
    else if (s.lastFetch === Today()) err = 'сегодня уже забрано';
    if (!err) {
        const items: [number, number][] = [[p!.reward[0], p!.reward[1] + (s.left === 1 ? p!.pay[1] : 0)]];
        s.left--; s.lastFetch = Today();
        await require('../Item/AddItem').default(socket, items);
        console.log(`[Limited-time Fund] забрано ${items[0][1]}, осталось ${s.left}`);
    } else console.log(`[Limited-time Fund] ${err}`);
    Send(socket);
    return err;
}
// для панели: начать фонд заново
export function ResetPlayer(user: any) { delete user.PlayerInfo.UserInfo.limitedFund; }
