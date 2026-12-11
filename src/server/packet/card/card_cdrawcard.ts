import { CmdID } from '../../../data/CmdID';
import SCancelLoading from '../../../data/def/notify/scancelloading'

import CDrawCard from '../../../data/def/card/cdrawcard';
import SDrawCard from '../../../data/def/card/sdrawcard';


import AddRole from '../../../data/common/Role/AddRole';
import AddItem from '../../../data/common/Item/AddItem';
import UseItem from '../../../data/common/Item/UseItem';
import { GetItemCount } from '../../../data/common/Shop/ShopConfig';
import { Gacha, UpRole, RarityOfRole, RoleItemId, CardGetItem, ResolveItems, ActivePools, PoolInfo, Counters, Remaining, PoolRoles, DollSummonCosts, DollSummonDiscount, MarkDollSummonDiscountUsed } from '../../../data/common/Gacha/GachaConfig';
import SRoleList from '../../import/login/srolelist';
import SLineupInfo from '../../import/login/slineupinfo';
import SRefreshCardUI from '../../import/card/srefreshcardui';
import DrawWeapon, { AwakenFromBag } from '../../../data/common/Gacha/DrawWeapon';
import { IsWeaponPool } from '../../../data/common/Gacha/WeaponGacha';

const TYPE_ONE = 1, TYPE_TEN = 2, TYPE_CHARGE_TEN = 4;
const ITEM_COST_SOUL = 1, ITEM_COST_ORDINARY = 2;
const CARD_ROLE = 2;
const DRAW_ROLE = 1;

const pick = <T>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

type Tier = 'ur' | 'ssr' | 'sr' | 'r';

function rollTier(): Tier {
    let x = Math.random() * 10000;
    for (const t of ['ur', 'ssr', 'sr', 'r'] as Tier[]) {
        if (x < Gacha.rates[t]) return t;
        x -= Gacha.rates[t];
    }
    return 'r';
}

export default async function(socket:any, rawData:Buffer) {
    const msg = CDrawCard.Unmarshal(rawData);
    const finish = () => socket.send(CmdID.notify.scancelloading,
        SCancelLoading.Marshal({ protocolType: CmdID.card.cdrawcard }));

    const discounted = msg.drawType === TYPE_CHARGE_TEN;
    if (msg.drawType !== TYPE_ONE && msg.drawType !== TYPE_TEN && !discounted) { finish(); return; }
    const count = msg.drawType === TYPE_ONE ? 1 : 10;

    // баннеры оружия (Recollection Summon) — отдельная логика
    if (IsWeaponPool(msg.poolId)) {
        if (discounted) { finish(); return; }
        await DrawWeapon(socket, msg.poolId, count);
        await SRefreshCardUI(socket);
        return;
    }
    if (msg.costType !== ITEM_COST_SOUL && msg.costType !== ITEM_COST_ORDINARY) { finish(); return; }
    const discount = discounted ? DollSummonDiscount(socket.userData, msg.poolId) : null;
    if (discounted && (!discount || msg.costType !== ITEM_COST_SOUL)) { finish(); return; }
    const costs = DollSummonCosts();
    const [itemId, price] = discount ? [discount.itemId, discount.price] : msg.costType === ITEM_COST_ORDINARY
        ? (count === 1 ? [costs.itemid, costs.itemnum] : [costs.itemidTen, costs.itemnumTen])
        : (count === 1 ? [costs.moneyId, costs.moneyNum] : [costs.moneyIdTen, costs.moneyNumTen]);

    if (!ActivePools().includes(msg.poolId) || GetItemCount(socket.userData, itemId) < price) {
        console.log(`[Gacha] отказ: баннер ${msg.poolId}, тип ${msg.drawType}`);
        finish();
        return;
    }
    if (price > 0) await UseItem(socket, itemId, price);
    if (discounted) MarkDollSummonDiscountUsed(socket.userData, msg.poolId);
    require('../../../data/common/Activity/SummerBreeze').On(socket, 13); // Summer Breeze: призыв куклы
    require('../../../data/common/Activity/Puzzle').On(socket, 'gacha'); // пазл: призыв куклы

    // Гарантии — как в описании баннера игры (GachaConfig.ts): UR не позже чем через Gacha.pity (80) призывов,
    // кукла баннера — через Gacha.upPity (160); счётчики общие для баннеров одного типа (Awakening, Dreamland…).
    // Другой UR на баннере с UP — как в оригинале: кукла баннера — Gacha.upChance выпавших UR, остальное добирает гарантия.
    const info = PoolInfo(msg.poolId);
    const counters = Counters(socket.userData, msg.poolId);
    const up = UpRole(msg.poolId);
    const owned = new Set<number>(socket.userData.PlayerInfo.Roles.map((r: any) => r.id));
    const roster = PoolRoles(msg.poolId); // у Element Summon — SSR/UR только своей стихии

    const picks: { tier: Tier; upRole: boolean }[] = [];
    for (let i = 0; i < count; i++) {
        let t = rollTier();
        const upDue = !!up && info.upGuarantee && counters.up + 1 >= Gacha.upPity;
        if (upDue || (info.urGuarantee && counters.ur + 1 >= Gacha.pity)) t = 'ur';
        const upRole = t === 'ur' && !!up && (upDue || Math.random() < Gacha.upChance);
        counters.ur = t === 'ur' ? 0 : counters.ur + 1;
        if (up) counters.up = upRole ? 0 : counters.up + 1;
        picks.push({ tier: t, upRole });
    }
    // В десятке — минимум одна SR или выше («An SR Doll is guaranteed from Ten-time Summons», cworditem 1802267)
    if (count === 10 && !picks.some(p => p.tier !== 'r')) picks[9] = { tier: 'sr', upRole: false };

    const cards: any[] = [];
    const extraItems = new Map<number, number>();
    const addExtra = (id: number, n: number) => { if (id && n) extraItems.set(id, (extraItems.get(id) || 0) + n); };

    for (const { tier: t, upRole } of picks) {
        const roleId = upRole ? up : t === 'ur' && up ? pick(roster.ur.filter(id => id !== up)) || up : pick(roster[t]);
        const isNew = !owned.has(roleId);
        owned.add(roleId);

        const reward = CardGetItem.get(RarityOfRole.get(roleId) || 1);
        if (isNew) {
            await AddRole(socket, roleId);
            await AwakenFromBag(socket, roleId); // уникальное оружие, выпавшее раньше персонажа
            if (reward) addExtra(reward.item1, reward.num1);
        } else {
            // Повтор: лепестки + камни души этой куклы
            if (reward) addExtra(reward.item2, reward.num2);
            for (const [id, n] of ResolveItems(roleId)) addExtra(id, n);
        }

        cards.push({
            cardtype: CARD_ROLE,
            cardId: roleId,
            item: { gain: 0, id: RoleItemId(roleId), itemtype: 1, bagtype: 5, number: 1, delTime: [] },
            isNew: isNew ? 1 : 0,
        });
    }

    const items: any[] = [];
    for (const [id, n] of extraItems) {
        const { AddItemInfos } = await AddItem(socket, [[id, n]], true);
        items.push(...AddItemInfos);
    }

    const left = Remaining(socket.userData, msg.poolId);
    console.log(`[Gacha] баннер ${msg.poolId}: ${cards.map(c => `${c.cardId}${c.isNew ? '(new)' : ''}`).join(', ')} | до UR: ${left.ur}${up ? `, до куклы баннера: ${left.up}` : ''}`);

    socket.send(CmdID.card.sdrawcard,
        SDrawCard.Marshal({
            cards,
            items,
            baodiNum: left.ur,
            drawCardType: DRAW_ROLE,
            share: 0,
            curDayTimes: 0,
        })
    );
    finish();

    await SRoleList(socket);
    await SLineupInfo(socket);
    await SRefreshCardUI(socket);
    // задание «Первая связь» (призвать 10 раз) — Tasks.ts
    require('../../../data/common/Progress/Tasks').OnSummon(socket, count);
};
