// Witch Calendar: доотметить пропущенный день за Souls — см. data/common/User/WitchCalendar.ts
import CComplementSigned from '../../../data/def/activity/ccomplementsigned';
import { Complement } from '../../../data/common/User/WitchCalendar';

export default async function (socket: any, rawData: Buffer) {
    const { dayId } = CComplementSigned.Unmarshal(rawData);
    await Complement(socket, dayId);
}
