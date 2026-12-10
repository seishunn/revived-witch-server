import Ccheckpartyinfo from '../../../data/def/party/ccheckpartyinfo';
import { CheckInfo } from '../../../data/common/Guild/Guild';

// Подробности чужой гильдии (Guild/Guild.ts)
export default async function(socket: any, rawData: Buffer) {
    const { partyId } = Ccheckpartyinfo.Unmarshal(rawData) as any;
    CheckInfo(socket, Number(partyId));
};
