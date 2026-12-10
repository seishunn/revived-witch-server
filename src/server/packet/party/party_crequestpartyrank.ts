import Crequestpartyrank from '../../../data/def/party/crequestpartyrank';
import { Rank } from '../../../data/common/Guild/Guild';

// Рейтинг гильдий (Guild/Guild.ts)
export default async function(socket: any, rawData: Buffer) {
    Crequestpartyrank.Unmarshal(rawData);
    Rank(socket);
};
