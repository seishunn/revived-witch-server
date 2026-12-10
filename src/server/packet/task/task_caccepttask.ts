import CAcceptTask from '../../../data/def/task/caccepttask';

// Игра просит принять задание. Сюжетные задания сервер выдаёт сам, когда выполнено условие начала (Tasks.ts),
// поэтому здесь только проверяем условия ещё раз.
export default async function(socket:any, rawData:Buffer) {
    const client_message = CAcceptTask.Unmarshal(rawData);
    console.log(`[Задание] caccepttask ${client_message.taskid}`);
    require('../../../data/common/Progress/Tasks').OnChange(socket);
};
