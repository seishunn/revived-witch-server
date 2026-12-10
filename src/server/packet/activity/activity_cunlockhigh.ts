import { UnlockHigh } from '../../../data/common/Activity/DreamSpiral';

// Dream Maelstrom: «Unlock Maelstrom» за алмазы
export default async function(socket: any, _rawData: Buffer) {
    await UnlockHigh(socket);
};
