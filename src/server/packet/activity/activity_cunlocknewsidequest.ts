import { CmdID } from '../../../data/CmdID';
import CUnlockNewSideQuest from '../../../data/def/activity/cunlocknewsidequest';
import SUnlockNewSideQuest from '../../../data/def/activity/sunlocknewsidequest';

// Intangible Memory: открыть историю за Broken Segment (Progress/SideQuest.ts). Раньше сервер отвечал «готово»,
// ничего не открывая: игра ждёт supdatesidequestdungeon
export default async function(socket:any, rawData:Buffer) {
    const { unlockDungeonID } = CUnlockNewSideQuest.Unmarshal(rawData);
    const ok = await require('../../../data/common/Progress/SideQuest').Unlock(socket, unlockDungeonID);
    socket.send(CmdID.activity.sunlocknewsidequest, SUnlockNewSideQuest.Marshal({ result: ok ? 1 : 0 }));
};
