import { CmdID } from '../../../data/CmdID';
import SResSpirit from '../../../data/def/item/sresspirit';
import { UpdateSpirit } from '../../../data/common/Spirit/Spirit';

export default async function(socket:any) {
    const userData = socket.userData;
    const left = UpdateSpirit(userData);
    const info = userData.PlayerInfo.SpiritInfo;

    socket.send(CmdID.item.sresspirit, SResSpirit.Marshal({
        spirit: info.spirit,
        strengthLimit: Number(userData.PlayerInfo.UserInfo?.strengthLimit) || 0,
        leftTime: BigInt(left),          // мс до следующей единицы энергии
        recoverTimes: info.recoverTimes || [],
    }))
    require('../../../data/common/Activity/Halloween').SyncDraw(socket); // задания «потратить энергию» (Halloween Carnival)
    require('../../../data/common/Activity/SummerBreeze').Sync(socket); // и Summer Breeze
    require('../../../data/common/Activity/TaskShop').Sync(socket); // и Autumn Harvest
}
