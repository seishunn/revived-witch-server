import CRefreshCavernTask from '../../../data/def/yard/crefreshcaverntask';

// Зеркало: другая область для свободного места (data/common/Yard/Mirror.ts)
export default async function(socket: any, rawData: Buffer) {
    const { id } = CRefreshCavernTask.Unmarshal(rawData);
    const err = require('../../../data/common/Yard/Mirror').RefreshArea(socket, id);
    if (err) console.log(`[Зеркало] обновление ${id}: ${err}`);
};
