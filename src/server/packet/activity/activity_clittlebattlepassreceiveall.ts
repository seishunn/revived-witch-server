import { ReceiveAll } from '../../../data/common/Activity/ChronoGifts';

// Chrono Gifts: «получить всё» в пассе
export default async function(socket: any, _rawData: Buffer) {
    await ReceiveAll(socket);
};
