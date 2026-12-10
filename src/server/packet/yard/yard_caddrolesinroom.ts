import CAddRolesInRoom from '../../../data/def/yard/caddrolesinroom';
import { Room } from '../../../data/common/Yard/Yard';
import { SetRoles } from '../../../data/common/Yard/Cabin';

// Поселить кукол на этаж домика (Doll Occupancy)
export default async function(socket: any, rawData: Buffer) {
    CAddRolesInRoom.DefaultData.roles = [];
    const { floorId, roles } = CAddRolesInRoom.Unmarshal(rawData);
    const { room, level } = Room(socket.userData);
    const err = SetRoles(socket, room, level, floorId, roles);
    if (err) console.log(`[домик] жильцы этажа ${floorId}: ${err}`);
    else if ((roles || []).some((r: any) => Number(Array.isArray(r) ? r[1] : r) > 0)) require('../../../data/common/Activity/SummerBreeze').On(socket, 5); // Summer Breeze: поселить куклу
};
