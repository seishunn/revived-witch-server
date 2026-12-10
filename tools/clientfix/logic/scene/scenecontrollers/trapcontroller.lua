local TransformStaticFunctions = CS.PixelNeko.Lua.TransformStaticFunctions
local StateEventTriggerHelper = CS.PixelNeko.Animation.EventTriggerHelper
local AudioManager = CS.PixelNeko.Audio.AudioManager
local TrapHelper = CS.PixelNeko.P1.Scene.TrapHelper
local PrefabLoader = CS.PixelNeko.Assets.PrefabLoader
local LightStaticFunctions = CS.PixelNeko.Lua.LightStaticFunctions
local GlobalCameras = CS.PixelNeko.P1.Common.GlobalCameras
local SceneController = require("logic.scene.scenecontrollers.scenecontroller")
local UIInteraction = require("logic.scene.interaction.uiinteraction")
local NPCManager = require("logic.scene.npcmanager")
local NpcObj = require("logic.manager.experimental.types.npcobj")
local Chest = require("logic.scene.types.chest")
local StaticEvent = require("logic.scene.luaevent.event.staticevent")
local BuffManager = require("logic.scene.buffmanager")
local Monster = require("logic.scene.types.monster")
local Context = require("logic.scene.luaevent.effect.context")

local CSceneRandomreward = BeanManager.GetTableByName("scene.cscenerandomreward")
local SceneInfoTable = BeanManager.GetTableByName("scene.csceneinfostatic")
local CActorLight = BeanManager.GetTableByName("scene.cactorlight")
local CSceneLightConfig = BeanManager.GetTableByName("scene.cscenelightconfig")
local CSceneFloatObjsConfig = BeanManager.GetTableByName("scene.cscenefloatobjsconfig")
local CSceneFloatObjs = BeanManager.GetTableByName("scene.cscenefloatobjs")
local CTimerSceneConfig = BeanManager.GetTableByName("trap.ctimersceneconfig")
local CTrapSceneConfig = BeanManager.GetTableByName("trap.ctrapsceneconfig")

---@class TrapController : SceneController
local TrapController = class("TrapController", SceneController)


function TrapController:Init()
    TrapController.super.Init(self)
    -- [RW] катсцена началась/закончилась — скорость ведьмы обычная (игра запоминает скорость в начале катсцены и возвращает в конце)
    LuaNotificationCenter.AddObserver(self, self.RwOnTimeline, Common.n_TimelineStart, nil)
    LuaNotificationCenter.AddObserver(self, self.RwOnTimeline, Common.n_TimelineStop, nil)
    self._bornPosition = nil
    self._stepEffectAssetBundleName, self._stepEffectAssetName = EffectUtil.GetAssetBundleNameAndAssetName(1010)
    self._stepID = 0;
    self._manaMiniMapIconIDList = {}
    self._enemies = {}
    self._triggeredEvents = {}
    self._time = 0
    self._idleTime = 0
    self._trapTimerTime = 0
    self._context = Context.Create()

    self:PlaySceneBGM()

    self._moveType = NekoData.BehaviorManager.BM_Game:GetMoveTypeMobileMode()
    if self._moveType == "clickMobileMode" then
        local dialog = DialogManager.GetDialog("dungeon.touchlayer")
        if dialog then
            dialog:GetRootWindow():SetActive(true)
        else
            DialogManager.CreateSingletonDialog("dungeon.touchlayer")
        end
    else
        local dialog = DialogManager.GetDialog("dungeon.rockerdialog")
        if dialog then
            dialog:GetRootWindow():SetActive(true)
        else
            DialogManager.CreateSingletonDialog("dungeon.rockerdialog")
        end
    end
    if self:GetSceneID() ~= 30006 then
        UIInteraction.CreateUIHUD()     --创建UI交互界面
    end

    NPCManager.CreateNpcUI()  --显示npcUI
    -- DialogManager.CreateSingletonDialog("dungeon.backtomenu")

    self._agentActive = true --标记agent是否激活，初始都激活
    self._enabled = true

    LuaNotificationCenter.AddObserver(self, self.OnEnterDungeon, Common.n_EnterDungeon, nil)
    LuaNotificationCenter.AddObserver(self, self.OnActorGridPosUpdate, Common.n_ActorMoved, nil)
    LuaNotificationCenter.AddObserver(self, self.OnMoveTypeChanged, Common.n_MoveTypeChange, nil)
    LuaNotificationCenter.AddObserver(self, self.OnEquipChanged, Common.n_EquipChanged, nil)
    LuaNotificationCenter.AddObserver(self, self.OnTeamHPIsLow, Common.n_TeamHPIsLow, nil)
    LuaNotificationCenter.AddObserver(self, function() self:IsPlayingTimeLine(true) end, Common.n_TimelineStart, nil)
    LuaNotificationCenter.AddObserver(self, function() self:IsPlayingTimeLine(false) end, Common.n_TimelineStop, nil)

    local record = SceneInfoTable:GetRecorder(self:GetSceneID())
    CS.PixelNeko.Lua.NavMeshStaticFunctions.LoadGroundFile(record.mapAssetBundle, record.assetGround)  --step 1
    StateEventTriggerHelper.AddAllAnimationEventListener(self._sceneRef.actor.object, self.OnAnimationEvent, self)

    -- 创建小地图
    -- local miniMapSamllFrameDialog = DialogManager.CreateSingletonDialog("minimap.minimapsmallframedialog") -- 创建小地图外壳
    local assetBundleName, assetName = self:GetSceneXMLAssetBundleAndAssetName()
    NekoData.BehaviorManager.BM_MiniMap:Init(self:GetSceneID(), assetBundleName, assetName, true)
    -- NekoData.BehaviorManager.BM_MiniMap:GenerateMiniMap(true)
    self:SetActorLight()
    self:GetCloudInfo()

end

function TrapController:OnDestroy()
    self._randomItemPos = {}
    self._manaMiniMapIconIDList = {}
    self:StopWalking()
    for _, v in pairs(self._sceneRef.timelineObjects) do
        v:Stop()
    end
    LuaNotificationCenter.PostNotification(Common.n_SceneDestroy, self, self:GetSceneID())
    EventManager.ClearSceneEvents()
    TrapManager.UnInit()
    SwitchManager.DestroySwitch()
    LuaNotificationCenter.RemoveObserver(self)
    TriggerManager.OnSceneChange()
    RandomItemManager.DestroyRandomItems()
    self:HideUI()
    UIInteraction.ClearActButton()
    UIInteraction.DestroyUIHUD()
    NPCManager.DestroyNpcUI()
    CS.PixelNeko.Animation.AnimationHelper.ReleaseAnimationAssets() --释放地宫场景中动态加载的资源
    NekoData.DataManager.DM_NPC:Clear()
    UIInteraction.ClearInteractiveObj()
    CS.PixelNeko.Lua.NavMeshStaticFunctions.ReleaseGroundFile()  --step 3
    -- DialogManager.DestroySingletonDialog("minimap.minimapsmallframedialog")
    for _,v in pairs(self._sceneRef.portals) do
        v:Destroy()
    end
    for _,v in pairs(self._chests or {}) do
        v:Destroy()
    end
    DialogManager.DestroySingletonDialog("dungeon.rockerdialog")
    DialogManager.DestroySingletonDialog("dungeon.touchlayer")
    DialogManager.DestroySingletonDialog("battle.finishexploredialog")
    DialogManager.DestroySingletonDialog("mainline.branchline.branchlinefinishidialog") --todo临时处理线上问题

    self._transactions = nil
    if self._buffManager then
        self._buffManager:Destroy()
        self._buffManager = nil
    end
    for _,v in pairs(self._enemies) do
        v:Destroy()
    end
    self._enemies = {}
    local ChaseDelegates = CS.PixelNeko.P1.Scene.ChaseDelegates
    ChaseDelegates.SetEnterDelegate(nil)
    ChaseDelegates.SetLeaveRadiusDelegate(nil)
    ChaseDelegates.SetLeaveAreaDelegate(nil)
    NekoData.BehaviorManager.BM_MiniMap:OnDestroy()
    self._context:Destroy()
end

function TrapController:SetActorLight()
    local sceneLightConfig = CSceneLightConfig:GetRecorder(self:GetSceneID())

    if sceneLightConfig == nil then
        return
    end
    
    local lightGO = self._sceneRef.actor.light
    
    if lightGO == nil then
        return
    end

    if sceneLightConfig.playerLight == 1 then
        if SceneManager.IsInDay() then
            lightGO:SetActive(false)
        else
            lightGO:SetActive(true)
            local actorLightRecord = CActorLight:GetRecorder(self:GetSceneID())
            
            if actorLightRecord then
                local light = LightStaticFunctions.GetLight(self._sceneRef.actor.light)
                LightStaticFunctions.SetColor(light, actorLightRecord.colorR, actorLightRecord.colorG, actorLightRecord.colorB)
                LightStaticFunctions.SetRange(light, actorLightRecord.range)
                LightStaticFunctions.SetIntensity(light, actorLightRecord.intensity)
            end
        end
    end
end

function TrapController:PlaySceneBGM()
    local v = SceneInfoTable:GetRecorder(self:GetSceneID())
    if self._isDay or (v.bgmNight == 0) then
        LuaAudioManager.PlayBGM(v.bgm)
    else
        LuaAudioManager.PlayBGM(v.bgmNight)
    end
end

function TrapController:OnSceneRootGameObjectActiveChange(active)
    if active then
        self._agentActive = true
        self:ShowUI()
    else
        self._agentActive = false
        self:HideUI()
    end
end

function TrapController:OnNavMeshBuildFinish()
    LuaNotificationCenter.AddObserver(self, self.OnRockerMove, Common.n_RockerMove, nil)
    LuaNotificationCenter.AddObserver(self, self.OnRockerEnd, Common.n_RockerEnd, nil)
    self._randomItemPos = {}
    TrapController.super.OnNavMeshBuildFinish(self)

    ---@type SceneBuffManager
    self._buffManager = BuffManager.Create()
    self._buffManager:Init(self:GetSceneID(), self:GetData("buff") or {})
    
    self:SetBornPosition()
    self:AddTrap()
    self:AddPortals()
    self:AddRandomItems(self:GetData("randomItems") or {})
    local npcList = self:GetData("npcObjects") or {}
    self:AddNPC(npcList)
    self:SetData("npcObjects", nil)

    self._trapStates = self:GetData("trapStates")

    local info = self:GetData("enemies")
    if info then
        self:InitEnemies(info)
    end

    info = self:GetData("modules")
    if info then
        self:InitModules(info)
        self:InitModuleIcon()
        LuaNotificationCenter.AddObserver(self, self.OnModuleProceed, Common.n_StoryBattleProceed, nil)
    end

    self:RestoreSceneObjects()
    
    self:InitChests(self:GetData("chests"))
    
    local dialog = DialogManager.GetDialog("dungeon.dungeonhud")
    if dialog then
        dialog:OnOpenOneChestYeah()
    end
    
    local lastinfo = self:GetData("lastBattleInfo")
    local currinfo = NekoData.BehaviorManager.BM_SEnterDungeon:GetCurBattleInfo()
    if lastinfo and lastinfo.battleid > 0 and ((not currinfo) or currinfo.battleid == 0) then
        local battleid = BeanManager.GetTableByName("dungeonbattle.cdungeonbattleconfig"):GetRecorder(lastinfo.battleid).BattleID
        TriggerManager.OnBattleRewardEnd(nil, {userInfo={battleId = battleid, battleResult = lastinfo.battleResult}})
        local req = LuaNetManager.CreateProtocol("protocol.battle.cbattleendaction")
        req.battleid = lastinfo.battleid
        req:Send()
    end
    
    
    self:AddMapIcon()
    self:SetManaMiniMapIconInOrOutFog()
    if self._moveType == "clickMobileMode" then
        self:SetActorRunning(true)
    end

    local striggleEventIdList = NekoData.BehaviorManager.BM_SEnterDungeon:GetSTriggleEventId()
    for _, id in ipairs(striggleEventIdList) do
        local event = EventManager.RemoveByConfigID(id)
        if event then
            event:Fire()
            if event:IsRepeateEvent() then
                EventManager.AddEvent(StaticEvent.CreateFromConfig(event:GetConfigID()))
            end
        end
    end
    
    local root = EffectFactory.CreateComposedEffect()
    if self._trapStates then
        local list = EffectFactory.CreateEffectList()
        list:AddEffect(SwitchManager.RestoreState(self._trapStates.switches or {}))
        list:AddEffect(TrapManager.RestoreState(self._trapStates.traps or {}))
        root:AddEffect(list)
    end
    self._hintEvents = {}
    root:AddEffect(EffectFactory.CreateCustomEffect(function()
        self:RestoreSwitchHints(self._trapStates.switches or {})
        self:RestoreChestHint(self:GetData("chests"))
        self:AddRangeHint()
    end))

    local reconnect = NekoData.BehaviorManager.BM_SEnterDungeon:GetRestoreEffectInfo()
    local reconnect_id
    if reconnect.id and reconnect.type == 1 then
        reconnect_id = reconnect.id
    end
    root:AddEffect(EffectFactory.CreateCustomEffect(function()
        self:LoadEvents(self:GetData("sceneStates"), reconnect_id)
    end))
    root:AddEffect(EffectFactory.CreateCustomEffect(function()
        if self._transactions and self._transactions.req then
            for _,v in pairs(self._transactions.req) do
                NekoData.BehaviorManager.BM_Dungeon:BeginTransaction(v.eventid, v.type)
            end
        end
    end))
    root:AddEffect(EffectFactory.CreateCustomEffect(function ()
        self:RecoverTransaction()
        self._transactions = {}
    end))
    
    if reconnect.id then
        local effect = EffectFactory.CreateComposedEffect()
        if reconnect.type == 1 then
            effect:AddEffect(EffectFactory.CreateCustomEffect(function()
                local event = EventManager.RemoveByConfigID(reconnect.id)
                print(reconnect.id, event, debug.traceback())
                if event then
                    event:Fire()
                    if event:IsRepeateEvent() then
                        event:AddEffect(EffectFactory.CreateCustomEffect(function()
                            EventManager.RemoveByConfigID(reconnect.id)
                            EventManager.AddEvent(StaticEvent.CreateFromConfig(event:GetConfigID()))
                        end))
                    end
                end
            end))
        elseif reconnect.type == 2 then
            local recorder = BeanManager.GetTableByName("npc.cnpc"):GetRecorder(reconnect.id)
            effect:AddEffect(NPCManager.BuildNPCInteractiveEffect(recorder.effect_id))
        elseif reconnect.type == 3 then
            effect:AddEffect(StaticEvent.CreateInteractiveEffect(reconnect.id))
            local object = self:GetPathResolver():GetSceneObject(reconnect.id):GetObj()
            effect:Bind(object)
        end
        if reconnect.type > 1 and effect then
            effect:AddEffect(EffectFactory.CreateCustomEffect(function ()
                NekoData.BehaviorManager.BM_Dungeon:CommitTransaction(reconnect.id, reconnect.type)
            end))
        end
        if effect then
            root:AddEffect(effect)
        end
    end
    root:Run()

    local record = CTimerSceneConfig:GetRecorder(self._sceneRef:GetSceneID())
    if record then
        self._trapCheckTime = record.time
        self._trapTimerTime = 0
    else
        self._trapCheckTime = nil
    end
end

function TrapController:RestoreSwitchHints(states)    
    local events = SwitchManager.BuildHintEvent(states)
    table.insertto(self._hintEvents, events)
    for _,v in pairs(events) do
        EventManager.AddEvent(v)
    end
end

function TrapController:RestoreChestHint(states)
    for _,v in pairs(self._chests) do
        if not states[v:GetID()] then
            local area = v:GetHintRange()
            if area then
                local event = EventManager.Builder.BuildHintEvent(area, 2, true, 2)
                self._hintEvents[#self._hintEvents + 1] = event
                EventManager.AddEvent(event)
            end
        end
    end
end

function TrapController:AddRangeHint()
    local info = {}
    local cscenerolechatlist = BeanManager.GetTableByName("dialog.cscenerolechatlist")
    for _, i in pairs(cscenerolechatlist:GetAllIds()) do
        local recorder = cscenerolechatlist:GetRecorder(i)
        if recorder.Sceneid == self:GetSceneID() then
            info[recorder.Dialogid] = info[recorder.Dialogid] or string.split(recorder.Zone, ',')
        end
    end
    for i,v in pairs(info) do
        local event = EventManager.Builder.BuildHintEvent({
            x = tonumber(v[1]),
            y = tonumber(v[2]),
            w = tonumber(v[3]),
            h = tonumber(v[4])
        }, i, false, 3)
        self._hintEvents[#self._hintEvents + 1] = event
        EventManager.AddEvent(event)
    end
end

function TrapController:RestoreSceneObjects()
    for _,v in pairs(self:GetData("interactive") or {}) do
        for _,object in pairs(self._sceneRef.statefulsceneobjects) do
            if v.id == object:GetID() then
                object:ToState(v.state - 1):Run()
                break
            end
        end
    end
    
    for _, i in pairs(self:GetData("disabled") or {}) do
        for _, obj in ipairs(self._sceneRef.sceneobjects) do
            if obj.object:GetInteractiveId() == i then
                local effect = StaticEvent.CreateInteractiveEffect(obj.object:GetInteractiveId())
                effect:SetParam("runoninit", true)
                effect:Bind(obj.object:GetObj())
                effect:Run({ init = true })
                obj.object:SetState(1)
                if not obj.object:IsRepeat() then
                    UIInteraction.RemoveSceneInteractiveObj(i)
                end
            end
        end
    end
end

function TrapController:SetBornPosition()
    local pos = self:GetData("bornPosition")
    if pos then
        CS.PixelNeko.Lua.NavMeshStaticFunctions.FlyTo(self._sceneRef.actor.object, pos.x, pos.y)
        CS.PixelNeko.Lua.NavMeshStaticFunctions.SetActorOrientation(self._sceneRef.actor.object, pos.dir)
        self:SetData("bornPosition", nil)
    end
end

function TrapController:IsActive()
    return self._enabled
end

function TrapController:RecoverTransaction()
    for _,v in pairs(self._transactions.res or {}) do
        LuaNotificationCenter.PostNotification(Common.n_DungeonTransactionStart, nil, v)
    end
end

function TrapController:OnDisable()
    LuaNotificationCenter.RemoveObserver(self, Common.n_RockerMove)
    LuaNotificationCenter.RemoveObserver(self, Common.n_RockerEnd)
    self._enabled = false
    self._enableEvent = EventManager.CreateEvent()
    local trigger = TriggerManager.CreateTrigger("battleend", self._enableEvent:GetID())
    self._enableEvent:AddTrigger(trigger:GetType(), trigger)
    self._enableEvent:AddEffect(EffectFactory.CreateCustomEffect(function()
        self:RecoverTransaction()
    end))
    EventManager.AddEvent(self._enableEvent)
    self._transactions = {}
    if self._buffManager then
        self._buffManager:OnDisable()
    end
end

local function fire_event(eventid)
    local event = EventManager.FindByConfigID(eventid)
    if not event then
        return
    end
    if not event:IsRepeateEvent() then
        EventManager.RemoveByConfigID(eventid)
    end
    event:Fire()
end

function TrapController:OnEnable()
    self._enabled = true
    if not self:IsNavMeshReady() then
        return
    end
    
    for _, obj in ipairs(self._sceneRef.sceneobjects) do
        if obj.object:GetState() == 1 then
            local effect = StaticEvent.CreateInteractiveEffect(obj.object:GetInteractiveId())
            for _, v in ipairs(effect) do
                v:SetParam("runoninit", true)
                v:Bind(obj.object:GetObj())
                v:Run({ init = true })
            end
        end
    end
    for _, v in ipairs(self._triggeredEvents) do
        fire_event(v)
    end
    self._triggeredEvents = {}

    for _, n in ipairs(self._removedNpcs or {}) do
        local result = NekoData.DataManager.DM_NPC:DeleteNpcInstanceWithId(n.id)
        if not result then
            LogWarning("snpcdisappear", "there is no npc with id " .. n.id .. " in this scene " .. self._id)
        end
    end
    self._removedNpcs = {}

    local npcList = self:GetData("npcObjects") or {}
    self:AddNPC(npcList)
    self:SetData("npcObjects", nil)
    
    LuaNotificationCenter.AddObserver(self, self.OnRockerMove, Common.n_RockerMove, nil)
    LuaNotificationCenter.AddObserver(self, self.OnRockerEnd, Common.n_RockerEnd, nil)
end

function TrapController:OnSTriggleSuccess(eventid)
    if self._enabled then
        fire_event(eventid)
    else
        self._triggeredEvents[#self._triggeredEvents + 1] = eventid 
    end
end

function TrapController:OnSNpcDisappear(npcs)
    self._removedNpcs = self._removedNpcs or {}
    for _, n in ipairs(npcs) do
        self._removedNpcs[#self._removedNpcs + 1] = n
    end
end

function TrapController:OnTransaction(value, kind)
    if not self._transactions.res then
        LuaNotificationCenter.PostNotification(Common.n_DungeonTransactionStart, nil, {id=value, type=kind})
    else
        table.insert(self._transactions.res, {id=value, type=kind})
    end
end

function TrapController:HideUI()
    NPCManager.HideNpcUI()
    UIInteraction.HideInteractiveUI()
    UIInteraction.HideUIHUD()
    -- DialogManager.DestroySingletonDialog("dungeon.backtomenu")
    local dialog = DialogManager.GetDialog("dungeon.rockerdialog")
    if dialog then
        dialog:GetRootWindow():SetActive(false)
    end
    dialog = DialogManager.GetDialog("dungeon.touchlayer")
    if dialog then
        dialog:GetRootWindow():SetActive(false)
    end
end

function TrapController:ShowUI()
    NPCManager.ShowNpcUI()  --重新显示NPC UI
    self:OnMoveTypeChanged()
    UIInteraction.ShowUIHUD()
    UIInteraction.ShowInteractiveUI()
    -- DialogManager.CreateSingletonDialog("dungeon.backtomenu")
end

function TrapController:OnEquipChanged(notification)
    self:SetManaMiniMapIconInOrOutFog()
end

-- [RW] ускорение ведьмы из веб-панели: сервер присылает множитель в senterdungeon.buffs[990001] (150 = x1.5).
-- Ускорение только пока ведьмой управляет игрок; при остановке (StopWalking: катсцены, порталы, лёд, бои) скорость обычная.
local RW_SPEED_KEY = 990001
local RwNav = CS.PixelNeko.Lua.NavMeshStaticFunctions

function TrapController:RwSpeedUp()
    local buffs = NekoData.BehaviorManager.BM_SEnterDungeon:GetBuffs()
    local percent = buffs and tonumber(buffs[RW_SPEED_KEY])
    if not percent or percent <= 100 or self._maxOffset == 0.5 then
        return
    end
    local actor = self._sceneRef.actor.object
    local current = RwNav.GetSpeed(actor)
    if self._rwFast and math.abs(current - self._rwFast) < 0.01 then
        return  -- уже ускорена
    end
    if not self._rwNormal then
        self._rwNormal = current
    end
    if math.abs(current - self._rwNormal) < 0.01 or (current >= 0.8 and current <= 1) then
        self._rwBase = current
        self._rwFast = current * percent / 100
        RwNav.SetSpeed(actor, self._rwFast)
    end
end

function TrapController:RwSpeedNormal()
    if self._rwFast then
        local actor = self._sceneRef.actor.object
        if math.abs(RwNav.GetSpeed(actor) - self._rwFast) < 0.01 then
            RwNav.SetSpeed(actor, self._rwBase)
        end
    end
end

function TrapController:RwOnTimeline()
    pcall(self.RwSpeedNormal, self)
end

function TrapController:StopWalking()
    if self._enabled then
        self:RwSpeedNormal()
        CS.PixelNeko.Lua.NavMeshStaticFunctions.StopWalking(self._sceneRef.actor.object)
    end
end

function TrapController:MoveTowards(x, y, offset)
    self:RwSpeedUp()
    CS.PixelNeko.Lua.NavMeshStaticFunctions.MoveTowards(self._sceneRef.actor.object, x, y, math.min(self._maxOffset or 1, offset))
end

function TrapController:OnMouseButtonDown(x, y)
    self:RwSpeedUp()
    CS.PixelNeko.Lua.NavMeshStaticFunctions.MoveToScreenPos(self._sceneRef.actor.object, x, y)
    self._sceneRef.actor.animator:Play("Blend Tree")
end

function TrapController:OnRockerMove(notification)
    local axisVector = notification.userInfo.axisVector
    if notification.userInfo.axisOffset > 0.01 then
        self:MoveTowards(axisVector.x, axisVector.y, notification.userInfo.axisOffset)
    end
    self._sceneRef.actor.animator:Play("Blend Tree")
end

function TrapController:OnEnterDungeon()
    if self:IsNavMeshReady() then
        self:StopWalking()
    end
end

function TrapController:OnRockerEnd(notification)
    self:StopWalking()
end

function TrapController:LoadEvents(info, reconnect)
    self._transactions = self._transactions or {req={}, res={}}
    EventManager.LoadSceneEvents(self._sceneRef:GetSceneID(), info, reconnect)
    local recorder = BeanManager.GetTableByName("event.ceventconfig")
    for _, i in pairs(recorder:GetAllIds()) do
        local record = recorder:GetRecorder(i)
        if record.scene == self:GetSceneID() then
            if record.isShowMinimapIcon == 1 then
                local event = EventManager.FindByConfigID(i)
                if event then
                    local pos = event:GetMinimapPosition()
                    assert(pos, "no pos config found for event " .. i)
                    local id = NekoData.BehaviorManager.BM_MiniMap:AddObject(event:GetMinimapIcon(), pos.y, pos.x, true)
                    event:AddEffect(EffectFactory.CreateCustomEffect(function()
                        NekoData.BehaviorManager.BM_MiniMap:RemoveObject(id)
                    end))
                end
            end
        end
    end
end

function TrapController:InitModules(info)
    ---@type StoryBattle[]
    self._modules = self._modules or {}
    local recorder = BeanManager.GetTableByName("event.ceventbattleconfig")
    local StoryBattle = require("logic.scene.luaevent.templates.storybattle")
    for _,i in pairs(recorder:GetAllIds()) do
        local record = recorder:GetRecorder(i)
        if tonumber(record.scene) == self:GetSceneID() then
            ---@type StoryBattle
            self._modules[i] = StoryBattle.Create(i)
            self._modules[i]:Init(info[i] or 0)
        end
    end
end

function TrapController:LoadModules(info)
    for k,v in pairs(info) do
        if k ~= 0 then
            self._modules[k]:Load(v)
        end
    end
end

function TrapController:InitModuleIcon()
    self._moduleIcons = self._moduleIcons or {}
    for id, module in pairs(self._modules) do
        if module:ShowInMinimap() then
            local pos = module:GetMinimapPosition()
            self._moduleIcons[id] = NekoData.BehaviorManager.BM_MiniMap:AddObject(module:GetMinimapIcon(), pos.y, pos.x, true)
        end
    end
end

function TrapController:OnModuleProceed(notification)
    local id = notification.userInfo
    local module = self._modules[id]
    if module and not module:ShowInMinimap() then
        NekoData.BehaviorManager.BM_MiniMap:RemoveObject(self._moduleIcons[id])
        self._moduleIcons[id] = nil
    end
end

function TrapController:AddTrap()
    TrapManager.OnSceneLoaded(self:GetSceneID())
    SwitchManager.OnSceneLoaded(self:GetSceneID())
    local recorder = BeanManager.GetTableByName("trap.ctrapsceneconfig")
    local traps = require("data.dungeondata.trap.cswitchconfig")
    local combinations = {}
    local promptConditions = {}
    for _, i in ipairs(recorder:GetAllIds()) do
        local record = recorder:GetRecorder(i)
        if record.sceneid == self:GetSceneID() then
            for _, v in pairs(traps[i]()) do
                combinations[#combinations + 1] = v
                promptConditions[#promptConditions + 1] = {
                    promptCondition = record.promptCondition,
                    priority = record.priority,
                    promptEffect = record.promptEffect
                }
            end
        end
    end

    local ctrapiconconfig = BeanManager.GetTableByName("trap.ctrapiconconfig")
    for _, v in pairs(combinations) do
        local switch = SwitchManager.GetSwitch(v:GetInstanceID(), v:GetID())
        if switch and switch:GetPath() ~= "-1" then
            local record = ctrapiconconfig:GetRecorder(switch:GetType())
            if record.display == 1 then
                local x, y, z = CS.PixelNeko.Lua.TransformStaticFunctions.GetPosition(v:GetObject())
                print("add switch to minimap", z / -0.56, x / 0.4, x, z)
                NekoData.BehaviorManager.BM_MiniMap:AddObject(record.imageId, math.floor(z / -0.56 + 0.5), math.floor(x / 0.4 + 0.5))
            end
        end
    end

    local TrapConditionTriggers = require('data.dungeondata.trap.ctrapconditionconfig')
    local TrapConditionEffects = require("data.dungeondata.trap.ctrapconditioneffectconfig")
    for index, v in pairs(promptConditions) do
        local event = EventManager.CreateEvent(true)
        if TrapConditionTriggers[v.promptCondition] then
            local trigger = TrapConditionTriggers[v.promptCondition](event:GetID())
            event:AddTrigger('trapopen', trigger)
            local effect = EffectFactory.CreateCustomEffect(function ()
                local dialog = DialogManager.GetDialog("dungeon.dungeonhud")
                if dialog then
                    dialog:ShowAndSetHelpBtn(TrapConditionEffects[v.promptEffect]())
                end
            end)
            event:AddEffect(effect)
            EventManager.AddEvent(event)
        end
    end
end

function TrapController:GetTraps()
    return self._sceneRef.trap
end

function TrapController:GetSwitches()
    return self._sceneRef.switch
end

function TrapController:GetSceneObjects()
    return self._sceneRef.sceneobjects
end

function TrapController:GetObjects()
    return self._sceneRef.objects
end

function TrapController:OnTrapDamage()
    CS.PixelNeko.Animation.AnimationHelper.PlayAnimation(self._sceneRef.actor.object, "Map_Attacked")
end

function TrapController:AddPortals()
    for _,v in pairs(self._sceneRef.portals) do
        v:Init()
    end
    for _,v in pairs(self._sceneRef.portals) do
        v:Activate()
    end
end

function TrapController:GetPortals()
    return self._sceneRef.portals
end

function TrapController:GetPortal(id)
    for _,v in pairs(self._sceneRef.portals) do
        if v:GetID() == id then
            return v
        end
    end
end

function TrapController:RemovePortal(id)
    for k,v in pairs(self._sceneRef.portals) do
        v:Destroy()
        self._sceneRef.portals[k] = nil
    end
end

local function add_patrol_points(object, battlecfg)
    local cmonstermoveroute = BeanManager.GetTableByName("dungeonbattle.cmonstermoveroute")
    local xs = {}
    local ys = {}
    local speed = {}
    local wait = {}
    local initial = string.split(battlecfg.Situation, ',')
    for _, lineid in ipairs(string.split(battlecfg.Lineid, ',')) do
        local id = tonumber(lineid)
        if id ~= 0 then
            local record = cmonstermoveroute:GetRecorder(id)
            for i, pt in ipairs(record.RouteID) do
                local ns = string.split(pt, ',')
                xs[#xs + 1] = tonumber(ns[1])
                ys[#ys + 1] = tonumber(ns[2])
                speed[#speed + 1] = tonumber(record.speed[i])
                wait[#wait + 1] = record.time[i] / 1000
            end
            xs[#xs + 1] = tonumber(initial[1])
            ys[#ys + 1] = tonumber(initial[2])
            speed[#speed + 1] = tonumber(record.return_speed)
            wait[#wait + 1] = record.return_time / 1000
        end
    end
    if #xs ~= 0 then
        TrapHelper.AddPatrolPoints(object, xs, ys, speed, wait)
        TrapHelper.StartPatrol(object)
    end
end

function TrapController:InitEnemies(info, no_check_scene, callback)
    self._enemies = {}
    self._enemypos = {}
    local cdungeonbattleconfig = BeanManager.GetTableByName("dungeonbattle.cdungeonbattleconfig")
    for i, v in pairs(info) do
        local battlecfg = cdungeonbattleconfig:GetRecorder(v.id)
        if battlecfg.Isimportant == 0 then
            assert(battlecfg.Sceneid == self:GetSceneID() or no_check_scene, v.id .. " scene config wrong")
            ---@type Monster
            local monster = Monster.Create(v.id)
            monster:BuildObject({x=v.x, y=v.z}, self._sceneRef:GetRootGameObject())
            monster:Activate()
            monster:SetTarget(self._sceneRef.actor.object)

            self._enemies[v.id] = monster
            self._enemypos[v.id] = {}
        end
    end
    local ChaseDelegates = CS.PixelNeko.P1.Scene.ChaseDelegates
    ChaseDelegates.SetEnterDelegate(function (id) 
        self:OnEnterChaseRadius(id)
    end)
    ChaseDelegates.SetLeaveRadiusDelegate(function (id)
        self:OnLeaveChaseRadius(id)
    end)
    ChaseDelegates.SetLeaveAreaDelegate(function (id)
        self:OnLeaveChaseArea(id)
    end)
end

function TrapController:InitChests(state)
    ---@type Chest[]
    self._chests = {}
    local recorder = BeanManager.GetTableByName("sceneinteractive.cboxconfig")
    for _, i in pairs(recorder:GetAllIds()) do
        local record = recorder:GetRecorder(i)
        if record.SceneID == self:GetSceneID() then
            local pos = string.split(record.position, ',')
            local x = tonumber(pos[1]) * 0.4
            local y = tonumber(pos[2]) * -0.56
            local object = TrapHelper.CreateObject(record.assetBundle, record.assetName, x, 0, y, self._sceneRef:GetRootGameObject())
            local chest = Chest.Create(i, object)
            if state[i] then
                chest:RestoreState()    -- 开启过
            else
                chest:Activate()
            end
            self._chests[#self._chests + 1] = chest
        end
    end
end

function TrapController:GetCameraFollowPoint()
    return self._sceneRef.actor.camerafollow
end

function TrapController:OnAnimationEvent(floatValue, intValue, stringValue, obj, clipName)
    if stringValue == "GroundType" then
        if AudioManager.GetSoundNumPlayWithCollider(self._sceneRef.actor.object) == 0 then -- 判断是否是地宫中
            local x, y = NekoData.BehaviorManager.BM_Dungeon:GetActorGridPosition()
            local selector = CS.PixelNeko.Lua.NavMeshStaticFunctions.GetGroundMaterial(x, y)    --step 2
            AudioManager.PlayAudioWithSelector(stringValue, selector, intValue)
            
            if selector == "snow" then -- 假设 1 是雪地
                if self._stepID == 0 then
                    self._stepID = 1
                    local stepEffectLeft = PrefabLoader.LoadAndInstantiatePrefab(self._stepEffectAssetBundleName, self._stepEffectAssetName)
                    TransformStaticFunctions.SetParent(stepEffectLeft.transform, self._sceneRef:GetRootGameObject().transform, false)
                    TransformStaticFunctions.SetPosition(stepEffectLeft, TransformStaticFunctions.GetPosition(self._sceneRef.actor.leftStep))
                    TransformStaticFunctions.SetWorldEuler(stepEffectLeft, TransformStaticFunctions.GetWorldEuler(self._sceneRef.actor.leftStep))
                else
                    self._stepID = 0
                    local stepEffectRight = PrefabLoader.LoadAndInstantiatePrefab(self._stepEffectAssetBundleName, self._stepEffectAssetName)
                    TransformStaticFunctions.SetParent(stepEffectRight.transform, self._sceneRef:GetRootGameObject().transform, false)
                    TransformStaticFunctions.SetPosition(stepEffectRight, TransformStaticFunctions.GetPosition(self._sceneRef.actor.rightStep))
                    TransformStaticFunctions.SetWorldEuler(stepEffectRight, TransformStaticFunctions.GetWorldEuler(self._sceneRef.actor.rightStep))
                end
            end
        end
    elseif stringValue == "GroundTypeOnlyStep" then
        if AudioManager.GetSoundNumPlayWithCollider(self._sceneRef.actor.object) == 0 then -- 判断是否是地宫中
            local x, y = NekoData.BehaviorManager.BM_Dungeon:GetActorGridPosition()
            local selector = CS.PixelNeko.Lua.NavMeshStaticFunctions.GetGroundMaterial(x, y)    --step 2
                
            if selector == "snow" then -- 假设 1 是雪地
                if self._stepID == 0 then
                    self._stepID = 1
                    local stepEffectLeft = PrefabLoader.LoadAndInstantiatePrefab(self._stepEffectAssetBundleName, self._stepEffectAssetName)
                    TransformStaticFunctions.SetParent(stepEffectLeft.transform, self._sceneRef:GetRootGameObject().transform, false)
                    TransformStaticFunctions.SetPosition(stepEffectLeft, TransformStaticFunctions.GetPosition(self._sceneRef.actor.leftStep))
                    TransformStaticFunctions.SetWorldEuler(stepEffectLeft, TransformStaticFunctions.GetWorldEuler(self._sceneRef.actor.leftStep))
                else
                    self._stepID = 0
                    local stepEffectRight = PrefabLoader.LoadAndInstantiatePrefab(self._stepEffectAssetBundleName, self._stepEffectAssetName)
                    TransformStaticFunctions.SetParent(stepEffectRight.transform, self._sceneRef:GetRootGameObject().transform, false)
                    TransformStaticFunctions.SetPosition(stepEffectRight, TransformStaticFunctions.GetPosition(self._sceneRef.actor.rightStep))
                    TransformStaticFunctions.SetWorldEuler(stepEffectRight, TransformStaticFunctions.GetWorldEuler(self._sceneRef.actor.rightStep))
                end
            end
        end
    end
    -- if AudioManager.GetSoundNumPlayWithCollider(self._sceneRef.actor.object) == 0 then
    --     local x, y = NekoData.BehaviorManager.BM_Dungeon:GetActorGridPosition()
    --     local selector = CS.PixelNeko.Lua.NavMeshStaticFunctions.GetGroundMaterial(x, y)    --step 2
    --     if clipName == "WalkLeft" or clipName == "WalkRight" or clipName == "WalkUp" or clipName == "WalkDown" or clipName == "WalkDL" or clipName == "WalkDR" or clipName == "WalkUL" or clipName == "WalkUR" or clipName == "RunLeft" or clipName == "RunRight" or clipName == "RunUp" or clipName == "RunDown" or clipName == "RunDL" or clipName == "RunDR" or clipName == "RunUL" or clipName == "RunUR" or clipName == "RunLeftHat" then
    --         AudioManager.PlayAudioWithSelector(stringValue, selector, intValue)
    --     end
    -- end
end

local function RandomPosFunction(self, rx, ry, x, z)
    if self._randomItemPos[x][z] then
        local flag = true
        while flag do
            rx = math.random()
            ry = math.random()
            flag = false
            for _, rr in pairs(self._randomItemPos[x][z]) do
                if rr.x == rx and rr.z == ry then
                    --若已存在该位置偏移重新随机
                    flag = true
                    break
                end
            end
        end
        self._randomItemPos[x][z][#self._randomItemPos[x][z] + 1] = { x = rx, z = ry }
    else
        self._randomItemPos[x][z] = {}
        self._randomItemPos[x][z][1] = { x = rx, z = ry }
    end
    local gx, gy
    if self._randomItemPos[x][z][#self._randomItemPos[x][z]].x > 0.5 then
        --大于0.5向左偏移
        gx = (x - self._randomItemPos[x][z][#self._randomItemPos[x][z]].x + 0.5)
        if self._randomItemPos[x][z][#self._randomItemPos[x][z]].z > 0.5 then
            --大于0.5向上偏移
            gy = (z - self._randomItemPos[x][z][#self._randomItemPos[x][z]].z + 0.5)
        else
            --小于0.5向下偏移
            gy = (z + self._randomItemPos[x][z][#self._randomItemPos[x][z]].z)
        end
    else
        --小于0.5向右偏移
        gx = (x + self._randomItemPos[x][z][#self._randomItemPos[x][z]].x)
        if self._randomItemPos[x][z][#self._randomItemPos[x][z]].z > 0.5 then
            gy = (z - self._randomItemPos[x][z][#self._randomItemPos[x][z]].z + 0.5)
        else
            gy = (z + self._randomItemPos[x][z][#self._randomItemPos[x][z]].z)
        end
    end
    return gx, gy
end

function TrapController:AddRandomItems(items)
    for _, v in pairs(items) do
        local cfg = CSceneRandomreward:GetRecorder(v.id)
        local type = cfg.type
        if type ~= RandomItemManager.Type.Mana or v.status ~= 1 then
            if type == RandomItemManager.Type.RecoverShrine or type == RandomItemManager.Type.ManaCollector then
                CS.PixelNeko.Lua.NavMeshStaticFunctions.AddBlockingPoint(self._sceneRef.builder, v.x, v.z, tonumber(cfg.crashCubeWidth), tonumber(cfg.crashCubeHeight))
            end
            self._randomItemPos[v.x] = self._randomItemPos[v.x] or {}
            local rx, ry = 0, 0
            local gx, gy = RandomPosFunction(self, rx, ry, v.x, v.z)
            local record = CSceneRandomreward:GetRecorder(v.id)
            local object = CS.PixelNeko.P1.Scene.TrapHelper.CreateObject(record.assetBundle, record.assetName, gx * 0.4, 0, gy * -0.56, self._sceneRef:GetRootGameObject())
            local item = RandomItemManager.CreateRandomItem(v, self._context)
            if item then
                item:Bind(object)
                item:Activate()
            end
        end
    end
end

function TrapController:AddRandomItemsRandomly(items, parentX, parentY)
    local keys = {}
    for _, v in pairs(items) do
        local cfg = CSceneRandomreward:GetRecorder(v.id)
        local type = cfg.type
        if type == RandomItemManager.Type.RecoverShrine or type == RandomItemManager.Type.ManaCollector then
            CS.PixelNeko.Lua.NavMeshStaticFunctions.AddBlockingPoint(self._sceneRef.builder, v.x, v.z, tonumber(cfg.crashCubeWidth), tonumber(cfg.crashCubeHeight))
        end
        self._randomItemPos[v.x] = self._randomItemPos[v.x] or {}
        local rx = math.random()
        local ry = math.random()
        local gx, gy = RandomPosFunction(self, rx, ry, v.x, v.z)    --客户端随机位置
        local record = CSceneRandomreward:GetRecorder(v.id)
        local object
        if type == RandomItemManager.Type.Mana then
            --随机物品玛那
            if parentX and parentY then
                --有生成点
                object = CS.PixelNeko.P1.Scene.TrapHelper.CreateObject(record.assetBundle, record.assetName, parentX * 0.4, 0, parentY * -0.56, self._sceneRef:GetRootGameObject())
                --位移效果
                local manaMoveEffect = EffectFactory.CreateMoveToWorldPosEffect(nil, 1.5, gx * 0.4, 0, gy * -0.56, false)
                manaMoveEffect:Bind(object)
                manaMoveEffect:Run()
            else
                object = CS.PixelNeko.P1.Scene.TrapHelper.CreateObject(record.assetBundle, record.assetName, gx * 0.4, 0, gy * -0.56, self._sceneRef:GetRootGameObject())
            end
            local rItem = RandomItemManager.CreateRandomItem(v)
            if rItem then
                rItem:Bind(object)
                --NekoData.BehaviorManager.BM_Dungeon:OnRandomItemPick(rItem:GetKey())
                keys[#keys + 1] = rItem:GetKey()
            end
        else
            object = CS.PixelNeko.P1.Scene.TrapHelper.CreateObject(record.assetBundle, record.assetName, gx * 0.4, 0, gy * -0.56, self._sceneRef:GetRootGameObject())
            local rItem = RandomItemManager.CreateRandomItem(v)
            if rItem then
                rItem:Bind(object)
                rItem:Activate(gx * 0.4, gy * -0.56)
            end
        end
    end
    if #keys ~= 0 then
        NekoData.BehaviorManager.BM_Dungeon:OnManaPick(keys)
    end
end

function TrapController:Update(deltaTime, unscaleDeltaTime)
    if not self:IsNavMeshReady() then return end
    
    NekoData.BehaviorManager.BM_MiniMap:OnUpdate(deltaTime, unscaleDeltaTime)

    for i,v in pairs(self._enemies) do
        if v:CanPatrol() or v:CanChase() then
            local x, y = v:GetGridPos()
            if self._enemypos[i].x ~= x or self._enemypos[i].y ~= y then
                NekoData.BehaviorManager.BM_MiniMap:MoveObject(v:GetMinimapID(), y, x)
                self._enemypos[i].x = x 
                self._enemypos[i].y = y
            end
        end
    end

    if self._cloudRecord then
        self:UpdateCloud(deltaTime)
    end
    local witchSkin = NekoData.BehaviorManager.BM_AllRoles:GetRoleById(1):GetDefaultFashion() 
    if witchSkin == 900111 then --主角戴墨镜时装
        self:SetGlassAnimator(deltaTime)
    end
    if self._buffManager then
        self._buffManager:OnUpdate(deltaTime)
    end
    if self._trapCheckTime then
        self:TrapTimer(deltaTime)
    end
end

function TrapController:OnActorGridPosUpdate()
    local x, y = NekoData.BehaviorManager.BM_Dungeon:GetActorGridPosition()
    local prevx, prevy = NekoData.BehaviorManager.BM_Dungeon:GetActorPrevGridPos()
    if x ~= prevx or y ~= prevy then
        local req = LuaNetManager.CreateProtocol("protocol.battle.crolemove")
        req.position.x = x
        req.position.y = y
        req.sceneid = self:GetSceneID()
        req:Send()
        LogInfoFormat("dungeon", "actor move to (%s, %s)", x, y)

        local enemies = {}
        local ids = {}
        for i,v in pairs(self._enemies) do
            if v:CanPatrol() or v:CanChase() then
                enemies[#enemies + 1] = v:GetObject()
                ids[#ids + 1] = i
            end
        end
        if #ids ~= 0 then
            req = LuaNetManager.CreateProtocol("protocol.battle.cmonstermove")
            local xs, ys = TrapHelper.CurrentPatrolPositions(enemies)
            for i, id in ipairs(ids) do
                local pt = LuaNetManager.CreateBean("protocol.battle.point")
                pt.x = math.tointeger(math.floor(xs[i - 1] * 1000 + 0.5))
                pt.y = math.tointeger(math.floor(ys[i - 1] * 1000 + 0.5))
                req.monsters[id] = pt
            end
            req.sceneid = self:GetSceneID()
            req:Send()
        end
    end
end

function TrapController:AddMapIcon()
    local recorder = BeanManager.GetTableByName("scene.cscenejump")
    local entrance = {}
    for _, id in pairs(recorder:GetAllIds()) do
        local record = recorder:GetRecorder(id)
        for i, v in pairs(record.aimSceneID) do
            if v == self:GetSceneID() then
                if not entrance[record.aimPosition[i]] then
                    local area = string.split(record.aimPosition[i], ",")
                    print("add entrance to map", tonumber(area[2]), tonumber(area[1]))
                    NekoData.BehaviorManager.BM_MiniMap:AddObject(10, tonumber(area[2]), tonumber(area[1]))
                end
            end
        end
    end
    local record = recorder:GetRecorder(self:GetSceneID())
    if record then
        for i, v in pairs(record.exitSituation) do
            if record.isShowInMap[i] == 1 then
                local area = string.split(v, ',')
                print("add exit to map", tonumber(area[2]), tonumber(area[1]))
                NekoData.BehaviorManager.BM_MiniMap:AddObject(8, tonumber(area[2]), tonumber(area[1]))
            end
        end
    end

    local manaPosList = RandomItemManager.GetRandomItemPosListByType(RandomItemManager.Type.ManaCollector)
    
    for k, v in pairs(manaPosList) do
        local manaIconID = NekoData.BehaviorManager.BM_MiniMap:AddObject(11, v.y, v.x, true)

        if manaIconID >= 0 then
            self._manaMiniMapIconIDList[v.key] = manaIconID
        end
    end
end

function TrapController:RemoveMapIcon(type, key)
    if type == RandomItemManager.Type.ManaCollector then
        local icon = self._manaMiniMapIconIDList[key]
        NekoData.BehaviorManager.BM_MiniMap:RemoveObject(icon)
        self._manaMiniMapIconIDList[key] = nil
        print("remove icon", icon, key, debug.traceback())
    end
end

function TrapController:AddNPC(npcList)
    local controller = SceneManager.GetSceneControllerByLoadType(SceneManager.LoadType.CommonDungeon)
    for _, v in pairs(npcList) do
        local position = { x = v.x, y = v.z }
        local npcIns = NpcObj.Create(v.id, controller:GetSceneID(), position)
        local success = NekoData.DataManager.DM_NPC:SetNpcInstance(npcIns)
        if success then
            npcIns:AddEvent()
        end
        if v.state == 0 then -- 未访问
            if npcIns:ShouldShowBubble() then
                npcIns:AddSimpleBubble()
            end
        elseif v.state == 1 then -- 效果执行中
        elseif v.state == 2 then -- 效果已完成
            local id = BeanManager.GetTableByName("npc.cnpc"):GetRecorder(v.id).effect_id
            if id ~= 0 then
                local effect = StaticEvent.CreateNPCEffect(id)
                effect:SetParam("runoninit", true)
                effect:Run({init=true})
            end
        end
    end
end

function TrapController:SetManaMiniMapIconInOrOutFog()
    local hasSkill = EquipSkillUtil.HasEquipSkill(20046)
    -- LogError("minimap", hasSkill)
    local result = not hasSkill
    local bm_miniMap = NekoData.BehaviorManager.BM_MiniMap
    
    for k, v in pairs(self._manaMiniMapIconIDList) do
        bm_miniMap:SetObjectInOrOutFog(v, result)
    end
end

--区间探索结束后，弹出奖励界面 顺序是 首次通关奖励界面，探索结算界面
function TrapController:OpenAccountDialogWhenCompleteZone()
    self.accountDialogKey = {} --[1]主线通关奖励界面[2]主线战利品展示界面[3]支线通关奖励界面
    local firstAward = NekoData.BehaviorManager.BM_Game:GetFirstAwardFromDungeon()
    local nextFloorId= NekoData.BehaviorManager.BM_Game:GetNextFloorId()
    local dialog = nil
    if nextFloorId < 5000 then --主线
        if #firstAward ~= 0 then   --有通关奖励    judge2
            dialog = DialogManager.CreateSingletonDialog("dungeon.dungeonfirstawarddialog")
            if dialog then
                self.accountDialogKey[1] = dialog._dialogKey
            else    --通关奖励显示失败直接显示战利品界面
                dialog = DialogManager.CreateSingletonDialog("dungeon.dungeonaccountdialog")
                if dialog then
                    self.accountDialogKey[2] = dialog._dialogKey
                end    
            end
        else    --无通关奖励直接展示战利品界面
            dialog = DialogManager.CreateSingletonDialog("dungeon.dungeonaccountdialog")
            if dialog then
                self.accountDialogKey[2] = dialog._dialogKey
            end
        end
    else    --支线
        dialog = DialogManager.CreateSingletonDialog("mainline.branchline.branchlinefinishidialog")
        if dialog then
            self.accountDialogKey[3] = dialog._dialogKey
        end
    end

    if dialog then
        LuaNotificationCenter.AddObserver(self, self.OnAccountDialogDestroy, Common.n_DialogWillDestroy, nil)
    end
end

function TrapController:OnAccountDialogDestroy(notification)
    local key = notification.userInfo._dialogKey
    if self.accountDialogKey[1] and key == self.accountDialogKey[1] then
        local dialog = DialogManager.CreateSingletonDialog("dungeon.dungeonaccountdialog")
        if dialog then
            self.accountDialogKey[2] = dialog._dialogKey
        end
    elseif self.accountDialogKey[2] and key == self.accountDialogKey[2] then
        local curFloorId = NekoData.BehaviorManager.BM_Game:GetCurPassZoneId()
        local nextFloorId = NekoData.BehaviorManager.BM_Game:GetNextFloorId()
        local list = NekoData.BehaviorManager.BM_Game:GetDungeonList()
        local data
        for key,world in pairs(list) do
            for _, floor in ipairs(world.floorDetail) do
                if nextFloorId == floor.floor then
                    data = world
                    break
                end
            end
        end

        if not data then return end
        local firstPass = #NekoData.BehaviorManager.BM_Game:GetFirstAwardFromDungeon() > 0
        if firstPass and NekoData.BehaviorManager.BM_Game:GetFloorIsNeedToBack(curFloorId) then
            local effect = EffectFactory.CreateJumpBackEffect()
            effect:Run()
            EffectFactory.CreateThawEffect():Run()
        else
            local three = {data = {}, curZone = nil}
            three.curZone = data.curZone
            three.worldId = data.worldId
            three.clearZones = data.clearZones
            three.totalZones = data.totalZones
            three.isReceived = data.isReceived
            for _, d in ipairs(data.floorDetail) do
                local temp = {}
                temp.id = d.floor
                temp.spirit = d.spirit
                temp.firstGet = d.firstGet
                temp.isReceived = d.isReceived
                temp.openedBoxes = d.openedBoxes
                temp.totalBoxes = d.totalBoxes
                temp.checkPointOpenBoxex = d.checkPointOpenBoxex
                temp.checkPointTotalBoxes = d.checkPointTotalBoxes
                temp.autoExplore = d.autoExplore
                temp.smallPoint = d.smallPoint
                table.insert(three.data, temp)
            end
            table.sort(three.data, function(a, b)
                return a.id < b.id
            end)
            DialogManager.CreateSingletonDialog("dungeon.dungeonnextfloordialog"):SetData(three, curFloorId, firstPass)
        end

        LuaNotificationCenter.RemoveObserver(self)
    elseif self.accountDialogKey[3] and key == self.accountDialogKey[3] then 
        local nextFloorId= NekoData.BehaviorManager.BM_Game:GetNextFloorId()
        local list = NekoData.BehaviorManager.BM_Game:GetBranchLineList()
        local data = {}
        for worldId, world in pairs(list) do
            for id, _ in pairs(world.questInfo) do
                if nextFloorId == id then
                    data.chapterId = worldId
                    break
                end
            end
        end
        
        if not data.chapterId then return end
        DialogManager.CreateSingletonDialog("dungeon.branchlinenextfloordialog"):Init(data)
        LuaNotificationCenter.RemoveObserver(self)
    end
end

function TrapController:OnMoveTypeChanged(notification)
    self._moveType = NekoData.BehaviorManager.BM_Game:GetMoveTypeMobileMode()
    if self._moveType == "clickMobileMode" then
        local dialog = DialogManager.GetDialog("dungeon.touchlayer")
        if dialog then
            dialog:GetRootWindow():SetActive(true)
        else
            DialogManager.CreateSingletonDialog("dungeon.touchlayer")
        end
        DialogManager.DestroySingletonDialog("dungeon.rockerdialog")
        self:SetActorRunning(true)
    else
        local dialog = DialogManager.GetDialog("dungeon.rockerdialog")
        if dialog then
            dialog:GetRootWindow():SetActive(true)
        else
            DialogManager.CreateSingletonDialog("dungeon.rockerdialog")
        end
        DialogManager.DestroySingletonDialog("dungeon.touchlayer")
    end
end

function TrapController:SetActorRunning(flag)
    CS.PixelNeko.Lua.NavMeshStaticFunctions.SetRunning(self._sceneRef.actor.object, flag)  -- 点击跑动
    if flag then
        self._maxOffset = 1
    else
        self._maxOffset = 0.5
    end
end

function TrapController:OnTeamHPIsLow()
    NekoData.BehaviorManager.BM_Message:SendMessageById(100030) --队伍状态差提示
end

function TrapController:BeginTransaction(eventid, type)
    print(eventid, type, self._transactions.req, debug.traceback())
    if self._transactions.req then
        self._transactions.req[#self._transactions.req + 1] = {eventid=eventid, type=type}
        print("begin transaction in", debug.traceback())
    else
        NekoData.BehaviorManager.BM_Dungeon:BeginTransaction(eventid, type)
    end
end

function TrapController:PlayPortalTimeline(portal)
    local args = {
        Actor = self._sceneRef.actor.object,
        Transmit = portal
    }
    if not self._portalTimeline then
        self._portalTimeline = PrefabLoader.LoadAndInstantiatePrefab("sceneobjects/base.storyprefabs.assetbundle", "Transmit")
        self._portalTimelineDirector = self._portalTimeline:GetComponent("PlayableDirector")
    end
    CS.PixelNeko.P1.TimeLine.TimelineManager.PlayTimelineBindObjectDynamically(self._portalTimeline, args)
end

function TrapController:GetPortalTimelineDirector()
    return self._portalTimelineDirector
end

function TrapController:GetCloudInfo()
    local record = CSceneFloatObjsConfig:GetRecorder(self:GetSceneID())
    if record then
        self._cloudRecord = {}
        self._cloudRecord.objList = {}
        for i,v in ipairs(record.objList) do
            table.insert(self._cloudRecord.objList, tonumber(v))
        end
        local reg = "(%-?%d+%.*%d*)"
        self._cloudRecord.spawnPosition = {}
        for v in string.gmatch(record.spawnPosition, reg) do
            v = tonumber(v)
            table.insert(self._cloudRecord.spawnPosition, v)
        end
        self._cloudRecord.spawnScale = {}
        for v in string.gmatch(record.spawnScale, reg) do
            v = tonumber(v)
            table.insert(self._cloudRecord.spawnScale, v)
        end
        self._cloudRecord.speed = {}
        for v in string.gmatch(record.speed, reg) do
            v = tonumber(v)
            table.insert(self._cloudRecord.speed, v)
        end

        self._cloudRecord.spawnTime = record.spawnTime
        self._cloudRecord.maxDistance = record.maxDistance
        self._cloudRecord.maxCount = record.maxCount

        self._cloudData = {}
        
        self._mainCamera = GlobalCameras.GetCamera("Main")
    end
end

function TrapController:UpdateCloud(deltaTime)
    self._time = self._time + deltaTime

    local mainCameraPos = {}
    mainCameraPos.x,mainCameraPos.y,mainCameraPos.z= TransformStaticFunctions.GetPosition(self._mainCamera.gameObject.transform)
    if self._time >= self._cloudRecord.spawnTime and #self._cloudData < self._cloudRecord.maxCount then
        self._time = 0
        local index = math.random(1, #self._cloudRecord.objList)
        local cloudAsset = CSceneFloatObjs:GetRecorder(self._cloudRecord.objList[index])
        local cloud = PrefabLoader.LoadAndInstantiatePrefab(cloudAsset.assetBundle, cloudAsset.name)
        TransformStaticFunctions.SetParent(cloud.transform, self._sceneRef:GetRootGameObject().transform, false)

        -- local x,y,z = TransformStaticFunctions.GetWorldEuler(self._mainCamera.gameObject)
        -- TransformStaticFunctions.SetWorldEuler(cloud, x-90,y,z)
        
        local scale = math.random(self._cloudRecord.spawnScale[1]*100, self._cloudRecord.spawnScale[2]*100) /100
        TransformStaticFunctions.SetLocalScale(cloud.transform,scale,scale,scale)
        local x = mainCameraPos.x + self._cloudRecord.spawnPosition[1]
        local y = mainCameraPos.y + self._cloudRecord.spawnPosition[2]
        local z = mainCameraPos.z + self._cloudRecord.spawnPosition[3]
        TransformStaticFunctions.SetPosition(cloud, x, y, z)

        table.insert(self._cloudData, cloud)
    end

    for i,cloud in ipairs(self._cloudData) do
        local x = self._cloudRecord.speed[1] * deltaTime
        local y = self._cloudRecord.speed[2] * deltaTime
        local z = self._cloudRecord.speed[3] * deltaTime
        TransformStaticFunctions.TranslateRelativeToWorld(cloud.transform, x, y, z)
    end

    for i = #self._cloudData, 1, -1 do
        local cloud = self._cloudData[i]
        local cloudPos = {}
        cloudPos.x, cloudPos.y, cloudPos.z= TransformStaticFunctions.GetPosition(cloud.transform)
        local distance = GetDistance(mainCameraPos,cloudPos)
        if distance > self._cloudRecord.maxDistance then
            CS.PixelNeko.Common.GameObjectHelper.DestroyObject(cloud)
            table.remove(self._cloudData,i)
        end
    end
end

function TrapController:SetGlassAnimator(deltaTime)

    local isRunning = self._sceneRef.actor.animator:GetBool("running")
    local isSkate = self._sceneRef.actor.animator:GetInteger("skate") == 1
    local name = ""
    if self._sceneRef.actor.animator:GetCurrentAnimatorClipInfo(0).Length > 0 then
        name = self._sceneRef.actor.animator:GetCurrentAnimatorClipInfo(0)[0].clip.name
    end

    if isSkate or DialogManager.GetDialog("freezedialog") or DialogManager.GetDialog("dungeon.thrower.throwerlayer") or DialogManager.GetDialog("npcchat.npcchatmaindialog") then
        self._idleTime = 0
    elseif string.find( name,"Idle" ) then
        self._idleTime = self._idleTime + deltaTime
    end
    if self._idleTime > 5 then
        self._sceneRef.actor.animator:Play("SunGlass")
        self._idleTime = 0
    end
end

function GetDistance(position1, position2)
    return math.sqrt( (position1.x - position2.x)^2 + (position1.y - position2.y)^2 + (position1.z - position2.z)^2)
end

---@return SceneBuffManager
function TrapController:GetBuffManager()
    return self._buffManager
end

function TrapController:OnEnterChaseRadius(id)
    self._enemies[id]:OnEnterArea()
end

function TrapController:OnLeaveChaseRadius(id)
    self._enemies[id]:OnLeaveRadius()
end

function TrapController:OnLeaveChaseArea(id)
    self._enemies[id]:OnLeaveArea()
end

function TrapController:GetMonster(id)
    return self._enemies[id]
end

function TrapController:GetMonsters()
    return self._enemies
end

function TrapController:OnMonsterBattle(id)
    for i,v in pairs(self._enemies) do
        if i ~= id then
            if v:CanChase() then
                if v:GetChaseState() == 2 then
                    v:PauseChase()
                    v:PausePatrol()
                end
            end
        end
    end
end

function TrapController:OnMonsterDestroy(id)
    self._enemies[id] = nil
    self._enemypos[id] = nil
    for _,v in pairs(self._enemies or {}) do
        if v:CanChase() then
            v:ResumeChase()
            v:ResumePatrol()
        end
    end
end

function TrapController:TrapTimer(deltaTime)
    if self:CheckUI() and self._enabled and not self._isPlayingTimeLine and not self._isHelpBtnActive and not self._dontPop then
        self._trapTimerTime = self._trapTimerTime + deltaTime
        if self._trapTimerTime >= self._trapCheckTime then
            self._trapTimerTime = 0
            TriggerManager.OnCheckTrap()
        end
    end
end

function TrapController:CheckUI( )
    local lenth1 = DialogManager.GetGroup("Battle"):GetDialogGroupLen()
    local lenth2 = DialogManager.GetGroup("Modal"):GetDialogGroupLen()
    local lenth3 = DialogManager.GetGroup("ModalFrame"):GetDialogGroupLen()
    local lenth4 = DialogManager.GetGroup("SecondConfirm"):GetDialogGroupLen()
    local lenth5 = DialogManager.GetGroup("Tip"):GetDialogGroupLen()
    local lenth6 = DialogManager.GetGroup("Guide"):GetDialogGroupLen()
    local lenth7 = DialogManager.GetGroup("BrokenLine"):GetDialogGroupLen()

    if lenth1 > 0 or lenth2 > 0 or lenth3 > 0 or lenth4 > 0 or lenth5 > 0 or lenth6 > 0 or lenth7 > 0 then
        return false
    end
    return true
end

function TrapController:IsPlayingTimeLine(flg)
    self._isPlayingTimeLine = flg
end

function TrapController:SetHelpBtnActive(flg)
    self._isHelpBtnActive = flg
end

function TrapController:DontPop(flg)
    self._dontPop = flg
end

function TrapController:GetChestList()
    return self._chests
end

return TrapController
