import { ReceiveMax } from '../../../data/common/Activity/DreamSpiral';

// Dream Maelstrom: награды «∞» за уровни после 50-го
export default async function(socket: any, _rawData: Buffer) {
    await ReceiveMax(socket);
};
