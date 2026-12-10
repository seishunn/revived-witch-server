import Cturnpresident from '../../../data/def/party/cturnpresident';
import { TurnPresident } from '../../../data/common/Guild/Guild';

// Передать должность Лидера (Guild/Guild.ts)
export default async function(socket: any, rawData: Buffer) {
    const { partyId, userId } = Cturnpresident.Unmarshal(rawData) as any;
    TurnPresident(socket, Number(partyId), Number(userId));
};
