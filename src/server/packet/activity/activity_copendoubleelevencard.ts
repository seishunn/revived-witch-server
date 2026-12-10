import COpenDoubleElevenCard from '../../../data/def/activity/copendoubleelevencard';

// Answers to Prayers: открыть карту за 2 Divination Crystal (Activity/DoubleEleven.ts)
export default async function(socket: any, rawData: Buffer) {
    const { poolId, position } = COpenDoubleElevenCard.Unmarshal(rawData);
    await require('../../../data/common/Activity/DoubleEleven').OpenCard(socket, poolId, position);
};
