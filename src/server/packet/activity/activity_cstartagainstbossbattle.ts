import { StartBossBattle } from '../../../data/common/Activity/ChronoGifts';

// Chrono Crusade: бой с очередным противником
export default async function(socket: any, _rawData: Buffer) {
    await StartBossBattle(socket);
};
