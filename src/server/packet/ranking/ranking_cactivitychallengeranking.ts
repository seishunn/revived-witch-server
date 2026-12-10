import CActivityChallengeRanking from '../../../data/def/ranking/cactivitychallengeranking';

// Рейтинг босса события: лучшая ступень «повтора» и время боя.
// Halloween Carnival (activity 40001) — Activity/Halloween.ts, Phantom Mirror of Stars — Activity/StarMirage.ts.
export default async function (socket: any, rawData: Buffer) {
    const { activity, id } = CActivityChallengeRanking.Unmarshal(rawData);
    const H = require('../../../data/common/Activity/Halloween');
    if (Number(activity) === H.ACTIVITY_ID) { H.Rank(socket, Number(id)); return; }
    require('../../../data/common/Activity/StarMirage').Rank(socket, Number(activity), Number(id));
}
