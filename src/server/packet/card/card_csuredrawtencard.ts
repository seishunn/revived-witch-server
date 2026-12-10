// «1st Limited Edition»: «Confirm» — забрать последнюю десятку (data/common/Gacha/NewbieDraw.ts)
export default async function (socket: any, _rawData: Buffer) {
    await require('../../../data/common/Gacha/NewbieDraw').Confirm(socket);
}
