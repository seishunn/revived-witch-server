// Команды новичка — как в оригинале.
//
// Имена основных команд 1–4 — «Team1» … «Team4» (клиент показывает имя как есть; раньше было «1» … «4»).
//
// После первого призыва в замке (Mortimer 76 и Octavia 16) Mortimer уже стоит в команде 1 на средней позиции
// рядом с ведьмой (тыл), а обучение «Edit Team» (10) подсвечивает переднюю позицию — для второй куклы.
// Позиции: 1 — передняя, 2 — средняя, 3 — тыл; на экране они идут справа налево (Pos3, Pos2, Pos1).
export const MAIN_TEAMS = [1, 2, 3, 4];
const MORTIMER = 76, OCTAVIA = 16, MIDDLE = 2;

export function TeamName(id: number) { return `Team${id}`; }

// старые аккаунты: «1» → «Team1» (переименованные игроком не трогаем)
export function FixTeamNames(user: any): boolean {
    let changed = false;
    for (const l of user?.PlayerInfo?.Lineups || []) {
        if (MAIN_TEAMS.includes(Number(l.id)) && String(l.name) === String(l.id)) { l.name = TeamName(Number(l.id)); changed = true; }
    }
    return changed;
}

// Mortimer — в команду 1 на среднюю позицию, если она свободна и Mortimer ещё нет в команде.
// retro: тестовая версия сервера ставила туда Octavia — до первого входа в подземелье меняем на Mortimer.
export function PlaceMortimer(user: any, retro = false): boolean {
    const team = (user?.PlayerInfo?.Lineups || []).find((l: any) => Number(l.id) === 1);
    const owned = (user?.PlayerInfo?.Roles || []).some((r: any) => Number(r.id) === MORTIMER);
    if (!team || !owned) return false;
    if (team.roles.some(([, role]: number[]) => Number(role) === MORTIMER)) return false;
    const slot = team.roles.find(([st]: number[]) => Number(st) === MIDDLE);
    if (!slot) return false;
    if (Number(slot[1]) !== 0 && !(retro && Number(slot[1]) === OCTAVIA)) return false;
    slot[1] = MORTIMER;
    console.log('[Команда] Mortimer поставлен в Team1 (средняя позиция)');
    return true;
}
