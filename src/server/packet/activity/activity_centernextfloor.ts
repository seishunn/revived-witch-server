import Def from '../../../data/def/activity/centernextfloor';
import * as FG from '../../../data/common/Activity/FoolsGarden';

// Fool's Garden: кнопка «Advance» — на следующий этаж башни
export default async function(socket: any, rawData: Buffer) {
    const p: any = Def.Unmarshal(rawData);
    void p; FG.EnterNext(socket);
};
