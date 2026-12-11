import { CmdID } from '../../../data/CmdID';

import CBuyShopGood from '../../../data/def/shop/cbuyshopgood';
import SBuyShopGood from '../../../data/def/shop/sbuyshopgood';
import { FindShop, ToGoodInfo, GetShopGoods, GetItemCount, SpiritItemId, GoodRemain, AddBought, FURNITURE_SHOP } from '../../../data/common/Shop/ShopConfig';
import { GUILD_SHOP } from '../../../data/common/Guild/Guild';
import { AddSpirit } from '../../../data/common/Spirit/Spirit';
import AddItem from '../../../data/common/Item/AddItem';
import UseItem from '../../../data/common/Item/UseItem';
import SResSpirit from '../../import/item/sresspirit';
import SCancelLoading from '../../../data/def/notify/scancelloading';
import { IsPaidShop, BuyPack } from '../../../data/common/Shop/PaidShop';

// Ответ клиенту: result = 1 — успех, 0 — отказ
export default async function(socket:any, rawData:Buffer) {
    const { shopId, goods } = CBuyShopGood.Unmarshal(rawData);
    // наборы за алмазы (магазины 5/20/46) — Shop/PaidShop.ts
    if (IsPaidShop(shopId)) { await BuyPack(socket, shopId, goods as any); return; }
    // Chrono Gifts, вкладка Shop (43): наборы за алмазы и бесплатный — Activity/ChronoGifts.ts
    const CG = require('../../../data/common/Activity/ChronoGifts');
    if (CG.IsPackShop(shopId)) { await CG.Buy(socket, goods as any); return; }
    // Halloween Carnival, «Trick or Treat»: бесплатный леденец — Activity/HalloweenPacks.ts
    const HP = require('../../../data/common/Activity/HalloweenPacks');
    if (HP.IsPackShop(shopId)) { await HP.BuyFree(socket, goods as any); return; }
    // Summer Breeze, «Summer Pack»: бесплатный Cool Fortune Bag — Activity/SummerPacks.ts
    const SP = require('../../../data/common/Activity/SummerPacks');
    if (SP.IsPackShop(shopId)) { await SP.BuyFree(socket, goods as any); return; }
    // Summer Echo, «Event Shop»: бесплатный Conch Pack — Activity/SummerEchoPacks.ts
    const EP = require('../../../data/common/Activity/SummerEchoPacks');
    if (EP.IsPackShop(shopId)) { await EP.BuyFree(socket, goods as any); return; }
    // Secret Stroll, «Secret Shop»: бесплатный Grass Dumpling — Activity/SecretStrollPacks.ts
    const SSP = require('../../../data/common/Activity/SecretStrollPacks');
    if (SSP.IsPackShop(shopId)) { await SSP.BuyFree(socket, goods as any); return; }
    // Autumn Harvest, «Bountiful Granary»: бесплатный Cool Autumn Pack — Activity/TaskShopPacks.ts
    const TP = require('../../../data/common/Activity/TaskShopPacks');
    if (TP.IsPackShop(shopId)) { await TP.BuyFree(socket, goods as any); return; }
    // Fool's Garden, «Boutique»: бесплатный Basic Prank Box — Activity/FoolsGarden.ts
    const FG = require('../../../data/common/Activity/FoolsGarden');
    if (FG.IsPackShop(shopId)) { await FG.BuyFree(socket, goods as any); return; }
    // Phantom Mirror of Stars, повтор: бесплатный Starry Box (56) — Activity/StarMiragePacks.ts
    const SMP = require('../../../data/common/Activity/StarMiragePacks');
    if (SMP.IsPackShop(shopId)) { await SMP.BuyFree(socket, goods as any); return; }
    // «Doll Equipment»: сундук снаряжения — Shop/EquipChest.ts
    const EC = require('../../../data/common/Shop/EquipChest');
    if (goods.length === 1 && EC.IsChest(shopId, goods[0][0])) { await EC.Buy(socket, goods[0][0]); return; }
    const shop = FindShop(shopId, socket.userData);
    const refresh: any[] = [];
    let result = 0;

    if (shop) {
        // сначала проверяем, что хватает на всё
        const orders = goods.map(([goodId, count]) => ({ good: shop.goods.find(g => g.goodId === goodId), count }));
        const need = new Map<number, number>();
        const quantities = new Map<number, number>();
        let valid = orders.length > 0;
        for (const { good, count } of orders) {
            if (!good || count <= 0) { valid = false; break; }
            const remain = GoodRemain(socket.userData, shopId, good);
            const quantity = (quantities.get(good.goodId) || 0) + count;
            if (remain >= 0 && quantity > remain) { valid = false; break; }
            quantities.set(good.goodId, quantity);
            need.set(good.moneyType, (need.get(good.moneyType) || 0) + good.price * count);
        }
        for (const [money, cost] of need) {
            if (GetItemCount(socket.userData, money) < cost) valid = false;
        }

        if (valid) {
            const visibleSortIds = shopId === FURNITURE_SHOP || shopId === GUILD_SHOP
                ? new Map(GetShopGoods(shopId, socket.userData).map(g => [g.goodId, g.sortId]))
                : undefined;
            let spiritChanged = false;
            for (const { good, count } of orders) {
                const cost = good!.price * count;
                if (cost > 0) await UseItem(socket, good!.moneyType, cost);
                require('../../../data/common/Activity/Halloween').OnMoneySpent(socket, good!.moneyType, good!.price * count); // задания Halloween Carnival
                if (good!.moneyType === 35009) require('../../../data/common/Activity/SummerBreeze').On(socket, 6); // Summer Breeze: покупка за очки дружбы
                if (good!.itemId === SpiritItemId) {
                    AddSpirit(socket.userData, good!.itemSum * count);
                    spiritChanged = true;
                } else if (require('../../../data/common/Equip/Equip').IsUniqueEquip(good!.itemId)) {
                    // уникальное снаряжение («Unique Equipment», №25) — как из призыва оружия: кукла есть и оружие
                    // не пробуждено — пробуждаем, иначе в ценную сумку (для прокачки и обмена на Intangible Core)
                    const roleId = require('../../../data/common/Gacha/WeaponGacha').UniqueRoleOf(good!.itemId);
                    for (let i = 0; i < good!.itemSum * count; i++) {
                        const role = socket.userData.PlayerInfo.Roles.find((r: any) => r.id === roleId);
                        if (!(role && require('../../../data/common/Equip/SpecialWeapon').Awaken(socket, role)))
                            require('../../../data/common/Equip/Equip').AddUniqueItems(socket, good!.itemId, 1);
                    }
                } else {
                    await AddItem(socket, [[good!.itemId, good!.itemSum * count]]);
                }
                AddBought(socket.userData, shopId, good!, count);
                const sortId = visibleSortIds?.get(good!.goodId) ?? shop.goods.indexOf(good!) + 1;
                refresh.push(ToGoodInfo(good!, sortId, GoodRemain(socket.userData, shopId, good!)));
                console.log(`[Shop] куплено: товар ${good!.goodId} x${count} (предмет ${good!.itemId} x${good!.itemSum * count}) за ${good!.price * count} валюты ${good!.moneyType}`);
            }
            if (spiritChanged) await SResSpirit(socket);
            result = 1;
        } else {
            console.log(`[Shop] покупка отклонена: магазин ${shopId}, товары ${JSON.stringify(goods)}`);
        }
    }

    socket.send(CmdID.shop.sbuyshopgood,
        SBuyShopGood.Marshal({ result, shopId, refresh })
    );
    // Клиент после cbuyshopgood крутит загрузку, пока не придёт scancelloading с номером запроса
    socket.send(CmdID.notify.scancelloading,
        SCancelLoading.Marshal({ protocolType: CmdID.shop.cbuyshopgood })
    );
};
