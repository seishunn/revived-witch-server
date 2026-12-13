import { CmdID } from '../../../data/CmdID';
import { UserData } from '../../../db/UserData';

import CEnter from '../../../data/def/user/center';
import SEnter from '../../../data/def/user/senter';

import SAllTasks from '../../import/task/salltasks';
import SAllUnlockFunc from '../../import/notify/sallunlockfunc';
import SEnterMainCity from '../../import/battle/sentermaincity';
import SLineupInfo from '../../import/login/slineupinfo';
import SRoleList from '../../import/login/srolelist';
import SResSpirit from '../../import/item/sresspirit';

import SRougeTowerOpenOrNot from '../../import/activity/srougetoweropenornot';
import SRequestRougeTowerOpen from '../../../server/import/activity/srequestrougetoweropen';

import SActiveBanners from '../../import/activity/sactivebanners';
import SActiveActivities from '../../import/activity/sactiveactivities';

import SEnterDungeon from '../../import/battle/senterdungeon';
import SOpenDungeonList from '../../../server/import/battle/sopendungeonlist';
import SResourcePanel from '../../../server/import/battle/sresourcepanel';
import SOpenSideQuestPanel from '../../../server/import/activity/sopensidequestpanel';
import SSendHeadInfo from '../../../server/import/user/ssendheadinfo';
import SSendMailList from '../../../server/import/mail/ssendmaillist';
import SSignCrossDay from '../../../server/import/activity/ssigncrossday';
import SOpenBpPuzzle from '../../../server/import/activity/sopenbppuzzle';
import SSignActivity from '../../../server/import/activity/ssignactivity';
import SReqCoinNum from '../../../server/import/item/sreqcoinnum';
import SHandbook from '../../../server/import/user/shandbook';
import SGetFirstRechargeGiftState from '../../../server/import/shop/sgetfirstrechargegiftstate';
import SLoginAward from '../../../server/import/login/sloginaward';
import SOpenBossPanel from '../../../server/import/battle/sopenbosspanel';
import SSendAssistRoles from '../../../server/import/chat/ssendassistroles';
import SRefreshFriendInfos from '../../../server/import/chat/srefreshfriendinfos';
import SRefreshAchievementInfo from '../../../server/import/task/srefreshachievementinfo';
import SSendUndecideState from '../../../server/import/activity/ssendundecidedstate';
import SRefreshCardUI from '../../../server/import/card/srefreshcardui';
import SShareActivity from '../../../server/import/activity/sshareactivity';
import SNeed2RenewShatteredZones from '../../../server/import/activity/sneed2renewshatteredzones';
import SGetShopInfo from '../../../server/import/shop/sgetshopinfo';
import SRefreshScore from '../../../server/import/activity/srefreshscore';
import SRefreshActTime from '../../../server/import/activity/srefreshacttime';
import SEquipEnchantReset from '../../../server/import/item/sequipenchantreset';
import SBpCoinTasks from '../../../server/import/task/sbpcointasks';
import SYardInfo from '../../../server/import/yard/syardinfo';
import SOfflineSweepInfo from '../../../server/import/battle/sofflinesweepinfo';
import SGetSkinOverview from '../../../server/import/item/sgetskinoverview';
import SRefreshSkinCollectTask from '../../../server/import/item/srefreshskincollecttask';
import SOpenWeekBossPanel from '../../../server/import/battle/sopenweekbosspanel';
import SWeekBossTime from '../../../server/import/battle/sweekbosstime';
import BagTypes from '../../../data/bean/item/beans/bagtypes';
import SServerTime from '../../../data/def/timer/sservertime';
import { GetItemCount } from '../../../data/common/Shop/ShopConfig';

const EmptyEntry = { index: 0, randomId: 0, kind: 0, attr: 0, attrValue: 0, skill: 0 };
function MakeBagItem(id: number, number: number): any {
    return {
        id, itemtype: 1, flags: 0, key: id, position: 0, number, delTime: [],
        extra: {
            equipType: 0, stage: 0, level: 0, exp: 0, power: 0, baseAttr: [], finalAttr: [],
            randomEntry: [], preRandomEntry: [],
            skillRandomEntry: { ...EmptyEntry }, finalAttrRandomEntry: { ...EmptyEntry }, preFinalAttrRandomEntry: { ...EmptyEntry },
            roleId: 0, lock: 0, viewDetails: 0, range: [], recommend: 0, luck: 0, nextEnchantCost: 0, enchant: 0,
        },
    };
}


export default async function(socket:any, rawData:Buffer) { 
    const { deepLink }= CEnter.Unmarshal(rawData);
    const User = new UserData(socket.userData);

    // Миграция: старые аккаунты создавались с громкостью 1 (= 0 в csoundlevel, тишина)
    // для музыки (2), звуков (4) и озвучки (6) одновременно — поднимаем до 4 (максимум)
    const cfgs = User.PlayerInfo?.UserInfo?.configs;
    if (cfgs) {
        const get = (k: number) => cfgs.find(([key]) => key === k)?.[1];
        if (get(2) === 1 && get(4) === 1 && get(6) === 1) {
            for (const c of cfgs) if (c[0] === 2 || c[0] === 4 || c[0] === 6) c[1] = 4;
        }
    }

    // Обучение №15 «вернуться домой»: игра показывает его на 1-3, Floor 9 (10010) после сценки 100257 — подсказка на кнопку
    // Leave, затем в городе Noble Lady отдаёт последний осколок зеркала. Пока оно не пройдено, Leave на этажах не работает
    // и Noble Lady в городе не стоит. Тем, кто это место уже прошёл (1-3 пройден или задание 10001 сдано), а обучения
    // нет — засчитываем, чтобы не застряли. Остальным — НЕ засчитываем (раньше сервер ставил его всем сразу,
    // и подсказка с катсценой не показывались): убираем такую запись, если её поставил сервер.
    const procedures = User.PlayerInfo.UserInfo?.procedures;
    if (procedures) {
        const passed = require('../../../data/common/Progress/Progress').GetProgress(User) >= 3 ||
            require('../../../data/common/Progress/Tasks').TaskDone(User, 10001);
        const has = procedures.some(([id]) => id === 15);
        if (passed && !has) procedures.push([15, 1]);
        if (!passed && has && !(User.PlayerInfo.UserInfo as any).guide15Real) {
            procedures.splice(procedures.findIndex(([id]) => id === 15), 1);
            console.log('[Обучение] 15 «вернуться домой» ещё впереди — покажет игра');
        }
    }

    // Подсказки в «Edit Team» после призыва в замке (обучение 10) — нужна отметка FIRST_ENTER_DUNGEON = 0
    require('../../../data/common/Guide/StartGuide').EnsureFirstEnterDungeon(User);
    require('../../../data/common/Guide/StartGuide').EnsureFloorGuides(User); // сценки в городе после этажей (2-2 → 2003, 2-13 → 2004)
    // основные команды — «Team1» … «Team4», как в оригинале
    require('../../../data/common/Lineup/NewbieLineup').FixTeamNames(User);

    // Лимит энергии у новых аккаунтов был 5 — уровень на это не запустить
    if (User.PlayerInfo.UserInfo && (Number(User.PlayerInfo.UserInfo.strengthLimit) || 0) < 120) {
        User.PlayerInfo.UserInfo.strengthLimit = 120;
    }

    // Стартовые деньги: мана — 2000 один раз у нового аккаунта (как в оригинале; раньше выдавалось 500 000 при каждом
    // входе, когда маны 0). Алмазы — 10 000, если их совсем нет, чтобы было на что покупать в магазине.
    const valuable = User.PlayerInfo.Bags.find(([type]) => type === BagTypes.VALUABLEBAG)?.[1];
    const startInfo: any = User.PlayerInfo.UserInfo;
    const startMana = !startInfo?.startManaGiven && GetItemCount(User, 35002) <= 0 ? [[35002, 2000]] : [];
    if (startInfo) startInfo.startManaGiven = 1;
    if (valuable) {
        for (const [id, num] of [...startMana, [35001, 10000]]) {
            if (GetItemCount(User, id) > 0) continue;
            const old = valuable.items.find((i: any) => i.id === id);
            if (old) old.number = num;
            else { valuable.items.push(MakeBagItem(id, num)); valuable.capacity += 1; }
            console.log(`[Shop] выдана стартовая валюта: ${id} x${num}`);
        }
    }

    if (UserData && User.PlayerInfo.UserInfo) {
        // Уровень игрока больше не ставится в 60 при каждом входе: он растёт от опыта за бои (Rewards.ts),
        // а поменять его можно в панели, вкладка «Игрок».
        const lv = Number(User.PlayerInfo.UserInfo.userlevel);
        if (!Number.isInteger(lv) || lv < 1) User.PlayerInfo.UserInfo.userlevel = 1;
        Object.assign(User.PlayerInfo.UserInfo, {
            online: true,
            lastLogoutTime: 0n,
            lastOnLineTime: BigInt(Date.now())
        });
    }

    // снаряжение с уровнем усиления 0 (старые выдачи) -> 1, иначе окно усиления падает
    require('../../../data/common/Equip/Equip').FixEquipLevels(User);
    // аффиксы у старых вещей и цена зачарования на сегодня (Enchant.ts)
    require('../../../data/common/Equip/Enchant').FixAffixes(User);
    require('../../../data/common/Equip/Enchant').RefreshCosts(User);

    // кнопка «Game Manager» — только у тех, кому дали доступ в панели сервера
    require('../../../data/common/User/AdminAccess').ApplyAdminFlag(User);

    // подарки для кукол — в обычную сумку (раньше сервер клал их в «ценную», и окно подарков было пустым)
    require('../../../data/common/Role/Favour').MoveGiftsToBag(User);
    require('../../../data/common/Role/Skins').FixOnLogin(User); // наряды: предметы-наряды → наряды, неполученный надетый → обычный

    require('../../../data/common/Item/LimitedItems').Update(socket);
    socket.send( CmdID.user.senter ,
        SEnter.Marshal({
            userInfo:User.PlayerInfo.UserInfo,
            bags:User.PlayerInfo.Bags,
      })
    );

    //login packet
    // Время сервера (мс). Без него клиент не строит «красные точки» магазина и магазин падает при открытии
    socket.send(CmdID.timer.sservertime, SServerTime.Marshal({ time: BigInt(Date.now()) }));
    await SSendUndecideState(socket);//未定之路状态 
    // пасс Chrono Gifts (slittlebattlepass) шлёт Activity/ChronoGifts.ts — ниже, вместе с событиями
    await require('../../../data/common/Activity/DreamSpiral').OnLogin(socket); // Dream Maelstrom (activity.sagcoin); осколки из сумки — в уровни
    await SRefreshCardUI(socket); //未修
    await SRefreshAchievementInfo(socket); //刷新成就信息 未修
    //sshopredpointnotify//商店红点通知
    await SRougeTowerOpenOrNot(socket);//罗德岛之塔是否开放
    require('../../../data/common/Shop/GrowGift').Send(socket); // Growth Pack: куплен ли, полученные награды
    await SAllUnlockFunc(socket);//所有解锁功能 未修
    await SActiveBanners(socket)//活动横幅 未修
    await SActiveActivities(socket)//活动列表 未修
    await SShareActivity(socket);//分享活动 未修
    require('../../../data/common/Battle/DungeonHp').Reset(socket, false); // вход в игру — отряд здоров (DungeonHp.ts)
    const { AwakenFromBag } = require('../../../data/common/Gacha/DrawWeapon');
    for (const role of User.PlayerInfo.Roles) await AwakenFromBag(socket, role.id, false);
    await SRoleList(socket);//角色列表 修复
    await SSendAssistRoles(socket);//发送助战信息 修复
    await SNeed2RenewShatteredZones(socket);//空包 
    await SGetShopInfo(socket);//获取商店信息 未修
    await SSendMailList(socket);//发送邮件列表 修复
    await SRequestRougeTowerOpen(socket);//请求罗德岛之塔开放 修复
    await SSignCrossDay(socket);//签到天数 未修
    await SOpenBpPuzzle(socket);//打开宝箱谜题 未修
    await SLoginAward(socket);//登录奖励 未修
    await SRefreshScore(socket);//刷新分数 未修
    await SRefreshActTime(socket);//刷新活动时间 未修
    require('../../../data/common/Activity/Halloween').OnLogin(socket); // Halloween Carnival: этапы, задания, припасы
    require('../../../data/common/Activity/SummerBreeze').OnLogin(socket); // Summer Breeze: «вход за день», обмен
    require('../../../data/common/Activity/SpringFestival').OnLogin(socket); // Budding Fortune: событие, конверты, Fortune, боссы
    require('../../../data/common/Activity/SecretStroll').OnLogin(socket); // Secret Stroll: копилки, желания, монеты
    require('../../../data/common/Activity/Puzzle').OnLogin(socket); // пазлы Memory Shards: кусочки, награды, задания
    require('../../../data/common/Activity/Lunia').OnLogin(socket); // Journey to Lunia: красные точки подарков и конкурса
    require('../../../data/common/Activity/ChronoGifts').OnLogin(socket); // Chrono Gifts: пасс, задания, режим недели
    require('../../../data/common/Activity/FoolsGarden').OnLogin(socket); // Fool's Garden: клоун, башня, герои, Boutique
    require('../../../data/common/Activity/Birthday').OnLogin(socket); // Happy Birthday: задания дня, коробки, пожелание
    require('../../../data/common/User/Invite').OnLogin(socket); // приглашения: красные точки
    require('../../../data/common/Activity/DoubleEleven').OnLogin(socket); // Answers to Prayers: событие (задания и карты окно просит само)
    require('../../../data/common/Activity/EggCollection').OnLogin(socket); // Egg Collection: сколько ещё сбор
    require('../../../data/common/Activity/TaskShop').OnLogin(socket); // Autumn Harvest: задания, шкала наград
    require('../../../data/common/Activity/StarMirage').OnLogin(socket); // Phantom Mirror of Stars: этапы, награды, припасы
    require('../../../data/common/User/WitchCalendar').Send(socket); // Witch Calendar: месячная отметка
    await SSignActivity(socket);//签到活动 未修
    await SEquipEnchantReset(socket); //装备强化重置 空包
    await SBpCoinTasks(socket); //绑定积分任务响应 未修
    //sshatteredredpoint //破碎红点
    await SLineupInfo(socket);//角色队列列表 修复
    await SResourcePanel(socket);//资源面板 未修
    await SOpenSideQuestPanel(socket);//打开副本任务面板 未修
    await SAllTasks(socket);//所有任务 修复
    await SReqCoinNum(socket);//金币数量 修复
    // перемотка сюжета «начать в городе» (Dev/Rewind.ts) — один раз
    // Memory Scene (30007) — только дорога из 2-13 в город: 2-13 уже пройден — не показываем её снова при входе
    const afterMemory = Number(socket.userData.BattleInfo?.DungeonInfo?.id) === 30007 && require('../../../data/common/Progress/Progress').GetProgress(socket.userData) >= 17
        || Number(socket.userData.BattleInfo?.DungeonInfo?.id) === 30010 && require('../../../data/common/Progress/Progress').GetProgress(socket.userData) >= 41 // то же после 3-18
        || require('../../../data/common/Progress/SideQuest').ScenePassed(socket.userData, Number(socket.userData.BattleInfo?.DungeonInfo?.id)); // пройденный этап Intangible Memory — в город
    // вышел из игры в лобби — входит в лобби; с этажа — на тот же этаж (отметка inCity: sentermaincity / senterdungeon)
    const inCity = !!(socket.userData.PlayerInfo.UserInfo as any).inCity;
    require('../../../data/common/Shop/ShopPoints').Send(socket);
    if ((socket.userData.PlayerInfo.UserInfo as any).devStartCity || afterMemory || inCity) {
        delete (socket.userData.PlayerInfo.UserInfo as any).devStartCity;
        await SEnterMainCity(socket);
    } else
    await SEnterDungeon(socket); //进入场景副本 修复
    await SResSpirit(socket);//资源精力 修复
    await SSendHeadInfo(socket);//发送头像信息 修复
    await SHandbook(socket);//手册 修复
    await SGetFirstRechargeGiftState(socket);//首充礼包状态 未修
    //sshopredpointnotify //商店红点通知 未修
    //sskinredpoints //皮肤红点 未修
    await SYardInfo(socket);//战场信息 未修
    require('../../../data/common/User/DailyTasks').SendList(socket); // ежедневные задания (и «вход за день») — User/DailyTasks.ts
    //supdateuisorttype //更新UI排序类型 未修
    //slightpartyredpoint //小队红点 未修
    await SOfflineSweepInfo(socket) //离线扫荡信息 未修
    //smusiccollectionrewardsachieved //音乐集收益 未修
    await SGetSkinOverview(socket) //获取皮肤概览 未修
    await SRefreshSkinCollectTask(socket) //刷新皮肤收藏任务 未修
    await SOpenWeekBossPanel(socket) //打开周BOSS面板 未修
    await SWeekBossTime(socket) //周BOSS时间 未修
    await SOpenDungeonList(socket);//打开副本列表
    require('../../../data/common/Progress/MainLineReward').Send(socket); // Adventure Journey: награды за главы
    require('../../../data/common/Friends/Friends').OnLogin(socket); // игрок в сети — друзьям видно, заявки доходят сразу
    require('../../../data/common/Guild/Guild').OnLogin(socket); // гильдия: история чата, красные точки
    await SRefreshFriendInfos(socket);//刷新好友信息

    await SOpenBossPanel(socket);//打开BOSS面板
};

