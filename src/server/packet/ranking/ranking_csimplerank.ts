import P from '../../../data/def/ranking/csimplerank';
// Простой рейтинг (ranking.csimplerank): тип 10 — Budding Fortune (Activity/SpringFestival.ts)
export default async function (socket: any, rawData: Buffer) {
    const { rankType, rankId } = P.Unmarshal(rawData);
    const SF = require('../../../data/common/Activity/SpringFestival');
    if (Number(rankType) === SF.RANK_TYPE) SF.SendRanking(socket, Number(rankId));
    else console.log(`[Рейтинг] csimplerank ${rankType}: не поддерживается`);
}
