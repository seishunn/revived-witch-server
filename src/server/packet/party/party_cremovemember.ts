import Cremovemember from '../../../data/def/party/cremovemember';
import { RemoveMember } from '../../../data/common/Guild/Guild';

// Исключить участника (Guild/Guild.ts)
export default async function(socket: any, rawData: Buffer) {
    const { partyId, userId } = Cremovemember.Unmarshal(rawData) as any;
    RemoveMember(socket, Number(partyId), Number(userId));
};
