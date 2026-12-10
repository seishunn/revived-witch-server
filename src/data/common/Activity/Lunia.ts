// Событие «Journey to Lunia» (Путешествие в Лунию; активность 27001, баннер 66, в клиенте — lover / valentines).
//
// Карта с дверями, как «Рождество» (Christmas.ts): у каждой постройки (cvalentineinterentry) — список событий
// (cvalentineinterfacefunction) с условием (condition — другое событие, 0 — сразу). Сюжетные сцены и сюжетные бои
// одноразовые: пройденные исчезают, на той же двери появляется следующее. Ресурсные бои (4 сложности) остаются,
// пройденные можно автоисследовать. Кнопки внизу карты — тоже постройки (posId 0):
//   Commercial Street (магазины 35 «Town Coin» и 36 «Chocolate»), Gifts of Affection (подарки куклам),
//   Boutique (шоколад за монеты, с шансом на букет), Popularity Contest (букеты Матвейфе / Цинетии — общий счёт сервера).
// Бои тратят выносливость (spirit из chexagonbattleconfig); при поражении она возвращается без 1 очка
// (окно поражения: «… 39 Stamina will be returned», текст 1440).
//
// Хранится в PlayerInfo.UserInfo.lunia:
//   { entered, done: [события], cleared: [пройденные бои], roles: [куклы с открытой историей],
//     boxes: [полученные награды «Gifts of Affection»], flowerGot: {1: [...], 2: [...]}, sent: {1: n, 2: n}, lastLineup }
import { CmdID } from '../../CmdID';
import AddItem from '../Item/AddItem';
import UseItem from '../Item/UseItem';
import ClientData from './client_lover.json'; // таблицы клиента: tools/export_lover.py
import { IsEventOpen, GetEvents } from './Events';
import SGetLoverActivityInfo from '../../def/activity/sgetloveractivityinfo';
import SUpdateLoverEvent from '../../def/activity/supdateloverevent';

export const ACTIVITY_ID = 27001;
export const BANNER = 66;
export const BATTLE_TYPE = 13; // CBattleStart.LOVER
const SPIRIT = 35003;
export const TOWN_COIN = 35044, CHOCOLATE = 35045, FLOWER = 35046, GIFT = 35047;

// типы событий (CLoverActivityEvent)
export const T = { MAINLINE_BATTLE: 1, MAINLINE_PLOT: 2, ITEM_SHOP: 3, COMMON_BATTLE: 4, CHOCOLATE: 5, FLOWER_LIST: 6, DIALOGUE_STORE: 7 };
const ONE_SHOT = new Set([T.MAINLINE_BATTLE, T.MAINLINE_PLOT]);
const BATTLES = new Set([T.MAINLINE_BATTLE, T.COMMON_BATTLE]);

const D: any = ClientData;
export const Funcs = new Map<number, any>(D.funcs.map((r: any) => [Number(r.id), r]));
const Battles = new Map<number, any>(D.battles.map((r: any) => [Number(r.id), r]));
const Boost: any[] = D.boost;
const Store = new Map<number, any>(D.store.map((r: any) => [Number(r.id), r]));
const Flowers: any[] = D.flower;
const ChocoRewards: any[] = [...D.chocoReward].sort((a: any, b: any) => a.roleNum - b.roleNum);
const GIFT_COST = Number(D.chocoItem?.[0]?.itemNum) || 1;
// куклы, у которых есть история события (cvalentinechatconfig, roleid > 0)
const StoryRoles = [...new Set<number>(D.chat.map((r: any) => Number(r.roleid)).filter((id: number) => id > 0))];

interface Entry { id: number; door: number; funcs: number[] }
const Entries: Entry[] = D.entries.map((r: any) => ({
    id: Number(r.id), door: Number(r.posId),
    funcs: String(r.functionList).split(';').map(Number).filter((n: number) => Funcs.has(n)),
})).filter((e: Entry) => e.funcs.length).sort((a: Entry, b: Entry) => a.id - b.id);

// ---------- настройки (settings/events.json → lunia) ----------
//   flowerMultiplier — во сколько раз умножать общий счёт букетов (на маленьком сервере 150 000 букетов не набрать);
//   по умолчанию 1 — как в оригинале.
const Settings = (): any => (GetEvents() as any).lunia || {};
function FlowerMultiplier() { const n = Number(Settings().flowerMultiplier); return Number.isFinite(n) && n > 0 ? n : 1; }

export interface LuniaState {
    entered: boolean; done: number[]; cleared: number[]; roles: number[]; boxes: number[];
    flowerGot: Record<string, number[]>; sent: Record<string, number>; lastLineup?: number;
}
export function GetState(user: any): LuniaState {
    const info = user.PlayerInfo.UserInfo;
    if (!info.lunia || typeof info.lunia !== 'object') info.lunia = {};
    const s = info.lunia;
    if (typeof s.entered !== 'boolean') s.entered = false;
    for (const k of ['done', 'cleared', 'roles', 'boxes']) if (!Array.isArray(s[k])) s[k] = [];
    if (!s.flowerGot || typeof s.flowerGot !== 'object') s.flowerGot = {};
    for (const t of [1, 2]) if (!Array.isArray(s.flowerGot[t])) s.flowerGot[t] = [];
    if (!s.sent || typeof s.sent !== 'object') s.sent = {};
    return s;
}

function Unlocked(s: LuniaState, fid: number) {
    const c = Number(Funcs.get(fid)?.condition) || 0;
    return c === 0 || s.done.includes(c);
}
function Construction(s: LuniaState, e: Entry) {
    const type = Number(Funcs.get(e.funcs[0]).type);
    return {
        ID: e.id, doorID: e.door,
        event: e.funcs.filter(f => Unlocked(s, f) && !(ONE_SHOT.has(type) && s.done.includes(f))),
        locked: e.funcs.filter(f => !Unlocked(s, f)),
        autoExplore: e.funcs.filter(f => s.cleared.includes(f)),
    };
}
export function Constructions(s: LuniaState) { return Entries.map(e => Construction(s, e)); }
function EntryOf(fid: number) { return Entries.find(e => e.funcs.includes(fid)); }

// ---------- отправка ----------
function Send(socket: any, cmd: number, data: Buffer) { if (!socket.offline) socket.send(cmd, data); }
const Def = (name: string) => require(`../../def/activity/${name}`).default;

export function SendInfo(socket: any) {
    const s = GetState(socket.userData);
    const firstEnter = s.entered ? 0 : 1;
    s.entered = true;
    SGetLoverActivityInfo.DefaultData.constructions = [];
    Send(socket, CmdID.activity.sgetloveractivityinfo, SGetLoverActivityInfo.Marshal({ firstEnter, constructions: Constructions(s) as any }));
    SendRedPoints(socket);
}
function SendChanges(socket: any, before: any[]) {
    const s = GetState(socket.userData);
    const updates: any[] = [];
    for (const now of Constructions(s)) {
        const old = before.find(b => b.ID === now.ID);
        const same = old && old.event.length === now.event.length && old.event.every((x: number, i: number) => x === now.event[i]);
        const newAuto = now.autoExplore.filter(x => !old?.autoExplore.includes(x));
        if (same && !newAuto.length) continue;
        updates.push({ construction: now.ID, events: now.event, autoExplore: newAuto });
    }
    if (!updates.length) return;
    SUpdateLoverEvent.DefaultData.updates = [];
    Send(socket, CmdID.activity.supdateloverevent, SUpdateLoverEvent.Marshal({ updates }));
}
// Красные точки кнопок: 1 — есть награда «Gifts of Affection», 2 — есть награда конкурса
export function SendRedPoints(socket: any) {
    const s = GetState(socket.userData);
    const P = Def('sloverredpoint');
    if (FunctionOpen(s, T.CHOCOLATE) && ChocoRewards.some((r, i) => s.roles.length >= r.roleNum && !s.boxes.includes(i + 1)))
        Send(socket, CmdID.activity.sloverredpoint, P.Marshal({ state: 1 }));
    if (FunctionOpen(s, T.FLOWER_LIST)) {
        const totals = FlowerTotals(socket.userData);
        if (Flowers.some(r => totals[RewardType(r.id)] >= r.flowerNum && !s.flowerGot[RewardType(r.id)].includes(r.id)))
            Send(socket, CmdID.activity.sloverredpoint, P.Marshal({ state: 2 }));
    }
}
function FunctionOpen(s: LuniaState, type: number) {
    return [...Funcs.values()].some(f => Number(f.type) === type && Unlocked(s, Number(f.id)));
}

// ---------- награды ----------
type Items = [number, number][];
const Pairs = (ids: any[] = [], nums: any[] = []): Items =>
    ids.map((id, i) => [Number(id), Number(nums[i]) || 0] as [number, number]).filter(([id, n]) => id > 0 && n > 0);
const Have = (user: any, id: number) => require('../Shop/ShopConfig').GetItemCount(user, id) as number;
async function Give(socket: any, items: Items, silent = false) {
    const spirit = items.filter(([id]) => id === SPIRIT).reduce((a, [, n]) => a + n, 0);
    const bag = items.filter(([id]) => id !== SPIRIT);
    if (bag.length) await AddItem(socket, bag, silent);
    if (spirit > 0) await AddSpiritAndSend(socket, spirit);
}
async function AddSpiritAndSend(socket: any, n: number) {
    require('../Spirit/Spirit').AddSpirit(socket.userData, n);
    if (!socket.offline) await require('../../../server/import/item/sresspirit').default(socket);
}

// ---------- бои ----------
export function BattleOf(fid: number) {
    const b = Battles.get(Number(Funcs.get(Number(fid))?.battleID));
    return b ? { battleId: Number(b.battleid), sceneId: Number(b.battlesceneid), spirit: Number(b.spirit) || 0, cfg: b } : null;
}
export function IsLuniaBattle(fid: number) { const f = Funcs.get(Number(fid)); return !!f && BATTLES.has(Number(f.type)); }
function Available(s: LuniaState, fid: number) {
    const e = EntryOf(fid);
    return !!e && Construction(s, e).event.includes(fid);
}
const LineupRoles = (user: any, lineupId: number): number[] =>
    ((user.PlayerInfo.Lineups.find((l: any) => l.id === Number(lineupId))?.roles || []) as any[]).map(([, r]) => Number(r)).filter(r => r > 0);

// Начало боя (cbattlestart 13 — и из окна этапа, и из автоисследования): бой открыт, выносливость.
// null — нельзя (причина в журнале).
export async function BattleStart(socket: any, fid: number, lineupId: number) {
    const user = socket.userData;
    const s = GetState(user);
    const b = BattleOf(fid);
    const deny = (why: string) => { console.log(`[Луния] бой ${fid} отклонён: ${why}`); return null; };
    if (!b || !IsLuniaBattle(fid)) return deny('нет такого боя');
    if (!IsEventOpen(BANNER)) return deny('событие сейчас не идёт (панель → События)');
    if (!Available(s, fid)) return deny('бой сейчас закрыт');
    if (b.spirit > 0) {
        require('../Spirit/Spirit').UpdateSpirit(user);
        if ((Number(user.PlayerInfo.SpiritInfo?.spirit) || 0) < b.spirit) {
            Send(socket, CmdID.notify.ssendmsgnotify, require('../../def/notify/ssendmsgnotify').default.Marshal({ msgId: 100013, parameters: [] }));
            return deny('не хватает выносливости');
        }
        await AddSpiritAndSend(socket, -b.spirit);
    }
    if (lineupId && lineupId !== 5001) s.lastLineup = lineupId; // 5001 — отряд автоисследования
    socket.luniaBattle = { fid: Number(fid), spirit: b.spirit, lineupId };
    return b;
}

// Награда за победу: первая победа + монеты (с бонусом кукол события) + возможная добыча (50 %)
export function BattleRewards(user: any, fid: number, lineupId: number): Items {
    const s = GetState(user);
    const b = BattleOf(fid);
    if (!b) return [];
    const out: Items = [];
    if (!s.cleared.includes(Number(fid))) out.push(...Pairs(b.cfg.firstItems, b.cfg.firstItemNums));
    const team = new Set(LineupRoles(user, lineupId));
    for (const [id, n] of Pairs(b.cfg.sureDropItems, b.cfg.sureDropItemsNums)) {
        const bonus = Boost.filter(x => team.has(Number(x.roleid)) && (x.boostcoin || []).includes(id)).reduce((a, x) => a + (Number(x.boostpercentage) || 0), 0);
        out.push([id, Math.round(n * (100 + bonus) / 100)]);
    }
    for (const [id, n] of Pairs(b.cfg.mayDropItems, b.cfg.mayDropItemsNums)) if (Math.random() < 0.5) out.push([id, n]);
    return out.filter(([id, n]) => n > 0 && id !== SPIRIT);
}

// Конец боя (cbattleend 13). Победа — отметить пройденным, двери обновятся (до sbattleend). Возвращает награду для итогов.
// Поражение — вернуть выносливость без 1 очка; сколько вернулось, игра пишет в окне поражения (sshowobtainpanel).
export async function BattleEnd(socket: any, fid: number, won: boolean): Promise<Items> {
    const user = socket.userData;
    const s = GetState(user);
    const started = socket.luniaBattle?.fid === Number(fid) ? socket.luniaBattle : null;
    socket.luniaBattle = null;
    if (!IsLuniaBattle(fid)) return [];
    const lineupId = started?.lineupId || Number(user.BattleInfo?.DungeonInfo?.lineupId) || 0;
    if (!won) {
        const back = Math.max(0, (Number(started?.spirit) || 0) - 1);
        if (back > 0) {
            await AddSpiritAndSend(socket, back);
            ShowObtainPanel(socket, [[SPIRIT, back]]);
        }
        console.log(`[Луния] бой ${fid} проигран, возвращено выносливости: ${back}`);
        return [];
    }
    const items = BattleRewards(user, fid, lineupId);
    const before = Constructions(s);
    if (!s.cleared.includes(Number(fid))) s.cleared.push(Number(fid));
    if (!s.done.includes(Number(fid))) s.done.push(Number(fid));
    SendChanges(socket, before);
    console.log(`[Луния] бой ${fid} пройден`);
    return items;
}
// sshowobtainpanel игра хранит до перезахода и показывает в окне поражения любого боя «в городе», поэтому
// после боя Лунии в начале следующего боя её очищаем (ClearObtainPanel из battle_cbattlestart).
function ShowObtainPanel(socket: any, currency: Items) {
    const P = require('../../def/battle/sshowobtainpanel').default;
    P.DefaultData.awardCurrency = []; P.DefaultData.awardItems = [];
    Send(socket, CmdID.battle.sshowobtainpanel, P.Marshal({ awardCurrency: currency.map(([id, n]) => [id, BigInt(n)]), awardItems: [], showType: 0 }));
    socket.obtainPanelSet = currency.length > 0;
}
export function ClearObtainPanel(socket: any) { if (socket.obtainPanelSet) ShowObtainPanel(socket, []); }

// Автоисследование пройденного боя (кнопка Auto; Battle/AutoExplore.ts): zoneId = id события-боя
export function CanAutoExplore(user: any, fid: number) {
    const f = Funcs.get(Number(fid));
    return !!f && Number(f.type) === T.COMMON_BATTLE && GetState(user).cleared.includes(Number(fid)) && IsEventOpen(BANNER);
}
export function LastLineup(user: any) { return Number(user.PlayerInfo.UserInfo.lunia?.lastLineup) || 0; }

// ---------- запрос игры: событие на двери ----------
// lineupID != 0 — начать бой этим отрядом (отвечает сам бой)
export async function OnEvent(socket: any, constructionID: number, eventID: number, lineupID: number): Promise<string | null> {
    const s = GetState(socket.userData);
    const f = Funcs.get(eventID);
    if (!f) return `нет события ${eventID}`;
    if (!IsEventOpen(BANNER)) return 'событие сейчас не идёт (панель → События)';
    if (!Available(s, eventID)) return `событие ${eventID} ещё закрыто`;
    const type = Number(f.type);

    if (BATTLES.has(type)) {
        const b = BattleOf(eventID);
        if (!b) return `нет боя для ${eventID}`;
        const CBattleStart = require('../../def/battle/cbattlestart').default;
        CBattleStart.DefaultData.lineup = [];
        const raw = CBattleStart.Marshal({ battleType: BATTLE_TYPE, id: eventID, battleSceneId: b.sceneId, lineupID, lineup: [] });
        await require('../../../server/packet/battle/battle_cbattlestart').default(socket, raw);
        return null;
    }
    switch (type) {
        case T.MAINLINE_PLOT: {
            if (s.done.includes(eventID)) return null;
            const before = Constructions(s);
            s.done.push(eventID);
            const items = Pairs(f.itemID, f.itemNum);
            if (items.length) await Give(socket, items);
            SendChanges(socket, before);
            console.log(`[Луния] сцена ${eventID} просмотрена`);
            return null;
        }
        case T.CHOCOLATE: SendRoleIcons(socket); return null;
        case T.FLOWER_LIST: SendFlowerList(socket); return null;
        default: return null; // магазин и Boutique игра открывает сама
    }
}

// ---------- Gifts of Affection: подарок кукле открывает её историю ----------
function OwnedStoryRoles(user: any) {
    const owned = new Set<number>((user.PlayerInfo.Roles || []).map((r: any) => Number(r.id)));
    return StoryRoles.filter(id => owned.has(id)); // окно берёт куклу из своих — чужую показывать нельзя
}
function ChocoProgress(s: LuniaState): [number, number][] {
    return ChocoRewards.map((r, i) => [i + 1, s.boxes.includes(i + 1) ? 1 : 0] as [number, number]);
}
export function SendRoleIcons(socket: any) {
    const s = GetState(socket.userData);
    const P = Def('sopenroleicon');
    P.DefaultData.roleMap = []; P.DefaultData.progressReward = [];
    Send(socket, CmdID.activity.sopenroleicon, P.Marshal({
        roleNum: s.roles.length,
        roleMap: OwnedStoryRoles(socket.userData).map(id => [id, s.roles.includes(id) ? 1 : 0]),
        progressReward: ChocoProgress(s), isMask: 0,
    }));
}
export async function UnlockRole(socket: any, roleId: number): Promise<string | null> {
    const s = GetState(socket.userData);
    if (!IsEventOpen(BANNER)) return 'событие сейчас не идёт';
    if (!OwnedStoryRoles(socket.userData).includes(roleId)) return `у куклы ${roleId} нет истории или её нет у игрока`;
    if (s.roles.includes(roleId)) return `история куклы ${roleId} уже открыта`;
    if (Have(socket.userData, GIFT) < GIFT_COST) return 'нет подарка';
    await UseItem(socket, GIFT, GIFT_COST);
    s.roles.push(roleId);
    Send(socket, CmdID.activity.sunlcokroleicon, Def('sunlcokroleicon').Marshal({ roleId, roleNum: s.roles.length }));
    SendRedPoints(socket);
    console.log(`[Луния] история куклы ${roleId} открыта (${s.roles.length})`);
    return null;
}
export async function GetChocoReward(socket: any, boxId: number): Promise<string | null> {
    const s = GetState(socket.userData);
    const r = ChocoRewards[boxId - 1];
    if (!r) return `нет награды ${boxId}`;
    if (s.boxes.includes(boxId)) return `награда ${boxId} уже получена`;
    if (s.roles.length < r.roleNum) return `для награды ${boxId} нужно ${r.roleNum} историй`;
    s.boxes.push(boxId);
    await Give(socket, [[Number(r.reward), Number(r.rewardNum)]]);
    const P = Def('sgetloverreward');
    P.DefaultData.progressReward = [];
    Send(socket, CmdID.activity.sgetloverreward, P.Marshal({ progressReward: ChocoProgress(s) }));
    return null;
}

// ---------- Popularity Contest: букеты на весь сервер ----------
const RewardType = (id: number) => Math.floor(Number(id) / 100); // 1 — слева, 2 — справа
const MaxFlowers = (t: number) => Math.max(0, ...Flowers.filter(r => RewardType(r.id) === t).map(r => Number(r.flowerNum) || 0));
function AllUsers(self: any): any[] {
    const loaded = require.cache[require.resolve('../../../index')];
    if (!loaded) return [self];
    const pool = loaded.exports.default.AccountData as Record<string, any>;
    const F = require('../Friends/Friends');
    const selfId = Number(self.PlayerInfo.UserInfo.userid);
    const out: any[] = [self];
    for (const acc of Object.keys(pool || {})) {
        const id = pool[acc]?.PlayerInfo?.UserInfo?.userid;
        if (id !== undefined && Number(id) !== selfId) out.push(F.FindUser(id) || pool[acc]);
    }
    return out;
}
export function FlowerTotals(self: any): Record<number, number> {
    const sum: Record<number, number> = { 1: 0, 2: 0 };
    for (const u of AllUsers(self)) {
        const sent = u?.PlayerInfo?.UserInfo?.lunia?.sent;
        if (sent) for (const t of [1, 2]) sum[t] += Number(sent[t]) || 0;
    }
    const k = FlowerMultiplier();
    for (const t of [1, 2]) sum[t] = Math.min(MaxFlowers(t), Math.floor(sum[t] * k));
    return sum;
}
export function SendFlowerList(socket: any) {
    const s = GetState(socket.userData);
    const totals = FlowerTotals(socket.userData);
    const P = Def('sopenflowerlist');
    P.DefaultData.flowerProgress = [];
    Send(socket, CmdID.activity.sopenflowerlist, P.Marshal({
        flowerProgress: [1, 2].map(t => [t, { flowerScore: BigInt(totals[t]), allFlower: BigInt(MaxFlowers(t)), rewardIds: [...s.flowerGot[t]] }]),
    }));
}
export async function SendFlowers(socket: any, rewardType: number, num: number): Promise<string | null> {
    const s = GetState(socket.userData);
    if (![1, 2].includes(rewardType)) return `нет стороны ${rewardType}`;
    if (!IsEventOpen(BANNER)) return 'событие сейчас не идёт';
    if (!FunctionOpen(s, T.FLOWER_LIST)) return 'конкурс ещё закрыт';
    num = Math.floor(Number(num));
    if (!(num > 0)) return 'ноль букетов';
    if (Have(socket.userData, FLOWER) < num) return 'не хватает букетов';
    await UseItem(socket, FLOWER, num);
    s.sent[rewardType] = (Number(s.sent[rewardType]) || 0) + num;
    const totals = FlowerTotals(socket.userData);
    Send(socket, CmdID.activity.ssendflowers, Def('ssendflowers').Marshal({ rewardType, flowerScore: BigInt(totals[rewardType]) }));
    console.log(`[Луния] букетов ${num} -> сторона ${rewardType}, всего ${totals[rewardType]}`);
    return null;
}
export async function ReceiveFlowerReward(socket: any, rewardType: number, id: number): Promise<string | null> {
    const s = GetState(socket.userData);
    const r = Flowers.find(x => Number(x.id) === Number(id));
    if (!r || RewardType(r.id) !== rewardType) return `нет награды ${id}`;
    if (s.flowerGot[rewardType].includes(r.id)) return `награда ${id} уже получена`;
    if (FlowerTotals(socket.userData)[rewardType] < Number(r.flowerNum)) return `награда ${id} ещё не открыта`;
    s.flowerGot[rewardType].push(r.id);
    await Give(socket, [[Number(r.rewardId), Number(r.rewardNum)]]);
    Send(socket, CmdID.activity.sreceiveflowerreward, Def('sreceiveflowerreward').Marshal({ rewardType, id: r.id }));
    return null;
}

// ---------- Boutique: шоколад за монеты, иногда букет ----------
export async function DialogueBuy(socket: any, id: number): Promise<string | null> {
    const s = GetState(socket.userData);
    const r = Store.get(Number(id));
    if (!r) return `нет товара ${id}`;
    if (!IsEventOpen(BANNER)) return 'событие сейчас не идёт';
    if (!FunctionOpen(s, T.DIALOGUE_STORE)) return 'Boutique ещё закрыт';
    const times = Math.max(1, Number(r.buyNum) || 1);
    const cost = Number(r.itemNum1) * times;
    if (Have(socket.userData, Number(r.itemId1)) < cost) return 'не хватает монет';
    await UseItem(socket, Number(r.itemId1), cost);
    let flowers = 0;
    for (let i = 0; i < times; i++) if (Math.random() * 100 < Number(r.item3Probability)) flowers += Number(r.itemNum3) || 0;
    const items: Items = [[Number(r.itemId2), Number(r.itemNum2) * times]];
    if (flowers > 0) items.push([Number(r.itemId3), flowers]);
    await Give(socket, items);
    Send(socket, CmdID.activity.sdialoguebuy, Def('sdialoguebuy').Marshal({}));
    return null;
}

// Вход в игру: время события (srefreshacttime шлёт отдельно), красные точки
export function OnLogin(socket: any) {
    if (!IsEventOpen(BANNER)) return;
    SendRedPoints(socket);
}

// Сбросить прогресс игрока (купленное в магазинах события тоже)
export function ResetPlayer(user: any) {
    delete user.PlayerInfo.UserInfo.lunia;
    const bought = user.PlayerInfo.UserInfo.shopBought;
    if (bought) for (const id of [35, 36]) delete bought[id];
    GetState(user);
}
