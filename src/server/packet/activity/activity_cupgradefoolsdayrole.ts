import Def from '../../../data/def/activity/cupgradefoolsdayrole';
import * as FG from '../../../data/common/Activity/FoolsGarden';

// Fool's Garden: прокачка героя (уровень или оружие)
export default async function(socket: any, rawData: Buffer) {
    const p: any = Def.Unmarshal(rawData);
    await FG.Upgrade(socket, Number(p.Id), Number(p.upgradeType));
};
