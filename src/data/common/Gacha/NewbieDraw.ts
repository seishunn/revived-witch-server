// «1st Limited Edition» (初回限定, призыв новичка, баннер 1) — как ждёт игра (dialog/gacha, guide NEW_USER_TEN_DRAW = 16):
//  • Пока у игрока обучение 16 = 0, в призыве первым стоит баннер 1 с кнопкой «10 Summon» (бесплатно).
//  • cbeforedrawtencard — десятка «на пробу»: sbeforedrawcard {drawTimes — сколько раз уже крутил, roleList — 10 кукол}.
//    Всего попыток 100 (cvarconfig 45). В десятке не больше одной UR; UR — только куклы из cvarconfig 77
//    (Afallen, Tuonel, Akasha, Caledonia); хотя бы одна SSR или выше.
//  • csuredrawtencard — «Confirm»: куклы последней десятки выдаются (повторы — как в обычном призыве: лепестки и
//    камни души), обучение 16 = 1 (баннер исчезает), ssuredrawtencard {items — во что превратились повторы}.
// Хранится: PlayerInfo.UserInfo.newbieDraw = { times, roles }.
import { CmdID } from '../../CmdID';
import VarCfg from '../../excel/var/cvarconfig.json';
import { RolesByRarity, Gacha, RarityOfRole, CardGetItem, ResolveItems } from './GachaConfig';

const GUIDE = 16;
const Var = (id: number) => String((Object.values((VarCfg as any).Data) as any[]).find(r => Number(r.id) === id)?.Value ?? '');
export const POOL_ID = Number(Var(44)) || 1;
export const TOTAL = Number(Var(45)) || 100;
const UR_ROLES = Var(77).split(';').map(Number).filter(Boolean);
const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];

const Guides = (user: any): [number, number][] => (user.PlayerInfo.UserInfo.guides ||= []);
// при входе: у кого призыва новичка ещё не было — он доступен (обучение 16 = 0)
export function EnsureGuide(user: any) {
    if (!Guides(user).some(([id]) => Number(id) === GUIDE)) Guides(user).push([GUIDE, 0]);
}
export const Active = (user: any) => Guides(user).some(([id, tag]) => Number(id) === GUIDE && Number(tag) === 0);
const State = (user: any) => (user.PlayerInfo.UserInfo.newbieDraw ||= { times: 0, roles: [] as number[] });
export const Times = (user: any) => Active(user) ? Number(State(user).times) || 0 : 0;

function RollTen(): number[] {
    const tiers: string[] = [];
    for (let i = 0; i < 10; i++) {
        let x = Math.random() * 10000, t = 'r';
        for (const k of ['ur', 'ssr', 'sr', 'r']) { if (x < (Gacha.rates as any)[k]) { t = k; break; } x -= (Gacha.rates as any)[k]; }
        if (t === 'ur' && tiers.includes('ur')) t = 'ssr';   // не больше одной UR
        tiers.push(t);
    }
    if (!tiers.some(t => t === 'ur' || t === 'ssr')) tiers[9] = 'ssr';
    return tiers.map(t => t === 'ur' ? pick(UR_ROLES.length ? UR_ROLES : RolesByRarity.ur) : pick((RolesByRarity as any)[t]));
}

const CancelLoading = (socket: any, protocolType: number) => socket.send(CmdID.notify.scancelloading,
    require('../../def/notify/scancelloading').default.Marshal({ protocolType }));

// cbeforedrawtencard
export function Before(socket: any) {
    const user = socket.userData, st = State(user);
    if (!Active(user) || st.times >= TOTAL) { CancelLoading(socket, CmdID.card.cbeforedrawtencard); return; }
    st.times++;
    st.roles = RollTen();
    const def = require('../../def/card/sbeforedrawcard').default;
    def.DefaultData.roleList = [];
    socket.send(CmdID.card.sbeforedrawcard, def.Marshal({ drawTimes: st.times, baodiNum: 0, share: 0, roleList: st.roles }));
    CancelLoading(socket, CmdID.card.cbeforedrawtencard);
    console.log(`[1st Limited] ${user.PlayerInfo.UserInfo.userid}: попытка ${st.times}/${TOTAL}: ${st.roles.join(',')}`);
}

// csuredrawtencard
export async function Confirm(socket: any) {
    const user = socket.userData, st = State(user);
    if (!Active(user) || !st.roles?.length) { CancelLoading(socket, CmdID.card.csuredrawtencard); return; }
    const owned = new Set<number>((user.PlayerInfo.Roles || []).map((r: any) => Number(r.id)));
    const extra = new Map<number, number>();
    const add = (id: number, n: number) => { if (id && n) extra.set(id, (extra.get(id) || 0) + n); };
    const AddRole = require('../Role/AddRole').default;
    for (const roleId of st.roles) {
        const reward = CardGetItem.get(RarityOfRole.get(roleId) || 1);
        if (!owned.has(roleId)) {
            owned.add(roleId);
            await AddRole(socket, roleId);
            await require('./DrawWeapon').AwakenFromBag(socket, roleId);
            if (reward) add(reward.item1, reward.num1);
        } else {
            if (reward) add(reward.item2, reward.num2);
            for (const [id, n] of ResolveItems(roleId)) add(id, n);
        }
    }
    const items: any[] = [];
    for (const [id, n] of extra) items.push(...((await require('../Item/AddItem').default(socket, [[id, n]], true)).AddItemInfos || []));
    const g = Guides(user).find(([id]) => Number(id) === GUIDE);
    if (g) g[1] = 1;
    socket.send(CmdID.user.srecordguide, require('../../def/user/srecordguide').default.Marshal({ guide: GUIDE }));
    console.log(`[1st Limited] ${user.PlayerInfo.UserInfo.userid}: выбрана десятка ${st.roles.join(',')} (попытка ${st.times})`);
    st.roles = [];
    await require('../../../server/import/login/srolelist').default(socket);
    await require('../../../server/import/login/slineupinfo').default(socket);
    await require('../../../server/import/card/srefreshcardui').default(socket);
    const def = require('../../def/card/ssuredrawtencard').default;
    def.DefaultData.items = [];
    socket.send(CmdID.card.ssuredrawtencard, def.Marshal({ items }));
    CancelLoading(socket, CmdID.card.csuredrawtencard);
    require('../Progress/Tasks').OnSummon(socket, 10); // «Первая связь» (призвать 10 раз)
}
