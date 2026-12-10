import CConfirmSummerEntries from '../../../data/def/activity/cconfirmsummerentries';
import { ConfirmEntries } from '../../../data/common/Activity/SummerEcho';

// Summer Echo: усиления перед заходом в испытания
export default async function(socket: any, rawData: Buffer) {
    CConfirmSummerEntries.DefaultData.entries = [];
    const { entries } = CConfirmSummerEntries.Unmarshal(rawData);
    ConfirmEntries(socket, entries);
};
