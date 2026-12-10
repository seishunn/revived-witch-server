import { CmdID } from '../../../data/CmdID';
import SSendHeadInfo from '../../../data/def/user/ssendheadinfo';
import { HeadInfo } from '../../../data/common/User/Heads';

// Список аватаров и рамок игрока: что открыто, см. Heads.ts
export default async function(socket:any) {
    SSendHeadInfo.DefaultData.avatars = []; SSendHeadInfo.DefaultData.frames = [];
    socket.send(CmdID.user.ssendheadinfo, SSendHeadInfo.Marshal(HeadInfo(socket.userData)));
}
