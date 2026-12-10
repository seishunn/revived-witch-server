import CReceiveDungeonPointAward from '../../../data/def/battle/creceivedungeonpointaward';

// Награда за исследование этажа (все сундуки открыты) — data/common/Progress/Exploration.ts
export default async function (socket: any, rawData: Buffer) {
    const { id } = CReceiveDungeonPointAward.Unmarshal(rawData);
    await require('../../../data/common/Progress/Exploration').ReceivePoint(socket, id);
}
