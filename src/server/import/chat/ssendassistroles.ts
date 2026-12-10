import { CmdID } from '../../../data/CmdID';
import SSendAssistRoles from '../../../data/def/chat/ssendassistroles';
import {UserData} from '../../../db/UserData';

// Помощник (supportRole) — кукла, которую видят друзья. В игре он есть всегда: обучение «Друзья» (гайд 19, шаг 1903)
// показывает на кнопку «Сменить» (UI/Left/ChangeBtn), а она видна, только когда помощник выбран. С 0 там кнопка «+»,
// обучение ждёт несуществующую кнопку и блокирует экран. Нет помощника (или такой куклы нет) — ведущая кукла отряда / первая.
export function EnsureSupportRole(User: any) {
    const info = User.PlayerInfo.AssetsRoleInfo || (User.PlayerInfo.AssetsRoleInfo = { supportRole: 0, displayRole: [] });
    const roles: any[] = User.PlayerInfo.Roles || [];
    if (roles.some(r => Number(r.id) === Number(info.supportRole))) return;
    const pick = roles.find(r => Number(r.isLeader) === 1) || roles[0];
    if (!pick) return;
    console.log(`[Помощник] не выбран (${info.supportRole}) — ставим куклу ${pick.id}`);
    info.supportRole = Number(pick.id);
}

// Показываемые куклы: только свои, без повторов, не больше 4 (из-за старой ошибки разбора там бывали чужие куклы —
// тогда «View Profile» у друга падал на сервере и ничего не открывалось)
export function CleanDisplayRoles(User: any) {
    const info = User.PlayerInfo.AssetsRoleInfo;
    const owned = new Set((User.PlayerInfo.Roles || []).map((r: any) => Number(r.id)));
    const list = (Array.isArray(info.displayRole) ? info.displayRole : []).map(Number);
    const clean = list.filter((id: number, i: number) => owned.has(id) && list.indexOf(id) === i).slice(0, 4);
    if (clean.length !== list.length) console.log(`[Помощник] показываемые куклы ${JSON.stringify(list)} -> ${JSON.stringify(clean)}`);
    info.displayRole = clean;
}

export default async function(socket:any) {
    const User = new UserData(socket.userData);
    EnsureSupportRole(User);
    CleanDisplayRoles(User);

    socket.send(CmdID.chat.ssendassistroles,
        SSendAssistRoles.Marshal(User.PlayerInfo.AssetsRoleInfo)
    );
}
