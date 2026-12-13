import { CmdID } from '../../../data/CmdID';
import CChangeSkin from '../../../data/def/item/cchangeskin';
import SChangeSkin from '../../../data/def/item/schangeskin';
import { CanWearSkin } from '../../../data/common/Role/Skins';

// Надеть доступный наряд выбранной куклы.
export default async function(socket:any, rawData:Buffer) {
    const { roleId, skin2Change } = CChangeSkin.Unmarshal(rawData);
    const role = (socket.userData.PlayerInfo.Roles || []).find((r: any) => r.id === roleId);
    if (!role || !CanWearSkin(socket.userData, roleId, skin2Change)) {
        console.log(`[Наряды] кукла ${roleId}: наряд ${skin2Change} недоступен`);
        return;
    }
    role.skin = skin2Change;
    socket.send(CmdID.item.schangeskin, SChangeSkin.Marshal({ roleId, skin2Change }));
};
