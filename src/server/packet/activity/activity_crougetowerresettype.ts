// Intangible Barrier (data/common/Activity/Tower.ts)
import Def from '../../../data/def/activity/crougetowerresettype';

export default async function(socket: any, rawData: Buffer) {
    const m: any = Def.Unmarshal(rawData);
    console.log('crougetowerresettype', m);
    const T = require('../../../data/common/Activity/Tower');
    await T.Reset(socket, Number(m.resetType));
};
