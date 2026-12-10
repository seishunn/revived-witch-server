// Evil Return - Rebirth: таланты (Development) — data/common/Activity/BossRush.ts
export default async function (socket: any, _rawData: Buffer) {
    require('../../../data/common/Activity/BossRush').SendTalents(socket);
}
