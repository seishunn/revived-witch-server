import Ccheckpartymemberinfo from '../../../data/def/party/ccheckpartymemberinfo';
import { CheckMembers } from '../../../data/common/Guild/Guild';

// Member Info — список участников (Guild/Guild.ts)
export default async function(socket: any, rawData: Buffer) {
    const { partyId } = Ccheckpartymemberinfo.Unmarshal(rawData) as any;
    CheckMembers(socket, Number(partyId));
};
