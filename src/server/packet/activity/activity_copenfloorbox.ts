import Def from '../../../data/def/activity/copenfloorbox';
import * as FG from '../../../data/common/Activity/FoolsGarden';

// Fool's Garden: открыть сундук на этаже
export default async function(socket: any, rawData: Buffer) {
    const p: any = Def.Unmarshal(rawData);
    await FG.FinishEvent(socket, Number(p.floorId), FG.FT.BOX);
};
