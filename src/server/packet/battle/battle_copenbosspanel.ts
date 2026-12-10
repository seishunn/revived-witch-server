// Evil Return: список открытых боссов (data/common/Activity/BossRush.ts)
export default async function (socket: any, _rawData: Buffer) {
    require('../../../data/common/Activity/BossRush').OpenRushPanel(socket);
}
