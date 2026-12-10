// Снаряжение просмотрено (убирает отметку «новое»). Клиент: equip/equipbagtabcell.lua.
import { CmdID } from '../../../data/CmdID';
import CViewEquip from '../../../data/def/item/cviewequip';
import SViewEquip from '../../../data/def/item/sviewequip';
import { EquipBag } from '../../../data/common/Equip/Equip';

export default async function (socket: any, rawData: Buffer) {
    const { key } = CViewEquip.Unmarshal(rawData);
    const eq = EquipBag(socket.userData).items.find((i: any) => Number(i.key) === Number(key));
    if (!eq?.extra) return;
    eq.extra.viewDetails = 1;
    socket.send(CmdID.item.sviewequip, SViewEquip.Marshal({ key, viewDetails: 1 }));
}
