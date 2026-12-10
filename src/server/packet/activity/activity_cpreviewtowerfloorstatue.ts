// Intangible Barrier (data/common/Activity/Tower.ts)
import Def from '../../../data/def/activity/cpreviewtowerfloorstatue';

export default async function(socket: any, rawData: Buffer) {
    const m: any = Def.Unmarshal(rawData);
    console.log('cpreviewtowerfloorstatue', m);
    const T = require('../../../data/common/Activity/Tower');
    T.SendLineupState(socket);
};
