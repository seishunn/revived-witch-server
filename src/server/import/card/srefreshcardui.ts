import { CmdID } from '../../../data/CmdID';

import SRefreshCardUI from '../../../data/def/card/srefreshcardui';
import { ActivePools, UpRole, RolesByRarity, Gacha, RoleItemId, PoolInfo, Remaining, PoolRoles } from '../../../data/common/Gacha/GachaConfig';
import { ActiveWeaponPools, WeaponGacha } from '../../../data/common/Gacha/WeaponGacha';

// Окно шансов (gacharatedialog.lua): ids — id ПРЕДМЕТОВ кукол (CRoleItemTable → roleid), rate показывается как «N%»;
// upRoles — {id предмета UP-куклы: её доля в шансе UR, %} (cstringres 1112 «占召唤概率的N%»)
const pct = (v: number) => Math.round(v / 100);
const items = (ids: number[]) => ids.map(RoleItemId).filter(Boolean);
function details(up: number, poolId = 0) {
    const roles = poolId ? PoolRoles(poolId) : RolesByRarity;
    return {
        upRoles: up && RoleItemId(up) ? [[RoleItemId(up), Math.round(Gacha.upChance * 100)]] : [],
        ur:  { rate: pct(Gacha.rates.ur),  ids: items(roles.ur) },
        ssr: { rate: pct(Gacha.rates.ssr), ids: items(roles.ssr) },
        sr:  { rate: pct(Gacha.rates.sr),  ids: items(roles.sr) },
        r:   { rate: pct(Gacha.rates.r),   ids: items(roles.r) },
    };
}

// Список баннеров призыва для клиента
export default async function(socket:any) {
    const pools = ActivePools().map(poolId => {
        const up = UpRole(poolId);
        const info = PoolInfo(poolId), left = Remaining(socket.userData, poolId);
        return [poolId, {
            itemid: 0, itemnum: 0,              // билеты не используем — только алмазы
            itemidTen: 0, itemnumTen: 0,
            chargeItemNumTen: 0, chargeItemIdTen: 0,
            moneyId: Gacha.money, moneyNum: Gacha.priceOne,
            moneyIdTen: Gacha.money, moneyNumTen: Gacha.priceTen,
            drawCardDetails: details(up, poolId),
            // сколько призывов осталось до гарантии (cstringres 1294 «N次内必出UR» / 1293 «N次内必出UP»), счётчики игрока
            baoDiNums: info.urGuarantee ? left.ur : 0,
            upBaoDiNums: info.upGuarantee ? left.up : 0,
            display: 0,
        }];
    }) as any;

    // «1st Limited Edition» (баннер 1) — пока игрок не выбрал десятку; крутится бесплатно (NewbieDraw.ts)
    const Newbie = require('../../../data/common/Gacha/NewbieDraw');
    if (Newbie.Active(socket.userData)) pools.unshift([Newbie.POOL_ID, {
        itemid: 0, itemnum: 0, itemidTen: 0, itemnumTen: 0, chargeItemNumTen: 0, chargeItemIdTen: 0,
        moneyId: Gacha.money, moneyNum: 0, moneyIdTen: Gacha.money, moneyNumTen: 0,
        drawCardDetails: details(0),
        baoDiNums: 0, upBaoDiNums: 0, display: 0,
    }]);

    // баннеры оружия: состав клиент берёт из своих таблиц, сервер сообщает только цену
    const empty = { rate: 0, ids: [] };
    for (const poolId of ActiveWeaponPools()) {
        pools.push([poolId, {
            itemid: 0, itemnum: 0, itemidTen: 0, itemnumTen: 0, chargeItemNumTen: 0, chargeItemIdTen: 0,
            moneyId: WeaponGacha.money, moneyNum: WeaponGacha.priceOne,
            moneyIdTen: WeaponGacha.money, moneyNumTen: WeaponGacha.priceTen,
            drawCardDetails: { upRoles: [], ur: empty, ssr: empty, sr: empty, r: empty },
            baoDiNums: WeaponGacha.pity, upBaoDiNums: WeaponGacha.pity, display: 0,
        }]);
    }

    socket.send(CmdID.card.srefreshcardui,
        SRefreshCardUI.Marshal({
            pools,
            drawTimes: Newbie.Times(socket.userData), // для «1st Limited Edition»: сколько попыток из 100 потрачено
            curDayTimes: 0,
        })
    )
};
