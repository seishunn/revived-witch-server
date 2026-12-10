import { CmdID } from '../../../data/CmdID';
import SActiveBanners from '../../../data/def/activity/sactivebanners';
import { ActiveList } from '../../../data/common/Activity/Events';

// Какие события идут и когда начнутся/закончатся — настраивается в панели (вкладка «События»)
export default async function(socket:any) { 
    SActiveBanners.DefaultData.activities = [];
    socket.send(CmdID.activity.sactivebanners, SActiveBanners.Marshal({ activities: ActiveList(Date.now(), socket.userData) }));
}
