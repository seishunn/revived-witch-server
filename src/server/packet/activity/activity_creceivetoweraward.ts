// Intangible Barrier (data/common/Activity/Tower.ts)
import Def from '../../../data/def/activity/creceivetoweraward';

export default async function(socket: any, rawData: Buffer) {
    const m: any = Def.Unmarshal(rawData);
    console.log('creceivetoweraward', m);
    const T = require('../../../data/common/Activity/Tower');
    await T.ReceiveAward(socket, Number(m.id));
};
