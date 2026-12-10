// Growth Pack: забрать награду за уровень — см. data/common/Shop/GrowGift.ts
import CReceiveLevelUpReward from '../../../data/def/shop/creceivelevelupreward';
import { Receive } from '../../../data/common/Shop/GrowGift';

export default async function (socket: any, rawData: Buffer) {
    const { id } = CReceiveLevelUpReward.Unmarshal(rawData);
    await Receive(socket, id);
}
