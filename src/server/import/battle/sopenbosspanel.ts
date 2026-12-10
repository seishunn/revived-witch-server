// Evil Return: список открытых боссов при входе (data/common/Activity/BossRush.ts)
export default async function (socket: any) {
    require('../../../data/common/Activity/BossRush').OpenRushPanel(socket);
}
