import { SendChat } from '../../../data/common/Friends/WorldChat';
import CSendChatMsg from '../../../data/def/chat/csendchatmsg';

export default function (socket: any, rawData: Buffer) {
    SendChat(socket, CSendChatMsg.Unmarshal(rawData));
}
