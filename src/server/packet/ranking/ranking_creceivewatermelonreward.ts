import CReceiveWatermelonReward from '../../../data/def/ranking/creceivewatermelonreward';
import { ReceiveMelonReward } from '../../../data/common/Activity/IsleAdventure';

// Isle Adventure: награда арбуза за нужный урон
export default async function(socket: any, rawData: Buffer) {
    const { id } = CReceiveWatermelonReward.Unmarshal(rawData);
    await ReceiveMelonReward(socket, id);
};
