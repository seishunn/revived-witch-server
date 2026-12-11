// Алхимическая лаборатория (здание 400 во дворе) — как ждёт игра (dialog/alchemy, DM_Alchemy, BM_Alchemy):
//  • caddroleinalchemy {roleId} — отправить куклу-помощника (одна; 0 — убрать). Ответ srefreshalchemy с новым roleId.
//    Кукла уходит из Домика ведьмы (и обратно: поселили в домик — уходит из лаборатории).
//  • cstartalchemy {formulaId, formulaNum} — варка по рецепту calchemyformula:
//      материалы items × num × formulaNum, энергия куклы emotionCost × formulaNum (если кукла отправлена),
//      продукт outcome × outcomeNum × formulaNum (mainResult), опыт getExp × formulaNum (не больше alchemyexplimit).
//      Побочный продукт (только у типов calchemyformulatype.byproduct = 1): за каждую варку шанс
//      calchemylv.byproductProbability % + навык двора куклы (cyardskill.alchemyProbability, если тип подходит и есть энергия;
//      с 3-й ступени — ×1.5, calchemystageeffects 2) + 2 % за ступени 2, 4, 5 (эффекты 1, 3, 4);
//      с 6-й ступени — 5 % шанс удвоить побочный продукт («Creatio ex Nihilo», effect = 1). Побочный продукт — ещё один outcome.
//      Ответ srefreshalchemy {alchemy, mainResult, secondResult, effect} — игра показывает окно «Получено».
//  • calchemyranklevelup — повысить ранг, когда опыта ≥ calchemylv[ранг].exp: опыт тратится, ступень — calchemylv.alchemystage.
//    Ответ salchemyranklevelup {level, stage, exp}.
// Хранится: PlayerInfo.UserInfo.yard.alchemy = { role, rank, exp }.
import { CmdID } from '../../CmdID';
import FormulaCfg from '../../excel/courtyard/calchemyformula.json';
import FormulaTypeCfg from '../../excel/courtyard/calchemyformulatype.json';
import LvCfg from '../../excel/courtyard/calchemylv.json';
import StageCfg from '../../excel/courtyard/calchemystage.json';
import EffectCfg from '../../excel/courtyard/calchemystageeffects.json';
import YardSkillCfg from '../../excel/courtyard/cyardskill.json';
import RoleConfig from '../../excel/role/roleconfig.json';

const rows = (t: any) => Object.values(t.Data) as any[];
const Formulas = new Map<number, any>(rows(FormulaCfg).map(r => [Number(r.id), r]));
const Types = new Map<number, any>(rows(FormulaTypeCfg).map(r => [Number(r.id), r]));
const Lvs = new Map<number, any>(rows(LvCfg).map(r => [Number(r.id), r]));
const MaxRank = Math.max(...Lvs.keys());
const Stages = new Map<number, any>(rows(StageCfg).map(r => [Number(r.id), r]));
const Effects = new Map<number, any>(rows(EffectCfg).map(r => [Number(r.id), r]));
const YardSkills = new Map<number, any>(rows(YardSkillCfg).map(r => [Number(r.id), r]));
const RoleYardSkills = new Map<number, number[]>(rows(RoleConfig).map(r => [Number(r.id), (r.yardskillid || []).map(Number)]));
const ALCHEMY = 400;

interface State { role: number; rank: number; exp: number }
function Y() { return require('./Yard'); }
export function StateOf(user: any): State {
    const y = Y().GetYard(user);
    if (!y.alchemy || typeof y.alchemy !== 'object') y.alchemy = {};
    const a = y.alchemy;
    a.role = Number(a.role) || 0;
    a.rank = Math.max(1, Math.min(MaxRank, Number(a.rank) || 1));
    a.exp = Math.max(0, Number(a.exp) || 0);
    if (a.role && (user.PlayerInfo.Roles || []).length && !(user.PlayerInfo.Roles || []).some((r: any) => Number(r.id) === a.role)) a.role = 0;
    return a;
}
const StageOf = (rank: number) => Number(Lvs.get(rank)?.alchemystage) || 1;

export function Bean(user: any) {
    const y = Y().GetYard(user);
    const lv = Y().Level(y, ALCHEMY);
    const st = StateOf(user);
    return { id: ALCHEMY, buildLevel: lv, alchemyLevel: lv > 0 ? st.rank : 0, alchemyStage: lv > 0 ? StageOf(st.rank) : 0, alchemyExperience: st.exp, roleId: st.role };
}
function Send(socket: any, mainResult: any[] = [], secondResult: any[] = [], effect = 0) {
    socket.send(CmdID.yard.srefreshalchemy, require('../../def/yard/srefreshalchemy').default.Marshal({ alchemy: Bean(socket.userData), mainResult, secondResult, effect } as any));
}

// эффекты ступени: все эффекты ступеней ≤ stage (calchemystage.stageeffects → calchemystageeffects)
function StageEffects(stage: number) {
    const out: any[] = [];
    for (let s = 1; s <= stage; s++) { const e = Effects.get(Number(Stages.get(s)?.stageeffects)); if (e) out.push(e); }
    return out;
}

export function Dispatch(socket: any, roleId: number): string | null {
    const user = socket.userData;
    const y = Y().GetYard(user);
    if (Y().Level(y, ALCHEMY) <= 0) return 'лаборатория не построена';
    const st = StateOf(user);
    roleId = Number(roleId) || 0;
    if (roleId && !(user.PlayerInfo.Roles || []).some((r: any) => Number(r.id) === roleId)) return 'нет такой куклы';
    if (roleId && require('./Training').IsTraining(user, roleId)) return 'кукла на тренировке';
    require('./Energy').Settle(user);
    st.role = roleId;
    if (roleId) {
        try { require('./Mirror').OnRolesMoved(socket, [roleId]); } catch (e) { console.error(e); } // из зеркала
        // из домика ведьмы
        try {
            const C = require('./Cabin');
            const room = C.GetRoom(y, Y().Level(y, Y().B.ROOM));
            for (const [id, fl] of Object.entries<any>(room.floors)) {
                if (!(fl.roles || []).includes(roleId)) continue;
                fl.roles = fl.roles.filter((k: number) => k !== roleId);
                require('./Energy').Settle(user);
                socket.send(CmdID.yard.srefreshfloor, require('../../def/yard/srefreshfloor').default.Marshal({ floor: C.FloorBean(room, Number(id)) } as any));
            }
        } catch (e) { console.error(e); }
    }
    Send(socket);
    return null;
}
// кукол поселили в домик — если среди них помощник лаборатории, он уходит оттуда
export function OnRolesMoved(socket: any, keys: number[]) {
    const st = StateOf(socket.userData);
    if (st.role && keys.map(Number).includes(st.role)) { st.role = 0; Send(socket); }
}

function RoleSkill(user: any, roleId: number, type: number) {
    if (!roleId) return null;
    for (const id of RoleYardSkills.get(roleId) || []) {
        const s = YardSkills.get(id);
        if (s && Number(s.functionID) === ALCHEMY) return String(s.alchemyType || '').split(';').map(Number).includes(type) ? s : null;
    }
    return null;
}

export async function Start(socket: any, formulaId: number, num: number): Promise<string | null> {
    const user = socket.userData;
    const y = Y().GetYard(user);
    const lv = Y().Level(y, ALCHEMY);
    const f = Formulas.get(Number(formulaId));
    num = Math.floor(Number(num) || 0);
    if (lv <= 0) return 'лаборатория не построена';
    if (!f) return 'нет такого рецепта';
    if (num < 1) return 'количество';
    if (Number(f.unlockLv) > lv) return `рецепт открывается на ${f.unlockLv} уровне лаборатории`;
    const { GetItemCount } = require('../Shop/ShopConfig');
    const cost: [number, number][] = (f.items || []).map((id: number, i: number) => [Number(id), (Number(f.num?.[i]) || 0) * num] as [number, number]).filter(([id, n]: any) => id && n > 0);
    for (const [id, n] of cost) if (GetItemCount(user, id) < n) return 'не хватает материалов';
    const st = StateOf(user);
    const Energy = require('./Energy');
    const need = (Number(f.emotionCost) || 0) * num;
    const energyBefore = st.role ? Energy.Energy(user, st.role) : 0;
    if (st.role && need > 0 && energyBefore < need * Energy.RATIO) return 'у куклы не хватает энергии';
    const UseItem = require('../Item/UseItem').default;
    for (const [id, n] of cost) await UseItem(socket, id, n);
    if (st.role && need > 0) { Energy.Spend(user, st.role, need); Energy.SendRoles(socket, [st.role]); }

    // побочный продукт
    let second = 0, effect = 0;
    if (Number(Types.get(Number(f.type))?.byproduct) === 1) {
        const stage = StageOf(st.rank);
        const effs = StageEffects(stage);
        let p = Number(Lvs.get(st.rank)?.byproductProbability) || 0;
        p += effs.filter(e => Number(e.stageeffecttype) === 1).reduce((s, e) => s + (Number(e.stageeffectparameter1) || 0), 0);
        const skill = energyBefore > 0 ? RoleSkill(user, st.role, Number(f.type)) : null;
        if (skill) {
            const mul = effs.filter(e => Number(e.stageeffecttype) === 2).reduce((m, e) => m * ((Number(e.stageeffectparameter1) || 10) / 10), 1);
            p += (Number(skill.alchemyProbability) || 0) * mul;
        }
        for (let i = 0; i < num; i++) if (Math.random() * 100 < p) second++;
        const dbl = effs.find(e => Number(e.stageeffecttype) === 3);
        if (second > 0 && dbl && Math.random() * 100 < (Number(dbl.stageeffectparameter1) || 0)) { second *= Number(dbl.stageeffectparameter2) || 2; effect = 1; }
    }
    const AddItem = require('../Item/AddItem').default;
    const main = await AddItem(socket, [[Number(f.outcome), (Number(f.outcomeNum) || 1) * num]], true);
    const sec = second > 0 ? await AddItem(socket, [[Number(f.outcome), second]], true) : { AddItemInfos: [] };
    // опыт
    const limit = Number(Lvs.get(st.rank)?.alchemyexplimit);
    st.exp += (Number(f.getExp) || 0) * num;
    if (limit > 0) st.exp = Math.min(st.exp, limit);
    try { require('../User/Achievement').Count(user, 'alchemy', num); require('../User/Achievement').Check(socket); } catch {}
    Send(socket, main.AddItemInfos || [], sec.AddItemInfos || [], effect);
    console.log(`[Алхимия] ${user.PlayerInfo.UserInfo.userid}: рецепт ${formulaId} ×${num} → ${f.outcome} ×${(Number(f.outcomeNum) || 1) * num}` + (second ? `, побочный ×${second}` : '') + `, опыт ${st.exp}`);
    return null;
}

export function RankUp(socket: any): string | null {
    const st = StateOf(socket.userData);
    const need = Number(Lvs.get(st.rank)?.exp) || 0;
    if (st.rank >= MaxRank || need <= 0) return 'максимальный ранг';
    if (st.exp < need) return 'не хватает опыта';
    st.exp -= need;
    st.rank++;
    socket.send(CmdID.yard.salchemyranklevelup, require('../../def/yard/salchemyranklevelup').default.Marshal({ level: st.rank, stage: StageOf(st.rank), exp: st.exp } as any));
    return null;
}
