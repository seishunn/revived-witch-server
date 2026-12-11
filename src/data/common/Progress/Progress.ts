// Прогресс сюжета игрока и всё, что от него открывается.
//
// Прогресс — номер последнего пройденного этажа сюжета по порядку (поле sort в cdungeonselectmainline):
//   0 — ничего не пройдено, 1 — пройден 1-1, 2 — пройден 1-2, ... Хранится в PlayerInfo.UserInfo.mainlinePassed.
// Функции игры (призыв, магазин, ресурсы, башня...) открываются по таблице cfunctionunlockconfig:
//   level — после какого этажа (sort) функция открывается; -1 — открыта всегда; 999 — никогда.
import MainLineTable from '../../excel/dungeonselect/cdungeonselectmainline.json';
import FunctionUnlockTable from '../../excel/guide/cfunctionunlockconfig.json';
import ResourceTypeTable from '../../excel/dungeonselect/cresourcedungeontype.json';
import { ReadSettings, WriteSettings } from '../../../admin/SettingsFile';

export interface Floor { id: number; sort: number; floor: string; sceneid: number; smallnodeid: number[]; worldPart: string; spirit: number }

export const Floors: Floor[] = (Object.values((MainLineTable as any).Data) as any[])
    .map(f => ({ id: f.id, sort: f.sort, floor: String(f.floor), sceneid: f.sceneid, smallnodeid: f.smallnodeid || [], worldPart: String(f.floor).split('-')[0], spirit: Number(f.spirit) || 0 }))
    .sort((a, b) => a.sort - b.sort);
export const MaxProgress = Floors.length ? Floors[Floors.length - 1].sort : 0;
const floorById = new Map(Floors.map(f => [f.id, f]));
const floorByCode = new Map(Floors.map(f => [f.floor, f]));

export function FloorById(id: number) { return floorById.get(id); }
// Дома деревни у подножия Снегурочки (двери на 13001): в cdungeonselectmainline их нет, но это часть этажа 3-1
export const VILLAGE = { floor: '3-1', yard: 13001, after: 13002, houses: [13101, 13102, 13103, 13104] };
// этаж по сцене: главная сцена этажа или одна из его малых сцен
export function FloorByScene(sceneId: number) {
    if (VILLAGE.houses.includes(Number(sceneId))) return floorByCode.get(VILLAGE.floor);
    return Floors.find(f => f.sceneid === sceneId || f.smallnodeid.includes(sceneId));
}

export function GetProgress(user: any): number {
    const n = Number(user?.PlayerInfo?.UserInfo?.mainlinePassed);
    return Number.isFinite(n) ? Math.max(0, Math.min(MaxProgress, Math.floor(n))) : 0;
}
export function SetProgress(user: any, n: number) {
    user.PlayerInfo.UserInfo.mainlinePassed = Math.max(0, Math.min(MaxProgress, Math.floor(n)));
}

// ---------- функции ----------
// Названия для панели (из комментариев в коде клиента)
export const FunctionNames: Record<number, string> = {
    1: 'Почта', 2: 'Друзья', 3: 'Мировой чат', 4: 'Награды (Welfare)', 5: 'Магазин', 6: 'Справочник', 7: 'Помощники в бою',
    11: 'Автоисследование', 12: 'Испытание боссов (Combat Test)', 13: 'Призыв', 14: 'Задания сюжета', 15: 'Двор ведьмы',
    16: 'Возврат в город после этажа', 18: 'Башня (事象限界)', 23: 'Улучшение навыков', 24: 'Прорыв персонажей',
    25: 'Прорыв снаряжения', 26: 'Зачарование снаряжения', 27: 'Шкала энергии в бою', 28: 'Костюмы', 29: 'Ежедневные задания и достижения',
    30: 'Объявления', 31: 'Запасные персонажи', 32: 'Разбитые земли (Dimensional Trials)', 33: 'События', 34: 'Growth Pack', 35: 'Побочные истории',
    36: 'Подарок за первое пополнение', 37: 'Арена (时空裂隙)', 38: 'Снаряжение', 39: 'Функция 39', 40: 'Подсказка при поражении',
    41: 'Любимый персонаж в городе', 42: 'Ресурсные миссии', 43: 'Функция 43', 44: 'Непройденный путь (Path Not Taken)',
    45: 'Уникальное оружие', 46: 'Перерождение персонажа', 47: 'Оффлайн-зачистка', 48: 'Функция 48', 49: 'Улучшение тела (руны)',
    1001: 'Мини-карта: меню', 1003: 'Отступление и ускорение боя', 1005: 'Пауза в бою', 1007: 'Отряд на карте', 1008: 'Сумка на карте',
    1009: 'Настройки на карте', 1010: 'Мини-карта', 1011: 'Автобой', 1012: 'Гильдия',
};
// Что сервер открывал всегда (до этой системы). Функции не из таблицы остаются открытыми.
const AlwaysKnown = [1, 2, 3, 4, 5, 6, 7, 11, 12, 13, 14, 15, 16, 18, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40,
    41, 42, 43, 44, 45, 46, 47, 48, 49, 1001, 1003, 1005, 1007, 1008, 1009, 1010, 1011, 1012];
// 34 — Growth Pack (Shop/GrowGift.ts). Раньше был выключен: без вкладки Hot Deals (магазин 1) его магазин 18
// один создавал группу «Hot Deals» и ломал окно магазина; теперь Hot Deals есть (Shop/HotDeals.ts).
const Never = new Set<number>([]);

const unlockLevel = new Map<number, number>((Object.values((FunctionUnlockTable as any).Data) as any[]).map(r => [r.id, r.level]));
// На этом сервере мировой чат открывается вместе со списком друзей.
unlockLevel.set(3, unlockLevel.get(2)!);

export function FunctionLevel(id: number): number {
    return unlockLevel.has(id) ? unlockLevel.get(id)! : -1;
}
// Автобой (1011) и «отступление и ускорение ×2» (1003): в таблице -1 («всегда»), но в оригинале их в первых боях нет —
// сервер открывал их в бою 1313 на 1-3 (сцена 10009): там игра показывает подсказку «Автобой» (cbattleguidelinkconfig 3).
// См. Battle/BattleGuide.ts. user не передан — как раньше (список для сравнения «до/после»).
export const BATTLE_AUTO_FUNCS = [1003, 1011];
// «Отступление и ускорение ×2» (1003) в оригинале есть уже в бою с Deathscythe (1187, 1-3 Floor 7) — там игра
// подсвечивает кнопку ×2 («Tap here to switch to Speed x2», обучение BATTLE_2X = 19). Автобой — позже, в 1313.
export const BATTLE_SPEED_FUNC = 1003;
export function BattleSpeedOpen(user: any): boolean {
    return Number(user?.PlayerInfo?.UserInfo?.battleSpeed) === 1 || BattleAutoOpen(user);
}
export function BattleAutoOpen(user: any): boolean {
    return Number(user?.PlayerInfo?.UserInfo?.battleAuto) === 1 || GetProgress(user) >= 3;
}
export function UnlockedFunctions(progress: number, user?: any): number[] {
    return AlwaysKnown.filter(id => {
        if (Never.has(id)) return false;
        if (user && BATTLE_AUTO_FUNCS.includes(id) && !BattleAutoOpen(user) && !(id === BATTLE_SPEED_FUNC && BattleSpeedOpen(user))) return false;
        const lv = FunctionLevel(id);
        return lv < 0 || (lv < 999 && progress >= lv);
    });
}
// Список для панели: что и после какого этажа откроется
export function FunctionSchedule() {
    return AlwaysKnown.filter(id => !Never.has(id)).map(id => {
        const lv = FunctionLevel(id);
        const f = lv > 0 && lv < 999 ? Floors.find(x => x.sort === lv) : undefined;
        return { id, name: FunctionNames[id] || `Функция ${id}`, level: lv, floor: f?.floor || (lv < 0 ? '' : '—') };
    }).sort((a, b) => a.level - b.level || a.id - b.id);
}

// ---------- ресурсные миссии ----------
// Тип ресурса открывается после этажа из описания «通关主线2-2» (пройти сюжет 2-2)
const resourceTypeLevel = new Map<number, number>((Object.values((ResourceTypeTable as any).Data) as any[]).map(r => {
    const m = /(\d+(?:\.\d+)?-\d+)/.exec(String(r.unlockConditionDesc || ''));
    return [r.id, m ? (floorByCode.get(m[1])?.sort ?? 0) : 0];
}));
export function ResourceTypeLevel(typeId: number) { return resourceTypeLevel.get(typeId) ?? 0; }
export function ResourceCleared(user: any): number[] {
    const info = user.PlayerInfo.UserInfo;
    if (!Array.isArray(info.resourceCleared)) info.resourceCleared = [];
    return info.resourceCleared;
}

// ---------- общие настройки игры ----------
// spiritRegenSec — секунд на 1 единицу энергии (в оригинале игры 300 = 5 минут, таблица cdungeonselectstrength)
// runSpeed — скорость ведьмы на этажах, % (100 — как в оригинале). Игру ускоряет правка клиента tools/clientfix/…/trapcontroller.lua:
// она читает множитель из senterdungeon.buffs[RUN_SPEED_KEY]; без правки игра этот номер не замечает
export const RUN_SPEED_KEY = 990001;
export const RunSpeedOk = (n: any) => Number.isInteger(n) && n >= 100 && n <= 300;
// immortal — свои куклы в боях не погибают (HP не ниже 1). Правка клиента tools/clientfix/…/newbattle/utility/utility.lua
// ищет номер IMMORTAL_KEY в sbattlestart.battleBuffs (в таблице глобальных баффов игры его нет — без правки игра его пропускает)
export const IMMORTAL_KEY = 990002;
export const DefaultGameSettings = { monsters: true, spiritRegenSec: 60, runSpeed: 100, immortal: false };
export const GameSettings = { ...DefaultGameSettings, ...(ReadSettings<any>('game.json') || {}) };
export function SaveGameSettings(s: Partial<typeof DefaultGameSettings>) {
    if (typeof s.monsters === 'boolean') GameSettings.monsters = s.monsters;
    if (Number.isInteger(s.spiritRegenSec) && s.spiritRegenSec >= 1 && s.spiritRegenSec <= 86400) GameSettings.spiritRegenSec = s.spiritRegenSec;
    if (RunSpeedOk(s.runSpeed)) GameSettings.runSpeed = s.runSpeed!;
    if (typeof s.immortal === 'boolean') GameSettings.immortal = s.immortal;
    WriteSettings('game.json', GameSettings);
}
