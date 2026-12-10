import CActivityDramaPassed from '../../../data/def/activity/cactivitydramapassed';

// Сценка до (1) / после (2) боя события просмотрена. Сейчас — Halloween Carnival (40001), Activity/Halloween.ts
export default async function (socket: any, rawData: Buffer) {
    const { dramaType, activity, battleID } = CActivityDramaPassed.Unmarshal(rawData);
    const H = require('../../../data/common/Activity/Halloween');
    // клиент иногда шлёт activity = 0 (sgetactivitybattlelist.lua), поэтому смотрим и на номер этапа
    const SM = require('../../../data/common/Activity/StarMirage');
    if (Number(activity) === H.ACTIVITY_ID || H.BattleOf(battleID)) H.DramaPassed(socket, Number(dramaType), Number(battleID));
    else if (SM.VariantOfLevel(battleID)) SM.DramaPassed(socket, Number(dramaType), Number(battleID)); // Phantom Mirror of Stars
    else console.log(`[События] сценка ${dramaType} боя ${battleID} события ${activity} — событие не поддерживается`);
}
