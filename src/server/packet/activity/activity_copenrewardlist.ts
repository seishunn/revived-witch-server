// Path Not Taken: награды за общий счёт сезона (data/common/Activity/UndecidedRoad.ts)
export default async function (socket: any, _rawData: Buffer) {
    require('../../../data/common/Activity/UndecidedRoad').RewardList(socket);
}
