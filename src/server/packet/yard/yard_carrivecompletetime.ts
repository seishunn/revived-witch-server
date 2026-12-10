import CArriveCompleteTime from '../../../data/def/yard/carrivecompletetime';
import { Arrive } from '../../../data/common/Yard/Yard';

// Таймер стройки на клиенте дошёл до нуля — подтверждаем, что можно забирать
export default async function(socket: any, rawData: Buffer) {
    Arrive(socket, CArriveCompleteTime.Unmarshal(rawData).id);
};
