import { CmdID } from '../../../data/CmdID';

import COpenShop from '../../../data/def/shop/copenshop';
import SOpenShop from '../../../data/def/shop/sopenshop';
import { Shops } from '../../../data/common/Shop/ShopConfig';
import { OpenShopEntries } from '../../../data/common/Shop/PaidShop';
import { SendHome } from '../../../data/common/Shop/HotDeals';

// Начало следующего игрового дня (4:00 по местному времени), мс
function NextDayStart(): bigint {
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 4);
    if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
    return BigInt(d.getTime());
}

// Список вкладок магазина. Товары клиент запросит отдельно (cgetshopinfo).
export default async function(socket:any, rawData:Buffer) {
    COpenShop.Unmarshal(rawData);

    socket.send(CmdID.shop.sopenshop,
        SOpenShop.Marshal({
            shopInfo: Object.entries(Shops).map(([id, shop]) => ({
                shopId: Number(id),
                shopType: shop.shopType,
                moneyType: shop.moneyType,
                openType: 0,
                openTime: 0n,
                closeTime: 0n,
                closeTimeShow: NextDayStart(), // «Запасы обновятся …» — начало следующего игрового дня (4:00)
            })).concat(OpenShopEntries()) // вкладки «Diamonds» и наборов
              // «Hot Deals» (Monthly Card и Daily Pack) — Shop/HotDeals.ts
              .concat([{ shopId: 1, shopType: 1, moneyType: '35001', openType: 0, openTime: 0n, closeTime: 0n, closeTimeShow: 0n }])
              // магазин гильдии — только участникам гильдии (Guild/Guild.ts)
              .concat(require('../../../data/common/Guild/Guild').ShopLevel(socket.userData)
                  ? [{ shopId: 24, shopType: 5, moneyType: '35004', openType: 0, openTime: 0n, closeTime: 0n, closeTimeShow: NextDayStart() }] : [])
              // вкладка «Trials»: «Doll Equipment» (16) и «Unique Equipment» (25) — Shop/ShopConfig.ts
              .concat([{ shopId: 16, shopType: 7, moneyType: '35021', openType: 0, openTime: 0n, closeTime: 0n, closeTimeShow: NextDayStart() },
                       { shopId: 25, shopType: 7, moneyType: '35026', openType: 0, openTime: 0n, closeTime: 0n, closeTimeShow: NextDayStart() }])
              // магазин Chronospace Breach — тем, кто был на арене (Activity/Arena.ts)
              .concat(socket.userData.PlayerInfo.UserInfo.arena
                  ? [{ shopId: 17, shopType: 7, moneyType: '35022;35023', openType: 0, openTime: 0n, closeTime: 0n, closeTimeShow: NextDayStart() }] : [])
        })
    );
    // Hot Deals строится из отдельного пакета, который клиент не запрашивает при первом открытии.
    SendHome(socket);
};
