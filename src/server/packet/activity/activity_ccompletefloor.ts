import Def from '../../../data/def/activity/ccompletefloor';
import * as FG from '../../../data/common/Activity/FoolsGarden';

// Fool's Garden: сюжетный этаж досмотрен
export default async function(socket: any, rawData: Buffer) {
    const p: any = Def.Unmarshal(rawData);
    await FG.FinishEvent(socket, Number(p.floorId), FG.FT.STORY);
};
