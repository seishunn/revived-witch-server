// Окно усиления при открытии спрашивает характеристики снаряжения по уровням усиления.
import { CmdID } from '../../../data/CmdID';
import CPreviewEquipAttrs from '../../../data/def/item/cpreviewequipattrs';
import SPreviewEquipAttrs from '../../../data/def/item/spreviewequipattrs';
import { EquipBag } from '../../../data/common/Equip/Equip';
import { PreviewAttrs } from '../../../data/common/Equip/Strengthen';

export default async function (socket: any, rawData: Buffer) {
    const { key } = CPreviewEquipAttrs.Unmarshal(rawData);
    const eq = EquipBag(socket.userData).items.find((i: any) => Number(i.key) === Number(key));
    socket.send(CmdID.item.spreviewequipattrs, SPreviewEquipAttrs.Marshal({ key, lvAttrs: eq ? PreviewAttrs(eq) : [] } as any));
}
