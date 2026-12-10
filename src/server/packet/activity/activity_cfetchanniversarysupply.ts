import CFetchAnniversarySupply from '../../../data/def/activity/cfetchanniversarysupply';

// Halloween Carnival: забрать припасы (30 энергии) — Activity/Halloween.ts
export default async function (socket: any, rawData: Buffer) {
    const { supply } = CFetchAnniversarySupply.Unmarshal(rawData);
    await require('../../../data/common/Activity/Halloween').FetchSupply(socket, Number(supply));
}
