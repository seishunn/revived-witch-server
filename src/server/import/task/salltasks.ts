import { CmdID } from '../../../data/CmdID';
import {UserData} from '../../../db/UserData';
import SAllTasks from '../../../data/def/task/salltasks';

// Все задания при входе в игру. Сюжетные (журнал) — Tasks.ts: при входе сервер выдаёт начальные задания
// и засчитывает уже пройденное, затем шлёт те, награда за которые ещё не получена.
export default async function(socket:any) { 
  const User = new UserData(socket.userData);
  // сюжетные предметы, которые игрок видел до того, как сервер начал их выдавать (Pot от гусеницы) — StoryItems.ts
  try { await require('../../../data/common/Progress/StoryItems').GrantPassed(socket); } catch (e) { console.error(e); }
  let story = { majorTasks: [] as any[], branchTasks: [] as any[] };
  try { story = require('../../../data/common/Progress/Tasks').AllTaskBeans(socket.userData); } catch (e) { console.error(e); }

  // достижения Evil Return - Rebirth (задания типа 16) — data/common/Activity/BossRush.ts
  let weekBossTasks: any[] = [];
  try { const WB = require('../../../data/common/Activity/BossRush'); weekBossTasks = WB.TaskBeans(socket.userData); WB.RememberTasks(socket); } catch (e) { console.error(e); }

  // достижения (Achievements) — data/common/User/Achievement.ts; без них окно достижений зависает
  let achieveTasks: any[] = [];
  try { const A = require('../../../data/common/User/Achievement'); achieveTasks = A.TaskBeans(socket.userData); A.Remember(socket); } catch (e) { console.error(e); }

  socket.send( CmdID.task.salltasks ,
    SAllTasks.Marshal({ ...User.PlayerInfo.TaskInfo, majorTasks: story.majorTasks, branchTasks: story.branchTasks, weekBossTasks, achieveTasks })
  );
  // дальше изменения заданий — сразу в игру (saccepttask / srefreshtask)
  socket.tasksSent = true;
}
