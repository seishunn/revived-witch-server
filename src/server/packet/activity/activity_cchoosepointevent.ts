// Intangible Barrier (data/common/Activity/Tower.ts)
import Def from '../../../data/def/activity/cchoosepointevent';

export default async function(socket: any, rawData: Buffer) {
    const m: any = Def.Unmarshal(rawData);
    console.log('cchoosepointevent', m);
    const T = require('../../../data/common/Activity/Tower');
    await T.ChooseEvent(socket, Number(m.pointID), Number(m.eventIndex), Number(m.eventChoice));
};
