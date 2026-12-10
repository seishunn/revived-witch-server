import { CmdID } from '../../../data/CmdID';
import {UserData} from '../../../db/UserData';

import CDungeonBattleConfig from '../../../data/excel/dungeonbattle/cdungeonbattleconfig.json';
import CBattleInfo from '../../../data/excel/battle/cbattleinfo.json';
import CWeidingBattleConfig from "../../../data/excel/dungeonselect/cweidingbattleconfig.json";


import MainLineTable from '../../../data/excel/dungeonselect/cdungeonselectmainline.json';
import ResourceStageTable from '../../../data/excel/dungeonselect/cresourcedungeonstage.json';
import CStarrymirrorlevel from '../../../data/excel/dungeonselect/cstarrymirrorlevel.json';
import CHEXAGONBATTLECONFIG from  '../../../data/excel/dungeonselect/chexagonbattleconfig.json';
import CHEXAGONFUNCTION from '../../../data/excel/activity/chexagonfunction.json';
import CInterfaceFunction from "../../../data/excel/dungeonselect/cinterfacefunction.json";
import CValentineInterfaceFunction from "../../../data/excel/dungeonselect/cvalentineinterfacefunction.json";
import CFragmentLevelCfg from "../../../data/excel/dungeonselect/cfragmentlevelcfg.json";
import CBattleConfig from "../../../data/excel/battle/cbattleconstcfg.json";
import CAnniversarylevel from "../../../data/excel/dungeonselect/canniversarylevel.json"
import CSRFunction from "../../../data/excel/activity/csrfunction.json"
import CSRResourceDungeonStage from "../../../data/excel/activity/csrresourcedungeonstage.json"

import CSceneinfoStatic from "../../../data/excel/scene/csceneinfostatic.json"

import CMonsterConfig from '../../../data/excel/npc/cmonsterconfig.json';

export default async function (socket: any, message: any) {
    const User = new UserData(socket.userData);

    const InitBattleInfo={
        id:0,
        battleID:0,
        lineID:0,
        battleSceneID:0,
        Monster:[],
    };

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

    enum LoadType {
        Base = 0,//主城场景
        CommonDungeon = 1,//普通地宫场景
        CommonDungeonBattle = 2, //普通地宫战斗场景
        BossBattle = 3, //boss 战斗场景
        InGame = 4, //login 场景
        FirstScene = 5, // 初章场景
        HandBook = 6, //图鉴
        SwimSuit = 7, //泳装海岛
        SwimSuitEchoes = 8
    };

    const MonsterTable =Object.values(CMonsterConfig.Data)
    
    try{
        //const DungeonBattleConfig=Object.values(CDungeonBattleConfig.Data).find(data => data.id === message.id);
        let BattleInfo = null;
        if(!message.battleType){
            message.battleType=message.battletype
        }

        if(!BattleInfo){
            switch(message.battleType){
                case CBattleStartProtocol.TOWER: {
                    // Intangible Barrier: id — точка cstairlevelcfg, бой выбран при входе на участок (Activity/Tower.ts)
                    const tb = require('../Activity/Tower').BattleOf(socket.userData, message.id);
                    InitBattleInfo.id=message.id;
                    if (tb) {
                        BattleInfo=Object.values(CBattleInfo.Data).find(data => data.id === tb.battleId);
                        InitBattleInfo.battleID=tb.battleId;
                        InitBattleInfo.lineID=0;
                        InitBattleInfo.battleSceneID=tb.sceneId;
                    }
                    break;
                }
                case CBattleStartProtocol.DUNGEON:
                    const DUNGEON = Object.values(CDungeonBattleConfig.Data).find(data=>data.id===message.id);
                    const Sceneinfo = Object.values(CSceneinfoStatic.Data).find(data => data.id===DUNGEON.Sceneid);

                    BattleInfo=Object.values(CBattleInfo.Data).find(data => data.id === DUNGEON.BattleID);
                    InitBattleInfo.id=message.id;
                    InitBattleInfo.battleID=BattleInfo.id;
                    InitBattleInfo.lineID=parseInt(DUNGEON.Lineid)
                    InitBattleInfo.battleSceneID=Sceneinfo.id; 

                    break;
                case CBattleStartProtocol.TEST:
                    BattleInfo=Object.values(CBattleInfo.Data).find(data => data.id === message.id);
                    InitBattleInfo.id=message.id;
                    InitBattleInfo.battleID=message.id;
                    InitBattleInfo.lineID=0;
                    InitBattleInfo.battleSceneID=20007;
                    break;
                case CBattleStartProtocol.RESOURCE:
                    // этап <-> бой: Battle/ResourceBattle.ts
                    let RESOURCE = require('./ResourceBattle').StageById(message.id);
                    if(RESOURCE){
                        BattleInfo = require('./ResourceBattle').BattleOfStage(RESOURCE);
                    }else{
                        BattleInfo=Object.values(CBattleInfo.Data).find(data => data.id === message.id);
                        RESOURCE = require('./ResourceBattle').StageOfBattle(message.id);
                    }
                    // этапы зон 401/402/403 делят одни бои — какой этап начат, помним до cbattleend
                    socket.resourceStage = { stage: RESOURCE?.id, battle: BattleInfo?.id };
                    
                    // sbattlestart.id — номер этапа (клиент ищет его в cresourcedungeonstage: окно поражения, повтор),
                    // battleid — бой; в cbattleend клиент вернёт номер этапа
                    InitBattleInfo.id=RESOURCE?.id || BattleInfo.id;
                    InitBattleInfo.battleID=BattleInfo.id;
                    InitBattleInfo.lineID=0;
                    InitBattleInfo.battleSceneID=RESOURCE.sceneID; 
                    break;
                case CBattleStartProtocol.UNDECIDEDROAD:
                    BattleInfo=Object.values(CBattleInfo.Data).find(data => data.id === message.id);
                    InitBattleInfo.id=message.id;
                    InitBattleInfo.battleID=message.id;
                    InitBattleInfo.lineID=0;
                    InitBattleInfo.battleSceneID=20031;
                    break;
                case CBattleStartProtocol.SHATTERED: {
                    // The Broken Lands: id — номер зоны недели 1–4, бой и сцена — cfragmentlevelcfg (Activity/Broken.ts)
                    const z = require('../Activity/Broken').ZoneOf(socket.userData, message.id);
                    if (z) {
                        BattleInfo=Object.values(CBattleInfo.Data).find(data => data.id === Number(z.battleID));
                        InitBattleInfo.id=message.id;
                        InitBattleInfo.battleID=Number(z.battleID);
                        InitBattleInfo.lineID=0;
                        InitBattleInfo.battleSceneID=Number(z.sceneID);
                    }
                    break;
                }
                case CBattleStartProtocol.ANNIVERSARY: {
                    // Halloween Carnival: id — этап canniversarylevel, бой и сцена — из него (Activity/Halloween.ts)
                    const hb = require('../Activity/Halloween').BattleOf(message.id);
                    if (hb) {
                        BattleInfo=Object.values(CBattleInfo.Data).find(data => data.id === hb.battleId);
                        InitBattleInfo.id=message.id;
                        InitBattleInfo.battleID=hb.battleId;
                        InitBattleInfo.lineID=0;
                        InitBattleInfo.battleSceneID=hb.sceneId;
                    }
                    break;
                }
                case CBattleStartProtocol.STARRY:
                case CBattleStartProtocol.STARRY_MIRROR: {
                    // Phantom Mirror of Stars: id — этап cstarrymirrorlevel (Activity/StarMirage.ts)
                    const sb = require('../Activity/StarMirage').BattleOf(message.id);
                    if (sb) {
                        BattleInfo=Object.values(CBattleInfo.Data).find(data => data.id === sb.battleId);
                        InitBattleInfo.id=message.id;
                        InitBattleInfo.battleID=sb.battleId;
                        InitBattleInfo.lineID=0;
                        InitBattleInfo.battleSceneID=sb.sceneId;
                    }
                    break;
                }
                case CBattleStartProtocol.CHRISTMAS: {
                    // id — номер события рождественской карты, бой и сцена — из chexagonbattleconfig
                    const xb = require('../Activity/Christmas').BattleOf(message.id);
                    if (xb) {
                        BattleInfo=Object.values(CBattleInfo.Data).find(data => data.id === xb.battleId);
                        InitBattleInfo.id=message.id;
                        InitBattleInfo.battleID=xb.battleId;
                        InitBattleInfo.lineID=0;
                        InitBattleInfo.battleSceneID=xb.sceneId;
                    }
                    break;
                }
                case CBattleStartProtocol.LOVER: {
                    // Journey to Lunia: id — событие карты (cvalentineinterfacefunction), бой и сцена — из chexagonbattleconfig
                    const lb = require('../Activity/Lunia').BattleOf(message.id);
                    if (lb) {
                        BattleInfo=Object.values(CBattleInfo.Data).find(data => data.id === lb.battleId);
                        InitBattleInfo.id=message.id;
                        InitBattleInfo.battleID=lb.battleId;
                        InitBattleInfo.lineID=0;
                        InitBattleInfo.battleSceneID=lb.sceneId;
                    }
                    break;
                }
                case CBattleStartProtocol.SUMMER: {
                    // Isle Adventure: id — событие участка (chexagonfunction), бой и сцена — из chexagonbattleconfig (Activity/IsleAdventure.ts)
                    const ib = require('../Activity/IsleAdventure').BattleOf(message.id);
                    if (ib) {
                        BattleInfo=Object.values(CBattleInfo.Data).find(data => data.id === ib.battleId);
                        InitBattleInfo.id=message.id;
                        InitBattleInfo.battleID=ib.battleId;
                        InitBattleInfo.lineID=0;
                        InitBattleInfo.battleSceneID=ib.sceneId;
                    }
                    break;
                }
                case CBattleStartProtocol.SPRING_FESTIVAL: {
                    // Budding Fortune: id — часть босса cbossnianpart, бой — из неё, сцена 20045/20046 (Activity/SpringFestival.ts)
                    const fb = require('../Activity/SpringFestival').BattleOf(message.id);
                    if (fb) {
                        BattleInfo=Object.values(CBattleInfo.Data).find(data => data.id === fb.battleId);
                        InitBattleInfo.id=message.id;
                        InitBattleInfo.battleID=fb.battleId;
                        InitBattleInfo.lineID=0;
                        InitBattleInfo.battleSceneID=fb.sceneId;
                    }
                    break;
                }
                case CBattleStartProtocol.SUMMER_ECHO: {
                    // Summer Echo: id — событие карты (csrfunction), бой и сцена — из csrresourcedungeonstage (Activity/SummerEcho.ts)
                    const eb = require('../Activity/SummerEcho').BattleOf(message.id);
                    if (eb) {
                        BattleInfo=Object.values(CBattleInfo.Data).find(data => data.id === eb.battleId);
                        InitBattleInfo.id=message.id;
                        InitBattleInfo.battleID=eb.battleId;
                        InitBattleInfo.lineID=0;
                        InitBattleInfo.battleSceneID=eb.sceneId;
                    }
                    break;
                }
                default:
                    BattleInfo=Object.values(CBattleInfo.Data).find(data => data.id === message.id);
                    break;
            }
        }

        if(BattleInfo){
            BattleInfo.enemyPositions.forEach((monster_data:string)=>{
                if(monster_data!="0"){
                    InitBattleInfo.Monster.push(MonsterTable.find(data => data.id === parseInt(monster_data.split('@')[0])) );
                }    
            });
        }
        
    }catch(e){
        console.log(e)
    }
    //console.log(InitBattleInfo)
    
    return InitBattleInfo;
}

    /*** 
    const BuildInfo = {
        id:0,
        record:null,
    }
    if(message.battletype==CBattleStartEnum.DUNGEON){
        BuildInfo.id = getMainLineIdBySceneId(message.id);
        BuildInfo.record = MainLineTable.Data[BuildInfo.id.toString()];
    }else if(message.battletype==CBattleStartEnum.RESOURCE){
        BuildInfo.id = message.id;
        BuildInfo.record = ResourceStageTable.Data[BuildInfo.id.toString()];
    }else if(message.battletype==CBattleStartEnum.STARRY || message.battletype==CBattleStartEnum.STARRY_MIRROR){
        BuildInfo.id = message.id;
        BuildInfo.record = CStarrymirrorlevel.Data[BuildInfo.id.toString()];
    }else if(message.battletype==CBattleStartEnum.SUMMER){
        BuildInfo.id = message.id;
        const bettleID = CHEXAGONFUNCTION.Data[BuildInfo.id.toString()].battleID;
        BuildInfo.record = Object.values(CHEXAGONBATTLECONFIG.Data).find(data => data.id === bettleID);
    }else if(message.battletype==CBattleStartEnum.SUMMER_ECHO){
        BuildInfo.id = message.id;
        const levelID = CSRFunction.Data[BuildInfo.id.toString()].levelID;
        BuildInfo.record = CSRResourceDungeonStage.Data[levelID.toString()];
    }else if(message.battletype==CBattleStartEnum.CHRISTMAS){
        BuildInfo.id = message.id;
        const bettleID = Object.values(CInterfaceFunction.Data).find(data => data.id === BuildInfo.id).battleID;
        BuildInfo.record = Object.values(CHEXAGONBATTLECONFIG.Data).find(data => data.id === bettleID);
    }else if(message.battletype==CBattleStartEnum.LOVER){
        BuildInfo.id = message.id;
        const bettleID = Object.values(CValentineInterfaceFunction.Data).find(data => data.id === BuildInfo.id).battleID;
        BuildInfo.record = Object.values(CHEXAGONBATTLECONFIG.Data).find(data => data.id === bettleID);
    }else if(message.battletype==CBattleStartEnum.SHATTERED){
        BuildInfo.id = message.id;
        const battleID = Object.values(CValentineInterfaceFunction.Data).find(data => data.id === BuildInfo.id).battleID;
        BuildInfo.record = Object.values(CFragmentLevelCfg.Data).find(data => data.battleID === battleID);
    }else if(message.battletype==CBattleStartEnum.ANNIVERSARY){
        BuildInfo.id = message.id;
        BuildInfo.record = Object.values(CAnniversarylevel.Data).find(data => data.id === BuildInfo.id);
    }

    function getMainLineIdBySceneId(sceneId:number) {
        let mainLineId:number;
        let lastMainLineSceneId:number;
        const worldID = parseInt(sceneId.toString().substring(2, 3));
        const allIds = MainLineTable.AllIds;
        for (let i = 0; i < allIds.length; i++) {
            const id = allIds[i];
            const mainLineRecord = MainLineTable.Data[id.toString()];
            if (parseInt(mainLineRecord.sceneid.toString().substring(2, 3)) === worldID) {
                if (sceneId < mainLineRecord.sceneid && lastMainLineSceneId) {
                    mainLineId = id - 1;
                    break;
                } else if (sceneId === mainLineRecord.sceneid) {
                    mainLineId = id;
                    break;
                }
                lastMainLineSceneId = mainLineRecord.sceneid;
            }
        }
        return mainLineId;
    }
    */

