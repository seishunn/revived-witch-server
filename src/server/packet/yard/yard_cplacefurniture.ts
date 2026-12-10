import CPlaceFurniture from '../../../data/def/yard/cplacefurniture';
import { Room } from '../../../data/common/Yard/Yard';
import { PlaceFurniture } from '../../../data/common/Yard/Cabin';

// Расстановка мебели на этаже домика (кнопка Decorate → сохранить)
export default async function(socket: any, rawData: Buffer) {
    CPlaceFurniture.DefaultData.furniture = [];
    const { floorId, furniture } = CPlaceFurniture.Unmarshal(rawData);
    const { room, level } = Room(socket.userData);
    const err = PlaceFurniture(socket, room, level, floorId, furniture);
    if (err) console.log(`[домик] мебель на этаже ${floorId}: ${err}`);
};
