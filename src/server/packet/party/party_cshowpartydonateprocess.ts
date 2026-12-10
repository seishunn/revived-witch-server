import Cshowpartydonateprocess from '../../../data/def/party/cshowpartydonateprocess';
import { ShowDonate } from '../../../data/common/Guild/Guild';

// Окно пожертвований (Donation) (Guild/Guild.ts)
export default async function(socket: any, rawData: Buffer) {
    Cshowpartydonateprocess.Unmarshal(rawData);
    ShowDonate(socket);
};
