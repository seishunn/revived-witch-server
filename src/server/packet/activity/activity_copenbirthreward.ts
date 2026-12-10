import Def from '../../../data/def/activity/copenbirthreward';
import * as B from '../../../data/common/Activity/Birthday';

// Happy Birthday: открыть коробку дня (стоит ингредиент)
export default async function(socket: any, rawData: Buffer) {
    const p: any = Def.Unmarshal(rawData);
    await B.OpenReward(socket, Number(p.rewardId));
};
