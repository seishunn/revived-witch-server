import CGetEquipChestInfo from '../../../data/def/shop/cgetequipchestinfo';
import { SendInfo } from '../../../data/common/Shop/EquipChest';

// «Doll Equipment»: окно сундука снаряжения
export default async function(socket: any, rawData: Buffer) {
    const { chestID } = CGetEquipChestInfo.Unmarshal(rawData);
    SendInfo(socket, chestID);
};
