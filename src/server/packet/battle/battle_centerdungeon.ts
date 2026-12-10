import { CmdID } from '../../../data/CmdID';

import { UserData } from '../../../db/UserData';
import CEnterDungeon from '../../../data/def/battle/centerdungeon';
import DungeonType from '../../../data/bean/battle/dungeontype';
import SEnterDungeon from '../../import/battle/senterdungeon';

export default async function(socket:any,rawData:Buffer) { 
    const snap = require('../../../data/common/Dev/Snapshots').Capture(socket.userData); // автоточка: состояние до входа (Dev/Snapshots.ts)
    const User = new UserData(socket.userData);
    const client_message= CEnterDungeon.Unmarshal(rawData);

    User.BattleInfo.DungeonInfo.lineupId = client_message.lineupId;
    // вход на этаж из списка — монстры снова на месте
    socket.defeatedMonsters = new Set<number>();
    require('../../../data/common/Progress/FloorLoot').Reset(socket);
    require('../../../data/common/Progress/RandomItems').Reset(socket); // жилы маны снова полные // «Трофеи» нового этажа — с нуля
    
    // Intangible Memory: id — этап истории, у него своя сцена (Progress/SideQuest.ts)
    const SQ = require('../../../data/common/Progress/SideQuest');
    let sceneId = client_message.id;
    if (Number(client_message.dungeonType) === SQ.DUNGEON_TYPE && SQ.SceneOfStage(client_message.id)) {
        if (!SQ.Enter(socket, client_message.id)) console.log(`[Intangible Memory] этап ${client_message.id} закрыт`);
        sceneId = SQ.SceneOfStage(client_message.id);
    }
    await SEnterDungeon(socket, sceneId);
    require('../../../data/common/Dev/Snapshots').AutoSave(socket, snap, socket.userData?.BattleInfo?.DungeonInfo?.id);
};
