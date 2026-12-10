// Intangible Barrier (data/common/Activity/Tower.ts)
import Def from '../../../data/def/activity/cgettowerfloorinfo';

export default async function(socket: any, rawData: Buffer) {
    const m: any = Def.Unmarshal(rawData);
    console.log('cgettowerfloorinfo', m);
    const T = require('../../../data/common/Activity/Tower');
    await T.SendFloorInfo(socket);
};
