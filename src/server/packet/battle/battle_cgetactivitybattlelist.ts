import CGetActivityBattleList from '../../../data/def/battle/cgetactivitybattlelist';

// Список этапов события (клиент просит по таймеру time2NextPeriod). Сейчас — Halloween Carnival (40001)
export default async function (socket: any, rawData: Buffer) {
    const { activityId } = CGetActivityBattleList.Unmarshal(rawData);
    const H = require('../../../data/common/Activity/Halloween');
    const SM = require('../../../data/common/Activity/StarMirage'), v = SM.VariantOf(activityId);
    if (Number(activityId) === H.ACTIVITY_ID) H.SendBattleList(socket);
    else if (v) SM.SendBattleList(socket, v); // Phantom Mirror of Stars (6001 / 47001)
    else console.log(`[События] список этапов события ${activityId} — событие не поддерживается`);
}
