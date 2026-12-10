import { CmdID } from '../../../data/CmdID';

import COpenDungeonBox from '../../../data/def/battle/copendungeonbox';
import SOpenDungeonBox from '../../../data/def/battle/sopendungeonbox';


import CDungeonSelectMainline from '../../../data/excel/dungeonselect/cdungeonselectmainline.json';
import CBoxConfig from '../../../data/excel/sceneinteractive/cboxconfig.json';
import ItemInfo from '../../../data/bean/item/beans/iteminfo';
import AddItem from '../../../data/common/Item/AddItem';

export default async function (socket: any, rawData: Buffer) {
  const client_message = COpenDungeonBox.Unmarshal(rawData);

  // Сундук открывается один раз навсегда (Exploration.ts): повторно — пустой.
  const Exploration = require('../../../data/common/Progress/Exploration');
  const first = !Exploration.BoxExists(client_message.boxId) || Exploration.MarkOpened(socket.userData, client_message.boxId);
  // что в сундуке — вкладка «Награды» в панели (по умолчанию — из таблицы этажа). Раньше: 1000 алмазов в каждом.
  const items = !first ? [] : [...require('../../../data/common/Battle/Rewards').ChestItems(client_message.boxId),
    // сюжетный предмет из этого сундука (например сборник песен Солейля) — StoryItems.ts
    ...require('../../../data/common/Progress/StoryItems').BoxItems(socket.userData, client_message.boxId)];
  // без окна «Получено» (sreceiveitems): сундук сам показывает предметы всплывающим списком из sopendungeonbox,
  // и можно идти дальше — как в оригинале. Раньше всплывало окно, которое надо было закрывать нажатием.
  const {AddItemInfos} = items.length ? await AddItem(socket, items, true) : { AddItemInfos: [] as any[] };
  require('../../../data/common/Progress/FloorLoot').Add(socket, items, AddItemInfos); // в «Трофеи» этажа
  require('../../../data/common/Progress/FloorLoot').Record(socket, 1, AddItemInfos.filter((i: any) => Number(i.itemtype) === 1 && i.id != 35001 && i.id != 35002).map((i: any) => [i.id, i.number]).concat(items.filter(([id]: any) => id === 35001 || id === 35002)));
  console.log(`[Награда] сундук ${client_message.boxId}: ${JSON.stringify(items)}`);

  socket.send( CmdID.battle.sopendungeonbox ,
    SOpenDungeonBox.Marshal({
        boxId:client_message.boxId,
        items:AddItemInfos
    })
  );
  // достижение «Сборщик сундуков» — сразу у сундука (раньше плашка ждала следующей проверки, например конца боя);
  // пустой сундук, открытый повторно, не считается
  if (first) {
    const Achievement = require('../../../data/common/User/Achievement');
    try { Achievement.Count(socket.userData, 'chests'); Achievement.Check(socket); } catch (e) { console.error(e); }
  }
}


