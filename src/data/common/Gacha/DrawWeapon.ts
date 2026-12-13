// Розыгрыш призыва оружия (вызывается из card_cdrawcard для баннеров оружия)
import { CmdID } from '../../CmdID';
import SDrawCard from '../../def/card/sdrawcard';
import SCancelLoading from '../../def/notify/scancelloading';
import AddItem from '../Item/AddItem';
import UseItem from '../Item/UseItem';
import { GetItemCount } from '../Shop/ShopConfig';
import { AddEquips, AddUniqueItems, IsEquip, UniqueEquipOfRole } from '../Equip/Equip';
import { Awaken } from '../Equip/SpecialWeapon';
import { WeaponGacha, ActiveWeaponPools, RollWeapon, Tiers, UniqueRoleOf } from './WeaponGacha';
import BagTypes from '../../bean/item/beans/bagtypes';

const CARD_ITEM = 1, DRAW_EQUIP = 2;
type Tier = typeof Tiers[number];

function rollTier(): Tier {
    let x = Math.random() * 10000;
    for (const t of Tiers) {
        if (x < WeaponGacha.rates[t]) return t;
        x -= WeaponGacha.rates[t];
    }
    return 'material';
}

export default async function DrawWeapon(socket: any, poolId: number, count: number) {
    const finish = () => socket.send(CmdID.notify.scancelloading, SCancelLoading.Marshal({ protocolType: CmdID.card.cdrawcard }));
    const price = count === 1 ? WeaponGacha.priceOne : WeaponGacha.priceTen;
    if (!ActiveWeaponPools().includes(poolId) || GetItemCount(socket.userData, WeaponGacha.money) < price) {
        console.log(`[WeaponGacha] отказ: баннер ${poolId}`);
        finish();
        return;
    }
    await UseItem(socket, WeaponGacha.money, price);

    const info = socket.userData.PlayerInfo.UserInfo;
    let pity = Number(info.weaponPity) || 0;
    const tiers: Tier[] = [];
    for (let i = 0; i < count; i++) {
        let t = rollTier();
        if (pity + 1 >= WeaponGacha.pity) t = 'unique';
        pity = t === 'unique' ? 0 : pity + 1;
        tiers.push(t);
    }
    // в десятке — минимум одно легендарное снаряжение или уникальное оружие
    if (count === 10 && !tiers.some(t => t === 'unique' || t === 'legendary')) tiers[9] = 'legendary';
    info.weaponPity = pity;

    const cards: any[] = [];
    const log: string[] = [];
    for (const t of tiers) {
        const id = RollWeapon(poolId, t);
        if (!id) continue;
        if (t === 'unique') {
            const roleId = UniqueRoleOf(id);
            const role = socket.userData.PlayerInfo.Roles.find((r: any) => r.id === roleId);
            // есть персонаж и оружие ещё не пробуждено — пробуждаем, иначе оружие в сумку (нужно для прокачки)
            if (!(role && Awaken(socket, role))) AddUniqueItems(socket, id, 1);
            cards.push({ cardtype: CARD_ITEM, cardId: id, item: { gain: 0, id, itemtype: 1, bagtype: BagTypes.VALUABLEBAG, number: 1, delTime: [] }, isNew: 0 });
        } else if (IsEquip(id)) {
            // gain 1 + id = ключ снаряжения в сумке: окно итогов берёт его из сумки (уровень, звёзды). С gain 0 клиент
            // создаёт пустое снаряжение без уровня — было «Lv. nil»
            const [made] = AddEquips(socket, [id]);
            cards.push({ cardtype: CARD_ITEM, cardId: id, item: made ? { gain: 1, id: Number(made.key), itemtype: 2, bagtype: BagTypes.EQUIPBAG, number: 1, delTime: [] } : { gain: 0, id, itemtype: 2, bagtype: BagTypes.EQUIPBAG, number: 1, delTime: [] }, isNew: 0 });
        } else {
            const n = Number(WeaponGacha.materials[String(id)]) || 1;
            const { AddItemInfos } = await AddItem(socket, [[id, n]], true);
            const bagtype = AddItemInfos[0]?.bagtype || BagTypes.VALUABLEBAG;
            cards.push({ cardtype: CARD_ITEM, cardId: id, item: { gain: 0, id, itemtype: 1, bagtype, number: n, delTime: [] }, isNew: 0 });
        }
        log.push(`${t}:${id}`);
    }
    console.log(`[WeaponGacha] баннер ${poolId}: ${log.join(', ')} | без уникального подряд: ${pity}`);

    socket.send(CmdID.card.sdrawcard, SDrawCard.Marshal({
        cards, items: [], baodiNum: Math.max(0, WeaponGacha.pity - pity), drawCardType: DRAW_EQUIP, share: 0, curDayTimes: 0,
    } as any));
    finish();
}

const bagAwakenings = new WeakMap<object, Promise<void>>();

// Пробуждение из сумки расходует одну копию оружия.
export async function AwakenFromBag(socket: any, roleId: number, notify = true) {
    const uid = UniqueEquipOfRole(roleId);
    const role = socket.userData.PlayerInfo.Roles.find((r: any) => r.id === roleId);
    if (!uid || !role || (Number(role.specialWeaponLevel) || 0) > 0) return;
    const pending = bagAwakenings.get(role);
    if (pending) return pending;
    if (GetItemCount(socket.userData, uid) < 1) return;
    const awakening = UseItem(socket, uid, 1).then(() => { Awaken(socket, role, notify); });
    bagAwakenings.set(role, awakening);
    try {
        await awakening;
    } finally {
        bagAwakenings.delete(role);
    }
}
