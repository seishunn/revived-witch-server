import { CmdID } from '../../../data/CmdID';
import { UserData } from '../../../db/UserData';
import CBattleEnd from '../../../data/def/battle/cbattleend';
import SBattleEnd from '../../../data/def/battle/sbattleend';
import SFirstPassResourceScene from '../../../data/def/battle/sfirstpassresourcescene';
import AddItem from '../../../data/common/Item/AddItem';

import CSceneInfoStatic from '../../../data/excel/scene/csceneinfostatic.json';
import UpRoleExp from '../../../data/common/Role/UpRoleExp';

import GuidTypesEnum from '../../../data/bean/user/guidtypes';
import GetBattleInfo from '../../../data/common/Battle/GetBattleInfo';
import BattleResult from '../../../data/bean/battle/battleresult';
import { ResourceCleared } from '../../../data/common/Progress/Progress';
import SLineupInfo from '../../import/login/slineupinfo';
import CResourceDungeonStage from '../../../data/excel/dungeonselect/cresourcedungeonstage.json';
import CBattleInfoTable from '../../../data/excel/battle/cbattleinfo.json';
import CMonsterConfigTable from '../../../data/excel/npc/cmonsterconfig.json';

// id этапа ресурсной миссии: клиент присылает либо его, либо id боя
function ResourceStageId(id: number, socket?: any): number {
  const started = socket?.resourceStage; // этап, начатый в cbattlestart (GetBattleInfo.ts)
  if (started?.stage && (started.stage === id || started.battle === id)) return started.stage;
  const RB = require('../../../data/common/Battle/ResourceBattle'); // этап <-> бой
  if (RB.StageById(id)) return id;
  return RB.StageOfBattle(id)?.id || 0;
}


export default async function(socket:any, rawData:Buffer) { 
  const User = new UserData(socket.userData);
  // списки разбора (statuses, skills…) живут в DefaultData и иначе копятся от боя к бою
  for (const k of Object.keys(CBattleEnd.DefaultData)) if (Array.isArray((CBattleEnd.DefaultData as any)[k])) (CBattleEnd.DefaultData as any)[k] = [];
  const client_message= CBattleEnd.Unmarshal(rawData);
  console.log("cbattleend",client_message);

  // После боя на карте клиент обновляет панель отряда (dungeonhud) и падает, если не находит текущий отряд —
  // тогда возврат на карту не завершается: монстр стоит, двигаться нельзя. Присылаем список отрядов заново.
  await SLineupInfo(socket);
  // кукла-помощник: очки дружбы, выбор сбрасывается (data/common/Friends/Support.ts)
  await require('../../../data/common/Friends/Support').OnBattleEnd(socket, client_message.isAssisted);
  
  const BattleInfo = await GetBattleInfo(socket,client_message)
  if (client_message.battletype == 7) Object.assign(BattleInfo, { id: client_message.id, battleID: client_message.id }); // арена: бой 9001…9003
  // Evil Return / Rebirth: бой и монстры — те, что были при старте (data/common/Activity/BossRush.ts)
  const isBossRush = client_message.battletype == 6 || client_message.battletype == 14;
  if (isBossRush) {
    const BR = require('../../../data/common/Activity/BossRush');
    // battleID — бой, с которого начали (без него игра не находит бой и остаётся белый экран)
    Object.assign(BattleInfo, { id: client_message.id, battleID: BR.BattleIdOf(socket) || BattleInfo.battleID, Monster: BR.BattleMonsters(socket) });
  }
  // Broken Lands — отряд из окна зоны (Broken.ts)
  const LineupRoles = (client_message.battletype == 2 && require("../../../data/common/Activity/Broken").BattleLineup(socket)) || User.PlayerInfo.Lineups.find(data=>data.id==User.BattleInfo.DungeonInfo.lineupId);
  const roleExp = [];
  const roleIndex = [];

  const EndRoles={
    roleIdList: [],
    roleLvList: [],
    roleBreakList: [],
    roleSkinList: [],
    runeLevelList: []
  }


  // enum BattleResult объявлен ниже — здесь те же числа: 1, 2, 3 — победа
  // бой 1186 (босс 1-2) — Battle/StoryKill.ts: бой выигрывается как обычно, но без опыта и награды,
  // а в городе — «Трофеи» этажа и обучение призыву
  const storyKill = require('../../../data/common/Battle/StoryKill').IsStoryKill(client_message.battletype, Number(BattleInfo.battleID));
  const won = [1, 2, 3].includes(client_message.result);
  // Награда за бой — вкладка «Награды» в панели (Rewards.ts). Раньше: 2000 опыта каждому герою и 10000 алмазов за любой бой.
  const R = require('../../../data/common/Battle/Rewards');
  const isResource = client_message.battletype == 5;
  const resourceStage = isResource ? ResourceStageId(client_message.id, socket) : 0;
  const isBoss = (BattleInfo.Monster || []).some((m: any) => m && m.bossOrNot == 1);
  const kind = !won ? 'lose' : isResource ? 'resource' : isBoss ? 'boss' : 'battle';
  // Chronospace Breach (арена): только Essence ячейки за победу, без опыта (data/common/Activity/Arena.ts)
  const isArena = client_message.battletype == 7;
  // Evil Return / Rebirth: за сам бой ничего — награды за сложности забираются в окне наград
  const reward = isBossRush ? { roleExp: 0, playerExp: 0, items: [] as [number, number][] } : isArena
    ? { roleExp: 0, playerExp: 0, items: require('../../../data/common/Activity/Arena').BattleEnd(socket, Number(client_message.id), won) }
    : storyKill ? { roleExp: 0, playerExp: 0, favour: 0, items: [] as [number, number][], exact: true }
    : (client_message.battletype == 3 && won && R.BattleRewardById(Number(BattleInfo.battleID)))
      || R.BattleRewardFor(kind, resourceStage, isResource && won && resourceStage > 0 && !ResourceCleared(User).includes(resourceStage));

  // бой на этаже сюжета: мана с разбросом и «может выпасть» этажа (Rewards.ts)
  // + гарантированная добыча этажа (Magic Crystal ×1, как в оригинале)
  // (кроме боёв с точным списком из оригинала — byBattle.items)
  if (client_message.battletype == 3 && won && !(reward as any).exact) reward.items = [...R.Spread(reward.items || []), ...R.FloorSureDrops(User.BattleInfo?.DungeonInfo?.id), ...R.FloorBattleDrops(User.BattleInfo?.DungeonInfo?.id)];
  // бой без экрана итогов (cbattleinfo.result = 0, например бой со статуей в замке, 1122) — без маны и предметов:
  // игра их не показывает, а окно «Получено» после него должно показать только осколок зеркала (StoryItems.ts)
  const battleRow = Object.values<any>((CBattleInfoTable as any).Data).find(b => b.id === Number(BattleInfo.battleID));
  if (client_message.battletype == 3 && battleRow && Number(battleRow.result) === 0) reward.items = [];
  // Broken Lands: награда зоны — в окно итогов (Broken.ts)
  if (client_message.battletype == 2) reward.items = [...(reward.items || []), ...await require("../../../data/common/Activity/Broken").BattleEnd(socket, won)];
  // симпатия («сердечки») каждой кукле отряда за победу — вкладка «Награды» в панели (Rewards.ts, favour)
  const roleGoodExp: [number, number][] = [], roleGoodLv: [number, number][] = [], roleGoodCurExp: [number, number][] = [];
  const favour = won && !isBossRush && !isArena ? Number((reward as any).favour) || 0 : 0;
  // опыт игрока: игра прибавит его сама из playerExp, сервер считает так же. До опыта героев: от уровня игрока
  // зависит предел уровня героев, и в окне итогов игра проверяет его уже с новым уровнем игрока
  const levelUp = R.AddPlayerExp(socket.userData, reward.playerExp);
  for (const [key, roleid] of LineupRoles.roles) {
    if(roleid!=0){
      const fr = User.PlayerInfo.Roles.find((data: any) => data.id == roleid);
      const F = require('../../../data/common/Role/Favour');
      if (fr && favour > 0 && F.HasFavour(roleid)) { // ведьме сердечки не идут — с ней нет романа (иначе игра пишет «MAX»)
        const got = F.AddFavour(fr, favour);
        roleGoodExp.push([roleid, got || favour]); // у куклы с максимальной симпатией игра покажет «MAX»
        roleGoodLv.push([roleid, Number(fr.relationLevel) || 0]);
        roleGoodCurExp.push([roleid, Number(fr.goodProgress) || 0]);
      }
      roleIndex.push(roleid);
      // В окне итогов — опыт, полученный на самом деле. Герою на пределе уровня опыт не идёт: игра пишет «MAX», только
      // когда пришёл 0 (battlewinaccountcharcell.lua); раньше приходил весь опыт, и она показывала «LevelUP»
      const atCap = !!fr && require('../../../data/common/Role/UpRoleExp').AtLevelCap(User, fr);
      const gained = reward.roleExp > 0 && !atCap ? await UpRoleExp(socket, roleid, reward.roleExp) : 0n;
      roleExp.push([roleid, gained]);
      if (storyKill && roleid == 1) await require('../../../data/common/Battle/StoryKill').RaiseWitch(socket); // ведьма — 9 уровень (StoryKill.ts)
      const role=User.PlayerInfo.Roles.find(data=>data.id==roleid);
      EndRoles.roleIdList.push(roleid);
      EndRoles.roleLvList.push(role.lv);
      EndRoles.roleBreakList.push(role.breakLv);
      EndRoles.roleSkinList.push(role.skin);
      EndRoles.runeLevelList.push(role.runeLevel);
    };
  }
  console.log(`[Награда] бой ${client_message.id} (${kind}): опыт героям ${reward.roleExp}, игроку ${reward.playerExp}, симпатия ${favour}, предметы ${JSON.stringify(reward.items)}`);

  enum BattleResult{
    BATTLE_SUCCESS = 1,
    BATTLE_SUCCESS_GM = 2,
    BATTLE_SUCCESS_TIMEOUT = 3,
    BATTLE_SETTLE = 4,
    BATTLE_FAIL = 11,
    BATTLE_RETREAT = 12,
    BATTLE_FAIL_TIMEOUT = 13,
    BATTLE_FAIL_GM = 14,
    BATTLE_TIE = 15,
  }

  const BattleResultEnum = {
    FAILED: 0,
    SUCCESS: 1,
    SETTLE: 2,
}
  let failTime = 0;
  if(client_message.result==BattleResult.BATTLE_FAIL){
    failTime=Date.now()-socket.inbattletime;
  }

  // Рождество: награда за бой события попадает в окно итогов вместе с остальным
  const christmasWin = client_message.battletype == 11 && [BattleResult.BATTLE_SUCCESS, BattleResult.BATTLE_SUCCESS_GM, BattleResult.BATTLE_SUCCESS_TIMEOUT].includes(client_message.result);
  const christmasItems: [number, number][] = christmasWin ? require('../../../data/common/Activity/Christmas').BattleRewards(socket.userData, client_message.id) : [];
  // Intangible Barrier: здоровье кукол, точка пройдена / поражение — schoosepointevent до sbattleend (Activity/Tower.ts)
  if (client_message.battletype == 1) require('../../../data/common/Activity/Tower').BattleEnd(socket, Number(client_message.id),
    [BattleResult.BATTLE_SUCCESS, BattleResult.BATTLE_SUCCESS_GM, BattleResult.BATTLE_SUCCESS_TIMEOUT].includes(client_message.result), client_message.statuses, LineupRoles);
  // Halloween Carnival: статус этапа (уходит до sbattleend — клиент сразу проверяет сценку после боя), награда этапа
  const halloweenItems: [number, number][] = client_message.battletype == 15
    ? require('../../../data/common/Activity/Halloween').BattleEnd(socket, client_message.id, [BattleResult.BATTLE_SUCCESS, BattleResult.BATTLE_SUCCESS_GM, BattleResult.BATTLE_SUCCESS_TIMEOUT].includes(client_message.result), Number(client_message.totalDamage) || 0, client_message.result == BattleResult.BATTLE_SUCCESS_TIMEOUT, EndRoles)
    : [];
  // Phantom Mirror of Stars (8 — первый запуск, 16 — повтор): то же, плюс рекорд «повтора» босса для рейтинга
  const starMirageItems: [number, number][] = client_message.battletype == 8 || client_message.battletype == 16
    ? require('../../../data/common/Activity/StarMirage').BattleEnd(socket, client_message.id, [BattleResult.BATTLE_SUCCESS, BattleResult.BATTLE_SUCCESS_GM, BattleResult.BATTLE_SUCCESS_TIMEOUT].includes(client_message.result), Number(client_message.totalDamage) || 0, EndRoles)
    : [];
  // Summer Echo (17): награда боя события; испытания — очки и выбор события (sbattlescore / sbattleevent до sbattleend)
  const summerEchoItems: [number, number][] = client_message.battletype == 17
    ? require('../../../data/common/Activity/SummerEcho').BattleEnd(socket, Number(client_message.id), [BattleResult.BATTLE_SUCCESS, BattleResult.BATTLE_SUCCESS_GM, BattleResult.BATTLE_SUCCESS_TIMEOUT].includes(client_message.result), EndRoles)
    : [];
  // Isle Adventure (10): материалы ресурсного боя, отметки участка и заданий; арбуз — рекорд урона (Activity/IsleAdventure.ts)
  // Budding Fortune (12): урон -> очки и общее здоровье части, награды ступеней; sspringbattleresult — до sbattleend
  const springItems: [number, number][] = client_message.battletype == 12
    ? require('../../../data/common/Activity/SpringFestival').BattleEnd(socket, Number(client_message.id), Number(client_message.totalDamage) || 0)
    : [];
  const isleItems: [number, number][] = client_message.battletype == 10
    ? require('../../../data/common/Activity/IsleAdventure').BattleEnd(socket, Number(client_message.id), [BattleResult.BATTLE_SUCCESS, BattleResult.BATTLE_SUCCESS_GM, BattleResult.BATTLE_SUCCESS_TIMEOUT].includes(client_message.result), Number(client_message.totalDamage) || 0, EndRoles)
    : [];
  // Egg Collection: яйца за победу в ресурсной миссии, пока идёт сбор (Activity/EggCollection.ts)
  const eggItems: [number, number][] = client_message.battletype == 5 /* RESOURCE */ && [BattleResult.BATTLE_SUCCESS, BattleResult.BATTLE_SUCCESS_GM, BattleResult.BATTLE_SUCCESS_TIMEOUT].includes(client_message.result)
    ? require('../../../data/common/Activity/EggCollection').BattleDrops(ResourceStageId(client_message.id, socket))
    : [];
  // Secret Stroll: монеты за победу в ресурсной миссии, пока идут желания (Activity/SecretStroll.ts)
  const strollItems: [number, number][] = client_message.battletype == 5 /* RESOURCE */ && [BattleResult.BATTLE_SUCCESS, BattleResult.BATTLE_SUCCESS_GM, BattleResult.BATTLE_SUCCESS_TIMEOUT].includes(client_message.result)
    ? require('../../../data/common/Activity/SecretStroll').BattleDrops(ResourceStageId(client_message.id, socket))
    : [];
  // Happy Birthday: конфеты за победу в ресурсной миссии, пока они падают (Activity/Birthday.ts)
  const candyItems: [number, number][] = client_message.battletype == 5 /* RESOURCE */ && [BattleResult.BATTLE_SUCCESS, BattleResult.BATTLE_SUCCESS_GM, BattleResult.BATTLE_SUCCESS_TIMEOUT].includes(client_message.result)
    ? require('../../../data/common/Activity/Birthday').BattleDrops(ResourceStageId(client_message.id, socket))
    : [];
  // Journey to Lunia (13): награда боя, двери карты (до sbattleend); поражение — возврат выносливости (Activity/Lunia.ts)
  const luniaItems: [number, number][] = client_message.battletype == 13
    ? await require('../../../data/common/Activity/Lunia').BattleEnd(socket, Number(client_message.id), [BattleResult.BATTLE_SUCCESS, BattleResult.BATTLE_SUCCESS_GM, BattleResult.BATTLE_SUCCESS_TIMEOUT].includes(client_message.result))
    : [];
  const allItems: [number, number][] = R.MergeItems([...reward.items, ...luniaItems, ...christmasItems.filter(([id]) => id !== 35003), ...halloweenItems, ...starMirageItems, ...summerEchoItems, ...isleItems, ...eggItems, ...springItems, ...strollItems, ...candyItems]);
  // без отдельного окна «Получено» (sreceiveitems): награда видна в итогах боя, а после боя-обучения со статуей
  // в замке это окно всплывало поверх сценки — в оригинале его нет
  const {AddItemInfos} = allItems.length ? await AddItem(socket, allItems, true) : { AddItemInfos: [] as any[] };
  // бой на этаже сюжета — в «Трофеи» этажа (FloorLoot.ts)
  if (client_message.battletype == 3) {
    const FL = require('../../../data/common/Progress/FloorLoot');
    FL.Add(socket, allItems, AddItemInfos);
    FL.Record(socket, 2, AddItemInfos.filter((i: any) => Number(i.itemtype) === 1 && i.id != 35001 && i.id != 35002).map((i: any) => [i.id, i.number]).concat(allItems.filter(([id]) => id === 35001 || id === 35002)));
  }
  // алмазы и мана показываются в итогах отдельной строкой «валюта», остальное — списком предметов
  const MONEY = new Set([35001, 35002]);
  const money: [number, bigint][] = allItems.filter(([id]) => MONEY.has(id)).map(([id, n]) => [id, BigInt(n)]);
  const itemList = AddItemInfos.filter((i: any) => !MONEY.has(i.id));
  if (christmasWin) require('../../../data/common/Activity/Christmas').BattleWon(socket, client_message.id, christmasItems);
  if (client_message.battletype == 3 && won) { require('../../../data/common/Activity/SummerBreeze').On(socket, 3); require('../../../data/common/Activity/Puzzle').On(socket, 'stage'); require('../../../data/common/User/DailyTasks').On(socket, 1); } // Summer Breeze, пазл: бой на этаже сюжета
  if (client_message.battletype == 3 && won) require('../../../data/common/Activity/DreamSpiral').OnStoryWin(socket, (LineupRoles?.roles || []).map((r: any) => Number(r[1]))); // Dream Maelstrom: «этапы сюжета с куклой»
  // здоровье отряда после боя на этаже не восстанавливается (DungeonHp.ts) — до итогов боя: окно победы берёт его из куклы
  require('../../../data/common/Battle/DungeonHp').OnBattleEnd(socket, client_message.battletype, client_message.statuses, LineupRoles);
  socket.send(CmdID.battle.sbattleend,
    SBattleEnd.Marshal({
      battleType:client_message.battletype, //战斗类型
      id:BattleInfo.id, //战斗ID
      battleResult: {
        battleId:BattleInfo.battleID, //战斗ID
        // игра ждёт здесь 0 — поражение, 1 — победа, 2 — ничья (protocol.battle.battleresult), а не код из cbattleend
        // (1–3 победа, 4 ничья, 11–15 поражение). Раньше пересылался код как есть — «победа по таймеру» (3) не считалась
        // победой, и события «после победы» не срабатывали (на 1-4, этаж 10 не открывался проход за зеркалом)
        result: won ? 1 : client_message.result == BattleResult.BATTLE_SETTLE ? 2 : 0, //战斗结果
        failTime:failTime,
        resourceFirstWin:0, //资源首次获得胜利
      },
      itemList:itemList, //物品列表
      money:money, //货币
      battleTime:BigInt(Date.now()-socket.inbattletime), //战斗时间
      playerExp:reward.playerExp, //玩家经验
      roleExp:roleExp, //角色经验
      roleGoodCurExp:roleGoodCurExp, //角色的好感度当前经验
      roleGoodLv:roleGoodLv, //角色的好感度
      roleGoodExp:roleGoodExp, //角色的好感度经验
      rolesIndex:roleIndex, //角色索引
    })
  );

  if (levelUp) R.SendLevelUp(socket);

  const CBattleStartProtocol = {
    TOWER: 1,// 1. 城堡
    SHATTERED: 2,// 2. 破碎
    DUNGEON: 3,// 3. 地牢
    TEST: 4,// 4. 测试
    RESOURCE: 5,// 5. 资源
    BOSS_RUSH: 6,// 6. BOSS rush
    ARENA: 7,// 7. 竞技场
    STARRY: 8, // 8. 星际   
    UNDECIDEDROAD: 9,// 9. 未定之路
    SUMMER: 10,// 10. 夏日
    CHRISTMAS: 11,// 11. 圣诞
    SPRING_FESTIVAL: 12,// 12. 春节
    LOVER: 13,// 13. 情侣
    WEEK_BOSS: 14,// 14. 周BOSS
    ANNIVERSARY: 15,// 15. 周年
    STARRY_MIRROR: 16,// 16. 星际镜像
    SUMMER_ECHO: 17,// 17. 夏日回声
  };

  const isWin = [BattleResult.BATTLE_SUCCESS, BattleResult.BATTLE_SUCCESS_GM, BattleResult.BATTLE_SUCCESS_TIMEOUT].includes(client_message.result);
  // архив: побеждённые монстры (User/Handbook.ts)
  if (isWin && !isArena) require('../../../data/common/User/Handbook').OnMonstersDefeated(socket, (BattleInfo.Monster || []).filter(Boolean).map((m: any) => Number(m.id)));
  switch(client_message.battletype){
    case CBattleStartProtocol.UNDECIDEDROAD:
      // Path Not Taken: счёт боя в лучший/последний результат босса (data/common/Activity/UndecidedRoad.ts)
      require('../../../data/common/Activity/UndecidedRoad').BattleEnd(socket, Number(client_message.id), isWin, EndRoles, Date.now() - (Number(socket.inbattletime) || Date.now()));
      break;
    case CBattleStartProtocol.DUNGEON:
      // монстр на карте побеждён — больше не показываем его, пока игрок не выйдет с этажа
      if (isWin) {
        if (!socket.defeatedMonsters) socket.defeatedMonsters = new Set<number>();
        socket.defeatedMonsters.add(client_message.id);
      }
      break;
    case CBattleStartProtocol.BOSS_RUSH:
    case CBattleStartProtocol.WEEK_BOSS:
      require('../../../data/common/Activity/BossRush').BattleEnd(socket, client_message.battletype, Number(client_message.id), isWin, EndRoles, Date.now() - (Number(socket.inbattletime) || Date.now()));
      break;
    case CBattleStartProtocol.RESOURCE:
      if (isWin) {
        const stageId = ResourceStageId(client_message.id, socket);
        const cleared = ResourceCleared(User);
        if (stageId && !cleared.includes(stageId)) cleared.push(stageId);
        // «пройти уровень» (достижения Exploring the Unknown…) — этап ресурсной миссии; этажи сюжета — по прогрессу
        if (stageId) try { require('../../../data/common/User/Achievement').Count(User, 'stageClears'); } catch {}
        if (stageId) require('../../../data/common/Activity/SummerBreeze').OnResourceWin(socket, stageId); // Summer Breeze: 3 ресурсные миссии
        if (stageId) require('../../../data/common/Activity/TaskShop').OnResourceWin(socket, stageId); // Autumn Harvest: ресурсные миссии
        if (stageId) require('../../../data/common/Activity/Puzzle').OnResourceWin(socket, stageId); // пазл: ресурсные миссии
        if (stageId) require('../../../data/common/Activity/DreamSpiral').OnResourceWin(socket, stageId); // Dream Maelstrom: поручения ресурсных миссий
        console.log(`[Resource] этап ${stageId || '?'} (бой ${client_message.id}) пройден`);
      }
      break;
  }

  // кукла прервала заклинание врага (игра шлёт interrupt = 1) — достижение «Combat Tactic» (40021, счётчик interrupts)
  if (Number(client_message.interrupt) > 0) try {
    const Ach = require('../../../data/common/User/Achievement'); Ach.Count(User, 'interrupts'); Ach.Check(socket);
  } catch {}

  // сюжетный бой (например Коса смерти на 1-2) — запомнить, чтобы напомнить игре при следующем входе на этаж (DungeonEvents.ts)
  // номер боя из таблицы боёв (BattleID, например 1187): игра присылает в cbattleend id записи cdungeonbattleconfig (10004)
  const storyBattleId = isBossRush ? 0 : Number(BattleInfo?.battleID) || Number(client_message.id); // бой босса Evil Return — не сюжетный
  // последний бой на этаже — для возврата в город после поражения (battle_centermaincity.ts: трофеи, обучение призыву после 1186)
  require('../../../data/common/Battle/BattleAuto').OnBattleEnd(User, client_message.auto); // автобой/×2 — для следующего боя
  if (client_message.battletype == 3) socket.lastBattleEnd = storyKill
    ? { battleId: storyBattleId, won: false, lost: true } // 1186: после катсцены падения — город с «Трофеями», как после поражения
    : { battleId: storyBattleId, won, lost: [BattleResult.BATTLE_FAIL, BattleResult.BATTLE_FAIL_TIMEOUT, BattleResult.BATTLE_FAIL_GM].includes(client_message.result) };
  require('../../../data/common/Progress/DungeonEvents').RememberStoryBattle(User, User.BattleInfo?.DungeonInfo?.id, storyBattleId, won);
  // босс ресурсной миссии побеждён — открывается в Evil Return (BossRush.ts)
  require('../../../data/common/Activity/BossRush').OnResourceBattle(socket, storyBattleId, won);
  // сюжетный бой-«модуль» закончился (StoryModules.ts)
  require('../../../data/common/Progress/StoryModules').OnBattleEnd(socket, User, User.BattleInfo?.DungeonInfo?.id, storyBattleId, won);
  // выигран сюжетный бой — NPC, которые от этого зависят (DungeonNpcs.ts)
  if (won && require('../../../data/common/Progress/DungeonEvents').IsStoryBattle(storyBattleId))
    require('../../../data/common/Progress/DungeonNpcs').OnStoryBattleWon(socket, User, storyBattleId);
  // осколок зеркала у Делуки (1-3) — StoryItems.ts
  if (won) await require('../../../data/common/Progress/StoryItems').OnStoryBattleWon(socket, storyBattleId);
  // навык ведьмы за сюжетный бой (cwitchskillunlock) — Role/SkillUnlock.ts
  if (won) await require('../../../data/common/Role/SkillUnlock').OnBattleWon(socket, storyBattleId);
  // события «после боя», которые запускает сервер (eventType 8/9) — ServerEvents.ts
  require('../../../data/common/Progress/ServerEvents').OnServerBattleEnd(socket, User.BattleInfo?.DungeonInfo?.id, storyBattleId, won);
  // проход, который игра после боя сама не открывает (1-4: зеркало) — ZoneAutoComplete.ts
  require('../../../data/common/Progress/ZoneAutoComplete').OnPassageBattleEnd(socket, User.BattleInfo?.DungeonInfo?.id, storyBattleId, won);
  const wasAutoExplore = !!socket.autoExplore;
  // бой автоисследования — после последнего итог (AutoExplore.ts)
  require('../../../data/common/Battle/AutoExplore').OnBattleEnd(socket, client_message.id, won);
  // задания «выиграть бой» (battleend) — Tasks.ts; исход боя уже записан выше (ServerEvents)
  require('../../../data/common/Progress/Tasks').OnChange(socket);
  // достижения: побеждённые монстры, пересчёт прогресса (Achievement.ts)
  try { const A = require('../../../data/common/User/Achievement'); if (isWin && !isArena) A.Count(User, 'kills', (BattleInfo.Monster || []).filter(Boolean).length); A.Check(socket); } catch (e) { console.error(e); }

  Object.assign(socket,{
    score:0,
    buffs:[]
  });
  
  socket.userData=User;
  // сюжетный предмет за бой (Wand за Priestess Flare, 2-10) — после достижения: сначала «Achievement reached», потом «Wand completed»
  if (won && client_message.battletype == 3) await require('../../../data/common/Progress/StoryItems').OnBattleItems(socket, storyBattleId);
  if (won && client_message.battletype == 3 && require('../../../data/common/Progress/DungeonEvents').IsStoryBattle(storyBattleId))
    require('../../../data/common/Dev/Snapshots').AutoSaveNow(socket, `После сюжетного боя ${storyBattleId}`);
  // проигран или сдался — в город (battle_centermaincity.ts)
  if (!won && client_message.battletype == 3 && client_message.result != BattleResult.BATTLE_SETTLE) {
    const city = require('./battle_centermaincity');
    if (!wasAutoExplore && city.LossReturnsToCity(socket, storyBattleId)) { await city.ReturnAfterLoss(socket, storyBattleId); return; }
  }
  // после боя у зеркала на 1-4 — катсцена «Магический лес» (ZoneAutoComplete.ts)
  await require('../../../data/common/Progress/ZoneAutoComplete').AfterBattleEnd(socket);
};

