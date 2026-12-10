// Evil Return - Rebirth: окно босса недели (data/common/Activity/BossRush.ts)
export default async function (socket: any, _rawData: Buffer) {
    require('../../../data/common/Activity/BossRush').SendWeekTime(socket);
    require('../../../data/common/Activity/BossRush').OpenWeekPanel(socket);
}
