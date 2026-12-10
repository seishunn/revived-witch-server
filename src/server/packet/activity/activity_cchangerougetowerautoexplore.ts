// Intangible Barrier (data/common/Activity/Tower.ts)
import Def from '../../../data/def/activity/cchangerougetowerautoexplore';

export default async function(socket: any, rawData: Buffer) {
    const m: any = Def.Unmarshal(rawData);
    console.log('cchangerougetowerautoexplore', m);
    const T = require('../../../data/common/Activity/Tower');
    T.SetAuto(socket, Number(m.switchState));
};
