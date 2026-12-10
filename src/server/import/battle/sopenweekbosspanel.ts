// Evil Return - Rebirth: босс недели при входе (data/common/Activity/BossRush.ts)
export default async function (socket: any) {
    require('../../../data/common/Activity/BossRush').OpenWeekPanel(socket);
}
