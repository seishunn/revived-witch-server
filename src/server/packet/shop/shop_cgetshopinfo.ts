import CGetShopInfo from '../../../data/def/shop/cgetshopinfo';
import SGetShopInfo from '../../import/shop/sgetshopinfo';
import { FindShop } from '../../../data/common/Shop/ShopConfig';
import { IsPaidShop, SendShop } from '../../../data/common/Shop/PaidShop';

export default async function(socket:any, rawData:Buffer) {
    const { shopId } = CGetShopInfo.Unmarshal(rawData);
    // алмазы (4) и наборы (5/20/46) — Shop/PaidShop.ts
    if (IsPaidShop(shopId)) { SendShop(socket, shopId); return; }
    // «Hot Deals» (1): Monthly Card и Daily Pack — Shop/HotDeals.ts
    if (shopId === 1) { require('../../../data/common/Shop/HotDeals').SendHome(socket); return; }
    // Chrono Gifts, вкладка Shop (43) — Activity/ChronoGifts.ts
    const CG = require('../../../data/common/Activity/ChronoGifts');
    if (CG.IsPackShop(shopId)) { CG.SendShop(socket); return; }
    // Halloween Carnival, вкладка «Trick or Treat» (47) — Activity/HalloweenPacks.ts
    const HP = require('../../../data/common/Activity/HalloweenPacks');
    if (HP.IsPackShop(shopId)) { HP.SendShop(socket); return; }
    // Summer Breeze, вкладка «Summer Pack» (41) — Activity/SummerPacks.ts
    const SP = require('../../../data/common/Activity/SummerPacks');
    if (SP.IsPackShop(shopId)) { SP.SendShop(socket); return; }
    // Summer Echo, «Event Shop» (51) — Activity/SummerEchoPacks.ts
    const EP = require('../../../data/common/Activity/SummerEchoPacks');
    if (EP.IsPackShop(shopId)) { EP.SendShop(socket); return; }
    // Secret Stroll, «Secret Shop» (42) — Activity/SecretStrollPacks.ts
    const SSP = require('../../../data/common/Activity/SecretStrollPacks');
    if (SSP.IsPackShop(shopId)) { SSP.SendShop(socket); return; }
    // Budding Fortune, «Gift» (34) — Activity/SpringFestivalPacks.ts
    const FP = require('../../../data/common/Activity/SpringFestivalPacks');
    if (FP.IsPackShop(shopId)) { FP.SendShop(socket); return; }
    // Autumn Harvest, «Bountiful Granary» (48) — Activity/TaskShopPacks.ts
    const TP = require('../../../data/common/Activity/TaskShopPacks');
    if (TP.IsPackShop(shopId)) { TP.SendShop(socket); return; }
    // Fool's Garden, «Boutique» (38) — Activity/FoolsGarden.ts
    const FG = require('../../../data/common/Activity/FoolsGarden');
    if (FG.IsPackShop(shopId)) { FG.SendShop(socket); return; }
    // Phantom Mirror of Stars, повтор: «Event Shop» (56) — Activity/StarMiragePacks.ts
    const SMP = require('../../../data/common/Activity/StarMiragePacks');
    if (SMP.IsPackShop(shopId)) { SMP.SendShop(socket); return; }
    // На магазины, которых у нас нет (платные наборы и т.п.), не отвечаем:
    // пустой ответ клиент пытается нарисовать как обычный магазин и ломает окно
    if (!FindShop(shopId)) {
        console.log(`[Shop] магазин ${shopId} не настроен — пропускаем`);
        return;
    }
    await SGetShopInfo(socket, shopId);
};

