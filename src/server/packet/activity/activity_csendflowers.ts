import CSendFlowers from '../../../data/def/activity/csendflowers';
import { SendFlowers } from '../../../data/common/Activity/Lunia';

// «Popularity Contest»: отдать букеты одной из сторон
export default async function(socket: any, rawData: Buffer) {
    const { rewardType, num } = CSendFlowers.Unmarshal(rawData);
    const err = await SendFlowers(socket, Number(rewardType), Number(num));
    if (err) console.log(`[Луния] ${err}`);
};
