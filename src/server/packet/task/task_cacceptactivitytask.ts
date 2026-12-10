import CAcceptActivityTask from '../../../data/def/task/cacceptactivitytask';

// Взять задание события (Happy Birthday: задание дня) — Activity/ActivityTasks.ts
export default async function (socket: any, rawData: Buffer) {
    const { activityID, taskID } = CAcceptActivityTask.Unmarshal(rawData);
    require('../../../data/common/Activity/ActivityTasks').Accept(socket, Number(activityID), Number(taskID));
}
