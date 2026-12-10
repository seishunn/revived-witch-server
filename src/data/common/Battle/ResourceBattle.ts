// Ресурсные миссии (cbattlestart 5): этап cresourcedungeonstage <-> бой cbattleinfo.
// Связь — через монстра: у этапа shapeID + levelShow, у монстра shapeID + npcLevel, монстр стоит в enemyPositions боя.
// bossID в cbattleinfo не годится: у этапов 4–6 Garrison/Damage/… (6016–6018, 6010–6012, 6022–6024, 6029–6032)
// там скопирован босс этапов 1–3 — раньше поиск по нему не находил бой, и этап не запускался.
import CBattleInfo from '../../excel/battle/cbattleinfo.json';
import CMonsterConfig from '../../excel/npc/cmonsterconfig.json';
import CResourceDungeonStage from '../../excel/dungeonselect/cresourcedungeonstage.json';

const Stages = Object.values<any>((CResourceDungeonStage as any).Data);
const Battles = Object.values<any>((CBattleInfo as any).Data);
const Monsters = Object.values<any>((CMonsterConfig as any).Data);
const EnemyIds = (b: any) => String(b?.enemyPositions || '').split(',').map(x => Number(x.split('@')[0])).filter(Boolean);

export function StageById(id: number) { return Stages.find(s => s.id === Number(id)); }

// бой этапа
export function BattleOfStage(stage: any) {
    const m = Monsters.find(x => x.shapeID === stage.shapeID && x.npcLevel === stage.levelShow);
    if (!m) return undefined;
    return Battles.find(b => b.bossID === m.id && EnemyIds(b).includes(m.id)) || Battles.find(b => EnemyIds(b).includes(m.id));
}

// этап по id боя (клиент в cbattleend шлёт id боя)
export function StageOfBattle(battleId: number) {
    const b = Battles.find(x => x.id === Number(battleId));
    if (!b) return undefined;
    for (const id of [...EnemyIds(b), Number(b.bossID)]) {
        const m = Monsters.find(x => x.id === id);
        const s = m && Stages.find(st => st.shapeID === m.shapeID && st.levelShow === m.npcLevel);
        if (s) return s;
    }
    return undefined;
}
