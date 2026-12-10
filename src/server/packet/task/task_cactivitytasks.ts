import CActivityTasks from '../../../data/def/task/cactivitytasks';

// Задания событий (task.cactivitytasks): общий вход — Activity/ActivityTasks.ts
export default async function (socket: any, rawData: Buffer) {
    const { activityID } = CActivityTasks.Unmarshal(rawData);
    require('../../../data/common/Activity/ActivityTasks').Send(socket, Number(activityID));
}
