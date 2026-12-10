import C from '../../../data/def/activity/creceivecollection';
import { ReceiveCollection } from '../../../data/common/Activity/DreamSpiral';

// Dream Maelstrom: награда уровня (CollectionType 1 — Dream Rewards, 2 — Maelstrom Rewards)
export default async function(socket: any, rawData: Buffer) {
    const { CollectionType, level } = C.Unmarshal(rawData);
    await ReceiveCollection(socket, Number(CollectionType), Number(level));
};
