import P from '../../../data/def/activity/cgetspringredpacket';
// Budding Fortune: красный конверт — Activity/SpringFestival.ts
export default async function (socket: any, rawData: Buffer) {
    const { redPacketType } = P.Unmarshal(rawData);
    await require('../../../data/common/Activity/SpringFestival').GetRedPacket(socket, Number(redPacketType));
}
