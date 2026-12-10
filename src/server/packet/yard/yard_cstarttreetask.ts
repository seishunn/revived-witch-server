import CStartTreeTask from '../../../data/def/yard/cstarttreetask';
import { StartTask } from '../../../data/common/Yard/Yard';

// Начать открытие/улучшение здания через магическое дерево
export default async function(socket: any, rawData: Buffer) {
    const { buildId } = CStartTreeTask.Unmarshal(rawData);
    const err = await StartTask(socket, buildId);
    if (err) console.log(`[двор] стройка ${buildId}: ${err}`);
};
