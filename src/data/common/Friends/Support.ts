// Куклы-помощники («Select Assisting Doll» перед боем) — как в игре:
//  1. crefreshsupportrolelist → список: помощники друзей (rolesFromFriends, ключ — id друга) и других игроков (rolesFromStrangers).
//     Помощник игрока — его AssetsRoleInfo.supportRole (выбирается в «Друзья → Помощник»).
//  2. cchoosesupportrole(userId) → выбор запоминается до конца ближайшего боя (0 — без помощника).
//  3. sbattlestart.assist — кукла помощника с его характеристиками и навыком поддержки (вызов — 1 раз за бой).
//  4. cbattleend.isAssisted = 1 → очки дружбы (35009): 10 за друга, 5 за незнакомца (csupportconfig),
//     не больше supportNum раз в день — дальше сообщение 100179 «достигнут предел».
import SupportConfig from '../../excel/friend/csupportconfig.json';
import RoleConfig from '../../excel/role/roleconfig.json';
import CSkillItem from '../../excel/item/cskillitem.json';
import { CmdID } from '../../CmdID';

const cfg: any = Object.values((SupportConfig as any).Data)[0] || {};
const FRIEND_NUM = Number(cfg.supportFriendNum) || 10;   // друзей в списке
const LIST_NUM = Number(cfg.supportNum) || 20;           // всего в списке
const DAILY_POINTS = Number(cfg.supportNum) || 20;       // раз в день с очками дружбы
const POINT_FRIEND = Number(cfg.supportPointFriend) || 10;
const POINT_STRANGER = Number(cfg.supportPointStranger) || 5;
const FRIEND_POINT_ITEM = 35009;                         // «友情点» — очки дружбы
const MSG_POINTS_LIMIT = 100179;

const F = () => require('./Friends');
const int = (v: any) => Math.round(Number(v) || 0);
const RoleCfg = (id: number) => Object.values((RoleConfig as any).Data).find((r: any) => r.id === id) as any;
const SkillItemCfg = (id: number) => Object.values((CSkillItem as any).Data).find((s: any) => s.id === id) as any;
const today = () => new Date().toISOString().slice(0, 10);

// Кукла-помощник игрока (или null)
function SupportRoleOf(user: any) {
    const id = Number(user?.PlayerInfo?.AssetsRoleInfo?.supportRole);
    return (user?.PlayerInfo?.Roles || []).find((r: any) => Number(r.id) === id) || null;
}

// Навык поддержки куклы: в сохранении contractSkill = [{skillItemId, skillLevel — текущий id навыка}, ...];
// первый — навык контракта (roleconfig.assistSkillid), его уровень даёт навык помощника (cskillitem.assistskillID)
function SupportSkill(role: any) {
    const rc = RoleCfg(Number(role.id));
    const base = Number(rc?.assistSkillid || rc?.contractskillid) || 0;
    const list: any[] = Array.isArray(role.contractSkill) ? role.contractSkill : [];
    const own = list.find(s => String(s.skillItemId).startsWith(String(base))) || list[0];
    const item = SkillItemCfg(base);
    const ids: number[] = item?.skillID || [];
    let idx = own ? ids.indexOf(Number(own.skillLevel)) : -1;
    if (idx < 0) idx = 0;
    const assist = Number(item?.assistskillID?.[idx]) || Number(ids[idx]) || 0;
    const show = own
        ? { skillItemId: int(own.skillItemId), skillLevel: int(own.skillLevel), power: int(own.power), selected: int(own.selected) }
        : { skillItemId: Number(ids[0]) || 0, skillLevel: Number(ids[0]) || 0, power: 0, selected: 1 };
    return { show, assist };
}

function RoleForShow(role: any) {
    return {
        id: int(role.id), breakLv: int(role.breakLv), lv: int(role.lv) || 1, skin: int(role.skin),
        contractSkill: [SupportSkill(role).show],
    };
}

// 1. Список помощников
export function SupportList(me: any) {
    const myId = String(me.PlayerInfo.UserInfo.userid);
    const friends: [bigint, any][] = [];
    const strangers: any[] = [];
    const friendIds = new Set<string>();
    const blocked = new Set<string>();
    for (const e of me.PlayerInfo.Friends || []) {
        if (Number(e.identity) === F().Identity.FRIEND) friendIds.add(String(e.userId));
        if (Number(e.identity) === F().Identity.BLACK_LIST) blocked.add(String(e.userId));
    }
    for (const id of friendIds) {
        if (friends.length >= FRIEND_NUM) break;
        const other = F().FindUser(id);
        const role = other && SupportRoleOf(other);
        if (role) friends.push([BigInt(id), RoleForShow(role)]);
    }
    const pool = require('../../../index').default.AccountData as Record<string, any>;
    for (const acc of Object.keys(pool)) {
        if (friends.length + strangers.length >= LIST_NUM) break;
        const other = F().FindUser(pool[acc]?.PlayerInfo?.UserInfo?.userid) || pool[acc];
        const id = String(other?.PlayerInfo?.UserInfo?.userid ?? '');
        if (!id || id === myId || friendIds.has(id) || blocked.has(id)) continue;
        // кто занёс меня в чёрный список — тому я свою куклу не показываю и его не беру
        if ((other.PlayerInfo.Friends || []).some((e: any) => String(e.userId) === myId && Number(e.identity) === F().Identity.BLACK_LIST)) continue;
        const role = SupportRoleOf(other);
        if (!role) continue;
        strangers.push({ roleInfo: RoleForShow(role), userInfo: F().OtherInfo(other, F().Identity.STRANGER) });
    }
    return { rolesFromFriends: friends, rolesFromStrangers: strangers };
}

// 2. Выбор помощника на ближайший бой
export function Choose(socket: any, userId: any) {
    const id = String(userId ?? '0');
    socket.supportUserId = id !== '0' && F().FindUser(id) ? id : null;
    if (socket.supportUserId) console.log(`[Помощник] ${socket.userData?.PlayerInfo?.UserInfo?.userid} берёт куклу игрока ${id}`);
}

// 3. Кукла помощника в бою (sbattlestart.assist / leftAssistNum / totalAssistNum); null — помощника нет
export function AssistFor(socket: any) {
    const other = socket.supportUserId ? F().FindUser(socket.supportUserId) : null;
    const role = other && SupportRoleOf(other);
    if (!role) return null;
    const rc = RoleCfg(Number(role.id));
    return {
        assist: {
            fightertype: 1, id: int(role.id),
            attrs: (Array.isArray(role.properties) ? role.properties : []).map(([k, v]: any) => [int(k), Number(v) || 0]),
            baseSkill: Number(rc?.attackID) || 0,
            skills: [SupportSkill(role).assist].filter(Boolean),
            passiveSkills: [], deadtype: 1, hpStrip: '', level: int(role.lv) || 1, evolutionLevel: 0,
            exclusiveLevel: int(role.specialWeaponLevel), equipSkills: [], skinId: int(role.skin),
            autoExploreSkill: [], runeSkill: require('../Role/Rune').RuneSkills(role),
        },
        leftAssistNum: 1, totalAssistNum: 1, // вызвать помощника можно один раз за бой
    };
}

// 4. Конец боя: очки дружбы, если помощника вызывали; выбор сбрасывается (игра тоже его забывает)
export async function OnBattleEnd(socket: any, isAssisted: number) {
    const helperId = socket.supportUserId;
    socket.supportUserId = null;
    if (!helperId || Number(isAssisted) !== 1) return;
    require('../Activity/Puzzle').On(socket, 'assist'); // пазл: помощь друга в бою
    const me = socket.userData;
    const info = me.PlayerInfo.AssetsRoleInfo || (me.PlayerInfo.AssetsRoleInfo = { supportRole: 0, displayRole: [] });
    if (info.assistDay !== today()) { info.assistDay = today(); info.assistCount = 0; }
    if ((info.assistCount || 0) >= DAILY_POINTS) {
        socket.send(CmdID.notify.ssendmsgnotify, require('../../def/notify/ssendmsgnotify').default.Marshal({ msgId: MSG_POINTS_LIMIT, parameters: [] }));
        return;
    }
    info.assistCount = (info.assistCount || 0) + 1;
    const isFriend = (me.PlayerInfo.Friends || []).some((e: any) => String(e.userId) === String(helperId) && Number(e.identity) === F().Identity.FRIEND);
    const points = isFriend ? POINT_FRIEND : POINT_STRANGER;
    console.log(`[Помощник] кукла игрока ${helperId} помогла в бою — +${points} очков дружбы (${info.assistCount}/${DAILY_POINTS} за день)`);
    await require('../Item/AddItem').default(socket, [[FRIEND_POINT_ITEM, points]], true);
}
