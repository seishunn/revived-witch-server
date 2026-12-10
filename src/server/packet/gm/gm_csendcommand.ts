import CSendCommand from '../../../data/def/gm/csendcommand';
import GmRouter from '../../../data/common/Gm/GmRouter';
import { HasAdminAccess } from '../../../data/common/User/AdminAccess';

export default async function (socket: any, rawData: Buffer) {
  const client_message = CSendCommand.Unmarshal(rawData);
  const cmd = client_message.cmd;
  // GM-команды из игры — только у тех, кому дали доступ в панели сервера (вкладка «Игрок»)
  if (!HasAdminAccess(socket.userData)) {
    console.log(`[GM] команда отклонена — у игрока ${socket.account ?? '?'} нет доступа: ${cmd}`);
    return;
  }

  await GmRouter(socket,cmd)
}


