import { CmdID } from '../../../data/CmdID';
import CBreakLineup from '../../../data/def/login/cbreaklineup';
import SChangeRoles from '../../../data/def/login/schangeroles';

// Роспуск команды (Edit Team → корзина → «Confirm to dismiss the team?»).
// Клиент: teamedit/teampresetmaindialog.lua и teameditprewardialog.lua (OnBtn1Clicked) шлют cbreaklineup {lineupId}.
// Отдельного ответа «sbreaklineup» в игре нет: состав команды клиент обновляет по schangeroles {lineupId, roles, power}
// (DM_Team:OnSChangeRoles) — шлём его с пустыми местами.
export default async function(socket: any, rawData: Buffer) {
    const { lineupId } = CBreakLineup.Unmarshal(rawData);
    const lineup = (socket.userData.PlayerInfo.Lineups || []).find((l: any) => Number(l.id) === lineupId);
    if (!lineup) {
        console.log(`[Команды] роспуск: команды ${lineupId} нет`);
        return;
    }
    lineup.roles = lineup.roles.map(([pos]: [number, number]) => [pos, 0]);
    lineup.power = 0;
    console.log(`[Команды] ${socket.userData.PlayerInfo.UserInfo.userid}: команда ${lineupId} распущена`);
    socket.send(CmdID.login.schangeroles, SChangeRoles.Marshal({ lineupId, roles: lineup.roles, power: 0 }));
};
