// Witch Calendar: отметиться сегодня — см. data/common/User/WitchCalendar.ts
import CMonthlySign from '../../../data/def/activity/cmonthlysign';
import { Sign } from '../../../data/common/User/WitchCalendar';

export default async function (socket: any, rawData: Buffer) {
    const { dayId } = CMonthlySign.Unmarshal(rawData);
    await Sign(socket, dayId);
}
