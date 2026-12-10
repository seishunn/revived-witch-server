import { BuyLevel } from '../../../data/common/Activity/DreamSpiral';

// Dream Maelstrom: «Purchase Level» — недостающие Dream Shards за алмазы
export default async function(socket: any, _rawData: Buffer) {
    await BuyLevel(socket);
};
