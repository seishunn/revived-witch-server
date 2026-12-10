// Path Not Taken: записи (сезон — лучшие по боссам; отдельный босс — лучший и последний) — UndecidedRoad.ts
import CCheckChallengeRecord from '../../../data/def/activity/ccheckchallengerecord';

export default async function (socket: any, rawData: Buffer) {
    const { battleType, battleId } = CCheckChallengeRecord.Unmarshal(rawData);
    require('../../../data/common/Activity/UndecidedRoad').CheckRecord(socket, Number(battleType), Number(battleId));
}
