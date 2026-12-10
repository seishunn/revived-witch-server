// Бой 1186 на 1-2 (этаж 5, босс перед падением). В оригинале игрок побеждает, затем сценка «Magic … has run out»,
// катсцена падения и город: окно «Трофеи» этажа и обучение призыву. Опыта за самого босса нет.
// Сам бой не меняем — только награду и возврат в город (battle_cbattleend.ts, battle_centermaincity.ts).
export const STORY_KILL_BATTLES = new Set([1186]);
const DUNGEON = 3;

export function IsStoryKill(battleType: number, battleId: number) {
    return Number(battleType) === DUNGEON && STORY_KILL_BATTLES.has(Number(battleId));
}

// К этому моменту в оригинале ведьма 9 уровня: обучение «To confront the unpredictable enemies, enhance your Dolls»
// (guide 2) клиент считает пройденным, когда ведьма достигает 9 уровня (cguidelinkconfig 2, EndCondition 3 — роль 1, lv ≥ 9),
// и после призыва его нет; следом идёт «The Backup Doll feature is unlocked» (guide 45 — после guide 2).
// На записи оригинала у ведьмы Lv. 9. Итоги боя 1186 игра не показывает — опыт за него добираем до 9 уровня.
const WITCH = 1, WITCH_LV = 9;
export async function RaiseWitch(socket: any) {
    const role = socket.userData?.PlayerInfo?.Roles?.find((r: any) => r.id === WITCH);
    if (!role || Number(role.lv) >= WITCH_LV) return;
    const cfg = Object.values<any>(require('../../excel/role/roleconfig.json').Data).find((r: any) => r.id === WITCH);
    const key = ({ 5: 'EXexp', 4: 'URexp', 3: 'SSRexp', 2: 'SRexp', 1: 'Rexp' } as any)[Number(cfg?.rarity)] || 'SRexp';
    const levels = require('../../excel/role/crolelevelcfg.json').Data as any[];
    let need = -Number(role.exp || 0);
    for (let lv = Number(role.lv); lv < WITCH_LV; lv++) need += Number(levels.find(l => l.id === lv)?.[key]) || 0;
    if (need > 0) await require('../Role/UpRoleExp').default(socket, WITCH, need);
    console.log(`[1186] ведьма: опыт +${need} → ${role.lv} уровень`);
}
