import { CmdID } from '../../../data/CmdID';
import CChangeLineupName from '../../../data/def/login/cchangelineupname';
import SChangeLineupName from '../../../data/def/login/schangelineupname';
import CCharacterLimit from '../../../data/excel/overseas/ccharacterlimitconfig.json';

// Переименование команды (Formation → Edit Team → карандаш у команды).
// Клиент: teamedit/teameditchangenamedialog.lua шлёт cchangelineupname {lineupId, name};
// ждёт schangelineupname {lineupId, name} — DM_Team:OnSChangeLineUpName запишет имя и обновит окно.
// Длина имени — как у клиента: ccharacterlimitconfig, запись 2 (DataCommon.TextLimit.TeamName), en_top/en_floor.
const TEAM_NAME = 2;
const rows = (t: any) => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data)) as any[];
const limit = rows(CCharacterLimit).find(r => Number(r.id) === TEAM_NAME) || { en_top: 10, en_floor: 0 };

export default async function(socket: any, rawData: Buffer) {
    const { lineupId, name } = CChangeLineupName.Unmarshal(rawData);
    const lineup = (socket.userData.PlayerInfo.Lineups || []).find((l: any) => Number(l.id) === lineupId);
    const newName = String(name || '').trim();
    const len = [...newName].length; // символы, а не байты (как utf8.len у клиента)
    if (!lineup || !newName || len > Number(limit.en_top) || len < Number(limit.en_floor)) {
        console.log(`[Команды] переименование ${lineupId} в «${newName}» отклонено`);
        return;
    }
    lineup.name = newName;
    console.log(`[Команды] ${socket.userData.PlayerInfo.UserInfo.userid}: команда ${lineupId} → «${newName}»`);
    socket.send(CmdID.login.schangelineupname, SChangeLineupName.Marshal({ lineupId, name: newName }));
};
