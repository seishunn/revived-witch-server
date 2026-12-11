import { Stop } from '../../../data/common/Yard/Training';
import CStopTrain from '../../../data/def/yard/cstoptrain';

export default function (socket: any, rawData: Buffer) {
    if (rawData.length === 4) Stop(socket, CStopTrain.Unmarshal(rawData).index);
}
