import CSynchronizationCavernTask from '../../../data/def/yard/csynchronizationcaverntask';

// Зеркало: таймер добычи/окончания дошёл до нуля (data/common/Yard/Mirror.ts)
export default async function(socket: any, rawData: Buffer) {
    const { id } = CSynchronizationCavernTask.Unmarshal(rawData);
    require('../../../data/common/Yard/Mirror').Sync(socket, id);
};
