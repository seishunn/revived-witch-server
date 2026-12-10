import Cleaveparty from '../../../data/def/party/cleaveparty';
import { LeaveParty } from '../../../data/common/Guild/Guild';

// Выйти из гильдии (Guild/Guild.ts)
export default async function(socket: any, rawData: Buffer) {
    const { partyId } = Cleaveparty.Unmarshal(rawData) as any;
    LeaveParty(socket, Number(partyId));
};
