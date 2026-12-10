// Forge Equipment → Ascend: прорыв снаряжения (поднимает предел уровня усиления, например 10 -> 20).
// Игра (breakequiptabcell.lua) шлёт cbreakthroughequip { equipKey, costEquipKeys } и ждёт sbreakthroughequip { equipKey, stage }.
import { CmdID } from '../../../data/CmdID';
import CBreakThroughEquip from '../../../data/def/item/cbreakthroughequip';
import SBreakThroughEquip from '../../../data/def/item/sbreakthroughequip';
import SRemoveItem from '../../../data/def/item/sremoveitem';
import BagTypes from '../../../data/bean/item/beans/bagtypes';
import UseItem from '../../../data/common/Item/UseItem';
import { GetItemCount } from '../../../data/common/Shop/ShopConfig';
import { EquipBag } from '../../../data/common/Equip/Equip';
import { PlanBreak, ApplyBreak, MANA } from '../../../data/common/Equip/Strengthen';
import { RefreshRoleProperties } from '../../../data/common/Equip/SpecialWeapon';

export default async function (socket: any, rawData: Buffer) {
    const { equipKey, costEquipKeys } = CBreakThroughEquip.Unmarshal(rawData);
    const plan = PlanBreak(socket.userData, equipKey, costEquipKeys, (id: number) => GetItemCount(socket.userData, id));
    if (!plan.ok) {
        console.log(`[Прорыв] ${equipKey}: отказ — ${plan.why}`);
        return;
    }
    const { eaten, mana, items } = plan as Required<typeof plan>;

    const bag = EquipBag(socket.userData);
    for (const m of eaten) {
        const i = bag.items.indexOf(m);
        if (i >= 0) bag.items.splice(i, 1);
        socket.send(CmdID.item.sremoveitem, SRemoveItem.Marshal({ bagType: BagTypes.EQUIPBAG, itemKey: m.key }));
    }
    if (eaten.length) require('../../../data/common/Equip/Equip').ClearPresets(socket, eaten.map((m: any) => Number(m.key)));
    for (const [id, n] of items) await UseItem(socket, id, n);
    if (mana > 0) await UseItem(socket, MANA, mana);

    // UseItem заменяет socket.userData обёрткой — снаряжение берём заново по ключу
    const eq = EquipBag(socket.userData).items.find((i: any) => Number(i.key) === Number(equipKey)) || plan.eq;
    ApplyBreak(eq);
    socket.send(CmdID.item.sbreakthroughequip, SBreakThroughEquip.Marshal({ equipKey, stage: eq.extra.stage }));
    // надето на персонажа — пересчитать его характеристики
    if (Number(eq.extra.roleId)) {
        const role = socket.userData.PlayerInfo.Roles.find((r: any) => r.equips?.some(([, k]: any) => Number(k) === Number(equipKey)));
        if (role) RefreshRoleProperties(socket, role);
    }
    console.log(`[Прорыв] ${equipKey} (${eq.id}): прорыв ${eq.extra.stage}, мана ${mana}, материалов ${eaten.length}`);
}
