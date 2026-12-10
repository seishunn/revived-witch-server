import CWatermelonChallengeRanking from '../../../data/def/ranking/cwatermelonchallengeranking';
import { SendRanking } from '../../../data/common/Activity/IsleAdventure';

// Isle Adventure: рейтинг урона по арбузу
export default async function(socket: any, rawData: Buffer) {
    const { id } = CWatermelonChallengeRanking.Unmarshal(rawData);
    SendRanking(socket, id);
};
