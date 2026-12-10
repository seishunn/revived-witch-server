import C from '../../../data/def/activity/clittlebattlepassreceivecollection';
import { ReceiveCollection } from '../../../data/common/Activity/ChronoGifts';

// Chrono Gifts: награда уровня пасса (CollectionType 1 — обычная, 2 — улучшенная)
export default async function(socket: any, rawData: Buffer) {
    const { CollectionType, level } = C.Unmarshal(rawData);
    await ReceiveCollection(socket, Number(CollectionType), Number(level));
};
