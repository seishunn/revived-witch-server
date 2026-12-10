// Заменить аффиксы результатом зачарования (kind 1) или оставить прежние (kind 2) — см. Equip/Enchant.ts
import CSureEnchantEquip from '../../../data/def/item/csureenchantequip';
import { Sure } from '../../../data/common/Equip/Enchant';

export default async function (socket: any, rawData: Buffer) {
    const { equipKey, kind } = CSureEnchantEquip.Unmarshal(rawData);
    Sure(socket, equipKey, kind);
}
