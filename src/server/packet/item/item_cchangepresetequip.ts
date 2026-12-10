// Предустановка снаряжения (Preset): запомнить вещь для слота куклы, не надевая её.
// Клиент: equip/presetequipdialog.lua, equip/equipchangenewdialog.lua. equipKey 0 — убрать из предустановки.
// Ответ schangepresetequip → DM_AllRoles:OnSChangePresetEquip (role.preSetEquips).
import { CmdID } from '../../../data/CmdID';
import CChangePreSetEquip from '../../../data/def/item/cchangepresetequip';
import SChangePreSetEquip from '../../../data/def/item/schangepresetequip';
import { EquipBag, NormalizeSlots, SLOT_TYPES, CanWear } from '../../../data/common/Equip/Equip';

export default async function (socket: any, rawData: Buffer) {
    const { roleId, equipType, equipKey } = CChangePreSetEquip.Unmarshal(rawData);
    const role = socket.userData.PlayerInfo.Roles.find((r: any) => r.id === roleId);
    if (!role || !SLOT_TYPES.includes(equipType)) return console.log(`[Предустановка] нет куклы ${roleId} или слота ${equipType}`);
    if (equipKey) {
        const eq = EquipBag(socket.userData).items.find((i: any) => Number(i.key) === Number(equipKey));
        if (!eq || Number(eq.extra?.equipType) !== equipType || !CanWear(roleId, eq.id)) return console.log(`[Предустановка] ${roleId}: нельзя ${equipKey}`);
    }
    NormalizeSlots(role);
    const slot = role.preSetEquips.find(([t]: any) => t === equipType);
    slot[1] = Number(equipKey) || 0;
    socket.send(CmdID.item.schangepresetequip, SChangePreSetEquip.Marshal({ roleId, equipType, equipKey }));
}
