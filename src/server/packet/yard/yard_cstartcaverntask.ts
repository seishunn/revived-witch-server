import CStartCavernTask from '../../../data/def/yard/cstartcaverntask';

// Зеркало: отправить отряд на исследование (data/common/Yard/Mirror.ts)
export default async function(socket: any, rawData: Buffer) {
    CStartCavernTask.DefaultData.roles = [];
    const { id, roles } = CStartCavernTask.Unmarshal(rawData);
    const err = require('../../../data/common/Yard/Mirror').StartTask(socket, id, [...roles]);
    if (err) console.log(`[Зеркало] место ${id}: ${err}`);
};
