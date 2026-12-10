import CCommitTask from '../../../data/def/task/ccommittask';

// «Получить» у выполненного задания в журнале — награда (Tasks.ts)
export default async function(socket:any, rawData:Buffer) {
    const client_message = CCommitTask.Unmarshal(rawData);
    if (Number(client_message.agCoinTask) === 1) { await require('../../../data/common/Activity/DreamSpiral').CommitTask(socket, client_message.taskid); return; } // поручения Dream Maelstrom
    const T = require('../../../data/common/Progress/Tasks');
    const WB = require('../../../data/common/Activity/BossRush');
    if (require('../../../data/common/Activity/ChronoGifts').IsTask(client_message.taskid)) await require('../../../data/common/Activity/ChronoGifts').CommitTask(socket, client_message.taskid); // задания Chrono Gifts
    else if (WB.IsWeekBossTask(client_message.taskid)) await WB.CommitTask(socket, client_message.taskid); // достижения Evil Return - Rebirth
    else if (require('../../../data/common/User/Achievement').IsAchievement(client_message.taskid)) await require('../../../data/common/User/Achievement').Commit(socket, client_message.taskid); // достижения (Achievements)
    else if (require('../../../data/common/User/DailyTasks').IsDailyTask(client_message.taskid)) await require('../../../data/common/User/DailyTasks').Commit(socket, client_message.taskid); // ежедневные
    else if (T.IsStoryTask(client_message.taskid)) await T.Commit(socket, client_message.taskid);
    else console.log(`[Задание] ccommittask ${client_message.taskid}: это задание сервер пока не ведёт`);
};
