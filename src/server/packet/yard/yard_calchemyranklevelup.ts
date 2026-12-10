// Лаборатория: повысить ранг алхимии — data/common/Yard/Alchemy.ts
export default async function(socket: any, rawData: Buffer) {
    const err = require('../../../data/common/Yard/Alchemy').RankUp(socket);
    if (err) console.log(`[Алхимия] ранг: ${err}`);
};
