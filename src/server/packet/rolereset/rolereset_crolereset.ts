import CRoleReset from '../../../data/def/login/rolereset/crolereset';

// Soul Rebuild — предпросмотр и перестройка куклы (data/common/Role/RoleReset.ts)
export default async function(socket: any, rawData: Buffer) {
    const { roleId, isPreview } = CRoleReset.Unmarshal(rawData);
    const err = await require('../../../data/common/Role/RoleReset').Handle(socket, roleId, isPreview);
    if (err) console.log(`[Перестройка] кукла ${roleId}: ${err}`);
};
