import CReceiveAward from '../../../data/def/good/creceiveaward';

// Награда за уровень симпатии — data/common/Role/Favour.ts
export default async function(socket:any, rawData:Buffer) {
    const m = CReceiveAward.Unmarshal(rawData);
    require('../../../data/common/Role/Favour').ReceiveAward(socket, Number(m.roleId), Number(m.level));
}
