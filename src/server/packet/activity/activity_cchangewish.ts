import Def from '../../../data/def/activity/cchangewish';
import * as B from '../../../data/common/Activity/Birthday';

// Happy Birthday: выбрать пожелание
export default async function(socket: any, rawData: Buffer) {
    const p: any = Def.Unmarshal(rawData);
    B.ChangeWish(socket, Number(p.index));
};
