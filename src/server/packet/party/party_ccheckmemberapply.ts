import Ccheckmemberapply from '../../../data/def/party/ccheckmemberapply';
import { CheckApplies } from '../../../data/common/Guild/Guild';

// Список заявок (Guild/Guild.ts)
export default async function(socket: any, rawData: Buffer) {
    const { partyId } = Ccheckmemberapply.Unmarshal(rawData) as any;
    CheckApplies(socket, Number(partyId));
};
