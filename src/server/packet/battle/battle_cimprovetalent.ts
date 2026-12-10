// Evil Return - Rebirth: открыть талант (data/common/Activity/BossRush.ts)
import CImproveTalent from '../../../data/def/battle/cimprovetalent';

export default async function (socket: any, rawData: Buffer) {
    const { unlockNode } = CImproveTalent.Unmarshal(rawData);
    require('../../../data/common/Activity/BossRush').ImproveTalent(socket, Number(unlockNode));
}
