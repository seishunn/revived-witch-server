// Разбор обычных предметов в сумке (режим «Resolve», окно bag/itemresolvedialog.lua).
// cdecomposeitems {itemId, ItemNum}: забрать ItemNum штук, выдать citemattr.resolvegetitem[0] × resolvegetitemnum[0] за штуку
// (столько же показывает окно клиента). Отдельного ответа у протокола нет — клиент видит изменение сумки и награду.
import CDecomposeItems from '../../../data/def/item/cdecomposeitems';
import CItemAttr from '../../../data/excel/item/citemattr.json';
import UseItem from '../../../data/common/Item/UseItem';
import AddItem from '../../../data/common/Item/AddItem';
import { GetItemCount } from '../../../data/common/Shop/ShopConfig';

const attr = (id: number) => (CItemAttr as any).Data[id];

export default async function (socket: any, rawData: Buffer) {
    const { itemId, ItemNum } = CDecomposeItems.Unmarshal(rawData);
    const a = attr(itemId);
    const getId = Number(a?.resolvegetitem?.[0]) || 0, getNum = Number(a?.resolvegetitemnum?.[0]) || 0;
    const num = Number(ItemNum) || 0;
    if (!getId || !getNum || num <= 0) return console.log(`[Разбор предметов] ${itemId}: не разбирается`);
    if (GetItemCount(socket.userData, itemId) < num) return console.log(`[Разбор предметов] ${itemId}: нет ${num} шт.`);
    await UseItem(socket, itemId, num);
    await AddItem(socket, [[getId, getNum * num]]);
    console.log(`[Разбор предметов] ${socket.userData.PlayerInfo.UserInfo.userid}: ${itemId} x${num} → ${getId} x${getNum * num}`);
}
