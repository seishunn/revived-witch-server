import CUnlcokRoleIcon from '../../../data/def/activity/cunlcokroleicon';
import { UnlockRole } from '../../../data/common/Activity/Lunia';

// «Gifts of Affection»: подарить кукле подарок — открыть её историю
export default async function(socket: any, rawData: Buffer) {
    const { roleId } = CUnlcokRoleIcon.Unmarshal(rawData);
    const err = await UnlockRole(socket, Number(roleId));
    if (err) console.log(`[Луния] ${err}`);
};
