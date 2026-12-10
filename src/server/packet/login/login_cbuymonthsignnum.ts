import CBuyMonthSignNum from '../../../data/def/login/cbuymonthsignnum';
import { BuyDays } from '../../../data/common/Activity/MonthSign';

// 30-Day Login: «Unlock More Login Days» — докупить дни за алмазы
export default async function(socket: any, rawData: Buffer) {
    const { num } = CBuyMonthSignNum.Unmarshal(rawData);
    await BuyDays(socket, num);
};
