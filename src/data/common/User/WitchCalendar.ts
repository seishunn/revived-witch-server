// «Witch Calendar» — ежемесячная отметка (окно Gift, вкладка 8; welfare/witchcalendar/*.lua, dm_welfare.lua OnWitchCalendarInfo).
//  • activity.smonthlysigninfo {month 1–12, days — сегодняшнее число, complementNum — доотметок в этом месяце,
//    receivedAward — отмеченные числа, monthDay — число → id клетки welfare/cmonthlogindaycell (10001…10031)};
//    вкладка видна, когда пакет пришёл (BM_Welfare.IsWitchCalendarOpen); красная точка — сегодня не отмечено.
//  • cmonthlysign {dayId = сегодняшнее число} → награда клетки (×2 с Monthly Card, если monthcardJurisdiction = 1).
//    Получив smonthlysigninfo при открытой вкладке, клиент сам шлёт cmonthlysign за сегодня ещё раз —
//    за уже отмеченный день сервер молчит (иначе вышел бы бесконечный обмен).
//  • ccomplementsigned {dayId < сегодня} — доотметка за Souls (35008) по welfare/cmonthloginsupplementarysignature:
//    1-я бесплатно, дальше 10, 20… (сверх таблицы — по последней строке); клиент спрашивает подтверждение (145).
// День начинается в 4:00 (как ежедневные задания). Хранится: PlayerInfo.UserInfo.witchCalendar = {month: 'ГГГГ-ММ', signed, complement}.
import CDayCell from '../../excel/welfare/cmonthlogindaycell.json';
import CSupplement from '../../excel/welfare/cmonthloginsupplementarysignature.json';
import { CmdID } from '../../CmdID';

const values = (t: any) => Object.values(t.Data ?? t) as any[];
const cells = new Map<number, any>(values(CDayCell).map(r => [Number(r.day), r]));
const costs = values(CSupplement).sort((a, b) => a.id - b.id);

// Игровая дата (с 4:00) по местному времени сервера
function GameDate(now = Date.now()) {
    const d = new Date(now - 4 * 3600e3);
    return { y: d.getFullYear(), m: d.getMonth() + 1, day: d.getDate(), len: new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() };
}

export function State(user: any) {
    const info = user.PlayerInfo.UserInfo;
    const g = GameDate();
    const key = `${g.y}-${String(g.m).padStart(2, '0')}`;
    if (!info.witchCalendar || info.witchCalendar.month !== key) info.witchCalendar = { month: key, signed: [], complement: 0 };
    return info.witchCalendar as { month: string; signed: number[]; complement: number };
}

export function Send(socket: any) {
    const s = State(socket.userData), g = GameDate();
    const D = require('../../def/activity/smonthlysigninfo').default;
    D.DefaultData.receivedAward = []; D.DefaultData.monthDay = [];
    const monthDay: [number, number][] = [];
    for (let d = 1; d <= g.len; d++) if (cells.has(d)) monthDay.push([d, Number(cells.get(d).id)]);
    socket.send(CmdID.activity.smonthlysigninfo, D.Marshal({ month: g.m, days: g.day, complementNum: s.complement, receivedAward: s.signed.slice(), monthDay }));
}

const CostOf = (n: number) => costs.find(c => c.id === n) || costs[costs.length - 1]; // n — номер доотметки

async function Grant(socket: any, day: number) {
    const c = cells.get(day);
    const double = Number(c.monthcardJurisdiction) === 1 && require('../Shop/HotDeals').HasCard(socket.userData);
    const items: [number, number][] = [[Number(c.itemID), Number(c.itemNum) * (double ? 2 : 1)]];
    const itemInfo = await require('../Activity/SignIn').GrantItems(socket, items);
    if (itemInfo.length) socket.send(CmdID.item.sreceiveitems, require('../../def/item/sreceiveitems').default.Marshal({ itemList: itemInfo }));
    return `${items[0][0]}x${items[0][1]}${double ? ' (Monthly Card ×2)' : ''}`;
}

export async function Sign(socket: any, dayId: number) {
    const s = State(socket.userData), g = GameDate();
    if (Number(dayId) !== g.day || !cells.has(g.day)) return console.log(`[Witch Calendar] отметка ${dayId}: сегодня ${g.day}`);
    if (s.signed.includes(g.day)) return; // клиент повторяет запрос после каждого обновления — молчим
    s.signed.push(g.day);
    const got = await Grant(socket, g.day);
    console.log(`[Witch Calendar] ${socket.userData.PlayerInfo.UserInfo.userid}: ${s.month}-${g.day} → ${got}`);
    Send(socket);
}

export async function Complement(socket: any, dayId: number) {
    const s = State(socket.userData), g = GameDate();
    const day = Number(dayId);
    let err = '';
    if (!(day >= 1 && day < g.day) || !cells.has(day)) err = `число ${day} нельзя доотметить (сегодня ${g.day})`;
    else if (s.signed.includes(day)) err = 'уже отмечено';
    const cost = CostOf(s.complement + 1);
    const need = Number(cost?.spenditemNumb) || 0, item = Number(cost?.spenditemid) || 35008;
    if (!err && need > 0 && require('../Shop/ShopConfig').GetItemCount(socket.userData, item) < need) err = `не хватает ${item} x${need}`;
    if (err) return console.log(`[Witch Calendar] доотметка: ${err}`);
    if (need > 0) await require('../Item/UseItem').default(socket, item, need);
    const st = State(socket.userData); // UseItem подменяет socket.userData
    st.signed.push(day); st.complement++;
    const got = await Grant(socket, day);
    console.log(`[Witch Calendar] ${socket.userData.PlayerInfo.UserInfo.userid}: доотметка ${st.month}-${day} за ${need} → ${got}`);
    Send(socket);
}
