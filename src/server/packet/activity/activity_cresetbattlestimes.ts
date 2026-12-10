import Def from '../../../data/def/activity/cresetbattlestimes';
import * as FG from '../../../data/common/Activity/FoolsGarden';

// Fool's Garden: вернуть попытки «Resource Stage» за алмазы
export default async function(socket: any, rawData: Buffer) {
    const p: any = Def.Unmarshal(rawData);
    await FG.ResetTimes(socket, Number(p.bossId));
};
