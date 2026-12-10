// Задания событий: task.cactivitytasks { activityID } -> sactivitytasks, task.ccommitactivitytask -> srefreshactivitytask.
// Один протокол на все события, номер — CActivityTasks: 1 SEVEN_DAYS, 2 JIGSAW_PUZZLE, 3 HALLOWEEN (2021, не EN),
// 4 DOUBLE_ELEVEN, 5 BIRTH_DAY, 6 BACK_PLAYER, 7 CHILDREN_DAY (Summer Breeze), 8 ANNIVERSARY и 9 ANNIVERSARY_DRAW
// (Halloween Carnival), 10 TASK_SHOP (Autumn Harvest). JIGSAW_PUZZLE — Activity/Puzzle.ts, BIRTH_DAY — Activity/Birthday.ts, DOUBLE_ELEVEN — Activity/DoubleEleven.ts. Каждое событие регистрирует здесь свои задания.
import { CmdID } from '../../CmdID';

type Handler = { send: (socket: any) => void; commit: (socket: any, taskId: number) => Promise<void> | void; accept?: (socket: any, taskId: number) => void };

function Handlers(): Record<number, Handler> {
    return { ...require('./Halloween').TaskHandlers, ...require('./SummerBreeze').TaskHandlers, ...require('./TaskShop').TaskHandlers, ...require('./Puzzle').TaskHandlers, ...require('./Birthday').TaskHandlers, ...require('./DoubleEleven').TaskHandlers };
}

export function Send(socket: any, activityID: number) {
    const h = Handlers()[activityID];
    if (h) { h.send(socket); return; }
    // событие ещё не сделано: пустой список, чтобы окно не ждало ответа
    console.log(`[Задания событий] ${activityID}: событие не поддерживается — пустой список`);
    const P = require('../../def/task/sactivitytasks').default;
    P.DefaultData.activityTasks = [];
    socket.send(CmdID.task.sactivitytasks, P.Marshal({ activityID, activityTasks: [], refresh: 1 }));
}

// Взять задание события (task.cacceptactivitytask) — есть только у Happy Birthday (5)
export function Accept(socket: any, activityID: number, taskId: number) {
    const h = Handlers()[activityID];
    if (h?.accept) h.accept(socket, taskId);
    else { console.log(`[Задания событий] взять ${taskId} события ${activityID}: не поддерживается`); if (h) h.send(socket); }
}

export async function Commit(socket: any, activityID: number, taskId: number) {
    const h = Handlers()[activityID];
    if (h) await h.commit(socket, taskId);
    else console.log(`[Задания событий] сдать ${taskId} события ${activityID}: событие не поддерживается`);
}
