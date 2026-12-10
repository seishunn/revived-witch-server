import CChangRoomName from '../../../data/def/yard/cchangroomname';
import { Room } from '../../../data/common/Yard/Yard';
import { Rename } from '../../../data/common/Yard/Cabin';

// Переименовать домик ведьмы
export default async function(socket: any, rawData: Buffer) {
    const { name } = CChangRoomName.Unmarshal(rawData);
    Rename(socket, Room(socket.userData).room, name);
};
