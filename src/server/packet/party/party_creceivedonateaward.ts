import Creceivedonateaward from '../../../data/def/party/creceivedonateaward';
import { ReceiveDonateAward } from '../../../data/common/Guild/Guild';

// Забрать награду за прогресс пожертвований (Guild/Guild.ts)
export default async function(socket: any, rawData: Buffer) {
    const { partyId, awardId } = Creceivedonateaward.Unmarshal(rawData) as any;
    await ReceiveDonateAward(socket, Number(partyId), awardId);
};
