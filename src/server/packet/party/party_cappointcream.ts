import Cappointcream from '../../../data/def/party/cappointcream';
import { Appoint } from '../../../data/common/Guild/Guild';

// Назначить (1) / снять (0) Элиту (Guild/Guild.ts)
export default async function(socket: any, rawData: Buffer) {
    const { partyId, userId, operate } = Cappointcream.Unmarshal(rawData) as any;
    Appoint(socket, Number(partyId), Number(userId), 3, operate === 1);
};
