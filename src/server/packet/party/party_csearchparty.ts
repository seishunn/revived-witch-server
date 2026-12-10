import Csearchparty from '../../../data/def/party/csearchparty';
import { Search } from '../../../data/common/Guild/Guild';

// Поиск гильдий / «Обновить» (Guild/Guild.ts)
export default async function(socket: any, rawData: Buffer) {
    const { partyId, excludePartyIds } = Csearchparty.Unmarshal(rawData) as any;
    Search(socket, Number(partyId), excludePartyIds.map(Number));
};
