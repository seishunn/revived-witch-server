import CRuneLevelUp from '../../../data/def/login/crunelevelup';
import { LevelUp } from '../../../data/common/Role/Rune';

// Повышение эмблемы (Role/Rune.ts)
export default async function(socket: any, rawData: Buffer) {
    const { roleId, runeId } = CRuneLevelUp.Unmarshal(rawData);
    await LevelUp(socket, roleId, runeId);
};
