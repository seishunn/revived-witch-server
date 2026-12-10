// Доступ игрока к GM-панели в игре (кнопка «Game Manager» на главном экране и команды //go, //additem …).
// Включается в панели сервера (вкладка «Игрок»). Хранится в PlayerInfo.UserInfo.adminAccess (true/false).
// Игре сервер сообщает об этом полем UserInfo.isGM при входе: 1 — кнопка видна, 0 — нет.
// Раньше всем новым аккаунтам ставилось isGM = 1, поэтому само isGM доверия не заслуживает — смотрим только adminAccess.
export function HasAdminAccess(user: any): boolean {
    return user?.PlayerInfo?.UserInfo?.adminAccess === true;
}
export function SetAdminAccess(user: any, on: boolean) {
    const info = user?.PlayerInfo?.UserInfo;
    if (!info) return;
    info.adminAccess = !!on;
    info.isGM = on ? 1 : 0;
}
// Перед отправкой профиля игре: isGM строго по adminAccess
export function ApplyAdminFlag(user: any) {
    const info = user?.PlayerInfo?.UserInfo;
    if (info) info.isGM = info.adminAccess === true ? 1 : 0;
}
