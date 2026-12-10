import { SendInfo } from '../../../data/common/Activity/Lunia';

// Открыть «Journey to Lunia» (окно события, возврат после боя)
export default async function(socket: any, rawData: Buffer) {
    SendInfo(socket);
};
