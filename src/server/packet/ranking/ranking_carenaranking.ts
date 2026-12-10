// Chronospace Breach (арена) — data/common/Activity/Arena.ts
import C from '../../../data/def/ranking/carenaranking';

export default async function (socket: any, rawData: Buffer) {
    const m: any = C.Unmarshal(rawData);
    await require('../../../data/common/Activity/Arena').Ranking(socket, Number(m.index));
}
