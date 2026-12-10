import CUpdateSummerConstruction from '../../../data/def/activity/cupdatesummerconstruction';
import { UpdateConstruction } from '../../../data/common/Activity/IsleAdventure';

// Isle Adventure: покупка постройки или повышение уровня участка
export default async function(socket: any, rawData: Buffer) {
    const { ID } = CUpdateSummerConstruction.Unmarshal(rawData);
    await UpdateConstruction(socket, ID);
};
