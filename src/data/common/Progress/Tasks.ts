// Сюжетные задания (журнал «Задания»: вкладки «Сюжет» и «Записки ведьмы»).
//
// Как это устроено в игре: у задания (cmissionconfig) есть событие начала (startevent) и событие выполнения (endevent),
// условия событий — клиентские cmissionevent.lua + cmissioncondition.lua (их копия — excel/mission/cmissionserver.json,
// делает scratchpad/gen_missions.js). Сама игра условия заданий не проверяет — ждёт от сервера:
//   saccepttask   — задание принято (сверху «Новое задание: …»)
//   srefreshtask  — изменилось состояние (3 — выполнено, «Получить» в журнале; 1 — награда получена, задание убирается)
//   staskaward    — окно с наградой
// Клиент присылает ccommittask («Получить»), cvisitmajortask (задание просмотрено — убрать «новое»).
//
// Цепочки: unlockcondition — какое задание должно быть выполнено раньше; после выполнения сервер проверяет
// события начала следующих заданий (loadevent).
// Условия:
//   counter item N count — в сумке есть предмет N (count штук);  counter card — призывов сделано count раз
//   battleend B Success   — бой B выигран (PlayerInfo.UserInfo.battleResults)
//   gridpos  cells        — герой встал на клетку (на этаже scene из cmissionevent)
//   pretask  T            — задание T выдано
//   пустое условие         — в оригинале проверял сервер; для известных — CUSTOM_END ниже или выдача NPC (ServerEvents.ts)
//
// Состояние: PlayerInfo.UserInfo.storyTasks = { [id]: { status, acceptTime, visited } }.
// (PlayerInfo.TaskInfo пересоздаётся пустым при каждом new UserData — поэтому храним здесь.)
//
// Этап 1: задания 1–2 глав, у которых условия известны. Остальные (3 глава и дальше, задания с неизвестным условием) — позже.
import { CmdID } from '../../CmdID';
import MissionTable from '../../excel/mission/cmissionconfig.json';
import MissionEvents from '../../excel/mission/cmissionserver.json';

export const Status = { ABANDON: -2, UNACCEPT: -1, COMMITED: 1, FAILED: 2, FINISHED: 3, PROCESSING: 4, ACCEPTED: 5 };

type Trigger =
    | { type: 'counter'; what: string; id: number; count: number }
    | { type: 'battleend'; battle: number; expect: string }
    | { type: 'gridpos'; cells: number[][] }
    | { type: 'pretask'; task: number };
interface MissionEvent { id: number; scene: number; op: 'and' | 'or'; triggers: Trigger[] }
interface TaskState { status: number; acceptTime: number; visited: number }

const rows = (t: any): any[] => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data));
const missions = new Map<number, any>(rows(MissionTable).map(m => [Number(m.id), m]));
const missionEvents = new Map<number, MissionEvent>(((MissionEvents as any).Data as MissionEvent[]).map(e => [Number(e.id), e]));

// Задания, которые сервер ведёт сейчас (этап 1)
//   1 глава: 10001 Осколки зеркала → 10002 Зал Ирминсуля; 10003 Первая связь (10 призывов); 10004 Первый рост (кукла 10 ур.)
//   2 глава: 10006 Таинственное гигантское дерево; 10008 → 10011 → 10012 → 10017 Лягушка и бабочка;
//            20001 → 20008 Братья (20001 выдаёт и завершает разговор с гусеницами — ServerEvents.ts;
//            20008 — при входе на 12011, START_ON_ENTER)
//   20002 Сборник песен Солейля (выдаёт сценка 100205 на 2-6, см. EVENT_TASKS) → 20004 Странность (бой 1183)
//   Сокровища Эгама: 20003 доспех → 20005 золото и серебро → 20006 родной дом → 20007 «Коллекция Эгама» (остров Ирен)
//   10019 Explore the Chrono Tower Upward (после сценки с Делукой в городе, 2-13) — предметы 20020 / 20030, StoryItems.ts
//   10020 To Snegurochka — сразу после 10019 (2.5-2), выполняется на 3-1; 10027 Find Anemone — Flame Emblem после боя 1315 (2.5-2)
//   3 глава: 10024 → 10025 Спор охотников; 20010 Проучить воришек (выдают NPC — ServerEvents.ts)
//   10021 Look around (дом старика) → 10022 Blizzard Rest → 10023 Defeat Saintess Cersivey (бой 1295);
//   10026 Wolf Pack Crisis, 20011 Return the Luggage, 20012 Wounded Wolf Cub, 20013 → 20014 White Bear — «флажки» в StoryItems.ts;
//   10028 Continue Exploring Chrono Tower — после сценки города 2009 (3-18)
export const ENABLED = new Set([10001, 10002, 10003, 10004, 10006, 10008, 10011, 10012, 10017, 20001, 20002, 20008,
    20003, 20004, 20005, 20006, 20007, 10019, 10020, 10027, 10024, 10025, 20010,
    10021, 10022, 10023, 10026, 10028, 20011, 20012, 20013, 20014,
    10029, 10030, 10031, 10033, 10034, 10035, 10036, 10032, 10037, 10038, 10039, 10040, 10041, 10042, 10066,
    10045, 10046, 10047, 10048, 10044, 10050, 10051, 10052, 10053, 10054, 10055, 10065, 10058, 10056, 10057, 10059,
    10060, 10061, 10062, 10063, 10064,
    10067, 10068, 10069, 10071, 10072, 10073, 10074, 10075, 10070, 10076, 10077, 10078, 10079,
    20015, 20016, 20017,
    20009]); // Search for Wood (побочное, 3 глава) — см. WOOD ниже
// Задания, которые выдаёт сценка этажа (у задания нет события начала, в оригинале выдавал сервер).
// 2-6 (сцена 12012), событие 100205 «Эй, ты, стой!» — Солейль просит найти сборник песен (диалог 77: «找回曲谱»),
// по условиям NPC (cnpcconditionconfig 3/4) после этого он уходит с карты
const EVENT_TASKS: { event: number; task: number }[] = [
    { event: 100205, task: 20002 },
    // 2-4 (12007), 100492: Эгам рассказывает о спрятанных сокровищах — «ближе всего мой доспех, он в лавке на рынке»
    { event: 100492, task: 20003 },
    // 2-8 (12014, Лагерь), 100496: встреча с изменившимся Солейлем — дальше он ждёт на Болоте (NPC 10025, бой 1183)
    { event: 100496, task: 20004 },
];
// Задания, которые завершает сценка этажа (условие выполнения пустое — в оригинале завершал сервер).
// Следующее задание цепочки выдаётся само (у него unlockcondition = это задание).
const EVENT_DONE: { event: number; task: number }[] = [
    { event: 100493, task: 20003 }, // 12008 Вход в торговый квартал: доспеха нет — «я закопал сбережения под своей лавкой»
    { event: 100494, task: 20005 }, // 12011 Торговый квартал: лавки нет — «остались сбережения под фонарными цветами в родном доме»
    { event: 100495, task: 20006 }, // 12018: родной дом Эгама (сценка 3005)
];
// Есть с самого начала игры (нет ни предыдущего задания, ни события начала)
const INITIAL = [10001, 10003, 10004];
// Пустое условие выполнения, но что нужно — сказано в описании задания
const CUSTOM_END: Record<number, (user: any, ctx?: Ctx) => boolean> = {
    // «Первый рост»: «Have a Doll reaching Lv10»
    10004: user => (user?.PlayerInfo?.Roles || []).some((r: any) => Number(r.lv) >= 10),
    // «Лягушка и бабочка · Встреча»: в таблице — клетки у лягушки (те же, что начинают её сценку 100184), и задание
    // выполнялось сразу вместе с выдачей. Как в оригинале: выдаётся в начале разговора, выполнено — когда он закончен
    // (OnMove: FROG), и только тогда «Лягушка и бабочка · Кувшин»
    10008: user => (user?.PlayerInfo?.UserInfo?.finishedEvents || []).includes(100184),
    // «Сборник песен Солейля · Поиск»: в таблице — сборник (20010) в сумке, но в оригинале сундук его не завершает:
    // «Search completed» — после победы над Phantom Mantis и Orchid Mantis (бой 1191, та же сцена 12013)
    20002: user => CounterValue(user, { what: 'item', id: 20010 }) >= 1 && BattleResult(user, 1191) === 'Success',
    // «Search for Wood»: событие 200057 — дерево в сумке, в доме Энди (13104); засчитывается при входе к нему
    20009: (user, ctx) => !!ctx?.enter && Number(ctx.scene) === WOOD.house && CounterValue(user, { what: 'item', id: WOOD.wood }) >= 1,
};
// Выдаются сразу, как выполнено предыдущее (событие начала не ждём).
// «Таинственное гигантское дерево»: в таблице — первые клетки 2-1, но в оригинале оно приходит сразу после победы
// над боссом 1-4 вместе с «To the Hall of Irminsul» completed и «Step into the Otherworld»
const START_ON_UNLOCK = new Set([10006]);
// Выдаются при входе на следующую сцену, а не сразу после предыдущего.
// «Братья · Ответ» (Return Letter): после разговора с младшим братом на 2-5 — только «Brothers: Search completed»,
// «Mission Claimed» появляется уже на Eastern Commercial Area (12011)
// (задание → сцена, начиная с которой выдаётся; повторный вход на 12010 и возврат на ранние этажи не считаются)
// «Precious Things» — так же: на Barracks Periphery (12018) только «Homeland completed», новое задание — на следующей сцене
const START_ON_ENTER: Record<number, number> = { 20008: 12011, 20007: 12019 };
// Условие начала — только «предыдущее задание выдано», а unlockcondition пуст: «Drive out the White Bear» пришло бы вместе
// с «Search for the White Bear». Выдаётся, когда предыдущее выполнено (Silverbow на 13016 рассказал, где искать медведя)
const START_AFTER: Record<number, number> = { 20014: 20013 };
// «Search for Wood» (20009): «помоги селянину Энди найти дерево для трости — он отдаст за него сокровище».
// В 0.2.2 задание вырезано наполовину: у него нет событий начала и конца, объект с дровами (cinteractiveconfig 18,
// эффект 19 — окно 7 с иконкой Solid Wood) из таблицы удалён. Остались события 200056 «топор в сумке, дом Энди 13104»
// (топор 20018 — «предмет для выдачи задания») и 200057 «Solid Wood 20014 в сумке, 13104»; место задания —
// 13006 Foothills Hunting Grounds Periphery; хромой охотник в деревне (NPC 10039, 13001, клетка 29,29), фраза над головой:
// «Энди из дома на юго-востоке обещал мне трость, но нет подходящего дерева…». Поэтому: выдаёт охотник — когда ведьма
// подходит к нему (его обычный разговор — про Silverbow, задание 10024), дерево — при входе на 13006 (StoryItems.ts),
// выполнено — когда с деревом вошла к Энди (он забирает дерево и появляется дома — DungeonNpcs.ts: «трость готова, спасибо»).
// Награда — 20 Furniture Coin (cmissionconfig).
export const WOOD = { task: 20009, house: 13104, field: 13006, wood: 20014, hunter: { scene: 13001, x: 29, y: 29, r: 3 } };
// Выдаётся, только когда герой подошёл к NPC (клетка рядом с ним); по прогрессу и при входе в игру — нет
const ACCEPT_NEAR: Record<number, { scene: number; x: number; y: number; r: number }> = { [WOOD.task]: WOOD.hunter };
// Что NPC забирает, когда задание выполнено
const TAKE_ON_FINISH: Record<number, [number, number][]> = { [WOOD.task]: [[WOOD.wood, 1]] };

// 3.5 и 4 глава: у заданий нет ни предыдущего, ни событий начала и конца (выдавал и закрывал сервер оригинала).
// Когда — по сюжету этажей (реплики таймлайнов клиента), шаг за шагом:
//   ev — сценка этажа закончилась; mod — сюжетный бой-модуль и сценка после победы закончены; guide — сценка в городе досмотрена;
//   enter — вход на сцену; floor — этаж пройден; after — (вход в игру, перемотка) сцена уже пройдена
// Сначала закрываются выполненные, потом выдаются новые — плашки «Completed» и «Mission Claimed» идут в этом порядке.
type Hit = { ev?: number; begin?: number; mod?: number; won?: number; started?: number; guide?: number; enter?: number; floor?: string; after?: number };
// задания, которых в оригинале в этом месте нет (раньше выдавал сервер) — снимаются, если награда не получена
const RETIRED = [10043];
export const STEPS: Record<number, { start?: Hit; end?: Hit }> = {
    // Моменты 3.5 и 4-1…4-4 — как в оригинале (сверено по игре): какие плашки и когда.
    // 3.5. 10028 выдаётся после сценки города 2009 (предмет 20038) и идёт до 4-1: при входе — «Continue Exploring Chrono Tower completed»
    10028: { end: { enter: 14001 } },
    // как в оригинале: после Bluen — «Mission Claimed - Search for Dejase», после кота на 3.5-2 — «Search for Dejase completed»
    10029: { start: { mod: 15 }, end: { ev: 100418 } },      // Search for Dejase → 3.5-2: «No reaction…» — Dejase мертва, ведьма
                                                             //   впервые перемещается во времени (возврат в город, сценка 2007)
    // после сценки 2007, после боя с Goorveig и до 4-1 в оригинале новых заданий нет: 10043 (второе «Continue Exploring») — RETIRED
    // 4 глава
    10030: { start: { enter: 14001 }, end: { ev: 100422 } }, // Return to Snegurochka: вход на 4-1 → сценка с котом (14001)
    10031: { start: { ev: 100422 }, end: { ev: 100423 } },   // Search Around: после кота на 4-1 → разговор с котом на 14002
    10032: { start: { ev: 100423 }, end: { mod: 21 } },      // Cause of the Blizzard: 14002 → 4-8, Cersivey — метель сдерживает геотермию
    10033: { start: { ev: 100424 }, end: { mod: 18 } },      // Check Outside the Boundary: 14003, сценка с медведем и Cersivey → 4-3
    10034: { start: { mod: 18 }, end: { ev: 100435 } },      // Investigate Foothills Hunting Grounds: 4-4, вход в барьер, развилка
    // Enter the Boundary: после боя на 4-4 (модуль 19) в оригинале только «Explore the Boundary Warily» — закрывается входом на 4-5 (за барьером).
    // Момент закрытия не сверен с оригиналом
    10035: { start: { ev: 100435 }, end: { enter: 14009 } },
    10036: { start: { mod: 19 }, end: { ev: 100443 } },      // Explore the Boundary Warily → 14014, сценка с Fenrir (в оригинале не на 14013)
    10037: { start: { mod: 21 }, end: { mod: 23 } },         // Source of the Geothermy: 4-11, лагерь ордена — огненные монстры
    10038: { start: { mod: 23 }, end: { won: 24 } },         // Where Monsters Appeared: 4-14, Cetess — сразу после победы; на 4-15
                                                             // после сценки-перехода в оригинале только «Mission Claimed — Catch Up with Cersivey»
    10039: { start: { mod: 24 }, end: { mod: 25 } },         // Catch Up with Cersivey: 4-18, Sinmara, взрыв лавы
    // 4-19 по прибытии (после 4-18): «Catch Up with Cersivey completed», «Mission Claimed» — Clues и Stop Sinmara
    // (сценки с котом 100470 в оригинале не было — ServerEvents.ts, SILENT). В начале сценки у кристалла (100472, сразу
    // после капитана) — «Clues completed» и «Mission Claimed — Make Frost»; она уносит на 4-20 — там Make Frost выполнено
    10040: { start: { mod: 25 }, end: { begin: 100472 } },   // Search for Clues about Frost of Absolute Zero
    10041: { start: { begin: 100472 }, end: { enter: 14038 } }, // Make Frost of Absolute Zero (La Crima)
    10042: { start: { mod: 25 }, end: { mod: 26 } },         // Stop Sinmara: 4-20
    10066: { start: { mod: 26 }, end: { enter: 10033 } },    // Into the Future — вместе с «Stop Sinmara completed», после разговора
                                                             // с Cersivey на 4-20; выполнено — при входе на Floor 32 (10033)
    // 4.5 — как в оригинале (сверено по игре). На Floor 31 (10032, проповедник у стелы) заданий нет; Dejase's Tracks (10049)
    // в оригинале не выдавалось
    10045: { start: { enter: 10033 }, end: { ev: 100511 } }, // Dangerous Exploration: вход на Floor 32 → сценка с Kyphon
    10046: { start: { ev: 100511 }, end: { ev: 100625 } },   // The Past of the Deliverers: Kyphon → Floor 34, Kyphon и дух
    10047: { start: { ev: 100625 }, end: { ev: 100606 } },   // Search for the fleeing Goorveig → Floor 36, сценка с Goorveig
                                                             //   (после сценки с Kyphon 100607 — ничего)
    10048: { start: { ev: 100606 }, end: { ev: 100626 } },   // Chase the fleeing Goorveig → Floor 39, Goorveig и Kyphon
    10044: { start: { ev: 100513 }, end: { mod: 27 } },      // Recover Dejase to normal: Floor 37, Bluen и Dejase → Floor 40,
                                                             //   после сценки за боем с Dejase
    // 5 глава. Сверено с оригиналом: 5-5 (Find the Cause), 5-6 (Investigate Whereabouts), 5-7 и 5-15; остальное выведено из сценок
    10050: { start: { mod: 27 }, end: { ev: 100553 } },      // The Preacher's Conspiracy: вместе с «Recover Dejase completed» → 5-7,
                                                             //   после сценки с Garditis (вместе с «A Clandestine Meeting completed»)
    10051: { start: { won: 29 }, end: { ev: 100554 } },      // Escort Lyne: 5-1 «escort me to the checkpoint» → 5-7 Lyne уходит
    10052: { start: { ev: 100534 }, end: { won: 31 } },      // White Flower: 5-3 Tuonel ранена → 5-4
    10053: { start: { won: 31 }, end: { started: 32 } },     // Brew Potions: → 5-6 «Give the White Flower to Tuonel»
    10054: { start: { won: 32 }, end: { ev: 100553 } },      // Clandestine Meeting: Nemesi «Can I ask you a favor» → 5-7 Garditis
    10055: { start: { ev: 100552 }, end: { enter: 15015 } }, // Villager's Crops: 5-6 → тропа в полях 5-7 (событий там нет)
    10065: { start: { ev: 100541 }, end: { ev: 100564 } },   // Strange Earthquakes: 5-5 старушка → 5-11
    10058: { start: { ev: 100543 }, end: { mod: 51 } },      // Find the Cause of the Earthquakes: конец 5-5 (Cliffs, сценка у выхода
                                                             //   «The village is up ahead») → 6-13 (не сверено)
    10056: { start: { ev: 100552 }, end: { ev: 100561 } },   // Investigate Whereabouts: 5-6, сценка с Tuonel у выхода → 5-9
    10057: { start: { ev: 100561 }, end: { ev: 100565 } },   // Investigate Ruins: → 5-12 «This cunning man tricked all of us!»
    10059: { start: { ev: 100565 }, end: { won: 34 } },      // Foil Conspiracy: → бой с проповедником 5-12
    10060: { start: { ev: 100571 }, end: { ev: 100573 } },   // Naughty Guy: 5-12 Afallen → 5-14 Datheios
    10061: { start: { ev: 100573 }, end: { mod: 35 } },      // Danger Draws Near: «assassins» → 5-15, после сценки с Garditis за боем
    10062: { start: { mod: 35 }, end: { won: 36 } },         // Giant Monster: → 5-18
    10063: { start: { ev: 100578 }, end: { ev: 100579 } },   // Tuonel's Kindness: 5-15 «Where is Nemesi?» → 5-16
    10064: { start: { won: 36 }, end: { enter: 16002 } },    // Enter the Upper Domain: → 6-1, вход на Passage Before Checkpoint (16002)
    // 6 глава — сверено с оригиналом (6-1, 6-4, 6-10, 6-12/6-13, 6-15); Elven Tune и 6-3…6-8 — выведены из сценок
    10067: { start: { ev: 100665 }, end: { enter: 16002 } },  // Clear the upper Checkpoint: 6-1, после сценки с Phrygia → 16002
    10068: { start: { enter: 16002 }, end: { ev: 100668 } },   // Explore the Upper Domain → 6-3, «will you help us?»
    10069: { start: { ev: 100668 }, end: { mod: 47 } },        // Find the Magic Devices → 6-5, бой у первого устройства
    10071: { start: { mod: 47 }, end: { ev: 100679 } },        // Shut down the second → 6-8, Phrygia «one Magic Device down»
    10072: { start: { ev: 100679 }, end: { mod: 50 } },        // Shut down the third → 6-10 Magic Incubator 3, после сценки за боем
                                                               //   с Twin Executors (вместе с «Mission Claimed — Shut down the last»)
    10073: { start: { ev: 100686 }, end: { ev: 100696 } },     // Take the flint: 6-8 чиновник → 6-10, после сценки с Garditis
                                                               //   (после сценки с Sorcerer у склада 100695 — ничего)
    10074: { start: { ev: 100696 }, end: { ev: 100697 } },     // Foil the noble official's plan → 6-11, чиновник
    10075: { start: { mod: 50 }, end: { mod: 51 } },           // Shut down the last → 6-13, «passage to the Sanctuary is open»
    10070: { start: { ev: 100673 }, end: { mod: 51 } },        // Find the remaining Magic Devices: 6-4 Outskirts Path, после сценки
                                                               //   с Garditis → 6-13, после сценки с Garditis и Datheios
    10076: { start: { mod: 51 }, end: { mod: 48 } },           // Enter the Sanctuary → 6-15, Afallen у входа
    10077: { start: { ev: 100682 }, end: { ev: 100687 } },     // Elven Tune: 6-14 девушка с арфой → 6-15 Mayahuel
    10078: { start: { mod: 48 }, end: { mod: 46 } },           // Convince the Protector → 6-18, Camilyne
    10079: { start: { mod: 46 } },                             // Into the Future — после 6-18 (следующая глава)
    20016: { start: { mod: 20 }, end: { ev: 100443 } },      // The Homesick Wolf Cub: 4-6 волчонок спасён → 4-7 Fenrir
    20017: { start: { ev: 100444 } },                        // Stored Food: 4-7 лиса; конец — еда 20036 в сумке (тайник, StoryItems.ts)
};
function Happened(user: any, h: Hit | undefined, ctx: Ctx): boolean {
    if (!h) return false;
    const ui = user?.PlayerInfo?.UserInfo || {};
    if (h.ev && (ui.finishedEvents || []).includes(h.ev)) return true;
    // begin — сценка началась (ctransaction) или уже была
    if (h.begin && (ctx.begin === h.begin || (ui.finishedEvents || []).includes(h.begin))) return true;
    if (h.mod && Number(ui.storyModules?.[h.mod]) === 4) return true;
    // won — бой модуля выигран (3 — идёт сценка после победы, 4 — всё пройдено)
    if (h.won && [3, 4].includes(Number(ui.storyModules?.[h.won]))) return true;
    // started — сценка модуля началась (игрок подошёл, состояние 1 и дальше)
    if (h.started && Number(ui.storyModules?.[h.started]) >= 1) return true;
    if (h.guide && (ui.guides || []).some(([g, v]: any) => Number(g) === h.guide && Number(v) === 1)) return true;
    if (h.enter && ((ctx.enter && Number(ctx.scene) === h.enter) || ctx.passed?.(h.enter))) return true;
    if (h.after && ctx.passed?.(h.after)) return true;
    if (h.floor) {
        const P = require('./Progress'), f = P.Floors.find((x: any) => x.floor === h.floor);
        if (f && P.GetProgress(user) >= f.sort) return true;
    }
    return false;
}
const ByStep = (id: number) => !!STEPS[id]?.start;

export const IsStoryTask = (id: number) => ENABLED.has(Number(id));
const Mission = (id: number) => missions.get(Number(id));
const isDone = (s?: TaskState) => !!s && (s.status === Status.FINISHED || s.status === Status.COMMITED);
const UnlockOf = (id: number): number[] => (String(Mission(id)?.unlockcondition || '0').match(/\d+/g) || []).map(Number).filter(n => n > 0);

// ---------- состояние ----------
export function States(user: any): Record<string, TaskState> {
    const info = user?.PlayerInfo?.UserInfo;
    if (!info) return {};
    if (!info.storyTasks || typeof info.storyTasks !== 'object') info.storyTasks = {};
    // раньше задания от NPC хранились списками acceptedTasks / completedTasks
    if (Array.isArray(info.acceptedTasks) || Array.isArray(info.completedTasks)) {
        for (const id of info.acceptedTasks || []) if (!info.storyTasks[id]) info.storyTasks[id] = { status: Status.PROCESSING, acceptTime: Date.now(), visited: 1 };
        for (const id of info.completedTasks || []) {
            const s = info.storyTasks[id] || (info.storyTasks[id] = { status: Status.FINISHED, acceptTime: Date.now(), visited: 1 });
            if (s.status === Status.PROCESSING) s.status = Status.FINISHED;
        }
        delete info.acceptedTasks;
        delete info.completedTasks;
    }
    return info.storyTasks;
}
const StateOf = (user: any, id: number): TaskState | undefined => States(user)[id];
// Задание выдано (в любом состоянии) / выполнено
export const HasTask = (user: any, id: number) => !!StateOf(user, id);
export const TaskDone = (user: any, id: number) => isDone(StateOf(user, id));

// Сколько раз игрок призывал (условие counter card). До того, как сервер начал считать, — по числу героев.
export function SummonCount(user: any): number {
    const info = user?.PlayerInfo?.UserInfo;
    if (!info) return 0;
    if (typeof info.summonCount !== 'number') info.summonCount = (user?.PlayerInfo?.Roles || []).length;
    return info.summonCount;
}

// ---------- условия ----------
// passed — при входе в игру: этаж уже пройден (по прогрессу сюжета), значит его клетки герой уже проходил
// enter — герой только что вошёл на сцену scene
interface Ctx { begin?: number; enter?: boolean; scene?: number; cell?: number[] | null; passed?: (scene: number) => boolean }
function BattleResult(user: any, battle: number): string | undefined {
    const info = user?.PlayerInfo?.UserInfo || {};
    const r = info.battleResults?.[battle];
    if (r) return r;
    if (Array.isArray(info.wonStoryBattles) && info.wonStoryBattles.includes(battle)) return 'Success';
    return undefined;
}
function Check(user: any, t: Trigger, ev: MissionEvent, ctx: Ctx): boolean {
    switch (t.type) {
        case 'counter':
            return CounterValue(user, t) >= t.count;
        case 'battleend': {
            const r = BattleResult(user, t.battle);
            return !!r && (t.expect === 'Either' || t.expect === r);
        }
        case 'gridpos':
            if (ctx.passed && ev.scene && ctx.passed(ev.scene)) return true;
            if (!ctx.cell) return false;
            if (ev.scene && ctx.scene && ev.scene !== Number(ctx.scene)) return false;
            return t.cells.some(c => c[0] === ctx.cell![0] && c[1] === ctx.cell![1]);
        case 'pretask':
            return HasTask(user, t.task);
    }
    return false;
}
function CounterValue(user: any, t: { what: string; id: number }): number {
    if (t.what === 'item') return require('../Shop/ShopConfig').GetItemCount(user, t.id);
    if (t.what === 'card') return SummonCount(user);
    return 0;
}
// null — условие пустое (его выполняет сервер по-своему)
function EventMet(user: any, eventId: number, ctx: Ctx): boolean | null {
    const ev = missionEvents.get(Number(eventId));
    if (!ev || !ev.triggers.length) return null;
    return ev.op === 'or' ? ev.triggers.some(t => Check(user, t, ev, ctx)) : ev.triggers.every(t => Check(user, t, ev, ctx));
}
function EndMet(user: any, id: number, ctx: Ctx): boolean {
    if (CUSTOM_END[id]) return CUSTOM_END[id](user, ctx);
    const m = Mission(id);
    return !!m?.endevent && EventMet(user, m.endevent, ctx) === true;
}

// ---------- для клиента ----------
function Bean(user: any, id: number) {
    const s = StateOf(user, id)!;
    const m = Mission(id);
    // прогресс (например «Осколки 3/5») — из счётчиков условия выполнения
    const ev = m?.endevent ? missionEvents.get(Number(m.endevent)) : undefined;
    const counters = (ev?.triggers || []).filter(t => t.type === 'counter') as { what: string; id: number; count: number }[];
    const conditions = counters.length
        ? counters.map((t, i) => ({ conditionIndex: i + 1, value: isDone(s) ? t.count : Math.min(t.count, CounterValue(user, t)), destValue: t.count }))
        : [{ conditionIndex: 1, value: isDone(s) ? 1 : 0, destValue: 1 }];
    return { taskid: id, taskstatus: s.status, conditions, acceptTime: BigInt(s.acceptTime || 0), visitable: s.visited ? 1 : 0 };
}
// Для salltasks при входе: задания, награда за которые ещё не получена
export function AllTaskBeans(user: any) {
    Sync(user);
    const major: any[] = [], branch: any[] = [];
    for (const [key, s] of Object.entries(States(user))) {
        const id = Number(key);
        if (s.status === Status.COMMITED || !Mission(id)) continue;
        (Mission(id).missiontype === 2 ? branch : major).push(Bean(user, id));
    }
    return { majorTasks: major, branchTasks: branch };
}

const Name = (id: number) => `${id} «${Mission(id)?.missionname || '?'}»`;
function SendAccept(socket: any, id: number) {
    if (!socket?.send) return;
    socket.send(CmdID.task.saccepttask, require('../../def/task/saccepttask').default.Marshal({ taskinfo: Bean(socket.userData, id) }));
}
function SendRefresh(socket: any, id: number) {
    if (!socket?.send) return;
    socket.send(CmdID.task.srefreshtask, require('../../def/task/srefreshtask').default.Marshal({ taskinfo: Bean(socket.userData, id) }));
}

// ---------- плашка сверху (ssendtopmessage) ----------
// У задания в cmissionconfig есть toptip — какая плашка: ctopmessage msgType 2 — прогресс «Main Story: Collect the
// Mirror Shards 1/5» (параметры: сколько / сколько нужно), msgType 1 — «Main Story: <название> completed» (параметр —
// название задания текстом игры).
const TopMsgType = new Map<number, number>(rows(require('../../excel/message/ctopmessage.json')).map((r: any) => [Number(r.id), Number(r.msgType)]));
const TaskText = new Map<number, string>(rows(require('../../excel/mission/cwordtask_en.json')).map((r: any) => [Number(r.id), String(r.text)]));
function SendTop(socket: any, messageId: number, parameters: string[]) {
    if (!socket?.send || !messageId) return;
    const def = require('../../def/notify/ssendtopmessage').default;
    def.DefaultData.parameters = [];
    socket.send(CmdID.notify.ssendtopmessage, def.Marshal({ messageId, parameters }));
}
function Counters(id: number) {
    const m = Mission(id), ev = m?.endevent ? missionEvents.get(Number(m.endevent)) : undefined;
    return (ev?.triggers || []).filter(t => t.type === 'counter') as { what: string; id: number; count: number }[];
}
function TopOnFinish(socket: any, id: number) {
    const tip = Number(Mission(id)?.toptip?.[0]) || 0;
    if (TopMsgType.get(tip) === 1) SendTop(socket, tip, [TaskText.get(Number(Mission(id)?.missionnameTextID)) || Mission(id)?.missionname || '']);
    else if (TopMsgType.get(tip) === 2) { const c = Counters(id)[0]; if (c) SendTop(socket, tip, [String(Math.max(0, Math.min(c.count, Number(StateOf(socket.userData, id)?.progress) || 0))), String(c.count), String(c.count)]); }
}
// прогресс вырос — «1/5», «2/5»… (запоминается в состоянии задания, чтобы не повторять)
function TopOnProgress(socket: any) {
    const user = socket.userData;
    for (const [key, s] of Object.entries(States(user)) as [string, any][]) {
        const id = Number(key), tip = Number(Mission(id)?.toptip?.[0]) || 0;
        if (s.status !== Status.PROCESSING || TopMsgType.get(tip) !== 2) continue;
        const c = Counters(id)[0];
        if (!c) continue;
        const v = Math.min(c.count, CounterValue(user, c));
        // игра ждёт три числа: было, стало, всего (полоса заполняется от «было» до «стало»). Раньше слали два — выходило «2/10»
        if (v > (Number(s.progress) || 0) && v < c.count) SendTop(socket, tip, [String(Number(s.progress) || 0), String(v), String(c.count)]);
        s.progress = v;
    }
}

// ---------- изменения ----------
// Выдать задание (NPC, событие начала). false — уже было
export function Accept(socket: any, id: number, notify = true): boolean {
    const user = socket.userData;
    if (HasTask(user, id)) return false;
    States(user)[id] = { status: Status.PROCESSING, acceptTime: Date.now(), visited: 0 };
    console.log(`[Задание] принято ${Name(id)}`);
    if (notify) {
        SendAccept(socket, id);
        require('./DungeonNpcs').OnTaskChanged(socket, id); // NPC, который стоит до/во время задания
    }
    return true;
}
// Задание выполнено — в журнале появится «Получить»
export function Finish(socket: any, id: number, notify = true): boolean {
    const user = socket.userData;
    if (TaskDone(user, id)) return false;
    const wasNew = !HasTask(user, id);
    const s = StateOf(user, id) || (States(user)[id] = { status: Status.PROCESSING, acceptTime: Date.now(), visited: 0 });
    s.status = Status.FINISHED;
    console.log(`[Задание] выполнено ${Name(id)}`);
    if (notify) wasNew ? SendAccept(socket, id) : SendRefresh(socket, id);
    // Плашку при srefreshtask игра показывает сама (protocolhandler/task/srefreshtask.lua): есть полоса прогресса —
    // «Collect the Mirror Shards 4 → 5 / 5», нет — «Main Story: <название> completed» (200005). От сервера была бы
    // вторая такая же (после босса 1-4 — два раза «To the Hall of Irminsul»). Сервер шлёт её, только если задание
    // приходит сразу выполненным (saccepttask показывает «новое задание», а не «выполнено»)
    if (notify && wasNew) TopOnFinish(socket, id);
    if (notify) require('./DungeonNpcs').OnTaskChanged(socket, id); // NPC, который стоит, пока задание идёт
    // награда сразу, без кнопки (rewardtype 1)
    if (Mission(id)?.rewardtype === 1) Commit(socket, id, notify);
    for (const [item, n] of TAKE_ON_FINISH[id] || []) {
        if (!(Number(require('../Shop/ShopConfig').GetItemCount(user, item)) >= n)) continue;
        require('../Item/UseItem').default(socket, item, n)
            .then(() => console.log(`[Предмет] ${item} x${n} отдан (${Name(id)})`))
            .catch((e: any) => console.log(`[Предмет] не удалось забрать ${item}: ${e?.message || e}`));
    }
    return true;
}

// Награды, которые игрок забрал на самом деле, — чтобы перемотка не отбирала незабранные (Dev/Rewind.ts).
// Первый раз — всё, что сейчас отмечено полученным
export function Claimed(user: any): number[] {
    const ui = user.PlayerInfo.UserInfo;
    if (!Array.isArray(ui.tasksClaimed)) ui.tasksClaimed = Object.entries<any>(States(user)).filter(([, s]) => s?.status === Status.COMMITED).map(([id]) => Number(id));
    return ui.tasksClaimed;
}
// «Получить» в журнале (ccommittask)
export async function Commit(socket: any, id: number, notify = true): Promise<boolean> {
    const user = socket.userData;
    const s = StateOf(user, id);
    if (!s || s.status !== Status.FINISHED) {
        console.log(`[Задание] ${Name(id)}: награду получить нельзя (состояние ${s?.status ?? 'нет'})`);
        return false;
    }
    if (!socket.noRewards && !Claimed(user).includes(Number(id))) Claimed(user).push(Number(id));
    s.status = Status.COMMITED;
    const m = Mission(id);
    const items: [number, number][] = [];
    (m?.rewarditem || []).forEach((it: number, i: number) => { const n = Number(m.rewardquantity?.[i]) || 0; if (it && n > 0) items.push([Number(it), n]); });
    const MANA = 35002;
    let gold = 0, itemList: any[] = [];
    if (items.length && !socket.noRewards) { // noRewards — перемотка сюжета (Dev/Rewind.ts)
        const { AddItemInfos } = await require('../Item/AddItem').default(socket, items, true);
        gold = items.filter(([i]) => i === MANA).reduce((a, [, n]) => a + n, 0);
        itemList = AddItemInfos.filter((x: any) => x.id !== MANA);
    }
    console.log(`[Задание] награда за ${Name(id)}: ${JSON.stringify(items)}`);
    if (notify && socket.send) {
        SendRefresh(socket, id);   // состояние 1 — игра убирает задание из журнала
        socket.send(CmdID.task.staskaward, require('../../def/task/staskaward').default.Marshal({ gold, itemList }));
    }
    Evaluate(socket, {});
    return true;
}

// Задания просмотрены в журнале (cvisitmajortask)
export function Visit(user: any, ids: number[]) {
    for (const id of ids) { const s = StateOf(user, id); if (s) s.visited = 1; }
}

// Сброс прогресса этажей: задание и всё, что выдано после него, — снова не выдано
export function Forget(user: any, ids: number[]) {
    const st = States(user);
    const gone = new Set(ids.map(Number).filter(id => st[id]));
    let more = true;
    while (more) {
        more = false;
        for (const key of Object.keys(st)) {
            const id = Number(key);
            if (!gone.has(id) && UnlockOf(id).some(u => gone.has(u))) { gone.add(id); more = true; }
        }
    }
    for (const id of gone) { delete st[id]; console.log(`[Задание] сброшено ${Name(id)}`); }
}

// ---------- проверка условий ----------
let evaluating = false;
// ctx.cell — герой только что встал на клетку (условия gridpos); без неё проверяются только остальные условия
export function Evaluate(socket: any, ctx: Ctx = {}, notify = true) {
    const user = socket?.userData;
    if (!user?.PlayerInfo?.UserInfo || evaluating) return;
    // до salltasks (вход в игру) игре ещё нечего обновлять — всё уйдёт в salltasks
    if (!socket.tasksSent) notify = false;
    evaluating = true;
    try {
        for (let pass = 0; pass < 20; pass++) {
            let changed = false;
            // задания с самого начала
            for (const id of INITIAL) if (!HasTask(user, id)) changed = Accept(socket, id, notify) || changed;
            // сценки, которые уже были (finishedEvents). Сценку сбросили в панели (прогресс этажа) — и задание от неё,
            // если оно ещё не выполнено, снова не выдано (иначе NPC, который его выдаёт, так и не появится)
            const events = user.PlayerInfo.UserInfo.finishedEvents || [];
            for (const r of EVENT_TASKS) {
                if (events.includes(r.event)) { if (!HasTask(user, r.task)) changed = Accept(socket, r.task, notify) || changed; }
                else if (HasTask(user, r.task) && !TaskDone(user, r.task)) { Forget(user, [r.task]); changed = true; }
            }
            for (const r of EVENT_DONE) {
                if (events.includes(r.event) && HasTask(user, r.task) && !TaskDone(user, r.task)) changed = Finish(socket, r.task, notify) || changed;
            }
            // выданное по старой цепочке 3.5 (10043) — снять, если награда не получена
            for (const id of RETIRED) if (HasTask(user, id) && StateOf(user, id)?.status !== Status.COMMITED) { Forget(user, [id]); changed = true; }
            // уже пройденное: выполнено условие задания — значит, пройдены и предыдущие в цепочке
            // (клетки здесь не считаем — встать на клетку можно и до задания)
            // 3.5 и 4 глава (STEPS): сначала выполненные, потом новые
            for (const [k, s] of Object.entries(STEPS)) {
                const id = Number(k);
                if (HasTask(user, id) && !TaskDone(user, id) && Happened(user, s.end, ctx)) changed = Finish(socket, id, notify) || changed;
            }
            for (const [k, s] of Object.entries(STEPS)) {
                const id = Number(k);
                if (s.start && !HasTask(user, id) && Happened(user, s.start, ctx)) changed = Accept(socket, id, notify) || changed;
            }
            for (const id of ENABLED) {
                if (ByStep(id) || TaskDone(user, id) || !EndMet(user, id, { passed: ctx.passed })) continue;
                const chain = Ancestors(id);
                if (!chain || (!HasTask(user, id) && !Available(user, id, { passed: ctx.passed }, true))) continue;
                // задание, которое выдаёт NPC, само не засчитываем — только после разговора
                if (chain.some(a => !HasTask(user, a) && !UnlockOf(a).length && !INITIAL.includes(a))) continue;
                for (const a of chain) if (!TaskDone(user, a)) changed = Finish(socket, a, notify) || changed;
                changed = Finish(socket, id, notify) || changed;
            }
            // новые задания: предыдущее выполнено и выполнено условие начала
            for (const id of ENABLED) {
                if (ByStep(id) || HasTask(user, id) || !Available(user, id, ctx, false)) continue;
                changed = Accept(socket, id, notify) || changed;
            }
            // выполненные
            for (const id of ENABLED) {
                const s = StateOf(user, id);
                if (s?.status === Status.PROCESSING && EndMet(user, id, ctx)) changed = Finish(socket, id, notify) || changed;
            }
            if (!changed) break;
        }
        if (notify) TopOnProgress(socket); // «Main Story: Collect the Mirror Shards 2/5»
    } finally {
        evaluating = false;
    }
}
// Можно выдать: предыдущие выполнены и событие начала сработало.
// retro — для «уже пройденного»: предыдущие можно будет отметить выполненными, событие начала не проверяем
function Available(user: any, id: number, ctx: Ctx, retro: boolean): boolean {
    const m = Mission(id);
    if (!m || !ENABLED.has(id)) return false;
    const near = ACCEPT_NEAR[id];
    if (near && !(ctx.cell && Number(ctx.scene) === near.scene
        && Math.abs(Number(ctx.cell[0]) - near.x) <= near.r && Math.abs(Number(ctx.cell[1]) - near.y) <= near.r)) return false;
    const unlock = UnlockOf(id);
    if (!unlock.length && !INITIAL.includes(id)) {
        // нет предыдущего — выдаёт NPC или событие начала (у 20001 — разговор с гусеницей)
        if (!m.startevent) return false;
        if (START_AFTER[id] && !TaskDone(user, START_AFTER[id])) return false;
        return EventMet(user, m.startevent, ctx) === true;
    }
    if (retro) return true;
    if (!unlock.every(u => TaskDone(user, u))) return false;
    const from = START_ON_ENTER[id];
    if (from && !(ctx.enter && Number(ctx.scene) >= from) && !ctx.passed?.(from)) return false;
    if (!m.startevent || START_ON_UNLOCK.has(id)) return true;
    const met = EventMet(user, m.startevent, ctx);
    return met === null ? false : met;
}
// Предыдущие задания цепочки (по unlockcondition). null — в цепочке есть задание, которое сервер пока не ведёт
// или которое выдаёт NPC и оно ещё не выдано
function Ancestors(id: number, seen = new Set<number>()): number[] | null {
    const out: number[] = [];
    for (const u of UnlockOf(id)) {
        if (seen.has(u)) continue;
        seen.add(u);
        if (!ENABLED.has(u)) return null;
        const up = Ancestors(u, seen);
        if (!up) return null;
        out.push(...up, u);
    }
    return out;
}
// Начало без событий: выдать начальные задания и засчитать пройденное (при входе в игру, до salltasks)
export function Sync(user: any) {
    const P = require('./Progress');
    const progress = P.GetProgress(user);
    const passed = (scene: number) => { const f = P.FloorByScene(Number(scene)); return !!f && f.sort <= progress; };
    Evaluate({ userData: user }, { passed }, false);
}

// ---------- события игры ----------
// Сценка лягушки на 2-1 (100184) — eventType 3: о таких игра серверу не сообщает ни ctransaction, ни ccommit
// (staticevent.lua RequireReconnect). Таймлайн 3001 ведьму не двигает, только говорит с ней, поэтому первый её шаг после
// выдачи 10008 (не по инерции — через FROG.pause) и есть конец сценки. Записываем и событие — чтобы при входе не повторялось.
const FROG = { task: 10008, event: 100184, scene: 12002, pause: 2500 };
export function OnMove(socket: any, scene: number, cell: number[]) {
    const s = StateOf(socket.userData, FROG.task);
    if (s?.status === Status.PROCESSING && Number(scene) === FROG.scene && Date.now() - Number(s.acceptTime) > FROG.pause) {
        require('./DungeonEvents').FinishEvent(socket.userData, FROG.event);
        console.log(`[Событие] ${FROG.event} завершено (первый шаг после разговора)`);
    }
    Evaluate(socket, { scene: Number(scene), cell });
}
export function OnChange(socket: any) { Evaluate(socket, {}); }
// Вход на сцену (senterdungeon уже отправлен; плашки во время загрузки игра придержит сама — bm_message.lua)
// Сценка этажа началась (ctransaction kind 1) — задания с begin («Mission Claimed» поверх сценки)
export function OnEventStarted(socket: any, eventId: number) { Evaluate(socket, { begin: Number(eventId) }); }
export function OnEnterScene(socket: any, scene: number) { Evaluate(socket, { enter: true, scene: Number(scene) }); }
// Сценка этажа закончилась (ccommit kind 1) — может выдать задание (EVENT_TASKS)
export function OnEventFinished(socket: any, eventId: number) {
    const r = EVENT_TASKS.find(r => r.event === Number(eventId));
    if (r) Accept(socket, r.task);
    const d = EVENT_DONE.find(r => r.event === Number(eventId));
    if (d && HasTask(socket.userData, d.task)) Finish(socket, d.task);
    Evaluate(socket, {});
}
export function OnSummon(socket: any, count: number) {
    SummonCount(socket.userData);
    socket.userData.PlayerInfo.UserInfo.summonCount += Number(count) || 0;
    Evaluate(socket, {});
}
