import { CmdID } from '../../../data/CmdID';

import CRefreshCardUI from '../../../data/def/battle/cupdatefogareal';

export default async function(socket:any, rawData:Buffer) { 
    
    // списки в DefaultData общие — без сброса клетки копились бы между пакетами
    CRefreshCardUI.DefaultData.points = [];
    CRefreshCardUI.DefaultData.prePoints = [];
    const client_message= CRefreshCardUI.Unmarshal(rawData);

    require('../../../data/common/Progress/MiniMap').OnUpdate(socket.userData, client_message.sceneId, client_message.points, client_message.prePoints);
};

