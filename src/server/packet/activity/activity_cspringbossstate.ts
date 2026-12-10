// Budding Fortune: состояние частей босса, очки и место — Activity/SpringFestival.ts
export default async function (socket: any, _rawData: Buffer) {
    require('../../../data/common/Activity/SpringFestival').SendBossState(socket);
}
