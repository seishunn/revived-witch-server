import CRoleMove from '../../../data/def/battle/crolemove';
import { UserData } from '../../../db/UserData';

export default async function (socket: any, rawData: Buffer) {
  const User = new UserData(socket.userData);
  //解析客户端消息
  const client_message = CRoleMove.Unmarshal(rawData);

  //更新角色位置信息
  User.BattleInfo.DungeonInfo.point = {
      x: client_message.position.x, // x坐标
      y: client_message.position.y, // y坐标
      dir: client_message.position.dir, // 方向
  };

  // для панели: где сейчас ведьма («Карта этажа» → «Поставить туда, где ведьма»)
  socket.lastMove = { scene: Number(client_message.sceneid), x: Math.round(Number(client_message.position.x)), z: Math.round(Number(client_message.position.y)) };
  console.log(client_message)
  // сюжетные события, которые игра сама не запускает (кот на 1-2) — DungeonEvents.ts
  require('../../../data/common/Progress/DungeonEvents').SendForcedEvents(socket, client_message.sceneid);
  // события, которые запускает сервер (eventType 8/9, например проход у зеркала на 1-4) — ServerEvents.ts
  require('../../../data/common/Progress/ServerEvents').OnServerMove(socket, client_message.sceneid, client_message.position.x, client_message.position.y);
  // проход после сюжетного боя (1-4: зеркало-портал к выходу) — ZoneAutoComplete.ts
  require('../../../data/common/Progress/ZoneAutoComplete').OnPassageMove(socket, client_message.sceneid);
  require('../../../data/common/Progress/ZoneAutoComplete').OnWorldEndMove(socket, client_message.sceneid).catch((e: any) => console.log('[Проход] ошибка', e));
  // задания «дойти до места» (gridpos) — Tasks.ts
  require('../../../data/common/Progress/Tasks').OnMove(socket, client_message.sceneid, [Math.round(Number(client_message.position.x)), Math.round(Number(client_message.position.y))]);
}
