// Evil Return - Rebirth: рейтинг недели и тройка прошлой (data/common/Activity/BossRush.ts)
export default async function (socket: any, _rawData: Buffer) {
    require('../../../data/common/Activity/BossRush').WeekRank(socket);
}
