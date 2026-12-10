import Cgetholdpartyconsume from '../../../data/def/party/cgetholdpartyconsume';
import { HoldConsume } from '../../../data/common/Guild/Guild';

// Цена создания гильдии (Guild/Guild.ts)
export default async function(socket: any, rawData: Buffer) {
    Cgetholdpartyconsume.Unmarshal(rawData);
    HoldConsume(socket);
};
