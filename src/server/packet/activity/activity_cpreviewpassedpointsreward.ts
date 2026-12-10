// Intangible Barrier (data/common/Activity/Tower.ts)
import Def from '../../../data/def/activity/cpreviewpassedpointsreward';

export default async function(socket: any, rawData: Buffer) {
    const m: any = Def.Unmarshal(rawData);
    console.log('cpreviewpassedpointsreward', m);
    const T = require('../../../data/common/Activity/Tower');
    T.SendRewardPreview(socket);
};
