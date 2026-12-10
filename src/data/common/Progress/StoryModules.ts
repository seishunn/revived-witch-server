// Сюжетные бои-«модули» на этажах (таблица ceventbattleconfig): например Дилукка на 1-3, этаж 7.
// Игра показывает предупреждение «впереди сильный враг», игрок соглашается — игра шлёт cmodule и ждёт от сервера
// новое состояние модуля (smodule). Раньше сервер на cmodule не отвечал — враг просто стоял, бой не начинался.
//
// Состояния (их понимает игра, logic/scene/luaevent/templates/storybattle.lua):
//   0 — не начат (игра ждёт условие и показывает предупреждение)
//   1 — начат: игра проигрывает сценку перед боем и запускает бой
//   2 — идёт бой
//   3 — бой выигран: игра проигрывает сценку после победы и снова шлёт cmodule
//   4 — всё пройдено
//   5 — бой проигран: игра показывает «после поражения» и ждёт условие повтора
//   6 — повтор: сценка повтора и снова бой
// Переходы: cmodule 0→1, 3→4, 5→6; начало боя (cbattlestart) 1/6→2; конец боя (cbattleend) 2→3 (победа) или 5.
// Хранится в PlayerInfo.UserInfo.storyModules = { [id модуля]: состояние }.
import { CmdID } from '../../CmdID';
import ModuleTable from '../../excel/event/ceventbattleconfig.json';
import DungeonBattleTable from '../../excel/dungeonbattle/cdungeonbattleconfig.json';

const rows = (t: any): any[] => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data));
export const modules = rows(ModuleTable).map(m => ({ id: Number(m.id), scene: Number(m.scene), battle: Number(m.battleId) }));
// id в cdungeonbattleconfig → BattleID (его присылает cbattleend)
const battleIdOf = new Map<number, number>(rows(DungeonBattleTable).map(b => [Number(b.id), Number(b.BattleID)]));

function States(user: any): Record<string, number> {
    const info = user?.PlayerInfo?.UserInfo;
    if (!info) return {};
    if (!info.storyModules || typeof info.storyModules !== 'object') info.storyModules = {};
    return info.storyModules;
}
const StateOf = (user: any, id: number) => Number(States(user)[id]) || 0;

function SetState(socket: any, user: any, id: number, state: number) {
    States(user)[id] = state;
    console.log(`[Сюжетный бой] модуль ${id}: состояние ${state}`);
    const SModule = require('../../def/battle/smodule').default;
    socket.send(CmdID.battle.smodule, SModule.Marshal({ id, statue: state }));
}

// Состояние модуля, чей бой — battleId (BattleID, например 1187); null — бой не из модуля
export function ModuleStateOfBattle(user: any, battleId: number): number | null {
    const m = modules.find(m => m.battle === Number(battleId) || battleIdOf.get(m.battle) === Number(battleId));
    return m ? StateOf(user, m.id) : null;
}

// Для senterdungeon: состояния модулей этого этажа
export function ModulesForScene(user: any, scene: number): { id: number; statue: number }[] {
    return modules.filter(m => m.scene === Number(scene)).map(m => ({ id: m.id, statue: StateOf(user, m.id) }))
        .filter(m => m.statue !== 0);
}

// Игрок согласился / сценка закончилась (cmodule)
export async function OnModuleRequest(socket: any, id: number) {
    const user = socket.userData;
    if (!modules.some(m => m.id === Number(id))) { console.log(`[Сюжетный бой] нет модуля ${id}`); return; }
    const next: Record<number, number> = { 0: 1, 3: 4, 5: 6 };
    const cur = StateOf(user, id);
    if (cur in next) {
        SetState(socket, user, id, next[cur]);
        if (cur === 3) await require('./StoryItems').OnModuleDone(socket, id); // сценка после победы могла отдать предмет
        if (cur === 3) await require('./ZoneAutoComplete').OnModuleFinished(socket, id); // 5-18 — этаж без выхода
        if (cur === 0) require('./Tasks').OnChange(socket); // задания, которые выполняются в начале сценки модуля (Tasks.ts, started)
    }
    else SetState(socket, user, id, cur); // повторный запрос — просто напоминаем состояние
}

// Сценка после победы увела на другую сцену (3-18 → Memory Scene): модуль этой сцены закончен (DungeonEvents.ts, CloseOnJump)
export async function CloseOnJump(socket: any, scene: number) {
    for (const m of modules) {
        if (m.scene !== Number(scene) || StateOf(socket.userData, m.id) !== 3) continue;
        States(socket.userData)[m.id] = 4;
        console.log(`[Сюжетный бой] модуль ${m.id}: состояние 4 (переход на другую сцену)`);
        await require('./StoryItems').OnModuleDone(socket, m.id);
    }
}

// Начался бой (cbattlestart, id — номер в cdungeonbattleconfig)
export function OnBattleStart(socket: any, user: any, scene: number, dungeonBattleId: number) {
    for (const m of modules) {
        if (m.scene !== Number(scene) || m.battle !== Number(dungeonBattleId)) continue;
        const cur = StateOf(user, m.id);
        if (cur === 1 || cur === 6) SetState(socket, user, m.id, 2);
    }
}

// Бой закончился (cbattleend, battleId — BattleID, например 1187)
export function OnBattleEnd(socket: any, user: any, scene: number, battleId: number, won: boolean) {
    for (const m of modules) {
        if (m.scene !== Number(scene)) continue;
        if (m.battle !== Number(battleId) && battleIdOf.get(m.battle) !== Number(battleId)) continue;
        const cur = StateOf(user, m.id);
        if (cur === 1 || cur === 2 || cur === 6) SetState(socket, user, m.id, won ? 3 : 5);
    }
}

// Сброс прогресса в панели — забыть модули этих этажей
export function ForgetModuleScenes(user: any, scenes: number[]): number[] {
    const set = new Set(scenes.map(Number));
    const st = States(user);
    const removed = modules.filter(m => set.has(m.scene) && m.id in st).map(m => m.id);
    for (const id of removed) delete st[id];
    return removed;
}

// Номера боёв (BattleID) модулей, которые уже выиграны (состояние 3 или 4) — для NPC, зависящих от победы
export function WonModuleBattles(user: any): number[] {
    const st = States(user);
    return modules.filter(m => st[m.id] === 3 || st[m.id] === 4).map(m => battleIdOf.get(m.battle) || 0).filter(Boolean);
}

// Бой (id в cdungeonbattleconfig) принадлежит модулю — у модулей своё сохранение, напоминать о них при входе не нужно
export function IsModuleBattle(dungeonBattleId: number): boolean {
    return modules.some(m => m.battle === Number(dungeonBattleId));
}
