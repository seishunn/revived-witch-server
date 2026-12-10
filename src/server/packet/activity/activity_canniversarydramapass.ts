// Halloween Carnival: первая сценка события просмотрена (кнопка Go) — Activity/Halloween.ts
export default async function (socket: any, rawData: Buffer) {
    require('../../../data/common/Activity/Halloween').FirstDramaPassed(socket);
}
