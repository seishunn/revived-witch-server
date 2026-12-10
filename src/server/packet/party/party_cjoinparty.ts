import Cjoinparty from '../../../data/def/party/cjoinparty';
import { Join } from '../../../data/common/Guild/Guild';

// Вступить / подать заявку (Guild/Guild.ts)
export default async function(socket: any, rawData: Buffer) {
    const { partyIdList } = Cjoinparty.Unmarshal(rawData) as any;
    Join(socket, partyIdList.map(Number));
};
