// Chronospace Breach (арена) — data/common/Activity/Arena.ts
import C from '../../../data/def/battle/copenreward';

export default async function (socket: any, rawData: Buffer) {
    const m: any = C.Unmarshal(rawData);
    await require('../../../data/common/Activity/Arena').TakeReward(socket, Number(m.process));
}
