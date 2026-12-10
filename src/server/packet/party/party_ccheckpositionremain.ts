import Ccheckpositionremain from '../../../data/def/party/ccheckpositionremain';
import { PositionRemain } from '../../../data/common/Guild/Guild';

// Сколько уже Вице-лидеров и Элиты (Guild/Guild.ts)
export default async function(socket: any, rawData: Buffer) {
    const { partyId } = Ccheckpositionremain.Unmarshal(rawData) as any;
    PositionRemain(socket, Number(partyId));
};
