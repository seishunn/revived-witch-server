import CAddBadges from '../../../data/def/task/caddbadges';

// Значки, выставленные в профиле — data/common/User/Achievement.ts
export default async function(socket:any, rawData:Buffer) {
    const m = CAddBadges.Unmarshal(rawData);
    require('../../../data/common/User/Achievement').SetShowBadges(socket, [...(m.badges || [])]);
};
