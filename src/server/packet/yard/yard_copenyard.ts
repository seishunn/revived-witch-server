import { CmdID } from '../../../data/CmdID';
import SOpenYard from '../../../data/def/yard/sopenyard';
import SCancelLoading from '../../../data/def/notify/scancelloading';
import { SendYardInfo, YARD_SCENE } from '../../../data/common/Yard/Yard';

// Вход во двор ведьмы: данные двора, команда загрузить сцену двора
// и «запрос выполнен» — без него у игры висит значок ожидания
export default async function(socket: any, rawData: Buffer) {
    SendYardInfo(socket);
    socket.send(CmdID.yard.sopenyard, SOpenYard.Marshal({ sceneId: YARD_SCENE }));
    socket.send(CmdID.notify.scancelloading, SCancelLoading.Marshal({ protocolType: CmdID.yard.copenyard }));
};
