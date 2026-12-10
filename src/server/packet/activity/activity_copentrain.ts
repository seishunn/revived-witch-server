// Path Not Taken: тренировка — боссы текущего сезона (data/common/Activity/UndecidedRoad.ts)
export default async function (socket: any, _rawData: Buffer) {
    require('../../../data/common/Activity/UndecidedRoad').OpenTrain(socket);
}
