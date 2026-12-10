import CAddRoleInAlchemy from '../../../data/def/yard/caddroleinalchemy';

// Лаборатория: отправить куклу-помощника (Dispatch Dolls → Confirm) — data/common/Yard/Alchemy.ts
export default async function(socket: any, rawData: Buffer) {
    const { roleId } = CAddRoleInAlchemy.Unmarshal(rawData);
    const err = require('../../../data/common/Yard/Alchemy').Dispatch(socket, roleId);
    if (err) console.log(`[Алхимия] кукла ${roleId}: ${err}`);
};
