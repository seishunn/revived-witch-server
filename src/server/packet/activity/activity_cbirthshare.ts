import Def from '../../../data/def/activity/cbirthshare';
import * as B from '../../../data/common/Activity/Birthday';

// Happy Birthday: «Share» — награда раз за событие
export default async function(socket: any, rawData: Buffer) {
    const p: any = Def.Unmarshal(rawData);
    void p; await B.Share(socket);
};
