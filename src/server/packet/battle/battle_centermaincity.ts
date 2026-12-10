import { CmdID } from '../../../data/CmdID';

import CEnterMainCity from '../../../data/def/battle/centermaincity';
import SCancelLoading from '../../../data/def/notify/scancelloading';
import SEnterMainCity from '../../../server/import/battle/sentermaincity';

// Возврат в город после поражения на этаже: последний бой проигран (cbattleend result BATTLE_FAIL) или игра сама
// говорит «поражение» (enterCityType = 1, luaevent jumpback «fail»). На 1-2 после Косы смерти (бой 1186) ведьма падает,
// и в город ведёт катсцена — она шлёт обычный enterCityType 0, поэтому смотрим на исход боя, а не только на тип. Этаж при этом НЕ пройден: при следующем заходе событие уже не повторится
// (DungeonEvents.ts), и игрок дойдёт до выхода — там ccompletezone.
//
// Как в оригинале, в sentermaincity в этом случае приходят:
//   lastFloorId — сцена этажа, money / exploreawards — трофеи этажа (FloorLoot) → окно «Trophies» в городе;
//   battleResult {battleId, result 0, failTime 1} — по нему игра начинает обучение призыву (guide 7, условие 7:
//     «бой 1186 / первое поражение») — подсказка «Please Summon new Dolls»;
//   tip 4 (TIP_NO_TALK) — без утешающего разговора после поражения.
// Раньше сервер слал пустой результат и tip 0: ни трофеев, ни подсказки.
const TIP_NO_TALK = 4;
const TIP_FAIL = 1, TIP_NORMAL = 2;
const TIP_JUMP = 3, TIP_DO_NOTHING = 6;
const MEMORY_SCENE = 11004, STORY_MIRROR = 2001;
// Тип возврата из таймлайна «BackToMainCity 6» (jumpbackeffect.lua шлёт его как enterCityType):
// конец воспоминания «Деревня» — таймлайн 1227 (FirstScene_Area_01_ForBuild_02) после боёв 1123/1124.
const ENTER_FROM_TIMELINE = 6;
// Этажи, которые засчитываются возвратом домой (в cdungeonselectmainline поле back = 1 — только 1-3; клиент это поле
// не читает, его читал сервер оригинала). На 1-3 Floor 9 (сцена 10010) выхода нет: Noble Lady отдаёт 4-й осколок
// (событие 100257) и просит вернуться домой (обучение 15). Возврат после этого — 1-3 пройден.
// сцена → событие, после которого возврат завершает этаж
const BACK_COMPLETE: Record<number, number> = { 10010: 100257 };
// 2-13: после победы над Protector Asherah (бой 1189) выход 2 ведёт в Memory Scene (30007), а её таймлайн — сразу в город
// (BackToMainCity, enterCityType 0): ccompletezone игра не шлёт. 2-12 (12024) тоже переходит в 2-13 без него, поэтому
// в оригинале «Clearance Rewards» в городе — за оба этажа: 30, 30 и осколок памяти.
// 3-18 — так же: после Cersivey (бой 1295) таймлайн 1213 ведёт в Memory Scene 30010, а та — в город (BackToMainCity с типом 1).
// lastFloorId — сцена последнего этажа
const MEMORY_EXITS = [
  { memory: 30007, boss: 1189, floors: [12024, 12025], types: [0] },
  { memory: 30010, boss: 1295, floors: [13035], types: [0, 1] },
  // 4-20: после Sinmara (бой 1356) сценка 1285 кончается JumpBack — обычный возврат в город (тип 0), ccompletezone нет
  { memory: 14038, boss: 1356, floors: [14038], types: [0] },
  // 6-18: после Camilyne (бой 2954) сценка 1455 тоже кончается JumpBack; выхода на этаже нет (cscenejump 16035)
  { memory: 16035, boss: 2954, floors: [16035], types: [0] },
];
// Сценка этажа обрывается возвратом в город «BackToMainCity 6»: 3.5-2 (10025), событие 100418 — Dejase мертва, и ведьма
// впервые перемещается во времени. Этаж не пройден; конец сценки игра не присылает — записываем сами (иначе при следующем
// заходе она пошла бы снова), и город показывает сценку 2007 (отметка 0 = «событие было, сценку ещё не видели»)
const BACK_BY_EVENT: Record<number, { event: number; guide: number }> = { 10025: { event: 100418, guide: 2007 } };

// Бой на этаже сюжета проигран или игрок сдался («Retreat»): сервер сам, сразу после sbattleend, возвращает в город —
// игра этого ждёт (battlelosetextdialog.lua берёт возврат энергии из sentermaincity в состоянии «DungeonBattle»;
// gamefsm: DungeonBattle → LoadScene). Раньше сервер ничего не слал, и игра оставалась на этаже: после сюжетного босса
// (StoryBattle, 2-12 Protector Asherah) сцена была «заморожена» — снимает заморозку только sentermaincity.
// Не трогаем: 1186 (город после катсцены падения), бои воспоминания 11004 (игра начинает их заново сама), автоисследование.
export function LossReturnsToCity(socket: any, battleId: number): boolean {
  const scene = Number(socket.inDungeonScene) || 0;
  return !!scene && scene !== MEMORY_SCENE && !socket.autoExplore && !require('../../../data/common/Battle/StoryKill').STORY_KILL_BATTLES.has(Number(battleId))
    && (!!require('../../../data/common/Progress/Progress').FloorByScene(scene) || require('../../../data/common/Progress/SideQuest').IsScene(scene));
}
export async function ReturnAfterLoss(socket: any, battleId: number) {
  const scene = Number(socket.inDungeonScene) || 0;
  const loot = require('../../../data/common/Progress/FloorLoot').Take(socket);
  console.log(`[Город] бой ${battleId} на сцене ${scene} не выигран — возврат в город, трофеи ${loot.money.length + loot.exploreAwards.length}`);
  socket.inDungeonScene = 0;
  socket.lastBattleEnd = undefined;
  require('../../../data/common/Battle/DungeonHp').Reset(socket);
  await SEnterMainCity(socket, { lastFloorId: scene, battleId: Number(battleId) || 0, result: 0, failTime: 1, tip: TIP_FAIL, money: loot.money, exploreawards: loot.exploreAwards });
}
export default async function (socket: any, rawData: Buffer) {
  const client_message = CEnterMainCity.Unmarshal(rawData);
  const scene = Number(socket.userData?.BattleInfo?.DungeonInfo?.id) || 0;
  const last = socket.lastBattleEnd;
  let back;
  const exitBy = MEMORY_EXITS.find(m => m.memory === Number(socket.inDungeonScene) && m.types.includes(Number(client_message.enterCityType))
    && socket.userData?.PlayerInfo?.UserInfo?.battleResults?.[m.boss] === 'Success');
  if (!exitBy && scene && last && !last.won && (last.lost || Number(client_message.enterCityType) === 1)) {
    const loot = require('../../../data/common/Progress/FloorLoot').Take(socket);
    back = { lastFloorId: scene, battleId: Number(last.battleId) || 0, result: 0, failTime: 1, tip: TIP_NO_TALK, money: loot.money, exploreawards: loot.exploreAwards };
    console.log(`[Город] возврат после поражения (бой ${back.battleId}, сцена ${scene}): трофеи ${loot.money.length + loot.exploreAwards.length}`);
  } else if (Number(client_message.enterCityType) === ENTER_FROM_TIMELINE && scene === MEMORY_SCENE) {
    // Конец воспоминания: как в оригинале — без эффекта возврата и без «Trophies» (tip 6), но lastFloorId = 11004:
    // по нему город запускает сценку 2010 (basescenecontroller.lua: GUIDE_2010 ≠ 1 и lastFloorId = cvarconfig 49 = 11004) —
    // Noble Lady: «Master, you are finally awake.» (разговор 1041). Раньше lastFloorId был 1 — сценки не было.
    require('../../../data/common/Progress/FloorLoot').Take(socket);
    // подстраховка: с 1-3 Floor 9 ушли до этого исправления (этаж тогда не засчитывался) — засчитать сейчас
    for (const [floorScene, ev] of Object.entries(BACK_COMPLETE)) {
      const P = require('../../../data/common/Progress/Progress'), f = P.FloorByScene(Number(floorScene));
      if (f && P.GetProgress(socket.userData) < f.sort && require('../../../data/common/Progress/DungeonEvents').FinishedEvents(socket.userData).includes(ev))
        await require('./battle_ccompletezone').PassZone(socket, Number(floorScene), true);
    }
    back = { lastFloorId: MEMORY_SCENE, battleId: 0, result: 2, failTime: 0, tip: TIP_DO_NOTHING, money: [], exploreawards: [] };
    console.log('[Город] конец воспоминания 11004 — сценка 2010 в городе');
  } else if (Number(client_message.enterCityType) === ENTER_FROM_TIMELINE && BACK_BY_EVENT[scene]) {
    const b = BACK_BY_EVENT[scene], D = require('../../../data/common/Progress/DungeonEvents');
    await D.CloseOnJump(socket, scene);
    if (!D.FinishedEvents(socket.userData).includes(b.event)) {
      D.FinishEvent(socket.userData, b.event);
      await require('../../../data/common/Progress/StoryItems').OnEventFinished(socket, b.event);
    }
    require('../../../data/common/Progress/Tasks').OnEventFinished(socket, b.event);
    require('../../../data/common/Guide/StartGuide').default(socket, b.guide);
    const loot = require('../../../data/common/Progress/FloorLoot').Take(socket);
    back = { lastFloorId: scene, battleId: 0, result: 2, failTime: 0, tip: TIP_DO_NOTHING, money: loot.money, exploreawards: loot.exploreAwards };
    console.log(`[Город] сценка ${b.event} вернула в город — сценка ${b.guide}`);
  } else if (exitBy) {
    // сценка после победы кончилась возвратом (4-20, JumpBack): модуль этой сцены закончен — предмет и задания за него
    await require('../../../data/common/Progress/DungeonEvents').CloseOnJump(socket, Number(socket.inDungeonScene));
    const P = require('../../../data/common/Progress/Progress');
    const loot = require('../../../data/common/Progress/FloorLoot').Take(socket);
    const firstPassAward: any[] = [];
    const start = P.GetProgress(socket.userData);
    for (const f of exitBy.floors.map(s => P.FloorByScene(s)))
      if (start >= P.FloorByScene(exitBy.floors[0]).sort - 1 && start < f.sort) firstPassAward.push(...await require('./battle_ccompletezone').PassZone(socket, f.sceneid));
    back = { lastFloorId: exitBy.floors[exitBy.floors.length - 1], battleId: 0, result: 2, failTime: 0, tip: TIP_NO_TALK, money: loot.money, exploreawards: loot.exploreAwards, firstPassAward };
    console.log(`[Город] конец Memory Scene ${exitBy.memory} — глава пройдена, наград ${firstPassAward.length}`);
    require('../../../data/common/Progress/Tasks').OnChange(socket); // 4-20 → «Into the Future» (Tasks.ts, STEPS)
  } else if (Number(client_message.enterCityType) === 0 && socket.inDungeonScene && BACK_COMPLETE[Number(socket.inDungeonScene)]
      && require('../../../data/common/Progress/DungeonEvents').FinishedEvents(socket.userData).includes(BACK_COMPLETE[Number(socket.inDungeonScene)])) {
    // 1-3 Floor 9 после разговора с Noble Lady: этаж пройден (прогресс, награда за первое прохождение, новые функции),
    // tip 3 (TIP_JUMP, «complete»): эффект возврата есть, окна «Trophies» нет — сразу сценка 2001 в городе, как в оригинале
    const floor = Number(socket.inDungeonScene);
    await require('./battle_ccompletezone').PassZone(socket, floor, true);
    back = { lastFloorId: floor, battleId: 0, result: 2, failTime: 0, tip: TIP_JUMP, money: [], exploreawards: [] };
    console.log(`[Город] возврат с этажа ${floor} после сюжетного события — этаж пройден`);
  } else if (Number(client_message.enterCityType) === 0 && socket.inDungeonScene
      && (require('../../../data/common/Progress/Progress').FloorByScene(socket.inDungeonScene) || require('../../../data/common/Progress/SideQuest').IsScene(socket.inDungeonScene))) {
    // Игрок сам ушёл с этажа сюжета (кнопка «Домой»). tip 4 (TIP_NO_TALK): «Трофеи» этажа в городе, без эффекта возврата
    // и без разговора. Эффект (Sence_TX_Prefab_huicheng и растворение ведьмы — fsm/gamefsm/loadscene.lua SetAccountEnd,
    // tip 2/3) в оригинале был только на 1-3 Floor 9, где обучение 15 велит вернуться домой, — это ветка BACK_COMPLETE выше
    // (tip 3). tip 2 (TIP_NORMAL, «manual») давал эффект при каждом возврате.
    const floor = Number(socket.inDungeonScene);
    const loot = require('../../../data/common/Progress/FloorLoot').Take(socket);
    back = { lastFloorId: floor, battleId: 0, result: 2, failTime: 0, tip: TIP_NO_TALK, money: loot.money, exploreawards: loot.exploreAwards,
      firstPassAward: socket.sideReward || [] }; // sideReward — последний этап Intangible Memory
    console.log(`[Город] возврат с этажа ${floor} (кнопка «Домой»): трофеи ${loot.money.length + loot.exploreAwards.length}`);
  }
  socket.sideReward = undefined;
  socket.inDungeonScene = 0;
  socket.lastBattleEnd = undefined;
  require('../../../data/common/Battle/DungeonHp').Reset(socket); // в городе отряд снова здоров
  require('../../../data/common/Role/SkillUnlock').SendWitchGuide(socket); // окно «Skill unlocked: …» в городе
  await SEnterMainCity(socket, back);
  // Конец воспоминания «Деревня» (сцена 11004), куда переносит сценка 2001 в городе (Noble Lady, «Master, my master...»).
  // Таймлайн сценки обрывается переходом на 11004 (JumpToAnyScene), и игра сама не отмечает её досмотренной (mirror_1) —
  // иначе в городе сценка начиналась бы снова. Как в оригинале, после воспоминания: отметка 2001, последний осколок
  // («Collect the Mirror Shards 5 / 5») и следующее задание «To the Hall of Irminsul» (StoryItems.ts, Tasks.ts).
  if (scene === MEMORY_SCENE) {
    const guides: any[] = socket.userData?.PlayerInfo?.UserInfo?.guides || [];
    if (!guides.some(([id, v]: any) => Number(id) === STORY_MIRROR && Number(v) === 1)) {
      console.log('[Город] воспоминание 11004 закончено — сценка 2001 досмотрена, последний осколок');
      await require('../../../data/common/Guide/FinishGuide').default(socket, STORY_MIRROR);
    }
  }
  socket.send( CmdID.notify.scancelloading ,
    SCancelLoading.Marshal({
        protocolType:CmdID.battle.centermaincity,
    })
  );
}
