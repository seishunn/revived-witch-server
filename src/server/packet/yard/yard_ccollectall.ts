// Зеркало: забрать всю добычу (data/common/Yard/Mirror.ts)
export default async function(socket: any, rawData: Buffer) {
    await require('../../../data/common/Yard/Mirror').CollectAll(socket);
};
