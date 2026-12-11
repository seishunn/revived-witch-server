import { CmdID } from '../../../data/CmdID';
import CDiamondExchange from '../../../data/def/shop/cdiamondexchange';
import SSendMsgNotify from '../../../data/def/notify/ssendmsgnotify';
import rates from '../../../data/excel/recharge/ccurrencyexchange.json';
import { GetItemCount } from '../../../data/common/Shop/ShopConfig';
import AddItem from '../../../data/common/Item/AddItem';
import UseItem from '../../../data/common/Item/UseItem';

export default async function (socket: any, rawData: Buffer) {
    if (rawData.length !== 16) return;
    const { costItem, costItemSum, exchangeCurrencyType, exchangeCurrencySum } = CDiamondExchange.Unmarshal(rawData);
    const rate = rates.Data.find(row => row.Currency1 === costItem && row.Currency2 === exchangeCurrencyType);
    if (!rate || costItemSum <= 0 || costItemSum % rate.Nums !== 0) return;

    const payout = costItemSum / rate.Nums * rate.Currencynum;
    if (payout !== exchangeCurrencySum || payout + GetItemCount(socket.userData, exchangeCurrencyType) > 0x7fffffff) return;
    if (GetItemCount(socket.userData, costItem) < costItemSum) {
        socket.send(CmdID.notify.ssendmsgnotify, SSendMsgNotify.Marshal({ msgId: 100077, parameters: [] }));
        return;
    }
    await UseItem(socket, costItem, costItemSum);
    await AddItem(socket, [[exchangeCurrencyType, payout]]);
}
