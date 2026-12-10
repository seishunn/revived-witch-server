import CReplaceRolesInCavern from '../../../data/def/yard/creplacerolesincavern';

// Зеркало: заменить отряд (data/common/Yard/Mirror.ts)
export default async function(socket: any, rawData: Buffer) {
    CReplaceRolesInCavern.DefaultData.roleIds = [];
    const { id, roleIds } = CReplaceRolesInCavern.Unmarshal(rawData);
    const err = require('../../../data/common/Yard/Mirror').ReplaceRoles(socket, id, [...roleIds]);
    if (err) console.log(`[Зеркало] замена отряда ${id}: ${err}`);
};
