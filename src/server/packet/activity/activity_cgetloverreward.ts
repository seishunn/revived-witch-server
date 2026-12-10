import CGetLoverReward from '../../../data/def/activity/cgetloverreward';
import { GetChocoReward } from '../../../data/common/Activity/Lunia';

// «Gifts of Affection»: награда за число открытых историй
export default async function(socket: any, rawData: Buffer) {
    const { boxId } = CGetLoverReward.Unmarshal(rawData);
    const err = await GetChocoReward(socket, Number(boxId));
    if (err) console.log(`[Луния] ${err}`);
};
