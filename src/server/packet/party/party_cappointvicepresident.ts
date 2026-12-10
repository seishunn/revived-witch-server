import Cappointvicepresident from '../../../data/def/party/cappointvicepresident';
import { Appoint } from '../../../data/common/Guild/Guild';

// Назначить (1) / снять (0) Вице-лидера (Guild/Guild.ts)
export default async function(socket: any, rawData: Buffer) {
    const { partyId, userId, operate } = Cappointvicepresident.Unmarshal(rawData) as any;
    Appoint(socket, Number(partyId), Number(userId), 2, operate === 1);
};
