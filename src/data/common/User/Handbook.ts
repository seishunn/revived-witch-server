// Архив (Archive, 图鉴) — как ждёт игра (dialog/handbook/*, DM_HandBook, BM_HandBook:IsBookUnLock):
//  • при входе — shandbook: открытые записи каждого раздела; новая запись — srefreshhandbook {id, bookType}.
//  • Equipment (EQUIP 1): номер записи cequip_handbook = номер предмета-снаряжения. Открывается при получении.
//  • Monster (MONSTER 2): запись cmonster_handbook с тем же обликом (shapeID), что у монстра (cmonsterconfig).
//    Открывается при победе в бою с ним. При входе — заодно монстры уже пройденных этажей сюжета
//    (cdungeonselectmainline.monsterid — там сразу номера записей архива), чтобы прошлые бои не пропали.
//  • Character (ROLE 3): куклы игрока; значение — 1, если есть неполученная награда симпатии (красная точка).
//  • Карта связей: NPC 4 (cnpcconfig_handbook), миры 5 (cworldconfig_handbook), силы 6 (caffiliation_handbook) —
//    у всех условие открытия 0, т. е. открыты сразу.
//  • Memory (ACTIVITY 7, calbumconfig): картинки событий-пазлов. Получались за собранный пазл в событии;
//    после события недостающие кусочки (soulNums) можно «дособрать»: crepairhandbook — 50 алмазов за кусочек
//    (окно 121), затем srefreshhandbook + shandbooksoulnum {HandBookId, soulNum: 0}. В пазле 16 кусочков (cbpjigsaw).
import { CmdID } from '../../CmdID';
import CEquipBook from '../../excel/handbook/cequip_handbook.json';
import CMonsterBook from '../../excel/handbook/cmonster_handbook.json';
import CNpcBook from '../../excel/handbook/cnpcconfig_handbook.json';
import CWorldBook from '../../excel/handbook/cworldconfig_handbook.json';
import CForceBook from '../../excel/handbook/caffiliation_handbook.json';
import CAlbum from '../../excel/handbook/calbumconfig.json';
import CMonster from '../../excel/npc/cmonsterconfig.json';
import MainLine from '../../excel/dungeonselect/cdungeonselectmainline.json';

const rows = (t: any) => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data)) as any[];
export const BookType = { EQUIP: 1, MONSTER: 2, ROLE: 3, NPC: 4, WORLD: 5, FORCE: 6, ACTIVITY: 7 };
const EquipIds = new Set(rows(CEquipBook).map(r => Number(r.id)));
const BookByShape = new Map<number, number[]>();
for (const r of rows(CMonsterBook)) {
    const s = Number(r.shapeID);
    if (!BookByShape.has(s)) BookByShape.set(s, []);
    BookByShape.get(s)!.push(Number(r.id));
}
const MonsterBookIds = new Set(rows(CMonsterBook).map(r => Number(r.id)));
const ShapeOfMonster = new Map<number, number>(rows(CMonster).map(r => [Number(r.id), Number(r.shapeID)]));
// У части записей (Priestess Flare, весь лес 2 главы…) облик другой, чем у монстра в бою, — их ищем по имени.
// Без этого Flare не попадала в архив и «Flare Shattered» не приходило. Имя берём, только если оно не повторяется,
// у облика монстра нет своей записи, и это не монстры событий (записи 2000+, облики 50000+)
const plainName = (s: any) => String(s || '').replace(/[\s-]/g, '');
{
    const monsters = rows(CMonster), used = new Set(monsters.map(r => Number(r.shapeID)));
    const lost = rows(CMonsterBook).filter(r => Number(r.id) < 2000 && !used.has(Number(r.shapeID)));
    for (const b of lost) {
        const name = plainName(b.name);
        if (!name || lost.filter(x => plainName(x.name) === name).length > 1) continue;
        for (const s of new Set(monsters.filter(m => plainName(m.name) === name).map(m => Number(m.shapeID))))
            if (s < 50000 && !BookByShape.get(s)?.some(id => id < 2000 && !lost.some(x => Number(x.id) === id)))
                BookByShape.set(s, [...(BookByShape.get(s) || []), Number(b.id)]);
    }
}
const PIECES = 16;          // кусочков в пазле
const PIECE_PRICE = 50;     // алмазов за кусочек (окно 121: «num * 50»)
const DIAMOND = 35001;

const Lists: Record<number, string> = { 1: 'equips', 2: 'monsters', 4: 'npc', 5: 'worlds', 6: 'forces', 7: 'activities' };

function Info(user: any) {
    const p = user.PlayerInfo;
    if (!p.HandbookInfo || typeof p.HandbookInfo !== 'object') p.HandbookInfo = {};
    const h = p.HandbookInfo;
    for (const k of ['equips', 'monsters', 'roles', 'npc', 'worlds', 'forces', 'activities', 'soulNums', 'lockedRoles']) if (!Array.isArray(h[k])) h[k] = [];
    return h;
}
const Has = (h: any, type: number, id: number) => h[Lists[type]].map(Number).includes(id);

// Записи-монстры для монстров (по облику)
export function MonsterBooks(monsterIds: number[]): number[] {
    const out = new Set<number>();
    for (const id of monsterIds) for (const b of BookByShape.get(ShapeOfMonster.get(Number(id)) || -1) || []) out.add(b);
    return [...out];
}

function FavourRed(role: any) {
    const lv = Number(role.relationLevel) || 0;
    const got = (Array.isArray(role.receiveList) ? role.receiveList : []).map(Number);
    for (let i = 1; i <= lv; i++) if (!got.includes(i)) return 1;
    return 0;
}

// Перед отправкой shandbook при входе: всё, что игрок уже открыл раньше
export function Sync(user: any) {
    const h = Info(user);
    const add = (type: number, ids: number[]) => { const list = h[Lists[type]]; for (const id of ids) if (!list.includes(id)) list.push(id); };
    // снаряжение в сумке
    const bag = require('../Equip/Equip').EquipBag(user);
    add(BookType.EQUIP, (bag.items || []).map((i: any) => Number(i.id)).filter((id: number) => EquipIds.has(id)));
    // монстры пройденных этажей сюжета
    const progress = require('../Progress/Progress').GetProgress(user);
    const passed = rows(MainLine).filter(f => Number(f.sort) <= progress);
    // monsterid этажа — это уже номера записей cmonster_handbook (так их показывает окно этажа, monstertabcell.lua)
    add(BookType.MONSTER, [...new Set(passed.flatMap(f => (f.monsterid || []).map(Number)))].filter(id => MonsterBookIds.has(id)));
    // карта связей — открыта сразу (условие 0)
    add(BookType.NPC, rows(CNpcBook).filter(r => (r.unlockCondition || [0]).map(Number).includes(0)).map(r => Number(r.id)));
    add(BookType.WORLD, rows(CWorldBook).map(r => Number(r.id)));
    add(BookType.FORCE, rows(CForceBook).filter(r => !Number(r.unlockCondition)).map(r => Number(r.id)));
    // куклы
    h.roles = (user.PlayerInfo.Roles || []).map((r: any) => [Number(r.id), FavourRed(r)] as [number, number]);
    // пазлы прошедших событий: недостающие кусочки
    h.soulNums = rows(CAlbum).filter(a => !h.activities.includes(Number(a.id))).map(a => [Number(a.id), PIECES] as [number, number]);
    return h;
}

function Unlock(socket: any, type: number, ids: number[]) {
    const h = Info(socket.userData);
    for (const id of ids) {
        if (Has(h, type, id)) continue;
        h[Lists[type]].push(id);
        socket.send(CmdID.user.srefreshhandbook, require('../../def/user/srefreshhandbook').default.Marshal({ id, bookType: type }));
    }
}

// Получено снаряжение (Equip.AddEquips)
export function OnEquips(socket: any, itemIds: number[]) {
    Unlock(socket, BookType.EQUIP, itemIds.map(Number).filter(id => EquipIds.has(id)));
}
// Выигран бой (cbattleend)
export function OnMonstersDefeated(socket: any, monsterIds: number[]) {
    const ids = MonsterBooks(monsterIds);
    const fresh = ids.filter(id => !Has(Info(socket.userData), BookType.MONSTER, id));
    if (fresh.length) console.log(`[Архив] ${socket.userData.PlayerInfo.UserInfo.userid}: монстры ${fresh.join(',')}`);
    Unlock(socket, BookType.MONSTER, ids);
}

// Memory: пазл собран в событии (Activity/Puzzle.ts) — картинка открыта, дособирать нечего
export function OnPuzzleDone(socket: any, id: number) {
    const h = Info(socket.userData);
    h.soulNums = (h.soulNums || []).filter(([k]: any) => Number(k) !== id);
    Unlock(socket, BookType.ACTIVITY, [id]);
    socket.send(CmdID.user.shandbooksoulnum, require('../../def/user/shandbooksoulnum').default.Marshal({ HandBookId: id, soulNum: 0 }));
    console.log(`[Архив] ${socket.userData.PlayerInfo.UserInfo.userid}: картинка ${id} — пазл собран`);
}

// Memory: дособрать пазл за алмазы
export async function Repair(socket: any, id: number) {
    const h = Info(socket.userData);
    const entry = h.soulNums.find(([k]: any) => Number(k) === id);
    const num = entry ? Number(entry[1]) : 0;
    if (Has(h, BookType.ACTIVITY, id) || num <= 0) return;
    const cost = num * PIECE_PRICE;
    if (require('../Shop/ShopConfig').GetItemCount(socket.userData, DIAMOND) < cost) {
        socket.send(CmdID.notify.ssendmsgnotify, require('../../def/notify/ssendmsgnotify').default.Marshal({ msgId: 100077, parameters: [] }));
        return;
    }
    await require('../Item/UseItem').default(socket, DIAMOND, cost);
    const h2 = Info(socket.userData);
    h2.soulNums = h2.soulNums.filter(([k]: any) => Number(k) !== id);
    Unlock(socket, BookType.ACTIVITY, [id]);
    socket.send(CmdID.user.shandbooksoulnum, require('../../def/user/shandbooksoulnum').default.Marshal({ HandBookId: id, soulNum: 0 }));
    console.log(`[Архив] ${socket.userData.PlayerInfo.UserInfo.userid}: картинка ${id} дособрана за ${cost} алмазов`);
}
