import CCommitActivityTask from '../../../data/def/task/ccommitactivitytask';

// Сдать задание события — Activity/ActivityTasks.ts
export default async function (socket: any, rawData: Buffer) {
    const { activityID, taskID } = CCommitActivityTask.Unmarshal(rawData);
    await require('../../../data/common/Activity/ActivityTasks').Commit(socket, Number(activityID), Number(taskID));
}
