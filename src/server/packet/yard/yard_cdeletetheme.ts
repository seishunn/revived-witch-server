import CDeleteTheme from '../../../data/def/yard/cdeletetheme';
import { Room } from '../../../data/common/Yard/Yard';
import { DeleteTheme } from '../../../data/common/Yard/Cabin';

// Удалить свою тему
export default async function(socket: any, rawData: Buffer) {
    DeleteTheme(socket, Room(socket.userData).room, CDeleteTheme.Unmarshal(rawData).key);
};
