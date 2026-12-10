import CClickAutoExplore from '../../../data/def/battle/cclickautoexplore';

// Открыт выбор отряда для автоисследования — заполнить отряд 5001 прошлым отрядом этапа (AutoExplore.ts)
export default async function (socket: any, rawData: Buffer) {
  const { zoneId } = CClickAutoExplore.Unmarshal(rawData);
  require('../../../data/common/Battle/AutoExplore').OnClick(socket, zoneId);
}
