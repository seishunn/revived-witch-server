import Cpartydonate from '../../../data/def/party/cpartydonate';
import { Donate } from '../../../data/common/Guild/Guild';

// Пожертвовать предметы (Guild/Guild.ts)
export default async function(socket: any, rawData: Buffer) {
    const { partyId, donateItems } = Cpartydonate.Unmarshal(rawData) as any;
    await Donate(socket, Number(partyId), donateItems as any);
};
