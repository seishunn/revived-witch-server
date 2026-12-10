import { CmdID } from '../../../data/CmdID';
import CConfirmRoles from '../../../data/def/login/cconfirmroles';
import SChangeRoles from '../../../data/def/login/schangeroles';
import { DedupeLineup } from '../../../data/common/Lineup/UpdateLineup';

// Весь отряд целиком (Change Order → Complete, быстрая расстановка): игра присылает {место: кукла} для всех мест,
// пустые места не присылает. Ставим ровно такой порядок и отвечаем schangeroles — игра обновляет отряд.
// Раньше: список не очищался между пакетами (копился с прошлых раз), куклы ставились по одной с обменами
// (получались повторы), а ответа не было — в игре оставался старый порядок.
export default async function(socket: any, rawData: Buffer) {
    CConfirmRoles.DefaultData.roles = [];
    const { lineupId, roles } = CConfirmRoles.Unmarshal(rawData);
    const user = socket.userData;
    const lineup = (user.PlayerInfo.Lineups || []).find((l: any) => Number(l.id) === Number(lineupId));
    if (!lineup) { console.log(`[Отряд] cconfirmroles: нет отряда ${lineupId}`); return; }
    const have = new Set((user.PlayerInfo.Roles || []).map((r: any) => Number(r.id)));
    const wanted = new Map<number, number>(roles.map(([st, k]: any) => [Number(st), have.has(Number(k)) ? Number(k) : 0]));
    const stations = new Set<number>([...lineup.roles.map(([st]: any) => Number(st)), ...wanted.keys()]);
    lineup.roles = [...stations].sort((a, b) => a - b).map(st => [st, wanted.get(st) || 0]);
    DedupeLineup(lineup);
    socket.send(CmdID.login.schangeroles, SChangeRoles.Marshal({ lineupId: lineup.id, roles: lineup.roles, power: lineup.power || 0 } as any));
    console.log(`[Отряд] ${lineupId}: ${JSON.stringify(lineup.roles)}`);
};
