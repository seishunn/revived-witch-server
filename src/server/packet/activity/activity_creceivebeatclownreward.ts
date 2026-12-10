import Def from '../../../data/def/activity/creceivebeatclownreward';
import * as FG from '../../../data/common/Activity/FoolsGarden';

// Fool's Garden: награда «Clown's Gift»
export default async function(socket: any, rawData: Buffer) {
    const p: any = Def.Unmarshal(rawData);
    await FG.ReceiveClown(socket, Number(p.times));
};
