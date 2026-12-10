import CStartAutoExplore from '../../../data/def/battle/cstartautoexplore';

// «Start Adventure» в автоисследовании (AutoExplore.ts)
export default async function (socket: any, rawData: Buffer) {
  const { zoneId, dungeonType } = CStartAutoExplore.Unmarshal(rawData);
  require('../../../data/common/Battle/AutoExplore').OnStart(socket, zoneId, dungeonType);
}
