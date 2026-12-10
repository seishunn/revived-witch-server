// Forge Equipment → Enhance: усиление снаряжения камнями усиления и другим снаряжением.
// Расчёт — data/common/Equip/Strengthen.ts (те же формулы, что у клиента).
import { CmdID } from '../../../data/CmdID';
import CStrengthenEquip from '../../../data/def/item/cstrengthenequip';
import SEquipLevelUp from '../../../data/def/item/sequiplevelup';
import SEquipExpUp from '../../../data/def/item/sequipexpup';
import SRemoveItem from '../../../data/def/item/sremoveitem';
import BagTypes from '../../../data/bean/item/beans/bagtypes';
import UseItem from '../../../data/common/Item/UseItem';
import { GetItemCount } from '../../../data/common/Shop/ShopConfig';
import { EquipBag } from '../../../data/common/Equip/Equip';
import { Plan, ApplyExp, MANA } from '../../../data/common/Equip/Strengthen';
import { RefreshRoleProperties } from '../../../data/common/Equip/SpecialWeapon';

export default async function (socket: any, rawData: Buffer) {
    const { equipKey, costEquip, stuffs } = CStrengthenEquip.Unmarshal(rawData);
    const plan = Plan(socket.userData, equipKey, costEquip, stuffs, (id: number) => GetItemCount(socket.userData, id));
    if (!plan.ok) {
        console.log(`[Усиление] ${equipKey}: отказ — ${plan.why}`);
        return;
    }
    const { eq, mana, addExp, eaten } = plan as Required<typeof plan>;

    // съесть материалы
    const bag = EquipBag(socket.userData);
    for (const m of eaten) {
        const i = bag.items.indexOf(m);
        if (i >= 0) bag.items.splice(i, 1);
        socket.send(CmdID.item.sremoveitem, SRemoveItem.Marshal({ bagType: BagTypes.EQUIPBAG, itemKey: m.key }));
    }
    if (eaten.length) require('../../../data/common/Equip/Equip').ClearPresets(socket, eaten.map((m: any) => Number(m.key)));
    for (const [id, n] of stuffs) if (n > 0) await UseItem(socket, Number(id), Number(n));
    if (mana > 0) await UseItem(socket, MANA, mana);

    // UseItem заменяет socket.userData обёрткой — снаряжение берём заново по ключу
    const target = EquipBag(socket.userData).items.find((i: any) => Number(i.key) === Number(equipKey)) || eq;
    const levelUp = ApplyExp(target, addExp);
    const x = target.extra;
    if (levelUp) {
        socket.send(CmdID.item.sequiplevelup, SEquipLevelUp.Marshal({ equipKey, lv: x.level, exp: x.exp, power: x.power, finalAttr: x.finalAttr }));
        // надето на персонажа — пересчитать его характеристики
        const role = Number(x.roleId) ? socket.userData.PlayerInfo.Roles.find((r: any) => r.equips?.some(([, k]: any) => Number(k) === Number(equipKey))) : null;
        if (role) RefreshRoleProperties(socket, role);
    } else {
        socket.send(CmdID.item.sequipexpup, SEquipExpUp.Marshal({ equipKey, exp: x.exp }));
    }
    require('../../../data/common/Activity/SummerBreeze').On(socket, 9); // Summer Breeze: усилить снаряжение
    require('../../../data/common/Activity/Puzzle').On(socket, 'equipUp'); // пазл: усилить снаряжение
    console.log(`[Усиление] ${equipKey} (${target.id}): +${addExp} опыта, мана ${mana}, материалов ${eaten.length} -> уровень ${x.level}, опыт ${x.exp}`);
}
