import CBuyDiamond from '../../../data/def/charge/cbuydiamond';
import { BuyDiamond } from '../../../data/common/Shop/PaidShop';
import { CmdID } from '../../../data/CmdID';
import SCancelLoading from '../../../data/def/notify/scancelloading';

// Покупка пакета алмазов. Оригинал отвечал sresponsebuydiamond и клиент открывал настоящую оплату —
// здесь заказ сразу выполняется (см. Shop/PaidShop.ts).
export default async function(socket:any, rawData:Buffer) {
    const { goodId } = CBuyDiamond.Unmarshal(rawData);
    try {
        // наборы Halloween Carnival «Trick or Treat» (магазин 47) — Activity/HalloweenPacks.ts
        const HP = require('../../../data/common/Activity/HalloweenPacks');
        const SP = require('../../../data/common/Activity/SummerPacks'); // мешки Summer Breeze (магазин 41)
        if (HP.IsPackGood(goodId)) await HP.BuyPack(socket, goodId, 0);
        else if (SP.IsPackGood(goodId)) await SP.BuyPack(socket, goodId);
        else if (require('../../../data/common/Activity/SummerEchoPacks').IsPackGood(goodId)) await require('../../../data/common/Activity/SummerEchoPacks').BuyPack(socket, goodId); // наборы Summer Echo (магазин 51)
        else if (require('../../../data/common/Activity/TaskShopPacks').IsPackGood(goodId)) await require('../../../data/common/Activity/TaskShopPacks').BuyPack(socket, goodId); // наборы Autumn Harvest (магазин 48)
        else if (require('../../../data/common/Activity/SecretStrollPacks').IsPackGood(goodId)) await require('../../../data/common/Activity/SecretStrollPacks').BuyPack(socket, goodId); // Secret Stroll (магазин 42)
        else if (require('../../../data/common/Activity/SpringFestivalPacks').IsPackGood(goodId)) await require('../../../data/common/Activity/SpringFestivalPacks').BuyPack(socket, goodId, 0); // Budding Fortune (магазин 34)
        else if (require('../../../data/common/Activity/FoolsGarden').IsPackGood(goodId)) await require('../../../data/common/Activity/FoolsGarden').BuyPack(socket, goodId); // Fool's Garden (магазин 38)
        else if (require('../../../data/common/Activity/StarMiragePacks').IsPackGood(goodId)) await require('../../../data/common/Activity/StarMiragePacks').BuyPack(socket, goodId); // Phantom Mirror, повтор (магазин 56)
        else if (require('../../../data/common/Shop/GrowGift').IsPackGood(goodId)) await require('../../../data/common/Shop/GrowGift').BuyPack(socket, goodId); // Growth Pack (вкладка Gift 3)
        else await BuyDiamond(socket, goodId);
    }
    finally {
        // клиент крутит загрузку, пока не придёт scancelloading с номером запроса (CBuyDiamond.WaitProtocol)
        socket.send(CmdID.notify.scancelloading, SCancelLoading.Marshal({ protocolType: CmdID.charge.cbuydiamond }));
    }
};
