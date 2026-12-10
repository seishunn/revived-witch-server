import CChangeThemeName from '../../../data/def/yard/cchangethemename';
import { Room } from '../../../data/common/Yard/Yard';
import { RenameTheme } from '../../../data/common/Yard/Cabin';

// Переименовать свою тему
export default async function(socket: any, rawData: Buffer) {
    const { key, name } = CChangeThemeName.Unmarshal(rawData);
    const err = RenameTheme(socket, Room(socket.userData).room, key, name);
    if (err) console.log(`[домик] тема ${key}: ${err}`);
};
