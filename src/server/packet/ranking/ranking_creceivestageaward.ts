// Evil Return: награда за сложность (data/common/Activity/BossRush.ts)
import CReceiveStageAward from '../../../data/def/ranking/creceivestageaward';

export default async function (socket: any, rawData: Buffer) {
    const { id, stageId } = CReceiveStageAward.Unmarshal(rawData);
    await require('../../../data/common/Activity/BossRush').RushStageAward(socket, Number(id), Number(stageId));
}
