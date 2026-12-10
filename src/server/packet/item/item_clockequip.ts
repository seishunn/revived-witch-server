// Замок на снаряжении (значок замка в сумке / окне снаряжения). Клиент: equip/equipbagtabcell.lua.
// Заблокированное нельзя разобрать и съесть при усилении. Клиент читает замок из item.flags (бит LOCK = 1).
import { CmdID } from '../../../data/CmdID';
import CLockEquip from '../../../data/def/item/clockequip';
import SLockEquip from '../../../data/def/item/slockequip';
import { EquipBag } from '../../../data/common/Equip/Equip';

const LOCK = 1;

export default async function (socket: any, rawData: Buffer) {
    const { key } = CLockEquip.Unmarshal(rawData);
    const eq = EquipBag(socket.userData).items.find((i: any) => Number(i.key) === Number(key));
    if (!eq) return console.log(`[Замок] нет снаряжения ${key}`);
    const lock = (Number(eq.flags) & LOCK) ? 0 : 1;
    eq.flags = lock ? (Number(eq.flags) | LOCK) : (Number(eq.flags) & ~LOCK);
    if (eq.extra) eq.extra.lock = lock;
    socket.send(CmdID.item.slockequip, SLockEquip.Marshal({ key, lock }));
}
