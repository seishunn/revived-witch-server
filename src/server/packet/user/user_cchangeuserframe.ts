import { CmdID } from '../../../data/CmdID';
import CChangeUserFrame from '../../../data/def/user/cchangeuserframe';
import SChangeUserFrame from '../../../data/def/user/schangeuserframe';
import { IsFrame } from '../../../data/common/User/Heads';

// Сменить рамку аватара игрока
export default async function(socket: any, rawData: Buffer) {
    const { frameId } = CChangeUserFrame.Unmarshal(rawData);
    if (!IsFrame(frameId)) { console.log(`[аватар] нет рамки ${frameId}`); return; }
    socket.userData.PlayerInfo.UserInfo.frameId = frameId;
    socket.send(CmdID.user.schangeuserframe, SChangeUserFrame.Marshal({ frameId }));
};
