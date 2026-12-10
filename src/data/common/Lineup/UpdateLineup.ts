import {UserData} from '../../../db/UserData';

// Поставить героя roleid на место sort в команде lineupID (0 — убрать героя с места).
// Если герой уже стоит в этой команде на другом месте, игра спрашивает «This character is in the formation, switch?» —
// значит, они меняются местами: на его старое место встаёт тот, кто стоял на месте sort (или место становится пустым).
// Раньше сервер просто ставил героя на новое место и оставлял на старом — один герой мог стоять в команде несколько раз.
export default async function(socket:any, lineupID:number,sort:number,roleid:number) { 
    const User = new UserData(socket.userData);

    let lineupData = User.PlayerInfo.Lineups.find(data => data.id === lineupID);

    if (!lineupData) {
        throw new Error(`Lineup with ID ${lineupID} not found.`);
    }

    const target = lineupData.roles.find(([key]) => key == sort);
    const previous = target ? target[1] : 0;
    const roles = lineupData.roles.map(([key, role]) => {
        if (key == sort) return [key, roleid];
        if (roleid && role == roleid) return [key, previous]; // герой ушёл отсюда — сюда встаёт тот, кого он заменил
        return [key, role];
    });

    const lineupIndex = User.PlayerInfo.Lineups.findIndex(data => data.id === lineupID);
    User.PlayerInfo.Lineups[lineupIndex].roles = roles;
    DedupeLineup(User.PlayerInfo.Lineups[lineupIndex]);

    socket.userData = User;
}

// Убрать повторы одного героя в команде (оставить первое место, остальные — пустые). Возвращает true, если что-то исправлено.
export function DedupeLineup(lineup: any): boolean {
    if (!lineup || !Array.isArray(lineup.roles)) return false;
    const seen = new Set<number>();
    let changed = false;
    for (const slot of lineup.roles) {
        const role = Number(slot[1]);
        if (!role) continue;
        if (seen.has(role)) { slot[1] = 0; changed = true; } else seen.add(role);
    }
    return changed;
}
export function DedupeAllLineups(user: any): number[] {
    const fixed: number[] = [];
    for (const l of user?.PlayerInfo?.Lineups || []) if (DedupeLineup(l)) fixed.push(l.id);
    return fixed;
}
