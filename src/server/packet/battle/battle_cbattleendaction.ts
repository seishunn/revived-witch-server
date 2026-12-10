import CBattleEndAction from '../../../data/def/battle/cbattleendaction';
import { ClearPendingBattle } from '../../../data/common/Progress/DungeonEvents';

// Игра получила сюжетный бой из senterdungeon (lastbattleid) и отметила его — больше не присылаем
export default async function (socket: any, rawData: Buffer) {
  const client_message = CBattleEndAction.Unmarshal(rawData);
  ClearPendingBattle(socket.userData, client_message.battleid);
}
