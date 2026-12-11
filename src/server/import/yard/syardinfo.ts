import { CmdID } from '../../../data/CmdID';
import { UserData } from '../../../db/UserData';
import SYardInfo  from '../../../data/def/yard/syardinfo';
import { B, GetYard, Level } from '../../../data/common/Yard/Yard';
import { MusicBean, SendRewards } from '../../../data/common/Yard/Music';
import { TrainRoomBean } from '../../../data/common/Yard/Training';

export default async function(socket:any) { 
    const User = new UserData(socket.userData);
    socket.send( CmdID.yard.syardinfo ,
        SYardInfo.Marshal({
            ...User.PlayerInfo.YardInfo,
            trainRoom: TrainRoomBean(socket.userData),
            music: MusicBean(socket, Level(GetYard(socket.userData), B.MUSIC)),
        })
    );
    SendRewards(socket);
}
