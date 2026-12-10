import Cdealmemberapply from '../../../data/def/party/cdealmemberapply';
import { DealApply } from '../../../data/common/Guild/Guild';

// Принять (1) / отклонить (0) заявку (Guild/Guild.ts)
export default async function(socket: any, rawData: Buffer) {
    const { partyId, userId, operate } = Cdealmemberapply.Unmarshal(rawData) as any;
    DealApply(socket, Number(partyId), Number(userId), operate === 1);
};
