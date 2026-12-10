import CSendPartyMsg from '../../../data/def/chat/csendpartymsg';
import { Chat } from '../../../data/common/Guild/Guild';

// Сообщение в чат гильдии: всем участникам в сети ssendpartymsg (Guild/Guild.ts)
export default async function(socket: any, rawData: Buffer) {
    const { partyId, msg, hyperlinks } = CSendPartyMsg.Unmarshal(rawData);
    Chat(socket, Number(partyId), msg, hyperlinks || []);
};
