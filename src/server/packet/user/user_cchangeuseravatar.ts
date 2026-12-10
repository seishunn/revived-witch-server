import { CmdID } from '../../../data/CmdID';
import CChangeUserAvatar from '../../../data/def/user/cchangeuseravatar';
import SChangeUserAvatar from '../../../data/def/user/schangeuseravatar';
import { IsAvatar } from '../../../data/common/User/Heads';

// Сменить аватар игрока
export default async function(socket: any, rawData: Buffer) {
    const { avatarId } = CChangeUserAvatar.Unmarshal(rawData);
    if (!IsAvatar(avatarId)) { console.log(`[аватар] нет аватара ${avatarId}`); return; }
    socket.userData.PlayerInfo.UserInfo.avatarId = avatarId;
    socket.send(CmdID.user.schangeuseravatar, SChangeUserAvatar.Marshal({ avatarId }));
};
