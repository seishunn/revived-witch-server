// Archive → Memory: дособрать картинку пазла за алмазы (data/common/User/Handbook.ts)
import CRepairHandbook from '../../../data/def/user/crepairhandbook';

export default async function (socket: any, rawData: Buffer) {
    const { id } = CRepairHandbook.Unmarshal(rawData);
    await require('../../../data/common/User/Handbook').Repair(socket, Number(id));
}
