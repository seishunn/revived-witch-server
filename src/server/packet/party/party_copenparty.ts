import Copenparty from '../../../data/def/party/copenparty';
import { Open } from '../../../data/common/Guild/Guild';

// Кнопка «Гильдия»: окно гильдии или поиск (Guild/Guild.ts)
export default async function(socket: any, rawData: Buffer) {
    Copenparty.Unmarshal(rawData);
    Open(socket);
};
