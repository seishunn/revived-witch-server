// Path Not Taken: главное окно (data/common/Activity/UndecidedRoad.ts)
export default async function (socket: any, _rawData: Buffer) {
    require('../../../data/common/Activity/UndecidedRoad').Open(socket);
}
