import { Arrive } from '../../../data/common/Yard/Training';
import CArriveTrainTime from '../../../data/def/yard/carrivetraintime';

export default function (socket: any, rawData: Buffer) {
    if (rawData.length === 4) Arrive(socket, CArriveTrainTime.Unmarshal(rawData).index);
}
