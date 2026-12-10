// Halloween Carnival: окно «Припасы» / таймер клиента — список припасов дня (Activity/Halloween.ts)
export default async function (socket: any, rawData: Buffer) {
    require('../../../data/common/Activity/Halloween').SendSupply(socket);
}
