import CAddTheme from '../../../data/def/yard/caddtheme';
import { Room } from '../../../data/common/Yard/Yard';
import { AddTheme } from '../../../data/common/Yard/Cabin';

// Сохранить расстановку как свою тему
export default async function(socket: any, rawData: Buffer) {
    CAddTheme.DefaultData.furniture = [];
    const { name, furniture } = CAddTheme.Unmarshal(rawData);
    const err = AddTheme(socket, Room(socket.userData).room, name, furniture);
    if (err) console.log(`[домик] новая тема: ${err}`);
};
