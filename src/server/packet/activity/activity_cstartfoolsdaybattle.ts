import Def from '../../../data/def/activity/cstartfoolsdaybattle';
import * as FG from '../../../data/common/Activity/FoolsGarden';

// Fool's Garden: бой на этаже башни или в «Resource Stage»
export default async function(socket: any, rawData: Buffer) {
    const p: any = Def.Unmarshal(rawData);
    await FG.StartBattle(socket, Number(p.battleType), Number(p.battleId));
};
