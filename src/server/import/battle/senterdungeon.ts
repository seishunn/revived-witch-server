
import { CmdID } from '../../../data/CmdID';
import {UserData} from '../../../db/UserData';

import SEnterDungeon from '../../../data/def/battle/senterdungeon';

import SCancelLoading from '../../../data/def/notify/scancelloading';
import CDungeonBattleConfig from '../../../data/excel/dungeonbattle/cdungeonbattleconfig.json';//场景
import CSceneInfoStatic from '../../../data/excel/scene/csceneinfostatic.json';//场景
import CDungeonSelectMainLine from '../../../data/excel/dungeonselect/cdungeonselectmainline.json';//场景
import SceneJump from '../../../data/excel/scene/cscenejump.json';//场景跳转
import BattleResult from '../../../data/bean/battle/battleresult';
import { GameSettings, RUN_SPEED_KEY } from '../../../data/common/Progress/Progress';
import { SceneNpcs } from '../../../data/common/Progress/DungeonNpcs';
import { PendingBattle } from '../../../data/common/Progress/DungeonEvents';

export default async function(socket:any,sceneid:number=socket.userData.BattleInfo.DungeonInfo.id, at?:{x:number,y:number,dir:number}) {
    const User = new UserData(socket.userData);
    
    let DungeonInfo ={
        monsterIds:[],
        movableMonstersPosition:[],
        battleSceneId:0,
        point:{
            x:0,
            y:0,
            dir:0,  
        }
    };

    let SceneInfo = Object.values(CSceneInfoStatic.Data).find(data=>data.id===sceneid);
    let MainLine = Object.values(CDungeonSelectMainLine.Data).find(data=>data.id===sceneid)
    if(MainLine==undefined){
        MainLine = Object.values(CDungeonSelectMainLine.Data).find(data=>data.sceneid===sceneid)
        if(MainLine==undefined){
            MainLine = Object.values(CDungeonSelectMainLine.Data).find(data=>data.wordId===sceneid)
        }
    }
    if(SceneInfo==undefined){
        SceneInfo = Object.values(CSceneInfoStatic.Data).find(data=>data.id===MainLine.sceneid);
    }
    
    const Jump=Object.values(SceneJump.Data).find(data => data.id === SceneInfo.id);
    const LastJump=Object.values(SceneJump.Data).find(data => data.aimSceneID[0] === SceneInfo.id);
    // Раньше сюда писался id перехода (LastJump.id), а клиент ищет его в таблице боёв
    // (cdungeonbattleconfig). Во 2-м мире и дальше таких id там нет — клиент падал при загрузке
    // локации и не успевал включить переходы. «Последнего боя» у нас нет — шлём 0.
    let lastbattleid=0;
    // Сюжетный бой этого этажа, о котором игра забыла после возврата в лобби (DungeonEvents.ts — PendingBattle)
    const pending = PendingBattle(socket.userData, SceneInfo.id);
    if (pending) {
        lastbattleid = pending.id;
        User.BattleInfo.DungeonInfo.battleresult = pending.result;
        console.log(`[Dungeon] сцена ${SceneInfo.id}: напоминаем игре о бое ${pending.id}`);
    }

    User.BattleInfo.DungeonInfo.lastbattleid = lastbattleid;
    User.BattleInfo.DungeonInfo.id = SceneInfo.id;
    
    
    if(Jump!=undefined){
        console.log("跳转场景：",Jump);
        DungeonInfo.point = {
            x: parseInt(Jump.enterID.split(",")[0]), // x坐标
            y: parseInt(Jump.enterID.split(",")[1]), // y坐标
            dir: parseInt(Jump.enterDirection), // 方向
        };
    }
    
    if (at) DungeonInfo.point = at; // не точка входа сцены (дома деревни — battle_centerjumppoint.ts)

    const objects:typeof SEnterDungeon.DefaultData.objects={
        items : [],
        objs : [],
        npcs : [],
        monsterIds : [],
        movableMonstersPosition : [],
        box : [],
    }
    
    // Монстры на карте (настройка «Монстры на картах» в веб-панели).
    // Клиент сам ставит их по координатам из своей таблицы (cdungeonbattleconfig.Situation) и сам начинает бой при касании.
    // Важные (Isimportant != 0) появляются по сюжетным событиям — их не шлём.
    if (GameSettings.monsters) {
        const defeated: Set<number> = socket.defeatedMonsters || new Set<number>();
        for (const cfg of Object.values<any>((CDungeonBattleConfig as any).Data)) {
            if (cfg.Sceneid === SceneInfo.id && cfg.Isimportant === 0 && !defeated.has(cfg.id)) objects.monsterIds.push(cfg.id);
        }
        if (objects.monsterIds.length) console.log(`[Dungeon] сцена ${SceneInfo.id}: монстров ${objects.monsterIds.length}`);
    }

    // NPC на этой карте по условиям игры (DungeonNpcs.ts) — без них сюжетные сценки зависают
    // жилы маны и алтари лечения (data/common/Progress/RandomItems.ts)
    objects.items = require('../../../data/common/Progress/RandomItems').SceneItems(socket, SceneInfo.id);
    // открытые сундуки — игра ставит их открытыми (Exploration.ts)
    objects.box = require('../../../data/common/Progress/Exploration').OpenedInScene(socket.userData, SceneInfo.id);
    objects.npcs = SceneNpcs(SceneInfo.id, socket.userData) as any;
    require('../../../data/common/Progress/DungeonNpcs').RememberShown(socket, SceneInfo.id, objects.npcs);
    if (objects.npcs.length) console.log(`[Dungeon] сцена ${SceneInfo.id}: NPC ${objects.npcs.map((n:any)=>n.id).join(', ')}`);

    User.BattleInfo.DungeonInfo.point=DungeonInfo.point;

    // Отряд на этаже — только обычный (id 1–999; игра ещё принимает 3000 и 5001 — автоисследование).
    // Бой ресурсной миссии (cbattlestart) записывает сюда свой отряд, например 6001 «Guardian/Healer/Witch».
    // С ним игра при входе на этаж не находит отряд: панель отряда падает, редактор команд пустой.
    const isFloorLineup = (id: number) => (id > 0 && id < 1000) || id === 3000 || id === 5001;
    if (!isFloorLineup(Number(User.BattleInfo.DungeonInfo.lineupId))) {
        const back = Number(User.BattleInfo.DungeonInfo.floorLineupId) ||
            (User.PlayerInfo.Lineups.find((l: any) => l.id > 0 && l.id < 1000 && l.roles.some(([, r]: any) => Number(r) > 0))?.id) || 1;
        console.log(`[Команда] на этаже был отряд ${User.BattleInfo.DungeonInfo.lineupId} (не для этажей) — возвращаем ${back}`);
        User.BattleInfo.DungeonInfo.lineupId = back;
    } else {
        User.BattleInfo.DungeonInfo.floorLineupId = Number(User.BattleInfo.DungeonInfo.lineupId);
    }
        
    const forcedEvent = require('../../../data/common/Progress/DungeonEvents').ForcedEventOnEnter(socket.userData, SceneInfo.id, !!at);
    if (forcedEvent) console.log(`[Событие] сцена ${SceneInfo.id}: запускаем ${forcedEvent} при входе`);
    const miniMap = require('../../../data/common/Progress/MiniMap').MapFor(socket.userData, Number(SceneInfo.id)); // открывается постепенно
    const DungeonData:typeof SEnterDungeon.DefaultData={
        id : User.BattleInfo.DungeonInfo.id,
        lineupId : User.BattleInfo.DungeonInfo.lineupId,
        point : User.BattleInfo.DungeonInfo.point,
        // value — сюжетное событие, которое игра запустит сразу после загрузки этажа (DungeonEvents.ts, ForcedEventOnEnter); 1 — ничего
        reconnect : {
            kind:1,
            value:forcedEvent || 1,
        },
        traps : [{
            instanceid: 0,
            id: 0,
            state: 0
        }],
        switches : [{
            instanceid: 0,
            id: 0,
            state: 0,
            touch: 0
        }],
        objects : objects,
        points : miniMap.points,
        prePoints : miniMap.prePoints,
        activedOptionIds : [],
        specialPoint : [],
        gold : 0n,
        lastbattleid : User.BattleInfo.DungeonInfo.lastbattleid,
        battleresult : User.BattleInfo.DungeonInfo.battleresult,
        curBattleInfo:{//不进入场景战斗无效
            id:sceneid,
            battleType:0,
            battleid:0,//2001
            battleSceneId:DungeonInfo.battleSceneId,
            lineId:0,
            left:[],
            right:[],
            assist: { // 助手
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
            leftAssistNum:0,
            totalAssistNum:0,
            seed:0,
            guide:0,
            auto:{
                autoFight:0, // 自动战斗
                orderSKill:{ // 有序技能
                    roleId:0, // 角色ID
                    skillId:0, // 技能ID
                },
                disorderSkill:{ // 无序技能
                    roleId:0, // 角色ID
                    skillId:0, // 技能ID
                },
                eruptSkill:[], // 爆发技能
                speed:0, // 速度
                lock:0, // 锁定    
            },
            battleVerifyNum: 0n, // 战斗验证数量（对于int64使用BigInt）
            battleDuration: 0n, // 战斗持续时间（同上）
            battleBuffs: [],
        },
        modules: require('../../../data/common/Progress/StoryModules').ModulesForScene(socket.userData, SceneInfo.id), // сюжетные бои этажа
        mapOpened:miniMap.mapOpened,
        buffs: GameSettings.runSpeed > 100 ? [[RUN_SPEED_KEY, GameSettings.runSpeed]] : [], // ускорение ведьмы (настройка в веб-панели)
    };

    console.log("进入战斗地图：",User.BattleInfo.DungeonInfo);

    // какие сюжетные события этажа уже случились — игра читает их при входе (до senterdungeon)
    require('../../../data/common/Progress/ServerEvents').FinishSilent(socket.userData);
    require('../../../data/common/Progress/DungeonEvents').SendFinishedEvents(socket);
    require('../../../data/common/Progress/DungeonEvents').ResetForcedEvents(socket);
    require('../../../data/common/Progress/ServerEvents').ResetServerEvents(socket);

    delete (socket.userData.PlayerInfo.UserInfo as any).inCity; // на этаже — вход в игру сюда же (user_center.ts)
    socket.send( CmdID.battle.senterdungeon ,
        SEnterDungeon.Marshal(DungeonData)
    );

    socket.send( CmdID.notify.scancelloading ,
        SCancelLoading.Marshal({
            protocolType:CmdID.battle.centerdungeon
        })
    );

    socket.inDungeonScene = Number(sceneid) || 0; // игрок на этаже — для возврата в город (battle_centermaincity.ts)
    socket.userData=User;//保存数据到socket
    // задания, которые выдаются при входе на сцену (Tasks.ts, START_ON_ENTER)
    // сюжетный предмет за вход на сцену (StoryItems.ts, SCENE_ITEMS) — до проверки заданий
    await require('../../../data/common/Progress/StoryItems').OnEnterScene(socket, Number(SceneInfo.id));
    require('../../../data/common/Progress/Tasks').OnEnterScene(socket, Number(SceneInfo.id));
    // объекты, которые показывает сервер (тайник лисы на 4-7) — SceneObjects.ts
    require('../../../data/common/Progress/SceneObjects').OnEnter(socket, Number(SceneInfo.id));
};

