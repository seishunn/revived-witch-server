import CBuyOptionalItem from '../../../data/def/charge/cbuyoptionalitem';
import { CmdID } from '../../../data/CmdID';
import SCancelLoading from '../../../data/def/notify/scancelloading';

// Набор с выбором (кукла на выбор, springfestival/itembuydialog.lua): { goodId, option: [предмет-кукла] }.
// Такие наборы: Halloween Carnival (Doll Pack, магазин 47) — Activity/HalloweenPacks.ts, Budding Fortune (магазин 34) — SpringFestivalPacks.ts.
export default async function(socket:any, rawData:Buffer) {
    CBuyOptionalItem.DefaultData.option = [];
    const { goodId, option } = CBuyOptionalItem.Unmarshal(rawData);
    try {
        const HP = require('../../../data/common/Activity/HalloweenPacks');
        const FP = require('../../../data/common/Activity/SpringFestivalPacks'); // Budding Fortune Doll Pack (магазин 34)
        if (HP.IsPackGood(goodId)) await HP.BuyPack(socket, goodId, Number(option[0]) || 0);
        else if (FP.IsPackGood(goodId)) await FP.BuyPack(socket, goodId, Number(option[0]) || 0);
        else console.log(`[Shop] набор с выбором ${goodId} не найден`);
    } finally {
        // клиент крутит загрузку, пока не придёт scancelloading (CBuyOptionalItem.WaitProtocol)
        socket.send(CmdID.notify.scancelloading, SCancelLoading.Marshal({ protocolType: CmdID.charge.cbuyoptionalitem }));
    }
};
