// Soul Rebuild (Мастерская → «Перестройка души», dialog/bag/rolereset) — как ждёт игра:
//  • crolereset {roleId, isPreview: 0} — предпросмотр: srolereset {roleId, isPreview: 0, itemList — что вернётся}.
//  • crolereset {roleId, isPreview: 1} — перестройка: тратится «Очищающая вода» (cdollremodeling по прорыву куклы:
//    itemID × itemnum), уровень → 1, прорыв → 0, навыки → начальные; возвращаются потраченные материалы:
//      — мана за уровни (crolelevelcfg по редкости, от 1-го уровня до текущего + опыт текущего уровня);
//      — материалы и мана прорывов (crolebreakcfg breaklv 0 … прорыв−1);
//      — мана и предметы открытых узлов навыков (cskillmap), кроме начального узла, который даётся бесплатно.
//    Эволюция, уникальное снаряжение, наряды, связь и надетое снаряжение остаются.
//    Ответ: данные кукол (srolelist) и srolereset {isPreview: 1, itemList — что вернулось}.
// Кукла-помощник друзьям не перестраивается (игра проверяет сама). Нужен прорыв ≥ 1.
import { CmdID } from '../../CmdID';
import RoleConfig from '../../excel/role/roleconfig.json';
import CRoleBreakCfg from '../../excel/role/crolebreakcfg.json';
import CRoleLevelCfg from '../../excel/role/crolelevelcfg.json';
import CSkillMap from '../../excel/skill/cskillmap.json';
import CSkillItem from '../../excel/item/cskillitem.json';
import CDollRemodeling from '../../excel/role/cdollremodeling.json';

const rows = (t: any): any[] => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data));
const Roles = new Map<number, any>(rows(RoleConfig).map(r => [Number(r.id), r]));
const Levels = new Map<number, any>(rows(CRoleLevelCfg).map(r => [Number(r.id), r]));
const Nodes = new Map<number, any>(rows(CSkillMap).map(r => [Number(r.id), r]));
const SkillItems = new Map<number, any>(rows(CSkillItem).map(r => [Number(r.id), r]));
const Remodel = rows(CDollRemodeling);
const MANA = 35002;
const RARITY_KEY: Record<number, string> = { 5: 'EXexp', 4: 'URexp', 3: 'SSRexp', 2: 'SRexp', 1: 'Rexp' };

// начальный узел навыков и навык (как в AddRole.ts)
function InitialSkill(cfg: any) {
    try {
        const assist = String(SkillItems.get(Number(cfg.contractskillid))?.assistskillID?.[0] ?? '');
        const base = parseInt(assist.substring(0, assist.length - 2));
        const node = [...Nodes.values()].find(n => Number(n.skillID) === base && String(n.frontNode) === '-1');
        if (!node) return { nodes: [] as number[], skills: [] as any[] };
        const item = SkillItems.get(Number(node.skillID));
        return { nodes: [Number(node.id)], skills: item ? [{ skillItemId: item.assistskillID[0], skillLevel: item.assistskillID[0], selected: 1, power: 0 }] : [] };
    } catch { return { nodes: [] as number[], skills: [] as any[] }; }
}

export function CostOf(role: any) { return Remodel.find(r => Number(r.breaklv) === Number(role.breakLv)) || null; }

export function Refund(role: any): [number, number][] {
    const cfg = Roles.get(Number(role.id));
    if (!cfg) return [];
    const out = new Map<number, number>();
    const add = (id: number, n: number) => { if (id && n > 0) out.set(id, (out.get(id) || 0) + n); };
    // уровни
    const key = RARITY_KEY[Number(cfg.rarity)] || 'Rexp';
    for (let lv = 1; lv < Number(role.lv); lv++) add(MANA, Number(Levels.get(lv)?.[key]) || 0);
    add(MANA, Math.max(0, Number(role.exp) || 0));
    // прорывы
    for (const b of rows(CRoleBreakCfg)) {
        if (Number(b.breakType) !== Number(cfg.breakType) || Number(b.breaklv) >= Number(role.breakLv)) continue;
        (b.itemId || []).forEach((id: number, i: number) => add(Number(id), Number(b.itemNum?.[i]) || 0));
        add(MANA, Number(b.goldcost) || 0);
    }
    // узлы навыков
    const initial = new Set(InitialSkill(cfg).nodes);
    for (const id of new Set<number>((role.unlockedNode || []).map(Number))) {
        if (initial.has(id)) continue;
        const n = Nodes.get(id);
        if (!n || Number(n.roleID) !== Number(role.id)) continue;
        (n.itemID || []).forEach((it: number, i: number) => add(Number(it), Number(n.itemNum?.[i]) || 0));
        add(MANA, Number(n.money) || 0);
    }
    return [...out.entries()];
}

const Info = (items: [number, number][]) => items.map(([id, number]) => ({ gain: 0, id, itemtype: 1, bagtype: 1, number, delTime: [] }));
const Reply = (socket: any, roleId: number, isPreview: number, itemList: any[]) =>
    socket.send(CmdID.rolereset.srolereset, require('../../def/login/rolereset/srolereset').default.Marshal({ roleId, isPreview, itemList } as any));

export async function Handle(socket: any, roleId: number, isPreview: number): Promise<string | null> {
    const user = socket.userData;
    const role = (user.PlayerInfo.Roles || []).find((r: any) => Number(r.id) === Number(roleId));
    if (!role) return 'нет такой куклы';
    const cost = CostOf(role);
    if (!cost || Number(role.breakLv) < 1) { Reply(socket, roleId, 0, []); return 'нужен прорыв 1 и выше'; }
    const refund = Refund(role);
    if (!isPreview) { Reply(socket, roleId, 0, Info(refund)); return null; }

    const { GetItemCount } = require('../Shop/ShopConfig');
    if (GetItemCount(user, Number(cost.itemID)) < Number(cost.itemnum)) return 'не хватает Очищающей воды';
    await require('../Item/UseItem').default(socket, Number(cost.itemID), Number(cost.itemnum));

    const cfg = Roles.get(Number(role.id));
    const init = InitialSkill(cfg);
    Object.assign(role, { lv: 1, exp: 0n, breakLv: 0, unlockedNode: init.nodes, contractSkill: init.skills, passiveskill: [] });
    try { await require('../Role/UpRoleExp').default(socket, Number(role.id), 0); } catch (e) { console.error(e); } // характеристики 1-го уровня
    const got = refund.length ? (await require('../Item/AddItem').default(socket, refund, true)).AddItemInfos || [] : [];
    await require('../../../server/import/login/srolelist').default(socket);
    try { require('../User/Heads').SyncHeads(socket); } catch {}
    Reply(socket, roleId, 1, got);
    console.log(`[Перестройка] ${user.PlayerInfo.UserInfo.userid}: кукла ${roleId} — уровень 1, прорыв 0; вернули ${JSON.stringify(refund)}`);
    return null;
}
