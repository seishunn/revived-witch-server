import Cdismissparty from '../../../data/def/party/cdismissparty';
import { Dismiss } from '../../../data/common/Guild/Guild';

// Роспуск через 24 часа (1) / отмена (0) (Guild/Guild.ts)
export default async function(socket: any, rawData: Buffer) {
    const { partyId, operate } = Cdismissparty.Unmarshal(rawData) as any;
    Dismiss(socket, Number(partyId), operate === 1);
};
