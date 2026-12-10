import COpenRuneAdvanced from '../../../data/def/login/copenruneadvanced';
import { Open } from '../../../data/common/Role/Rune';

// Кнопка «Attribute Intensification» в окне куклы (Role/Rune.ts)
export default async function(socket: any, rawData: Buffer) {
    const { roleId } = COpenRuneAdvanced.Unmarshal(rawData);
    Open(socket, roleId);
};
