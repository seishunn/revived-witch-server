import CBuyInvestProgram from '../../../data/def/activity/cbuyinvestprogram';
import { Buy } from '../../../data/common/Activity/LimitedFund';

// Limited-time Fund: купить план за алмазы
export default async function(socket: any, rawData: Buffer) {
    const { channelId } = CBuyInvestProgram.Unmarshal(rawData);
    await Buy(socket, channelId);
};
