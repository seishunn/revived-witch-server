// Автоисследование закончено без возврата в город (AutoExplore.ts)
export default async function (socket: any, rawData: Buffer) {
  require('../../../data/common/Battle/AutoExplore').OnFinishWithoutBack(socket);
}
