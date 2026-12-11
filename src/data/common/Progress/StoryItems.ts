// Сюжетные предметы, которые игра показывает окном «Получен предмет» (DialogEffect 4 → cpopupgetitem),
// но сама в сумку не кладёт — это делал сервер. Без предмета не выполняется задание (например «Лягушка и бабочка · Кувшин»
// ждёт Pot 20005 в сумке).
// Откуда что — клиентские cnpceffectconfig.lua / cinteractiveeffectconfig.lua: окно N показывает картинку предмета
// (cpopupgetitem[N].img = иконка предмета в citemattr).
// Выдаётся один раз (ключ записывается в PlayerInfo.UserInfo.storyItemsGiven).
//   npc    — разговор с NPC закончен (ccommit kind 2, value = NPC)
//   option — объект на этаже (cdungeonoption, optionId = id из cinteractiveconfig)
//   event  — сценка этажа закончилась (ccommit kind 1). Скрытые предметы-«флажки» (20019–20038, без названия),
//            которыми задания 3 главы отмечают выполненный шаг
//   battle — выигран сюжетный бой (номер боя BattleID); выдаётся после достижений: плашки сверху идут по очереди
//   box    — сундук (copendungeonbox, boxId = id из cboxconfig); кладётся в сундук вместе с обычной наградой
import { Floor, FloorById, GetProgress } from './Progress';

// Одноразовые предметы за первое прохождение. Источник семян — citemspecialaccess 9–11.
// Broken Segment есть в firstItems, но нужен для открытия Intangible Memory даже при настройке других наград этажа.
const FLOOR_ITEMS: Record<number, number[]> = {
    17: [31083, 31091], // 2-13, Giant Tree
    41: [31085],        // 3-18, Saintess Square
    67: [31087],        // 4-20, Underground Square
};
const TREE_SEED_LEVELS: Record<number, number> = { 31083: 2, 31085: 3 };

function AlreadyHaveFloorItem(user: any, itemId: number): boolean {
    const { GetItemCount } = require('../Shop/ShopConfig');
    if (GetItemCount(user, itemId) > 0) return true;
    if (itemId === 31091) return require('./SideQuest').HasUnlockedWithItem(user, itemId);
    const treeLevel = TREE_SEED_LEVELS[itemId];
    if (!treeLevel) return false;
    const tree = user.PlayerInfo.UserInfo.yard;
    const level = Math.max(1, Number(tree?.levels?.[100]) || 0);
    // Зерно списывается при старте стройки, уровень меняется после получения результата.
    return level >= treeLevel || (level + 1 === treeLevel && Number(tree?.jobs?.[100]) > 0);
}

export async function GrantFloorItems(socket: any, floor: Floor, rewards: [number, number][] = []) {
    const special = FLOOR_ITEMS[floor.id] || [];
    const items = rewards.filter(([id]) => !special.includes(id));
    const given = Given(socket.userData);
    const claims: string[] = [];
    for (const id of special) {
        const key = `floor${floor.id}item${id}`;
        if (given.includes(key)) continue;
        claims.push(key);
        if (!AlreadyHaveFloorItem(socket.userData, id)) items.push([id, 1]);
    }
    given.push(...claims);
    if (!items.length) return [];
    try {
        const { AddItemInfos } = await require('../Item/AddItem').default(socket, items, true);
        console.log(`[Награда] первое прохождение ${floor.floor}: ${JSON.stringify(items)}`);
        return AddItemInfos;
    } catch (e) {
        for (const key of claims) given.splice(given.indexOf(key), 1);
        throw e;
    }
}

export const NPC_ITEMS: Record<number, [number, number][]> = {
    10011: [[20005, 1]],    // 2-1: старший брат-гусеница отдаёт Pot (окно 2)
    10036: [[20027, 1]],    // 13016 (3-8): Silverbow — медведь «often smashes the ice of the frozen lake» → 20013 выполнено, приходит 20014
};
export const OPTION_ITEMS: Record<number, [number, number][]> = {
    14: [[20012, 1]],       // остров Ирен (12022): указатель «Северный остров Ирен — Паннония», «Здесь… фонарные цветы…» —
                            //   «Коллекция Эгама» (задание 20007 «найти его настоящий дом на острове Ирен»)
    19: [[20017, 1]],       // 3 глава, сцена 13026: Гигантский лук (окно 10)
    // 45–49 (2-2, 2-3, 2-5, 2-7, 2-11): ингредиенты Happy Birthday 31252–31256 — выдаёт Activity/Birthday.ts
    24: [[20036, 1]],       // 4-7 (14014): тайник лисы под снегом — Fox's Stored Food → «Stored Food» (20017) выполнено
};
export const EVENT_ITEMS: Record<number, [number, number][]> = {
    100186: [[20007, 1]],   // 2-2 Winding Path (12005): лягушка в сценке (таймлайн 3002) отдаёт Time Music Box (окно 1) →
                            //   «Лягушка и бабочка · Волшебная палочка» (10012: условие начала — Music Box в сумке)
    100492: [[20011, 1]],   // 2-4 (12007): Эгам, таймлайн 1110 → Witch Notebook: Homesick (окно 26)
    100304: [[20030, 1]],   // 10014 (2.5-2): Erina «Master, you look worried…» — единственная сценка сцены из условия 10019 → выполнено
    100330: [[20032, 1]],   // 10019 (2.5-4): ведьма возвращает Anemone её Flame Emblem → «Find Anemone» (10027) выполнено
    100348: [[20029, 1]],   // 13004: лиса-воришка поймана → «Проучить воришек» (20010) выполнено
    // 3 глава. Окна «Получен предмет» и кто что говорит — таймлайны клиента (w2_area.timeline). Какая сценка даёт «флажок»,
    // в таблицах игры не записано: выбрано по репликам (20022 — по месту задания, «Persuade the Leader of the Pack» на 13015)
    100272: [[20013, 1]],   // 13003 (3-2): Silverbow — Beastbone Ring (окно 6)
    100393: [[20035, 1]],   // 13008 (3-4): Mysterious Christmas Gift (окно 16)
    100294: [[20019, 1]],   // 13011 (3-6): «Let me take you home» → Wounded Wolf Cub (20012)
    100300: [[20022, 1]],   // 13015 (3-8): разговор с вожаком стаи → Wolf Pack Crisis (10026) выполнено
    100301: [[20025, 1]],   // 13015: Fenrir «I will send this child back to her mother» → Wounded Wolf Cub выполнено
    100313: [[20023, 1]],   // 13024 (3-12): волк просит вернуть поклажу → Return the Luggage (20011)
    100314: [[20024, 1]],   // 13026 (3-13): Silverbow «Isn't that my baggage?» → выполнено
    100471: [[20037, 1]],   // 4-19 (14036): капитан ордена — Ice Cryolite («received the Ice Cryolite from the Captain», задание 10041)
    100295: [[20034, 1]],   // 13012: Серебряный Лук и старый охотник помирились → «Спор охотников · Примирение» (10025)
};
// Сценка в городе закончилась (crecordguide)
export const GUIDE_ITEMS: Record<number, [number, number][]> = {
    // 2004 (после 2-13): Делука видела, как незнакомка ушла в верхнюю часть Башни → задание 10019 «Explore the Chrono Tower Upward»
    // (условие начала — скрытый предмет 20020 «предмет для выдачи задания»)
    2004: [[20020, 1]],
    // 2009 (после 3-18): Erina и чёрный кот в городе → 10028 «Continue Exploring Chrono Tower» (условие начала — предмет 20038)
    2009: [[20038, 1]],
};
export const BATTLE_ITEMS: Record<number, [number, number][]> = {
    // 2-10 (12021): Priestess Flare побеждена — Wand. Окно 24 игра показывает сама (сценка 100356, тип 3 — серверу не сообщает) →
    // «Wand completed» и сразу «Mission Claimed — Return» (10017)
    1134: [[20006, 1]],
};
// Сюжетный бой-«модуль» (StoryModules.ts): сценка после победы закончилась (cmodule 3 → 4)
export const MODULE_ITEMS: Record<number, [number, number][]> = {
    // 2.5-2 (10015), бой 1315 с Anemone: после разговора с Dejase игра показывает окно 14 — Flame Emblem →
    // «Mission Claimed — Find Anemone» (10027: условие начала — значок в сумке)
    13: [[20031, 1]],
    7: [[20021, 1]],        // 13010 (3-5): волк «our leader is at the hillside. Go persuade him» → Wolf Pack Crisis (10026)
    8: [[20026, 1]],        // 13014 (3-7): спасённый охотник, «I can help with that» → Search for the White Bear (20013)
    10: [[20015, 1]],       // 13022 (3-11): Spear of the Frost Chivalric Order (окно 8)
    14: [[20016, 1]],       // 13035 (3-18): Fenrir отдаёт Fang of the Dire Wolf (окно 9)
    16: [[20039, 1]],       // 10025 (3.5-2): Bluen — копия свитка, Transcript of the Scroll (окно 13)
    26: [[31035, 1]],       // 14038 (4-20): Sinmara побеждена — Sinmara's Raw Stone (окно 25)
};
// Вход на сцену (senterdungeon). Ключ — scene<id>
export const SCENE_ITEMS: Record<number, [number, number][]> = {
    // 3-17 Castle: End (13034): «Escort the Hunter: Drive out the White Bear Completed» в оригинале — при входе,
    // а не после боя с Hervoraltar на 3-14
    13034: [[20028, 1]],
};
// need — задание, без которого предмета в сундуке нет
export const BOX_ITEMS: Record<number, { items: [number, number][]; need: number }> = {
    // 12013 Окрестности лагеря, большой сундук: Солейль — «кажется, я положил сборник песен в сундук» (задание 20002)
    44: { items: [[20010, 1]], need: 20002 },
};

function Given(user: any): string[] {
    const info = user?.PlayerInfo?.UserInfo;
    if (!info) return [];
    if (!Array.isArray(info.storyItemsGiven)) info.storyItemsGiven = [];
    return info.storyItemsGiven;
}
async function GiveOnce(socket: any, key: string, items: [number, number][], why: string) {
    const given = Given(socket.userData);
    if (given.includes(key)) return;
    given.push(key);
    // окно «Получен предмет» игра уже показала сама
    await require('../Item/AddItem').default(socket, items, true);
    console.log(`[Предмет] ${why}: ${JSON.stringify(items)}`);
    require('./DungeonNpcs').Refresh(socket, `предмет ${items.map(i => i[0]).join(',')}`); // NPC «пока нет предмета»
}

export async function OnNpcTalkEnd(socket: any, npcId: number) {
    const items = NPC_ITEMS[Number(npcId)];
    if (!items) return;
    await GiveOnce(socket, `npc${npcId}`, items, `NPC ${npcId}`);
    require('./Tasks').OnChange(socket);
}
export async function OnOption(socket: any, optionId: number) {
    const items = OPTION_ITEMS[Number(optionId)];
    if (!items) return;
    await GiveOnce(socket, `opt${optionId}`, items, `объект ${optionId}`);
    require('./Tasks').OnChange(socket);
}
export async function OnEventFinished(socket: any, eventId: number) {
    const items = EVENT_ITEMS[Number(eventId)];
    if (items) await GiveOnce(socket, `ev${eventId}`, items, `сценка ${eventId}`);
    await ShardStep(socket, `ev${eventId}`);
    await require('../Role/SkillUnlock').OnEventFinished(socket, eventId); // навык, открытый сценкой (Octavia на 1-1)
}
// Сундук: сюжетный предмет, который в нём лежит (добавить к обычной награде). Отмечается выданным сразу.
export function BoxItems(user: any, boxId: number): [number, number][] {
    const b = BOX_ITEMS[Number(boxId)];
    if (!b || !require('./Tasks').HasTask(user, b.need)) return [];
    const given = Given(user), key = `box${boxId}`;
    if (given.includes(key)) return [];
    given.push(key);
    console.log(`[Предмет] сундук ${boxId}: ${JSON.stringify(b.items)}`);
    return b.items.map(([id, n]) => [id, n] as [number, number]);
}

// Сюжетный предмет, для которого задание приняли после открытия сундука.
export async function RecoverOpenedBoxItems(socket: any) {
    const user = socket.userData;
    const T = require('./Tasks');
    const { IsOpened } = require('./Exploration');
    const { GetItemCount } = require('../Shop/ShopConfig');
    for (const [id, box] of Object.entries(BOX_ITEMS)) {
        if (!IsOpened(user, Number(id)) || !T.HasTask(user, box.need) || T.TaskDone(user, box.need)) continue;
        const items = box.items.filter(([itemId]) => GetItemCount(user, itemId) === 0);
        if (items.length && !Given(user).includes(`box${id}`)) {
            Given(user).push(`box${id}`);
            await require('../Item/AddItem').default(socket, items);
            console.log(`[Предмет] ранее открытый сундук ${id}: ${JSON.stringify(items)}`);
        }
    }
}

// Осколки зеркала (20001) — задание 10001 «Собрать осколки зеркала» (выполнено, когда осколков 5).
// Ведьма подбирает их в сценках, окна «Получен предмет» там нет — игра ждёт, что предмет положит сервер,
// и по обновлению задания показывает сверху «Main Story: Collect the Mirror Shards N / 5»:
//   бой со статуей в замке (бой 1122, обучающая сцена 20006) — осколки слетаются к ведьме → 1 (как в оригинале);
//   100117 (сцена 10005) — осколок исчезает со стола → 2;  за Делуку (бой 1187, 1-3 Floor 7) осколка нет — как в оригинале;
//   100255 (10009, Floor 8) → 3;  100257 (10010, Floor 9, разговор с Noble Lady) → 4 («остался последний»). Тогда в городе Noble Lady
//   (история 2001 «mirror_1», условие — ровно 4 осколка) отдаёт последний: «This is the last piece» (crecordguide 2001) → 5.
// Кто задание 10001 уже сдал — ничего не получает (иначе история 2001 запустилась бы снова).
export const SHARD = 20001;
export const SHARD_STEPS: Record<string, number> = { battle1122: 1, ev100117: 2, ev100255: 3, ev100257: 4, guide2001: 5 };
async function ShardStep(socket: any, key: string) {
    const target = SHARD_STEPS[key];
    if (!target || require('./Tasks').TaskDone(socket.userData, 10001)) return;
    const have = Number(require('../Shop/ShopConfig').GetItemCount(socket.userData, SHARD)) || 0;
    const given = Given(socket.userData);
    if (given.includes(key)) return;
    given.push(key);
    // шаги идут по порядку; если какой-то пропущен — добираем до положенного числа
    if (have >= target) return;
    // без окна «Получено»: игра сама показывает, как осколки слетаются к ведьме, и сверху «1 / 5»
    await require('../Item/AddItem').default(socket, [[SHARD, target - have]], true);
    console.log(`[Предмет] осколок зеркала (${key}): ${have} -> ${target}`);
}
export const OnStoryBattleWon = (socket: any, battleId: number) => ShardStep(socket, `battle${battleId}`);
export async function OnBattleItems(socket: any, battleId: number) {
    const items = BATTLE_ITEMS[Number(battleId)];
    if (!items) return;
    await GiveOnce(socket, `win${battleId}`, items, `бой ${battleId}`);
    require('./Tasks').OnChange(socket);
}
export async function OnModuleDone(socket: any, module: number) {
    const items = MODULE_ITEMS[Number(module)];
    if (!items) { require('./Tasks').OnChange(socket); return; } // задания 3.5 и 4 главы (Tasks.ts, STEPS: mod)
    await GiveOnce(socket, `mod${module}`, items, `сценка после боя, модуль ${module}`);
    require('./Tasks').OnChange(socket);
}
// Задание идёт — на его сцене лежит нужный предмет (окно «Получены предметы» показывает сервер: своего у игры нет).
// «Search for Wood» (Tasks.ts, WOOD): Solid Wood на 13006 Foothills Hunting Grounds Periphery — месте задания
export const TASK_SCENE_ITEMS: Record<number, { task: number; items: [number, number][] }> = {
    13006: { task: 20009, items: [[20014, 1]] },
};
async function TaskSceneItems(socket: any, scene: number) {
    const r = TASK_SCENE_ITEMS[Number(scene)], T = require('./Tasks');
    if (!r || !T.HasTask(socket.userData, r.task) || T.TaskDone(socket.userData, r.task)) return;
    const given = Given(socket.userData), key = `task${r.task}scene${scene}`;
    if (given.includes(key)) return;
    given.push(key);
    await require('../Item/AddItem').default(socket, r.items, false);
    console.log(`[Предмет] задание ${r.task}, сцена ${scene}: ${JSON.stringify(r.items)}`);
}
export async function OnEnterScene(socket: any, scene: number) {
    await TaskSceneItems(socket, scene);
    const items = SCENE_ITEMS[Number(scene)];
    if (!items) return;
    await GiveOnce(socket, `scene${scene}`, items, `вход на сцену ${scene}`);
}
export async function OnGuideRecorded(socket: any, guide: number) {
    await ShardStep(socket, `guide${guide}`);
    const items = GUIDE_ITEMS[Number(guide)];
    if (!items) { require('./Tasks').OnChange(socket); return; } // задание после сценки города (Tasks.ts, STEPS: 2007)
    await GiveOnce(socket, `guide${guide}`, items, `сценка города ${guide}`);
    require('./Tasks').OnChange(socket);
}

// При входе: разговоры и сценки, которые были до того, как сервер начал выдавать предметы.
// Задание 20001 выдаёт тот же разговор со старшим братом-гусеницей, что и Pot.
// Старые ключи: флажок 20028 (White Bear) раньше давали за бой (mod11) и за вход на 3-17 Middle (scene13033).
// Пока он лежит в сумке, задание 20014 «выполнено» заранее и баннера при входе на 3-17 End нет — забираем.
export async function DropLegacy(socket: any) {
    const ui = socket.userData?.PlayerInfo?.UserInfo; if (!ui) return;
    for (const key of ['mod11', 'scene13033']) {
        const given = Given(socket.userData), i = given.indexOf(key);
        if (i < 0) continue;
        given.splice(i, 1);
        if (require('../Shop/ShopConfig').GetItemCount(socket.userData, 20028) > 0) await require('../Item/UseItem').default(socket, 20028, 1);
        console.log(`[Предмет] старый ключ ${key} снят, флажок 20028 забран`);
    }
    // 3-17 End ещё впереди — задание снова «в процессе», выполнится при входе (SCENE_ITEMS)
    const t = require('./Tasks').States(socket.userData)[20014];
    if (t && t.status === 3 && !Given(socket.userData).includes('scene13034') && !require('../Shop/ShopConfig').GetItemCount(socket.userData, 20028)) t.status = 4;
}
export async function GrantPassed(socket: any) {
    await DropLegacy(socket);
    await RecoverOpenedBoxItems(socket);
    const progress = GetProgress(socket.userData);
    for (const id of Object.keys(FLOOR_ITEMS).map(Number)) {
        const floor = FloorById(id);
        if (floor && floor.sort <= progress) await GrantFloorItems(socket, floor);
    }
    await require('../Role/SkillUnlock').GrantPassed(socket); // навыки, открытые сервером (Role/SkillUnlock.ts)
    const T = require('./Tasks');
    if (T.HasTask(socket.userData, 20001)) await OnNpcTalkEnd(socket, 10011);
    const finished: number[] = require('./DungeonEvents').FinishedEvents(socket.userData);
    for (const [g, v] of socket.userData?.PlayerInfo?.UserInfo?.guides || []) if (GUIDE_ITEMS[Number(g)] && Number(v) === 1)
        await GiveOnce(socket, `guide${g}`, GUIDE_ITEMS[Number(g)], `сценка города ${g} (была раньше)`);
    for (const ev of Object.keys(EVENT_ITEMS).map(Number)) if (finished.includes(ev)) await OnEventFinished(socket, ev);
    // осколки зеркала за уже пройденное (только пока задание 10001 не сдано)
    const won = socket.userData?.PlayerInfo?.UserInfo?.battleResults || {};
    for (const id of Object.keys(BATTLE_ITEMS)) if (won[id] === 'Success') await GiveOnce(socket, `win${id}`, BATTLE_ITEMS[+id], `бой ${id} (пройден раньше)`);
    const mods = socket.userData?.PlayerInfo?.UserInfo?.storyModules || {};
    for (const id of Object.keys(MODULE_ITEMS)) if (Number(mods[id]) === 4) await GiveOnce(socket, `mod${id}`, MODULE_ITEMS[+id], `модуль ${id} (пройден раньше)`);
    // сцены, на которые уже входили (этаж сцены открыт: пройден предыдущий)
    const P = require('./Progress');
    for (const id of Object.keys(SCENE_ITEMS)) { const f = P.FloorByScene(+id); if (f && f.sort <= progress) await GiveOnce(socket, `scene${id}`, SCENE_ITEMS[+id], `сцена ${id} (была раньше)`); }
    for (const key of Object.keys(SHARD_STEPS)) {
        if (key.startsWith('ev') && finished.includes(Number(key.slice(2)))) await ShardStep(socket, key);
        if (key.startsWith('battle') && won[key.slice(6)] === 'Success') await ShardStep(socket, key);
    }
}
