import { CmdID } from '../../../data/CmdID';
import {UserData} from '../../../db/UserData';
import SRecordGuide from '../../../data/def/user/srecordguide';

export default async function (socket: any, GuideID: number) {
    const User = new UserData(socket.userData);
    // запись обучения/истории: если уже есть (например 16 = 0) — обновить, а не добавлять вторую
    const guides = (User.PlayerInfo.UserInfo.guides ||= []);
    const g = guides.find(([id]: any) => Number(id) === Number(GuideID));
    if (g) g[1] = 1; else guides.push([GuideID, 1]);
    socket.send( CmdID.user.srecordguide ,
        SRecordGuide.Marshal({
            guide:GuideID,
        })
    );
    
    socket.userData=User;
    // история 2001 (mirror_1): Noble Lady отдала последний осколок зеркала (StoryItems.ts)
    await require('../Progress/StoryItems').OnGuideRecorded(socket, GuideID);
}