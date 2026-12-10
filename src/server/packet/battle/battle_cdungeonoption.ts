import { CmdID } from '../../../data/CmdID';

import CDungeonOption from '../../../data/def/battle/cdungeonoption';
import SDungeonOption from '../../../data/def/battle/sdungeonoption';

export default async function (socket: any, rawData: Buffer) {
  const client_message = CDungeonOption.Unmarshal(rawData);
  // зеркало на 1-4 после победы — завершить этаж вместо повторного боя (ZoneAutoComplete.ts)
  if (await require('../../../data/common/Progress/ZoneAutoComplete').OnPassageOption(socket, client_message.optionId)) return;

  // объект, который показывал сервер, использован — больше не показывать (SceneObjects.ts)
  require('../../../data/common/Progress/SceneObjects').OnOption(socket, client_message.optionId);
  // Happy Birthday: ингредиент дня на этаже — задание выполнено (Activity/Birthday.ts)
  await require('../../../data/common/Activity/Birthday').OnOption(socket, client_message.optionId);
  // объект может дать сюжетный предмет (окно «Получен предмет» игра покажет сама) — StoryItems.ts
  await require('../../../data/common/Progress/StoryItems').OnOption(socket, client_message.optionId);

  socket.send( CmdID.battle.sdungeonoption ,
    SDungeonOption.Marshal({
        optionId: client_message.optionId,
        items:[]
    })
  );
}


