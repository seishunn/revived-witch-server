// Окно «Restore Stamina»: восстановить энергию за души или зелье энергии.
//   Души (35008) — таблица csoulapconfig: энергия до максимума, цена растёт с каждым разом за день
//     (40, 60, 90, 120, потом 150), не больше dailyLimitNum раз в день.
//   Зелья — таблица capitemconfig: currencynums штук предмета → itemnums энергии
//     (-1 — до максимума, -2 — половина максимума).
// Сколько раз за сегодня уже восстанавливали — SpiritInfo.recoverTimes ([предмет, раз]), игра показывает «N попыток осталось».
import CRecoverSpirit from '../../../data/def/item/crecoverspirit';
import SResSpirit from '../../import/item/sresspirit';
import UseItem from '../../../data/common/Item/UseItem';
import AddItem from '../../../data/common/Item/AddItem';
import { AddSpirit } from '../../../data/common/Spirit/Spirit';
import { GetItemCount } from '../../../data/common/Shop/ShopConfig';
import CSoulApConfig from '../../../data/excel/item/csoulapconfig.json';
import CApItemConfig from '../../../data/excel/item/capitemconfig.json';
import { CmdID } from '../../../data/CmdID';
import SCancelLoading from '../../../data/def/notify/scancelloading';

const SOUL = 35008, SPIRIT = 35003;
const rows = (t: any): any[] => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data));
const soulCfg = rows(CSoulApConfig).find(r => r.id === SOUL);
const apItems = new Map<number, any>(rows(CApItemConfig).map(r => [r.id, r]));

function Today() { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }

// Игра после запроса показывает загрузку и ждёт scancelloading (WaitProtocol в crecoverspirit.lua) — шлём его всегда
async function Finish(socket: any) {
    await SResSpirit(socket);
    socket.send(CmdID.notify.scancelloading, SCancelLoading.Marshal({ protocolType: CmdID.item.crecoverspirit }));
}

export default async function (socket: any, rawData: Buffer) {
    const { itemId } = CRecoverSpirit.Unmarshal(rawData);
    await Recover(socket, itemId, true);
}

export async function Recover(socket: any, itemId: number, closeLoading = false) {
    const finish = () => closeLoading ? Finish(socket) : SResSpirit(socket);
    const user = socket.userData;
    const info = user.PlayerInfo.SpiritInfo;
    const limit = Number(user.PlayerInfo.UserInfo?.strengthLimit) || 0;

    // счётчик попыток — новый каждый день
    if (info.recoverDay !== Today()) { info.recoverTimes = []; info.recoverDay = Today(); }
    if (!Array.isArray(info.recoverTimes)) info.recoverTimes = [];
    const entry = info.recoverTimes.find((t: any) => t[0] === itemId);
    const times = entry ? Number(entry[1]) || 0 : 0;

    let cost = 0, gain = 0, dailyLimit = -1, gives = SPIRIT;
    if (itemId === SOUL && soulCfg) {
        const costs: number[] = soulCfg.soulCost || [];
        cost = costs[Math.min(times, costs.length - 1)] || 0;
        gain = Number(soulCfg.apNums);
        dailyLimit = Number(soulCfg.dailyLimitNum);
    } else if (apItems.has(itemId)) {
        const c = apItems.get(itemId);
        cost = Number(c.currencynums) || 1;
        gain = Number(c.itemnums);
        dailyLimit = Number(c.dailyLimitNum);
        gives = Number(c.itemids) || SPIRIT;
    } else {
        console.log(`[Энергия] предмет ${itemId} не восстанавливает энергию`);
        return finish();
    }
    if (gain === -1) gain = limit;
    else if (gain === -2) gain = Math.ceil(limit / 2);

    if (dailyLimit !== -1 && times >= dailyLimit) {
        console.log(`[Энергия] ${itemId}: попытки на сегодня закончились (${times}/${dailyLimit})`);
        return finish();
    }
    if (GetItemCount(user, itemId) < cost) {
        console.log(`[Энергия] ${itemId}: не хватает (нужно ${cost}, есть ${GetItemCount(user, itemId)})`);
        return finish();
    }

    if (cost > 0) await UseItem(socket, itemId, cost);
    if (gives === SPIRIT) AddSpirit(socket.userData, gain);
    else if (gain > 0) await AddItem(socket, [[gives, gain]]);
    const info2 = socket.userData.PlayerInfo.SpiritInfo; // UseItem мог заменить userData обёрткой
    if (info2 !== info) { info2.recoverTimes = info.recoverTimes; info2.recoverDay = info.recoverDay; }
    const e2 = info2.recoverTimes.find((t: any) => t[0] === itemId);
    if (e2) e2[1] = times + 1; else info2.recoverTimes.push([itemId, times + 1]);

    console.log(`[Энергия] ${itemId} x${cost} → +${gain} (${gives}), сегодня ${times + 1}${dailyLimit !== -1 ? '/' + dailyLimit : ''}`);
    await finish();
}
