import { Start } from '../../../data/common/Yard/Training';
import CStartTrain from '../../../data/def/yard/cstarttrain';

export default async function (socket: any, rawData: Buffer) {
    if (rawData.length !== 8) return;
    const { index, roleId } = CStartTrain.Unmarshal(rawData);
    await Start(socket, index, roleId);
}
