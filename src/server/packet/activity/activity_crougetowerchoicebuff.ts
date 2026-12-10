// Intangible Barrier (data/common/Activity/Tower.ts)
import Def from '../../../data/def/activity/crougetowerchoicebuff';

export default async function(socket: any, rawData: Buffer) {
    const m: any = Def.Unmarshal(rawData);
    console.log('crougetowerchoicebuff', m);
    const T = require('../../../data/common/Activity/Tower');
    T.ChooseBuff(socket, Number(m.pointID), Number(m.buffChoice));
};
