import { SendEvents } from '../../../data/common/Activity/Events';

// Игра переспрашивает список событий, когда событие начинается или заканчивается
export default async function(socket: any, rawData: Buffer) {
    await SendEvents(socket);
};
