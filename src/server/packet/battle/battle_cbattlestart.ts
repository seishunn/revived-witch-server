import { CmdID } from '../../../data/CmdID';
import { UserData } from '../../../db/UserData';

import CBattleStart from '../../../data/def/battle/cbattlestart';
import SBattleStart from '../../../data/def/battle/sbattlestart';
import AttrType from '../../../data/bean/login/attrtype';
import Lineup from '../../../data/bean/login/lineup';
import RoleConfig from '../../../data/excel/role/roleconfig.json'
import SkillItem from '../../../data/bean/skill/beans/skillitem'
import BuildRoleLeft from '../../../data/common/Role/BuildRoleLeft';
import BuildMonsterRight from '../../../data/common/Role/BuildMonsterRight';
import GetBattleInfo from '../../../data/common/Battle/GetBattleInfo';
import CBattleInfo from '../../../data/excel/battle/cbattleinfo.json';
import CDungeonBattleConfig from '../../../data/excel/dungeonbattle/cdungeonbattleconfig.json';
import CResourceDungeonStage from '../../../data/excel/dungeonselect/cresourcedungeonstage.json';


export default async function(socket:any, rawData:Buffer) { 
    CBattleStart.DefaultData.lineup = []; // список отряда (Broken Lands) не копится между пакетами
    const client_message= CBattleStart.Unmarshal(rawData);
    // Phantom Mirror of Stars 6001: старые окна шлют battleType ACTIVITY, которого в клиенте уже нет (0) — бой этапа
    // ведём как STARRY (8), с ним игра покажет сценку после боя (Activity/StarMirage.ts)
    client_message.battleType = require('../../../data/common/Activity/StarMirage').BattleTypeOf(client_message.id, client_message.battleType);
    console.log("battlestart",client_message)
    const User = new UserData(socket.userData);

    let lineupID=client_message.lineupID
    if (client_message.battleType == 2) {
        // Broken Lands: отряд приходит списком (lineup), сохранённый отряд подземелья не трогаем
    } else if(lineupID==0){
        lineupID=User.BattleInfo.DungeonInfo.lineupId
    }else{
        User.BattleInfo.DungeonInfo.lineupId=lineupID
    }
    // отряд ресурсной миссии — для автоисследования («берёт прошлый отряд», AutoExplore.ts)
    if (client_message.battleType == 5) require('../../../data/common/Battle/AutoExplore').RememberResourceLineup(socket.userData, client_message.id, lineupID);
    if (client_message.battleType == 11) require('../../../data/common/Activity/Christmas').RememberLineup(socket.userData, lineupID); // Dazzling Stage

    // после поражения в Лунии игра помнит «возвращено выносливости» — убрать, чтобы не показать в чужом бою
    require('../../../data/common/Activity/Lunia').ClearObtainPanel(socket);

    const BattleInfo = await GetBattleInfo(socket,client_message)
    const getFixedNow = (function() {
        const fixedTimestamp = Date.now(); // 获取当前时间戳
        return function() { return fixedTimestamp; }; // 返回一个函数，它返回上面捕获的时间戳
    })();
    socket.inbattletime = getFixedNow();

    const OtherInfo = {
        battleBuffs:[]
    }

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

    // сюжетный бой-«модуль» начался (StoryModules.ts)
    if (client_message.battleType == CBattleStartProtocol.DUNGEON)
        require('../../../data/common/Progress/StoryModules').OnBattleStart(socket, socket.userData, User.BattleInfo?.DungeonInfo?.id, client_message.id);

    switch(client_message.battleType){
        case CBattleStartProtocol.UNDECIDEDROAD:
            Object.assign(OtherInfo,{
                battleBuffs:User.ActivityInfo.undrChallengeInfo.buffs
            })
            User.ActivityInfo.undrChallengeInfo.buffs=[];
            break;
        default:
            User.ActivityInfo.undrChallengeInfo.buffs=[];
            User.ActivityInfo.undrChallengeInfo.score=0;
            break;
    }

    // Budding Fortune: бой с частью босса стоит 1 «Fortune» — списывается сразу (Activity/SpringFestival.ts)
    if (client_message.battleType == CBattleStartProtocol.SPRING_FESTIVAL
        && !require('../../../data/common/Activity/SpringFestival').BattleStart(socket, client_message.id)) return;

    // Path Not Taken: попытка недельного/дневного босса — бесплатные попытки, дальше энергия (UndecidedRoad.ts)
    if (client_message.battleType == CBattleStartProtocol.UNDECIDEDROAD
        && !(await require('../../../data/common/Activity/UndecidedRoad').BattleStart(socket, client_message.id))) return;

    // Evil Return (6) и Evil Return - Rebirth (14): босс нужной сложности, таланты — баффы (BossRush.ts)
    let BossRight: any = null;
    if (client_message.battleType == CBattleStartProtocol.BOSS_RUSH || client_message.battleType == CBattleStartProtocol.WEEK_BOSS) {
        const b = require('../../../data/common/Activity/BossRush').BattleStart(socket, client_message.battleType, client_message.id);
        if (!b) return;
        Object.assign(BattleInfo, { id: client_message.id, battleID: b.battleId, lineID: 0, battleSceneID: b.sceneId, Monster: b.monsters });
        OtherInfo.battleBuffs = b.buffs;
        BossRight = BuildMonsterRight(socket, b.monsters);
    }

    // Chronospace Breach (арена): против кукол другого игрока, стоит ключ (data/common/Activity/Arena.ts)
    let ArenaRight: any = null;
    if (client_message.battleType == CBattleStartProtocol.ARENA) {
        const a = await require('../../../data/common/Activity/Arena').BattleStart(socket, client_message.id);
        if (!a) return;
        Object.assign(BattleInfo, { id: client_message.id, battleID: client_message.id, lineID: 0, battleSceneID: a.sceneId });
        OtherInfo.battleBuffs = a.buffs;
        ArenaRight = a.right;
    }

    // The Broken Lands: отряд выбирается в окне зоны (lineup), энергия, занятые куклы (data/common/Activity/Broken.ts)
    let BrokenLeft: any = null;
    if (client_message.battleType == CBattleStartProtocol.SHATTERED) {
        const b = await require('../../../data/common/Activity/Broken').BattleStart(socket, client_message.id, client_message.lineup);
        if (!b) return;
        const lineups = socket.userData.PlayerInfo.Lineups;
        const temp = { id: -2, name: '', roles: b.roles, skill: 0, power: 0 };
        lineups.push(temp);
        try { BrokenLeft = BuildRoleLeft(socket, -2); } finally { const i = lineups.indexOf(temp); if (i >= 0) lineups.splice(i, 1); }
    }

    // Intangible Barrier: бой точки, выбранный сервером в cchoosepointevent (data/common/Activity/Tower.ts)
    if (client_message.battleType == CBattleStartProtocol.TOWER) {
        if (!require('../../../data/common/Activity/Tower').BattleOf(socket.userData, client_message.id)) { console.log(`[Tower] бой ${client_message.id} отклонён: не ждали`); return; }
        OtherInfo.battleBuffs = require('../../../data/common/Activity/Tower').BattleBuffs(socket.userData);
    }

    // Halloween Carnival: этап открыт, сценка до боя просмотрена, энергия (data/common/Activity/Halloween.ts)
    if (client_message.battleType == CBattleStartProtocol.ANNIVERSARY
        && !(await require('../../../data/common/Activity/Halloween').BattleStart(socket, client_message.id, lineupID))) return;

    // Phantom Mirror of Stars: этап открыт, сценка до боя, энергия (data/common/Activity/StarMirage.ts)
    if ((client_message.battleType == CBattleStartProtocol.STARRY || client_message.battleType == CBattleStartProtocol.STARRY_MIRROR)
        && !(await require('../../../data/common/Activity/StarMirage').BattleStart(socket, client_message.id, lineupID))) return;

    // Summer Echo: бой открыт, энергия; в испытаниях — усиления захода (data/common/Activity/SummerEcho.ts)
    if (client_message.battleType == CBattleStartProtocol.SUMMER_ECHO) {
        const SE = require('../../../data/common/Activity/SummerEcho');
        if (!(await SE.BattleStart(socket, client_message.id, lineupID))) return;
        OtherInfo.battleBuffs = SE.BattleBuffs(socket.userData, client_message.id);
    }

    // Journey to Lunia: бой открыт на карте, выносливость (data/common/Activity/Lunia.ts)
    if (client_message.battleType == CBattleStartProtocol.LOVER) {
        if (!(await require('../../../data/common/Activity/Lunia').BattleStart(socket, client_message.id, lineupID))) return;
    }

    // Isle Adventure: бой открыт на участке, энергия; надетые маски витрины — усиления (data/common/Activity/IsleAdventure.ts)
    if (client_message.battleType == CBattleStartProtocol.SUMMER) {
        const IA = require('../../../data/common/Activity/IsleAdventure');
        if (!(await IA.BattleStart(socket, client_message.id, lineupID))) return;
        OtherInfo.battleBuffs = IA.BattleBuffs(socket.userData);
    }

    // кукла-помощник, выбранная перед боем (data/common/Friends/Support.ts); без неё — как раньше
    const Assist = require('../../../data/common/Friends/Support').AssistFor(socket);
    if (Assist) require('../../../data/common/Guide/StartGuide').OnBattleWithAssist(socket); // подсказка про помощника — в первом таком бою

    // подсказка в бою и открытие автобоя/×2 (бой 1313 на 1-3) — Battle/BattleGuide.ts
    const battleGuide = client_message.battleType == 3 ? require('../../../data/common/Battle/BattleGuide').OnBattleStart(socket, Number(BattleInfo.battleID) || 0) : 0;
    // автобой и ×2 — как в прошлом бою (Battle/BattleAuto.ts); после BattleGuide: он открывает автобой в бою 1313
    const autoState = require('../../../data/common/Battle/BattleAuto').ForBattleStart(socket.userData, Number(BattleInfo.battleID) || 0);
    socket.send(CmdID.battle.sbattlestart,
        SBattleStart.Marshal({
            battleInfo:{
                id:BattleInfo.id,//2001 
                battleType:client_message.battleType,
                battleid:BattleInfo.battleID,//2001 
                battleSceneId:BattleInfo.battleSceneID,//场景ID
                lineId:BattleInfo.lineID,//线路ID
                left:BrokenLeft || (client_message.battleType == 3 ? require('../../../data/common/Battle/DungeonHp').Living(socket, BuildRoleLeft(socket,lineupID))
                    : client_message.battleType == CBattleStartProtocol.TOWER ? require('../../../data/common/Activity/Tower').ApplyHp(socket.userData, BuildRoleLeft(socket,lineupID)) // здоровье в % режима
                    : client_message.battleType == CBattleStartProtocol.CHRISTMAS ? require('../../../data/common/Activity/Christmas').ApplyOrnaments(socket.userData, BuildRoleLeft(socket,lineupID)) // игрушки на ёлке Dazzling Stage
                    : BuildRoleLeft(socket,lineupID)),
                right:ArenaRight || BossRight || ((client_message.battleType == CBattleStartProtocol.SUMMER_ECHO || client_message.battleType == CBattleStartProtocol.SUMMER)
                    ? require('../../../data/common/Activity/SummerEcho').PlaceEnemies(Number(BattleInfo.battleID), BuildMonsterRight(socket,BattleInfo.Monster)) : 0) || (client_message.battleType == CBattleStartProtocol.ANNIVERSARY ? require('../../../data/common/Activity/Halloween').ApplyBossHp(socket.userData, client_message.id, BuildMonsterRight(socket,BattleInfo.Monster)) : BuildMonsterRight(socket,BattleInfo.Monster)),
                assist: Assist ? Assist.assist : { // 助手
                    fightertype: 0, // 战斗者类型（默认为0）
                    id: 1, // ID（默认为0）
                    attrs: [], // 属性（空Map对象）
                    baseSkill: 0, // 基础技能（默认为0）
                    skills: [], // 技能（空数组）
                    passiveSkills: [], // 被动技能（空数组）
                    deadtype: 0, // 死亡类型（默认为0）
                    hpStrip: "", // 生命条（空字符串）
                    level: 1, // 等级（默认为0）
                    evolutionLevel: 0, // 进化等级（默认为0）
                    exclusiveLevel: 0, // 独特等级（默认为0）
                    equipSkills: [], // 装备技能（空数组）
                    skinId: 0, // 皮肤ID（默认为0）
                    autoExploreSkill: [], // 自动探索技能（空数组）
                    runeSkill: [], // 符文技能（空数组）
                },
                leftAssistNum:Assist ? Assist.leftAssistNum : 0,
                totalAssistNum:Assist ? Assist.totalAssistNum : 0,
                seed:0,
                guide:battleGuide,
                auto:{
                    autoFight:autoState.autoFight, // 自动战斗
                    orderSKill:{ // 有序技能
                        roleId:0, // 角色ID
                        skillId:0, // 技能ID
                    },
                    disorderSkill:{ // 无序技能
                        roleId:0, // 角色ID
                        skillId:0, // 技能ID
                    },
                    eruptSkill:[], // 爆发技能
                    speed:autoState.speed, // 速度 (1 — обычная, иначе ×2)
                    lock:0, // 锁定    
                },
                battleVerifyNum: 36000000n, // 战斗验证数量
                battleDuration: (client_message.battleType == CBattleStartProtocol.ANNIVERSARY && BigInt(require("../../../data/common/Activity/Halloween").DailyBossDuration(client_message.id)))
                    || (client_message.battleType == CBattleStartProtocol.SPRING_FESTIVAL && BigInt(require("../../../data/common/Activity/SpringFestival").BattleDuration(client_message.id)))
                    || 36000000n, // 战斗持续时间 (Halloween: ежедневный босс — 60 с; Budding Fortune: countDown части босса — 60 с)
                // бессмертные куклы (веб-панель): номер, который читает правка клиента tools/clientfix/…/utility.lua
                battleBuffs: [...(OtherInfo.battleBuffs || []), ...(require('../../../data/common/Progress/Progress').GameSettings.immortal ? [{ id: require('../../../data/common/Progress/Progress').IMMORTAL_KEY, num: 1 }] : [])],
            }
        })
    );

    socket.userData = User;
};

