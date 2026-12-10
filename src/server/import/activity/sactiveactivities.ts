import { CmdID } from '../../../data/CmdID';
import SActiveActivities from '../../../data/def/activity/sactiveactivities';
import { ActiveList } from '../../../data/common/Activity/Events';

// Какие события идут и когда начнутся/закончатся — настраивается в панели (вкладка «События»)
export default async function(socket:any) { 
    SActiveActivities.DefaultData.activities = [];
    socket.send(CmdID.activity.sactiveactivities, SActiveActivities.Marshal({ activities: ActiveList(Date.now(), socket.userData) }));
}
