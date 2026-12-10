import { UnlockHigh } from '../../../data/common/Activity/ChronoGifts';

// Chrono Gifts: открыть улучшенные награды пасса за алмазы
export default async function(socket: any, _rawData: Buffer) {
    await UnlockHigh(socket);
};
