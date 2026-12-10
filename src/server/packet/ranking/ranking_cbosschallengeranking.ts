// Evil Return: рейтинг по боссу (data/common/Activity/BossRush.ts)
import CBossChallengeRanking from '../../../data/def/ranking/cbosschallengeranking';

export default async function (socket: any, rawData: Buffer) {
    const { id } = CBossChallengeRanking.Unmarshal(rawData);
    require('../../../data/common/Activity/BossRush').RushRank(socket, Number(id));
}
