import CReceiveSignMonthReward from '../../../data/def/login/creceivesignmonthreward';
import { Receive } from '../../../data/common/Activity/MonthSign';

// 30-Day Login: получить награду (signNum — её номер в c30daybenefitsignin)
export default async function(socket: any, rawData: Buffer) {
    const { signNum } = CReceiveSignMonthReward.Unmarshal(rawData);
    await Receive(socket, signNum);
};
