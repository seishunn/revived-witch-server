// Budding Fortune: «Fortune» (клиент спрашивает, когда отсчёт до следующей дошёл до 0) — Activity/SpringFestival.ts
export default async function (socket: any, _rawData: Buffer) {
    require('../../../data/common/Activity/SpringFestival').SendSpirit(socket);
}
