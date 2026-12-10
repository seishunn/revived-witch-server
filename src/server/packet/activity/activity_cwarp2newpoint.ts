// Intangible Barrier (data/common/Activity/Tower.ts)
import Def from '../../../data/def/activity/cwarp2newpoint';

export default async function(socket: any, rawData: Buffer) {
    const m: any = Def.Unmarshal(rawData);
    console.log('cwarp2newpoint', m);
    const T = require('../../../data/common/Activity/Tower');
    await T.Warp(socket, Number(m.toNextFloor) || 0);
};
