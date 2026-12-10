import { WitchLevelUp } from '../../../data/common/Activity/ChronoGifts';

// Chrono Crusade: повысить уровень ведьмы за Mana Coin
export default async function(socket: any, _rawData: Buffer) {
    await WitchLevelUp(socket);
};
