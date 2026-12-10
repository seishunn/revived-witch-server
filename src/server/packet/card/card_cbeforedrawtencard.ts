// «1st Limited Edition»: десятка на пробу (data/common/Gacha/NewbieDraw.ts)
export default async function (socket: any, _rawData: Buffer) {
    require('../../../data/common/Gacha/NewbieDraw').Before(socket);
}
