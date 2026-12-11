import { CmdID } from '../../../data/CmdID';

import COpenShop from '../../../data/def/shop/copenshop';
import SOpenShop from '../../../data/def/shop/sopenshop';
import { Shops, ARENA_SHOP, FURNITURE_SHOP } from '../../../data/common/Shop/ShopConfig';
import { GUILD_SHOP, ShopLevel as GuildShopLevel } from '../../../data/common/Guild/Guild';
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
            shopInfo: Object.entries(Shops)
            .filter(([id]) => Number(id) !== ARENA_SHOP || socket.userData.PlayerInfo.UserInfo.arena)
            .filter(([id]) => Number(id) !== GUILD_SHOP || GuildShopLevel(socket.userData) > 0)
            .map(([id, shop]) => ({
                shopId: Number(id),
                shopType: shop.shopType,
                moneyType: shop.moneyType || '0', // клиент разбивает строку и скрывает ячейку для ID 0
                openType: 0,
                openTime: 0n,
                closeTime: 0n,
                closeTimeShow: [FURNITURE_SHOP, GUILD_SHOP].includes(Number(id)) ? 0n : NextDayStart(),
            })).concat(OpenShopEntries()) // вкладки «Diamonds» и наборов
              // «Hot Deals» (Monthly Card и Daily Pack) — Shop/HotDeals.ts
              .concat([{ shopId: 1, shopType: 1, moneyType: '35001', openType: 0, openTime: 0n, closeTime: 0n, closeTimeShow: 0n }])
        })
    );
    // Hot Deals строится из отдельного пакета, который клиент не запрашивает при первом открытии.
    SendHome(socket);
};
