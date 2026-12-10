// Здоровье кукол на вылазке (этажи сюжета).
//
// Как в оригинале: после боя на этаже здоровье не восстанавливается — клиент в cbattleend присылает остаток
// (statuses: {позиция в отряде: leftHp}), сервер его запоминает и дальше шлёт куклу с этим здоровьем:
//   • sroleupdateproperties (HP, атрибут 10) — полоски здоровья отряда на этаже (dungeonhud), окно победы
//     (павшую куклу заменяет запасная), «The current team has sufficient health…» у алтаря;
//   • бойцы следующего боя (sbattlestart, attrs HP) — павшую куклу не шлём (Living), на её место встаёт её запасная.
// Алтарь лечения на этаже (cscenerandomreward type 2, effect — сколько % здоровья) лечит и поднимает павших.
// Возврат в город (centermaincity) и вход в игру — все снова здоровы.
// Хранится в PlayerInfo.UserInfo.dungeonHp = { [roleId]: hp } — только раненые.
import { CmdID } from '../../CmdID';

const HP = 10, MAX_HP = 20;
const DUNGEON = 3; // cbattlestart battleType «地牢» — этажи сюжета

function Store(user: any): Record<string, number> {
    const info = user?.PlayerInfo?.UserInfo;
    if (!info) return {};
    if (!info.dungeonHp || typeof info.dungeonHp !== 'object') info.dungeonHp = {};
    return info.dungeonHp;
}
const MaxOf = (props: any): number => Number((props || []).find((p: any) => Number(p[0]) === MAX_HP)?.[1]) || 0;

// Свойства куклы с текущим здоровьем (копия; сами свойства в UserData не меняются)
export function Props(user: any, roleId: number, props: [number, number][]): [number, number][] {
    const hp = Store(user)[String(roleId)];
    if (hp === undefined || !Array.isArray(props)) return props;
    const max = MaxOf(props);
    const v = Math.max(0, Math.min(max || hp, hp));
    const out = props.map(p => [p[0], p[1]] as [number, number]);
    const i = out.findIndex(p => Number(p[0]) === HP);
    if (i >= 0) out[i][1] = v; else out.push([HP, v]);
    return out;
}

function Send(socket: any, roleId: number) {
    const role = (socket.userData?.PlayerInfo?.Roles || []).find((r: any) => r.id === roleId);
    if (!role || !socket.send) return;
    const def = require('../../def/login/sroleupdateproperties').default;
    def.DefaultData.properties = [];
    socket.send(CmdID.login.sroleupdateproperties, def.Marshal({ roleId, properties: Props(socket.userData, roleId, role.properties) }));
}

// Бойцы боя на этаже без павших. Места: 1–3 основные, 4–6 запасные (4 — для места 1 и т.д.); запасную игра берёт, только
// если есть основная, поэтому вместо павшей основной ставим запасную на её место. Кто на каком месте — socket.battleLeft:
// в cbattleend игра присылает здоровье по местам.
const MAIN = [1, 2, 3], BENCH = 3;
export function Living(socket: any, left: [number, any][]): [number, any][] {
    socket.battleLeft = null;
    const store = Store(socket.userData);
    const alive = new Map(left.filter(([, f]) => !(store[String(f.id)] <= 0)).map(([k, f]) => [Number(k), f]));
    if (alive.size === left.length) return left;
    for (const k of MAIN) if (!alive.has(k) && alive.has(k + BENCH)) { alive.set(k, alive.get(k + BENCH)); alive.delete(k + BENCH); }
    const out = [...alive].sort((a, b) => a[0] - b[0]) as [number, any][];
    if (!out.length) return left; // живых нет — в такой бой игра не пускает; пустой отряд уронил бы её
    socket.battleLeft = out.map(([k, f]) => [k, Number(f.id)]);
    console.log(`[Здоровье] в бой без павших: места ${JSON.stringify(socket.battleLeft)}`);
    return out;
}

// Конец боя: запомнить остаток здоровья отряда. lineup — отряд боя ({roles: [[позиция, roleId], …]})
export function OnBattleEnd(socket: any, battleType: number, statuses: [number, any][], lineup: any) {
    if (Number(battleType) !== DUNGEON || !lineup || !Array.isArray(statuses)) return;
    const user = socket.userData, store = Store(user);
    const changed: string[] = [];
    const places = socket.battleLeft || lineup.roles || []; // бой шёл без павших — места другие (Living)
    socket.battleLeft = null;
    for (const [key, st] of statuses) {
        const roleId = Number(places.find(([k]: any) => Number(k) === Number(key))?.[1]) || 0;
        const role = roleId && (user.PlayerInfo.Roles || []).find((r: any) => r.id === roleId);
        if (!role) continue;
        const max = MaxOf(role.properties);
        const hp = Math.max(0, Math.min(max, Math.floor(Number(st?.leftHp) || 0)));
        if (hp >= max) { if (delete store[String(roleId)]) Send(socket, roleId); continue; }
        store[String(roleId)] = hp;
        changed.push(`${roleId}:${hp}/${max}`);
        Send(socket, roleId);
    }
    if (changed.length) console.log(`[Здоровье] после боя: ${changed.join(', ')}`);
}

// Алтарь лечения: +percent % здоровья каждой раненой кукле, павшие встают
export function Heal(socket: any, percent: number) {
    const user = socket.userData, store = Store(user);
    const p = Number(percent) > 0 ? Number(percent) : 100;
    for (const id of Object.keys(store)) {
        const role = (user.PlayerInfo.Roles || []).find((r: any) => r.id === Number(id));
        const max = role ? MaxOf(role.properties) : 0;
        const hp = Math.min(max, store[id] + Math.ceil(max * p / 100));
        if (!role || hp >= max) delete store[id]; else store[id] = hp;
        Send(socket, Number(id));
    }
    console.log(`[Здоровье] алтарь лечения: +${p}%`);
}

// В город / вход в игру: все здоровы. send — сообщить игре (в городе; при входе всё уйдёт в srolelist)
export function Reset(socket: any, send = true) {
    const store = Store(socket.userData);
    const ids = Object.keys(store).map(Number);
    if (!ids.length) return;
    socket.userData.PlayerInfo.UserInfo.dungeonHp = {};
    if (send) for (const id of ids) Send(socket, id);
    console.log(`[Здоровье] отряд снова здоров (${ids.join(', ')})`);
}
