import CMoveSummerConstruction from '../../../data/def/activity/cmovesummerconstruction';
import { MoveConstruction } from '../../../data/common/Activity/IsleAdventure';

// Isle Adventure: перестановка построек (в игре выключена) — отказ
export default async function(socket: any, rawData: Buffer) {
    const { construction } = CMoveSummerConstruction.Unmarshal(rawData);
    MoveConstruction(socket, construction);
};
