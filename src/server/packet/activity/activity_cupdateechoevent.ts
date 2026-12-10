import { SendUpdate } from '../../../data/common/Activity/SummerEcho';

// Summer Echo: истекли часы на участке — текущее состояние участков
export default async function(socket: any, rawData: Buffer) {
    SendUpdate(socket);
};
