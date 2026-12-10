import Def from '../../../data/def/activity/copenfoolscopybattle';
import * as FG from '../../../data/common/Activity/FoolsGarden';

// Fool's Garden: открыть «Resource Stage»
export default async function(socket: any, rawData: Buffer) {
    const p: any = Def.Unmarshal(rawData);
    void p; FG.OpenDungeon(socket);
};
