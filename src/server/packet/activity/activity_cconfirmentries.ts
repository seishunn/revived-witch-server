// Path Not Taken: выбранные условия перед боем — счёт бонусов и баффы (data/common/Activity/UndecidedRoad.ts)
import CConfirmEntries from '../../../data/def/activity/cconfirmentries';

export default async function (socket: any, rawData: Buffer) {
    const { battleType, battleId, entries } = CConfirmEntries.Unmarshal(rawData);
    require('../../../data/common/Activity/UndecidedRoad').ConfirmEntries(socket, Number(battleType), Number(battleId), [...(entries || [])]);
}
