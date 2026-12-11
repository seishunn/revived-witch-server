// Награды за бои, сундуки и этажи сюжета + уровень игрока. Меняется в панели, вкладка «Награды».
//
// settings/rewards.json (чего нет в файле — берётся из DefaultRewards):
//   battle   — победа в обычном бою:            { roleExp, playerExp, favour, items: [[id, n]] }
//              favour — симпатия («сердечки») каждой кукле отряда; в итогах боя игра показывает «+N»
//   boss     — победа в бою с боссом:            то же
//   resource — победа в ресурсной миссии:        то же + dropCount (сколько каждого предмета из таблицы этапа)
//              + mayDropChance — шанс (%) каждого «может выпасть» этапа (mayDropItems: случайное снаряжение, рунные камни)
//   lose     — поражение / отступление:          то же (по умолчанию ничего)
//   chest    — сундук на карте:   { useTable, items }  useTable — по таблице этажа («возможная добыча» + Hematite), где нет — items
//   floor    — первое прохождение этажа сюжета: { useTable, items }  useTable — firstItems этажа
//   floorDrop — шанс второго материала за обычный сюжетный бой и разброс маны за бой ±spread %.
//              Для отдельных byBattle без точного списка chance применяется к «Возможной добыче» этажа.
//   byBox    — сундук с особой добычей: номер (cboxconfig) → предметы; breakable — коробки и вазы на этажах
//   manaTree — жила маны на этаже: perCrystal маны за каждый высыпавшийся кристалл (их в жиле 5)
//   monsterHpBars — у врагов все полоски здоровья из таблицы игры (раньше сервер брал только первую)
//   byBattle — награда за конкретный бой сюжета (номер боя → { roleExp, playerExp, favour, mana }), вместо battle/boss.
//              Числа — с записей оригинала; mana идёт с тем же разбросом floorDrop.spread.
//              items — точный список предметов из итогов оригинала: тогда без добычи этажа (Magic Crystal, «может выпасть»),
//              в окне Victory ровно эти предметы; мана — с разбросом, если не указано exactMana: true.
//
// Таблицы игры (cdungeonselectmainline, cresourcedungeonstage) говорят, ЧТО даёт этаж и сундук. Сколько даёт
// обычный бой, знал только официальный сервер — поэтому эти числа задаются здесь.
import { ReadSettings, WriteSettings } from '../../../admin/SettingsFile';
import MainLineTable from '../../excel/dungeonselect/cdungeonselectmainline.json';
import ResourceStageTable from '../../excel/dungeonselect/cresourcedungeonstage.json';
import BoxTable from '../../excel/sceneinteractive/cboxconfig.json';
import PlayerLevelTable from '../../excel/role/cplayerlevel.json';

export type Items = [number, number][];
export interface BattleReward { roleExp: number; playerExp: number; favour?: number; items: Items; exact?: boolean }
export interface RewardsFile {
    battle: BattleReward;
    boss: BattleReward;
    resource: BattleReward & { dropCount: number; mayDropChance: number };
    lose: BattleReward;
    chest: { useTable: boolean; items: Items };
    floor: { useTable: boolean; items: Items };
    floorDrop: { chance: number; spread: number };
    manaTree: { perCrystal: number; byScene?: Record<string, number> };
    monsterHpBars: boolean;
    byBox: Record<string, Items>;
    breakable: Items;
    byBattle: Record<string, { roleExp: number; playerExp: number; favour: number; mana: number; items?: Items; exactMana?: boolean }>;
}

// Опыт героя 1→2 уровня по таблице: 60 (R) … 150 (UR); опыт игрока 1→2: 300, до 5-го уровня (нужен для 2.5-1) — 4000
// Обычный бой — как на записи оригинала (пролог): ~1000 маны, 20 опыта игроку, 150 опыта куклам
export const DefaultRewards: RewardsFile = {
    battle: { roleExp: 150, playerExp: 20, favour: 20, items: [[35002, 1000]] },
    boss: { roleExp: 200, playerExp: 60, favour: 40, items: [[35002, 1000]] },
    resource: { roleExp: 60, playerExp: 20, favour: 20, items: [[35002, 300]], dropCount: 3, mayDropChance: 30 },
    lose: { roleExp: 0, playerExp: 0, favour: 0, items: [] },
    chest: { useTable: true, items: [[35002, 500]] },
    floor: { useTable: true, items: [] },
    floorDrop: { chance: 30, spread: 5 },
    // 5 кристаллов = 100 маны за жилу, как в оригинале (1-1, Floor 3); на 1-3 (Floor 7, 8, 9) жила даёт 200 — byScene: сцена → мана за жилу
    manaTree: { perCrystal: 20, byScene: { '10007': 200, '10009': 200, '10010': 200 } },
    monsterHpBars: true,
    // Сундук с особой добычей (id из cboxconfig → предметы). 1-1 Floor 4, сундук вверху карты (5) — Hematite и 200 маны
    // 1-2 Floor 5 (7) и Floor 6 (194) — Hematite и 200 маны; 1-3 Floor 7 (9) — Basic Skill Pact (74000), 2 Hematite, 200 маны
    byBox: { '5': [[76000, 1], [35002, 200]], '7': [[76000, 1], [35002, 200]], '194': [[76000, 1], [35002, 200]], '9': [[74000, 1], [76000, 2], [35002, 200]] },
    // Коробки и вазы на этажах (cboxconfig reward_id 2784, t1_m_interactive_*): 450 маны, как в оригинале (1-1 Floor 3, 4)
    breakable: [[35002, 450]],
    byBattle: {
        // Пролог: Grotesque (бой 1120) — ~1000 маны с разбросом (в оригинале выпало 1026) и знак Эрешкигаль (31100) ×1,
        // +150 опыта ведьме, +20 опыта игроку
        '1120': { roleExp: 150, playerExp: 20, favour: 0, mana: 1000, items: [[31100, 1]] },
        // 1-1, Floor 3 (сцена 10002): летучие мыши — 51 маны, +50 опыта куклам, +10 сердец
        // опыта игроку нет: после этого боя у аккаунта 80 (как в оригинале), с +20 становилось 100
        '1129': { roleExp: 50, playerExp: 0, favour: 10, mana: 50, items: [[74003, 1]] }, // + Shimmering Light ×1
        // 1-1, Floor 4 (сцена 10003): четыре летучие мыши — 50 маны, +50 опыта куклам, +10 сердец, +30 опыта игроку
        '1126': { roleExp: 50, playerExp: 30, favour: 10, mana: 50, items: [[74003, 1]] }, // + Shimmering Light ×1
        // 1-2, Floor 5 (сцена 10004): суккуб — 161 маны, +160 опыта куклам, +30 сердец, +60 опыта игроку
        '1128': { roleExp: 160, playerExp: 60, favour: 30, mana: 160, items: [[74003, 1]] }, // + Shimmering Light ×1
        // 1-3, Floor 7 (сцена 10007): Deathscythe — 3000 маны, печать и знак Эрешкигаль (31123 ×1, 31100 ×2),
        // низшие кристаллы разрушения и убийства (75003, 75006) по 5; +300 опыта куклам, +150 сердец, +40 опыта игроку (170 → 210)
        // 1-3, Floor 8 (сцена 10009): летучие мыши (1312) и «зелёные» летучие мыши (1313, обучение автобою);
        // 1-3, Floor 9 (сцена 10010): книги (1314) — 100 маны, Shimmering Light ×1, +100 опыта куклам, +15 сердец, +20 опыта игроку
        '1312': { roleExp: 100, playerExp: 20, favour: 15, mana: 100, items: [[74003, 1]] },
        '1313': { roleExp: 100, playerExp: 20, favour: 15, mana: 100, items: [[74003, 1]] },
        '1314': { roleExp: 100, playerExp: 20, favour: 15, mana: 100, items: [[74003, 1]] },
        // Воспоминание «Деревня» (сцена 11004, сценка 2001 в городе): бои с Wrathscythe (1123, 1124) —
        // без маны и предметов, +200 опыта куклам, +15 сердец, +10 опыта игроку
        '1123': { roleExp: 200, playerExp: 10, favour: 15, mana: 0, items: [] },
        '1124': { roleExp: 200, playerExp: 10, favour: 15, mana: 0, items: [] },
        '1187': { roleExp: 300, playerExp: 40, favour: 150, mana: 3000, exactMana: true, items: [[31123, 1], [31100, 2], [75003, 5], [75006, 5]] },
    },
};

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
function Merge(saved: any): RewardsFile {
    const out = clone(DefaultRewards) as any;
    if (saved && typeof saved === 'object') {
        for (const k of Object.keys(out)) {
            if (!(k in saved)) continue;
            out[k] = Array.isArray(out[k]) ? (Array.isArray(saved[k]) ? saved[k] : out[k]) : typeof out[k] === 'object' ? { ...out[k], ...saved[k] } : saved[k];
        }
        // жила по сценам — по отдельности: новые сцены из DefaultRewards появляются и у старого файла настроек
        if (saved.manaTree?.byScene) out.manaTree.byScene = { ...(DefaultRewards.manaTree.byScene || {}), ...saved.manaTree.byScene };
    }
    // null в файле — «удалено в панели» (иначе запись из DefaultRewards вернулась бы)
    for (const map of [out.byBattle, out.byBox, out.manaTree?.byScene]) if (map) for (const k of Object.keys(map)) if (map[k] === null) delete map[k];
    return out;
}
// Записи по умолчанию (бои, сундуки, жилы), которых нет в новых настройках, — отметить null: удалены в панели
function WithRemoved(next: any) {
    const out = clone(next);
    const mark = (saved: any, defaults: any) => { if (saved && defaults) for (const k of Object.keys(defaults)) if (!(k in saved)) saved[k] = null; };
    mark(out.byBattle, DefaultRewards.byBattle);
    mark(out.byBox, DefaultRewards.byBox);
    mark(out.manaTree?.byScene, DefaultRewards.manaTree.byScene);
    return out;
}
let Current: RewardsFile = Merge(ReadSettings<any>('rewards.json'));
export function GetRewards(): RewardsFile { return Current; }

export function ValidateRewards(next: any): string | null {
    if (!next || typeof next !== 'object') return 'нет настроек';
    const intOk = (v: any, max: number) => Number.isInteger(v) && v >= 0 && v <= max;
    const itemsOk = (l: any) => Array.isArray(l) && l.every(x => Array.isArray(x) && Number.isInteger(x[0]) && Number.isInteger(x[1]) && x[1] > 0 && x[1] <= 100000000);
    for (const k of ['battle', 'boss', 'resource', 'lose']) {
        const b = next[k]; if (!b) continue;
        if (!intOk(b.roleExp, 10000000)) return `${k}: опыт героев — целое число от 0`;
        if (!intOk(b.playerExp, 10000000)) return `${k}: опыт игрока — целое число от 0`;
        if ('favour' in b && !intOk(b.favour, 100000)) return `${k}: симпатия — целое число от 0`;
        if (!itemsOk(b.items)) return `${k}: предмет и количество — целые числа больше 0`;
    }
    if (next.resource && 'dropCount' in next.resource && !intOk(next.resource.dropCount, 100000)) return 'resource: количество из таблицы — целое число от 0';
    if (next.resource && 'mayDropChance' in next.resource && !intOk(next.resource.mayDropChance, 100)) return 'resource: шанс «может выпасть» — целое число от 0 до 100';
    for (const k of ['chest', 'floor']) {
        const b = next[k]; if (!b) continue;
        if (typeof b.useTable !== 'boolean') return `${k}: useTable — true или false`;
        if (!itemsOk(b.items)) return `${k}: предмет и количество — целые числа больше 0`;
    }
    if (next.floorDrop && (!intOk(next.floorDrop.chance, 100) || !intOk(next.floorDrop.spread, 100))) return 'floorDrop: шанс и разброс — целые числа от 0 до 100';
    if (next.manaTree && !intOk(next.manaTree.perCrystal, 1000000)) return 'manaTree: мана за кристалл — целое число от 0';
    if (next.manaTree?.byScene) for (const [id, n] of Object.entries<any>(next.manaTree.byScene)) if (!/^\d+$/.test(id) || !intOk(n, 100000000)) return `manaTree.byScene ${id}: мана за жилу — целое число от 0`;
    if ('monsterHpBars' in next && typeof next.monsterHpBars !== 'boolean') return 'monsterHpBars — true или false';
    if (next.byBox) {
        if (typeof next.byBox !== 'object') return 'byBox — номер сундука → предметы';
        for (const [id, l] of Object.entries<any>(next.byBox)) if (!/^\d+$/.test(id) || !itemsOk(l)) return `byBox ${id}: предмет и количество — целые числа больше 0`;
    }
    if ('breakable' in next && !itemsOk(next.breakable)) return 'breakable: предмет и количество — целые числа больше 0';
    if (next.byBattle) {
        if (typeof next.byBattle !== 'object') return 'byBattle — номер боя → награда';
        for (const [id, b] of Object.entries<any>(next.byBattle)) {
            if (!/^\d+$/.test(id) || !b || !['roleExp', 'playerExp', 'favour', 'mana'].every(k => intOk(b[k], 10000000))) return `byBattle ${id}: roleExp, playerExp, favour, mana — целые числа от 0`;
            if ('exactMana' in b && typeof b.exactMana !== 'boolean') return `byBattle ${id}: exactMana — true или false`;
            if ('items' in b && b.items !== undefined && !itemsOk(b.items)) return `byBattle ${id}: предмет и количество — целые числа больше 0`;
        }
    }
    return null;
}
export function SaveRewards(next: any) {
    const saved = WithRemoved({ ...Current, ...next });
    Current = Merge(saved);
    WriteSettings('rewards.json', saved);
}
export function ResetRewards() {
    Current = clone(DefaultRewards);
    WriteSettings('rewards.json', Current);
}

// ---------- таблицы игры ----------
const rows = (t: any): any[] => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data));
const zip = (ids: number[] = [], nums: number[] = []): Items => ids.map((id, i) => [id, Number(nums[i]) || 1] as [number, number]).filter(([id, n]) => id > 0 && n > 0);
const mainline = rows(MainLineTable);
const floorOfScene = (scene: number) => mainline.find(f => f.sceneid === scene || (f.smallnodeid || []).includes(scene));
const boxes = new Map<number, any>(rows(BoxTable).map(b => [b.id, b]));

interface StoryRewardTier {
    playerExp: number;
    roleExp: number;
    favour: number;
    mana: number;
    materials: number[];
}

// Награда за победу над группой монстров в Adventure. Действующие byBattle имеют приоритет.
const storyTiers: Record<string, StoryRewardTier> = {
    '1':   { playerExp: 40, roleExp: 120, favour: 15, mana: 500, materials: [74003, 76000] },
    '2':   { playerExp: 115, roleExp: 250, favour: 20, mana: 1000, materials: [74003, 76000, 74000] },
    '2.5': { playerExp: 165, roleExp: 375, favour: 25, mana: 1400, materials: [74003, 76000, 74000] },
    '3':   { playerExp: 230, roleExp: 525, favour: 30, mana: 1900, materials: [74003, 76000, 76001, 74000] },
    '3.5': { playerExp: 300, roleExp: 650, favour: 35, mana: 2400, materials: [74003, 76001, 74000, 70001] },
    '4':   { playerExp: 390, roleExp: 800, favour: 45, mana: 3100, materials: [74003, 76001, 74000, 70001] },
    '4.5': { playerExp: 480, roleExp: 950, favour: 50, mana: 3800, materials: [74001, 76002, 74000, 70001] },
    '5':   { playerExp: 600, roleExp: 1150, favour: 60, mana: 4600, materials: [74001, 76002, 76003, 74000] },
    '6':   { playerExp: 750, roleExp: 1400, favour: 70, mana: 5500, materials: [74002, 74001, 76002, 76003] },
};

// Сундук: что лежит в сундуках этажа по таблице (null — сундук не на этаже сюжета)
// Сундук на этаже: «возможная добыча» этажа (itemid — на 1-1 Shimmering Light) по 1 + Hematite (76000) ×1 —
// как на роликах оригинала. chestrewardItems этажа (Souls ×20 и т.д.) — НЕ сундук, а награда за исследование
// этажа целиком (все сундуки открыты): Progress/Exploration.ts.
const HEMATITE = 76000;
export function TableChestItems(boxId: number): Items | null {
    const box = boxes.get(boxId);
    const floor = box && floorOfScene(box.SceneID);
    if (!floor) return null;
    const out: Items = ((floor.itemid || []) as number[]).filter(id => id > 0).map(id => [RandomEquipFor(id) || id, 1] as [number, number]);
    out.push([HEMATITE, 1]);
    return out;
}
const BREAKABLE_REWARD = 2784;
export function ChestItems(boxId: number): Items {
    const own = Current.byBox?.[String(boxId)];
    if (Array.isArray(own) && own.length) return own.map(([id, n]) => [id, n] as [number, number]);
    if (Number(boxes.get(boxId)?.reward_id) === BREAKABLE_REWARD && Array.isArray(Current.breakable) && Current.breakable.length)
        return Current.breakable.map(([id, n]) => [id, n] as [number, number]);
    const c = Current.chest;
    const t = c.useTable ? TableChestItems(boxId) : null;
    return t && t.length ? t : c.items;
}

// Этаж сюжета пройден впервые (floorId — id записи cdungeonselectmainline)
export function TableFloorItems(floorId: number): Items {
    const f = mainline.find(x => x.id === floorId);
    return f ? zip(f.firstItems, f.firstItemNums) : [];
}
export function FloorItems(floorId: number): Items {
    const t = Current.floor.useTable ? TableFloorItems(floorId) : [];
    return t.length ? t : Current.floor.items;
}

// Бой на этаже сюжета (scene — сцена этажа): «может выпасть» этажа с шансом floorDrop.chance %
export function FloorBattleDrops(scene: number): Items {
    const f = floorOfScene(Number(scene));
    const chance = Number(Current.floorDrop?.chance) || 0;
    const out: Items = [];
    for (const id of (f && f.itemid) || []) if (id > 0 && Math.random() * 100 < chance) out.push([RandomEquipFor(id) || id, 1]);
    return out;
}
// Гарантированная добыча боя на этаже (suredropItems в cdungeonselectmainline: мана + Magic Crystal 35020).
// Мана уже в награде за бой — здесь остальное по 1. В оригинале и в прологе (сцена не этаж сюжета) за победу
// давали 1026 маны и Magic Crystal ×1.
const MAGIC_CRYSTAL = 35020;
// Magic Crystal (35020, «Magic Quartz») в оригинале за бои не выпадал ни разу (1-1 … 1-3) — не выдаём.
export function FloorSureDrops(scene: number): Items {
    const f = floorOfScene(Number(scene));
    const ids: number[] = f ? (f.suredropItems || []) : [];
    return ids.filter(id => id > 0 && id !== 35002 && id !== 35001 && id !== MAGIC_CRYSTAL).map(id => [id, 1] as [number, number]);
}
// мана за бой с разбросом ±floorDrop.spread % (как в оригинале: 1026 вместо ровных 1000)
export function Spread(items: Items): Items {
    const s = Number(Current.floorDrop?.spread) || 0;
    return items.map(([id, n]) => [id, id === 35002 && s > 0 ? Math.max(1, Math.round(n * (1 + (Math.random() * 2 - 1) * s / 100))) : n] as [number, number]);
}

// Ресурсная миссия: предметы этапа (sureDropItems × dropCount) и награда за первую победу (firstItems)
const resourceStages = rows(ResourceStageTable);
export function ResourceStage(stageId: number) { return resourceStages.find(s => s.id === stageId); }

// Награда за бой
//   kind: 'battle' | 'boss' | 'resource' | 'lose'; stageId — этап ресурсной миссии; firstWin — победа на нём впервые
export function BattleRewardFor(kind: 'battle' | 'boss' | 'resource' | 'lose', stageId = 0, firstWin = false): BattleReward {
    const r = Current[kind];
    const items: Items = r.items.map(([id, n]) => [id, n] as [number, number]);
    if (kind === 'resource') {
        const st = ResourceStage(stageId);
        const n = Current.resource.dropCount;
        if (st && n > 0) for (const id of st.sureDropItems || []) if (id > 0) items.push([id, n]);
        if (st && firstWin) items.push(...zip(st.firstItems, st.firstItemNums));
        // «может выпасть» (mayDropItems): каждый предмет — с шансом mayDropChance %
        const chance = Number(Current.resource.mayDropChance) || 0;
        for (const id of (st && st.mayDropItems) || []) {
            if (!(id > 0) || Math.random() * 100 >= chance) continue;
            const real = RandomEquipFor(id);
            items.push([real || id, 1]);
        }
    }
    return { roleExp: r.roleExp, playerExp: r.playerExp, favour: Number(r.favour) || 0, items: MergeItems(items) };
}
// Бой сюжета с наградой из записей оригинала (byBattle); null — обычная награда
export function BattleRewardById(battleId: number): BattleReward | null {
    const b = Current.byBattle?.[String(battleId)];
    if (!b) return null;
    const items: Items = b.mana > 0 ? [[35002, b.mana]] : [];
    if (Array.isArray(b.items)) return { roleExp: b.roleExp, playerExp: b.playerExp, favour: b.favour, items: MergeItems([...(b.exactMana ? items : Spread(items)), ...b.items]), exact: true };
    return { roleExp: b.roleExp, playerExp: b.playerExp, favour: b.favour, items };
}

export function StoryBattleReward(battleId: number, scene: number, boss: boolean): BattleReward {
    const override = BattleRewardById(battleId);
    if (override?.exact) return override;

    const floor = floorOfScene(scene);
    const tier = floor && storyTiers[String(floor.floor).split('-')[0]];
    if (override || !tier) {
        const reward = override ?? BattleRewardFor(boss ? 'boss' : 'battle');
        return { ...reward, items: MergeItems([...Spread(reward.items), ...FloorSureDrops(scene), ...FloorBattleDrops(scene)]) };
    }

    const materials = [...new Set<number>([...(floor.itemid || []).filter((id: number) => id > 0), ...tier.materials])];
    const count = boss ? 2 : 1;
    const expFactor = boss ? 1.5 : 1;
    const [material] = materials.splice(Math.floor(Math.random() * materials.length), 1);
    const drops: Items = [[RandomEquipFor(material) || material, count]];
    if (materials.length && Math.random() * 100 < Current.floorDrop.chance) {
        const bonus = materials[Math.floor(Math.random() * materials.length)];
        drops.push([RandomEquipFor(bonus) || bonus, 1]);
    }
    return {
        playerExp: Math.round(tier.playerExp * expFactor),
        roleExp: Math.round(tier.roleExp * expFactor),
        favour: tier.favour * count,
        items: MergeItems([...Spread([[35002, tier.mana * count]]), ...FloorSureDrops(scene), ...drops]),
    };
}

export function MergeItems(items: Items): Items {
    const m = new Map<number, number>();
    for (const [id, n] of items) m.set(id, (m.get(id) || 0) + n);
    return [...m.entries()];
}

// ---------- уровень игрока (cplayerlevel) ----------
// userexp — опыт внутри текущего уровня, как считает и сама игра (DM_Game:AddPlayerExp)
const levels = rows(PlayerLevelTable).sort((a, b) => a.id - b.id);
export const MaxPlayerLevel = levels.length ? levels[levels.length - 1].id : 1;
export const PlayerLevelRow = (lv: number) => levels.find(l => l.id === lv) || levels[0];

// Максимальный уровень героев при этом уровне игрока
export function RoleMaxLv(user: any): number {
    const lv = Number(user?.PlayerInfo?.UserInfo?.userlevel) || 1;
    return Number(PlayerLevelRow(lv)?.roleMaxLv) || 20;
}

// Прибавить опыт игроку. Возвращает true, если уровень вырос.
export function AddPlayerExp(user: any, exp: number): boolean {
    const info = user?.PlayerInfo?.UserInfo;
    if (!info || !(exp > 0)) return false;
    let lv = Math.max(1, Math.min(MaxPlayerLevel, Number(info.userlevel) || 1));
    let cur = (Number(info.userexp) || 0) + exp;
    const before = lv;
    while (true) {
        const need = Number(PlayerLevelRow(lv).exp) || Infinity;
        if (cur < need) break;
        if (lv >= MaxPlayerLevel) { cur = need; break; }
        cur -= need; lv += 1;
    }
    info.userlevel = lv; info.userexp = cur;
    if (lv > before) {
        const row = PlayerLevelRow(lv);
        // лимит энергии не уменьшаем (на сервере он поднят до 120 для всех)
        info.strengthLimit = Math.max(Number(info.strengthLimit) || 0, Number(row.strengthLimit) || 0);
        require('../User/Invite').OnLevelUp(user); // приглашения: у пригласившего могла открыться награда
    }
    return lv > before;
}

// Сообщить игре, что уровень игрока вырос (уровень игра считает сама из playerExp в итогах боя)
export function SendLevelUp(socket: any) {
    const info = socket?.userData?.PlayerInfo?.UserInfo;
    if (!info || socket.offline) return;
    const { CmdID } = require('../../CmdID');
    const SPlayerLevelUp = require('../../def/user/splayerlevelup').default;
    const row = PlayerLevelRow(info.userlevel);
    socket.send(CmdID.user.splayerlevelup, SPlayerLevelUp.Marshal({
        level: info.userlevel, strengthLimit: Number(info.strengthLimit) || 0,
        roleMaxLv: Number(row.roleMaxLv) || 0, strengthGet: Number(row.strengthGet) || 0,
    }));
}

// Установить уровень игрока из панели
export function SetPlayerLevel(user: any, lv: number) {
    const info = user?.PlayerInfo?.UserInfo;
    if (!info) return;
    info.userlevel = Math.max(1, Math.min(MaxPlayerLevel, Math.floor(lv)));
    info.userexp = 0;
}

// ---------- здоровье врагов ----------
// В таблице hpConstant — полоски здоровья через «;», иногда формулы от lv: «2500000+(lv-300)*20833»
export function EvalStat(expr: string, lv: number): number {
    const s = String(expr ?? '').trim();
    if (/^-?\d+(\.\d+)?$/.test(s)) return Math.floor(Number(s));
    if (!/^[\d\s+\-*/().lv]+$/.test(s)) return parseInt(s) || 0;
    try { const v = Function('lv', `return (${s});`)(lv); return Number.isFinite(v) ? Math.floor(v) : 0; } catch { return parseInt(s) || 0; }
}
export function MonsterHp(monster: any): { hp: number; strip: string } {
    if (!Current.monsterHpBars) {
        const hp = parseInt(monster.hpConstant) || 0;
        return { hp, strip: `${monster.hpConstant};1` }; // как было раньше
    }
    const lv = Number(monster.npcLevel) || 1;
    const bars = String(monster.hpConstant ?? '').split(';').map(x => x.trim()).filter(Boolean).map(x => EvalStat(x, lv)).filter(x => x > 0);
    if (!bars.length) bars.push(1);
    return { hp: bars.reduce((a, b) => a + b, 0), strip: bars.join(';') };
}

// «Случайное снаряжение» в таблице этапа (31118 синее, 31119 фиолетовое, 31120 золотое) — сам по себе это
// просто картинка. Выдаём настоящее снаряжение того же качества (citemattr.pinJi: 1 синее, 2 фиолетовое, 3 золотое, 5 легендарное).
// 0 — это не «случайное снаряжение», выдать как есть.
const RANDOM_EQUIP: Record<number, number> = { 31118: 1, 31119: 2, 31120: 3 };
let equipByQuality: Map<number, number[]> | null = null;
export function RandomEquipFor(itemId: number): number {
    const q = RANDOM_EQUIP[itemId];
    if (!q) return 0;
    if (!equipByQuality) {
        equipByQuality = new Map();
        const { IsEquip } = require('../Equip/Equip');
        const attr = new Map<number, any>(rows(require('../../excel/item/citemattr.json')).map((i: any) => [Number(i.id), i]));
        for (const e of rows(require('../../excel/item/cequipitem.json'))) {
            const id = Number(e.id);
            if (!IsEquip(id)) continue;
            const p = Number(attr.get(id)?.pinJi);
            if (!equipByQuality.has(p)) equipByQuality.set(p, []);
            equipByQuality.get(p)!.push(id);
        }
    }
    const list = equipByQuality.get(q) || [];
    return list.length ? list[Math.floor(Math.random() * list.length)] : 0;
}
