import { CmdID } from '../../../data/CmdID';

import CTransaction from '../../../data/def/battle/ctransaction';
import STransaction from '../../../data/def/battle/stransaction';

import CDungeonSelectMainline from '../../../data/excel/dungeonselect/cdungeonselectmainline.json';
import CBoxConfig from '../../../data/excel/sceneinteractive/cboxconfig.json';

export default async function (socket: any, rawData: Buffer) {
  const client_message = CTransaction.Unmarshal(rawData);

  socket.send( CmdID.battle.stransaction ,
    STransaction.Marshal({
        kind:client_message.kind,
        value:client_message.value,
    })
  );

  // kind 2 — начался разговор с NPC: NPC может выдать задание сразу (ServerEvents.ts)
  if (client_message.kind === 2) require('../../../data/common/Progress/ServerEvents').OnNpcTalkStart(socket, client_message.value);

  // kind 1 — началась сценка этажа: задания, которые выдаются поверх неё (Tasks.ts, begin)
  if (client_message.kind === 1) require('../../../data/common/Progress/Tasks').OnEventStarted(socket, client_message.value);

  socket.openEvent = Number(client_message.kind) === 1 ? Number(client_message.value) : 0; // сценка идёт (DungeonEvents.ts, CloseOnJump)

  const dungeonInfo = socket.userData?.BattleInfo?.DungeonInfo;
  if (dungeonInfo) dungeonInfo.reconnect={
    kind:client_message.kind,
    value:client_message.value,
  }
}


