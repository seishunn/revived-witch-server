// Зеркало: таймер попыток обновления (data/common/Yard/Mirror.ts)
export default async function(socket: any, rawData: Buffer) {
    require('../../../data/common/Yard/Mirror').SyncRefresh(socket);
};
