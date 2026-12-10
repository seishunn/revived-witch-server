import CPresent from '../../../data/def/good/cpresent';

// Подарок кукле — data/common/Role/Favour.ts
export default async function(socket:any, rawData:Buffer) {
    const m = CPresent.Unmarshal(rawData);
    await require('../../../data/common/Role/Favour').Present(socket, Number(m.roleId), Number(m.itemId), Number(m.itemNum));
}
