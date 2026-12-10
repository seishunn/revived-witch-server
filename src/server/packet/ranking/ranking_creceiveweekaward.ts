// Evil Return - Rebirth: награда за сложность (data/common/Activity/BossRush.ts)
import CReceiveWeekAward from '../../../data/def/ranking/creceiveweekaward';

export default async function (socket: any, rawData: Buffer) {
    const { id, stageId } = CReceiveWeekAward.Unmarshal(rawData);
    await require('../../../data/common/Activity/BossRush').WeekStageAward(socket, Number(id), Number(stageId));
}
