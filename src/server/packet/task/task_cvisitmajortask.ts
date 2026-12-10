import CVisitMajorTask from '../../../data/def/task/cvisitmajortask';

// Задания просмотрены в журнале — больше не «новые» (Tasks.ts)
export default async function(socket:any, rawData:Buffer) {
    const client_message = CVisitMajorTask.Unmarshal(rawData);
    require('../../../data/common/Progress/Tasks').Visit(socket.userData, client_message.taskIds || []);
};
