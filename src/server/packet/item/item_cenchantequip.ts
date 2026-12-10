// Зачарование снаряжения рунной — см. data/common/Equip/Enchant.ts
import CEnchantEquip from '../../../data/def/item/cenchantequip';
import { Enchant } from '../../../data/common/Equip/Enchant';

export default async function (socket: any, rawData: Buffer) {
    const { equipKey, stuff } = CEnchantEquip.Unmarshal(rawData);
    await Enchant(socket, equipKey, stuff);
}
