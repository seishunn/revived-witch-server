import { Complete } from '../../../data/common/Yard/Training';
import CCompleteTrain from '../../../data/def/yard/ccompletetrain';

export default async function (socket: any, rawData: Buffer) {
    if (rawData.length === 4) await Complete(socket, CCompleteTrain.Unmarshal(rawData).index);
}
