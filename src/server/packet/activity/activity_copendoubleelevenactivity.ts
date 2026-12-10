// Answers to Prayers: вкладка Lucky Divination — поле карт (Activity/DoubleEleven.ts)
export default async function(socket: any, rawData: Buffer) {
    require('../../../data/common/Activity/DoubleEleven').SendCards(socket);
};
