import CReceiveDungeonWorldAward from '../../../data/def/battle/creceivedungeonworldaward';

// Награда главы (все этажи главы пройдены) — data/common/Progress/Exploration.ts
export default async function (socket: any, rawData: Buffer) {
    const { id } = CReceiveDungeonWorldAward.Unmarshal(rawData);
    await require('../../../data/common/Progress/Exploration').ReceiveWorld(socket, id);
}
