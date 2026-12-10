import { CmdID } from '../../../data/CmdID';
import { UserData } from '../../../db/UserData';

import CRecordProcedure from '../../../data/def/user/crecordprocedure';
import SRecordProcedure from '../../../data/def/user/srecordprocedure';

export default async function(socket:any, rawData:Buffer) { 
    const User = new UserData(socket.userData);
    const client_message= CRecordProcedure.Unmarshal(rawData);

    socket.send( CmdID.user.srecordprocedure ,
        SRecordProcedure.Marshal({
            procedure:client_message.procedure
        })
    );
    
    const procs = User.PlayerInfo.UserInfo.procedures;
    if (!procs.some(([id]) => id === client_message.procedure)) procs.push([client_message.procedure,1]);
    // обучение 15 пройдено самим игроком — при входе его не убирать (user_center.ts)
    if (client_message.procedure === 15) (User.PlayerInfo.UserInfo as any).guide15Real = 1;

    socket.userData = User;
    // Evil Return показан (обучение 23) — его отметка BOSS_RUSH тоже пройдена (сама игра её не ставит)
    if (Number(client_message.procedure) === 23) await require('../../../data/common/Guide/FinishGuide').default(socket, 14);
};

