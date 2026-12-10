local Role = require("logic.manager.experimental.types.role")

local CNPCShape = BeanManager.GetTableByName("npc.cnpcshape")
local CMonster_Handbook = BeanManager.GetTableByName("handbook.cmonster_handbook")
local CStringRes = BeanManager.GetTableByName("message.cstringres")
local CClownSpecialCfg = BeanManager.GetTableByName("activity.cclownspecialcfg")

local AnimatorStaticFunctions = CS.PixelNeko.Lua.AnimatorStaticFunctions
local TransformStaticFunctions = CS.PixelNeko.Lua.TransformStaticFunctions
local EventTriggerHelper = CS.PixelNeko.Animation.EventTriggerHelper

local AprilFoolsTowerBattleDialog = class("AprilFoolsTowerBattleDialog", Dialog)

AprilFoolsTowerBattleDialog.AssetBundleName = "ui/layouts.activityaprilfools"
AprilFoolsTowerBattleDialog.AssetName = "ActivityAprilFoolsBattle"

local charNumber = 3
local ResultType = {Success = 1, Failed = 0}
local RightEnemyIndex = 0

function AprilFoolsTowerBattleDialog:Ctor(...)
    AprilFoolsTowerBattleDialog.super.Ctor(self, ...)
    self._groupName = "Modal"

    self._bm = NekoData.BehaviorManager.BM_Activity:GetManager(DataCommon.AprilFoolsDayActivityManagerID)
end

function AprilFoolsTowerBattleDialog:OnCreate()
    ---@type Text
    self._title = self:GetChild("BattleBack/Text")
    self._char = {}
    for i = 1, charNumber do
        self._char[i] = {}
        ---@type Model
        self._char[i].model = self:GetChild("BattleBack/Char" .. i .. "/Model")
        self._char[i].modelAnimator = AnimatorStaticFunctions.Get(self._char[i].model._uiObject)
        ---@type Text
        self._char[i].healthNumTxt = self:GetChild("BattleBack/Char" .. i .. "/Health/HealthNum")
        ---@type Window
        self._char[i].panel = self:GetChild("BattleBack/Char" .. i)
        ---@type Text
        self._char[i].injuryNum = self:GetChild("BattleBack/Char" .. i .. "/AtkShow")
        self._char[i].injuryNumAnimator = AnimatorStaticFunctions.Get(self._char[i].injuryNum._uiObject)
        self._char[i].injuryNum:SetActive(false)
        ---@type Text
        self._char[i].name = self:GetChild("BattleBack/Char" .. i .. "/CharName")
        ---@type Text
        self._char[i].attackEffect = self:GetChild("BattleBack/Char" .. i .. "/Effect")
        self._char[i].attackNumTxt = self:GetChild("BattleBack/Char" .. i .. "/Attack/AttackNum")
        self._char[i].model:Subscribe_StateExitEvent(self.OnAnimationStateExit, self)
        self._char[i].injuryNum:Subscribe_StateExitEvent(function(s, handle, stateName, normalizedTime) self:OnInjuryNumAnimationStateExit(i, handle, stateName, normalizedTime) end, self)
    end
    ---@type Text
    self._enemyName = self:GetChild("BattleBack/Enemy/CharName")
    ---@type Text
    self._enemyAttackNumTxt = self:GetChild("BattleBack/Enemy/Attack/AttackNum")
    ---@type Model
    self._enemyModel = self:GetChild("BattleBack/Enemy/Model")
    self._enemyModelAnimator = AnimatorStaticFunctions.Get(self._enemyModel._uiObject)
    ---@type Text
    self._enemyInjuryNum = self:GetChild("BattleBack/Enemy/AtkShow")
    self._enemyInjuryNumAnimator = AnimatorStaticFunctions.Get(self._enemyInjuryNum._uiObject)
    self._enemyInjuryNum:SetActive(false)
    ---@type Text
    self._enemyHealthNumTxt = self:GetChild("BattleBack/Enemy/Health/HealthNum")
    ---@type Effect
    self._enemyAttackEffect = self:GetChild("BattleBack/Enemy/Effect")
    ---@type Text
    self._rigthTagTxt = self:GetChild("LineR/Text")
    ---@type Text
    self._leftTagTxt = self:GetChild("LineB/Text")
    ---@type Image
    self._skipBtn = self:GetChild("SkipBtn")
    -- self._skipBtn:SetActive(NekoData.BehaviorManager.BM_Game:IsGM())
    
    self._enemyModel:Subscribe_StateExitEvent(self.OnAnimationStateExit, self)
    self._enemyInjuryNum:Subscribe_StateExitEvent(function(s, handle, stateName, normalizedTime) self:OnInjuryNumAnimationStateExit(0, handle, stateName, normalizedTime) end, self)

    self._skipBtn:Subscribe_PointerClickEvent(self.OnSkipBtnClicked, self)

    self._title:SetText(TextManager.GetText(CStringRes:GetRecorder(1789).msgTextID))
    self._leftTagTxt:SetText(TextManager.GetText(CStringRes:GetRecorder(1843).msgTextID))
    self._rigthTagTxt:SetText(TextManager.GetText(CStringRes:GetRecorder(1844).msgTextID))
    
    LuaNotificationCenter.AddObserver(self, self.OnDialogWillDestroy, Common.n_DialogWillDestroy, nil)
end

function AprilFoolsTowerBattleDialog:OnDestroy()
    LuaNotificationCenter.RemoveObserver(self)
    -- [сервер] первый удар ждёт 0,5 с: окно закрыли раньше (Skip) — отменить, иначе ошибка в таймере каждый кадр
    -- останавливает обработку сети (luamain Update)
    self._destroyed = true
    if self._actTask then
        ServerGameTimer.RemoveTask(self._actTask)
        self._actTask = nil
    end
    if self._enemyModelHandler ~= 0 then
        self._enemyModel:ReleaseModel(self._enemyModelHandler)
        self._enemyModelHandler = 0
    end
    for i, c in ipairs(self._char) do
        if c.handler then
            c.model:ReleaseModel(c.handler)
            c.handler = nil
        end
    end
end

function AprilFoolsTowerBattleDialog:SetData(serverResult, data)
    self._floorData = data
    self._charList = self._bm:GetGardenPartyRoleList()
    self._leftQueue = {}
    for _, c in ipairs(self._charList) do
        table.insert(self._leftQueue, {
            attack = c.attack,
            blood = c.blood,
            battlesort = c.battlesort,
            roleId = c.roleId,
        })
    end
    if #self._leftQueue <= 0 then
        LogError("AprilFoolsTowerBattleDialog", "left has no character")
        self:RealQuit()
        return
    end
    table.sort(self._leftQueue, function (a, b)
        return a.battlesort < b.battlesort
    end)
    for i = 1, charNumber do
        self._char[i].panel:SetActive(false)
    end
    local npcShapeRecorder = nil
    local role = nil
    local i = charNumber
    for _, c in ipairs(self._leftQueue) do
        if self._char[i] then
            c.index = i
            self._char[i].panel:SetActive(true)
            self._char[i].attackNumTxt:SetText(c.attack)
            self._char[i].healthNumTxt:SetText(c.blood)
            role = Role.Create(c.roleId)
            if c.roleId == 1 then
                self._char[i].name:SetText(TextManager.GetText(CStringRes:GetRecorder(1778).msgTextID))
            else
                self._char[i].name:SetText(role:GetRoleName())
            end
            npcShapeRecorder = role:GetModelRecord()
            if self._char[i].handler then
                self._char[i].model:ReleaseModel(self._char[i].handler)
                self._char[i].handler = nil
            end
            self._char[i].handler = self._char[i].model:AddModelSync(npcShapeRecorder.assetBundle, npcShapeRecorder.assetName)
            self._char[i].prefabModel = TransformStaticFunctions.GetChild(self._char[i].model._uiObject, "Model/" .. npcShapeRecorder.assetName .. "(Clone)")
            EventTriggerHelper.AddStateExitListener(self._char[i].prefabModel, self.OnPrefabModelAnimationStateExit, self)
            self._char[i].prefabModelAnimator = AnimatorStaticFunctions.Get(self._char[i].prefabModel)
        else
            LogErrorFormat("AprilFoolsTowerBattleDialog", "index %s char not on UI", i)
        end
        i = i - 1
    end
    -- 敌方
    self._rightQueue = {
        attack = self._floorData.enemyATK,
        blood = self._floorData.enemyHP,
    }
    self._enemyAttackNumTxt:SetText(self._rightQueue.attack)
    self._enemyHealthNumTxt:SetText(self._rightQueue.blood)
    local record = CMonster_Handbook:GetRecorder(self._floorData.handbookid)
    self._enemyName:SetText(TextManager.GetText(record.nameTextID))
    npcShapeRecorder = CNPCShape:GetRecorder(record.shapeID)
    if self._enemyModelHandler ~= 0 then
        self._enemyModel:ReleaseModel(self._enemyModelHandler)
        self._enemyModelHandler = 0
    end
    self._enemyModelHandler = self._enemyModel:AddModelSync(npcShapeRecorder.assetBundleName, npcShapeRecorder.prefabNameUI)
    local scale = self._floorData.scale
    self._enemyModel:SetLocalScale(-scale, scale, scale)
    self._result = self:MakeBattleOpList()
    if self._result == serverResult then
        if self._actTask then
            ServerGameTimer.RemoveTask(self._actTask)
        end
        self._actTask = ServerGameTimer.AddTask(tonumber(CClownSpecialCfg:GetRecorder(11).Value), -1, function()
            self._actTask = nil
            self:SafeAct()
        end, nil)
    else
        LogErrorFormat("AprilFoolsTowerBattleDialog", "serverResult %s clientResult %s. operation failure", serverResult, self._result)
        self:RealQuit()
    end
end

function AprilFoolsTowerBattleDialog:OnAnimationStateExit(handle, stateName, normalizedTime)
    if stateName == "ActivityAprilFoolsbattleSet" then
        table.remove(self._opList, 1)
        self:SafeAct()
    end
end

function AprilFoolsTowerBattleDialog:OnPrefabModelAnimationStateExit(handle, stateName, normalizedTime)
    if stateName == "Hit" and self._disappearCharTarget then
        self._char[self._disappearCharTarget].panel:SetActive(false)
        self._disappearCharTarget = nil
    end
end

function AprilFoolsTowerBattleDialog:OnInjuryNumAnimationStateExit(index, handle, stateName, normalizedTime)
    if stateName == "AtkShow" then
        if index == 0 then  -- 0代表唯一敌方
            self._enemyInjuryNum:SetActive(false)
        else
            self._char[index].injuryNum:SetActive(false)
        end
    end
end

function AprilFoolsTowerBattleDialog:OnSkipBtnClicked()
    self:Quit()
end

-- [сервер] ошибка анимации не должна ронять таймер игры (иначе встаёт обработка сети): бой закрывается, результат
-- уже засчитан сервером
function AprilFoolsTowerBattleDialog:SafeAct()
    local ok, err = pcall(self.Act, self)
    if not ok then
        LogErrorFormat("AprilFoolsTowerBattleDialog", "Act failed: %s", tostring(err))
        if not self._destroyed then
            self:RealQuit()
        end
    end
end

function AprilFoolsTowerBattleDialog:Act()
    if self._destroyed or self._quitting then
        return
    end
    if #self._opList > 0 then
        local op = self._opList[1]
        -- LogErrorFormat("AprilFoolsTowerBattleDialog", "op index %s damage %s target %s blood %s", op.index, op.damage, op.target, op.blood)
        if op.index == RightEnemyIndex then
            self._enemyModelAnimator:SetTrigger("Attack")
        else
            self._char[op.index].modelAnimator:SetTrigger("Attack")
        end
        if op.target == RightEnemyIndex then
            self._enemyInjuryNum:SetActive(true)
            self._enemyInjuryNum:SetText("-" .. tostring(op.damage))
            self._enemyInjuryNumAnimator:SetTrigger("Num")
            self._enemyHealthNumTxt:SetText(op.blood)
            -- [сервер] в макете клиента 0.2.2 нет узлов Effect (вспышка удара) — без них бой вставал на первом ударе
            if self._enemyAttackEffect then
                self._enemyAttackEffect:SetActive(false)
                self._enemyAttackEffect:SetActive(true)
            end
            self._enemyModelAnimator:Play("AtkShowMonsterHit")
        else
            for i = 1, charNumber do
                self._char[i].injuryNum:SetActive(false)
            end
            self._char[op.target].injuryNum:SetActive(true)
            self._char[op.target].injuryNum:SetText("-" .. tostring(op.damage))
            self._char[op.target].injuryNumAnimator:SetTrigger("Num")
            self._char[op.target].healthNumTxt:SetText(op.blood)
            if op.blood <= 0 then
                self._disappearCharTarget = op.target
            end
            if self._char[op.target].attackEffect then
                self._char[op.target].attackEffect:SetActive(false)
                self._char[op.target].attackEffect:SetActive(true)
            end
            self._char[op.target].prefabModelAnimator:Play("Hit")
        end
    else
        self:Quit()
    end
end

function AprilFoolsTowerBattleDialog:MakeBattleOpList()
    self._opList = {}
    local removeList = {}
    local leftV = nil
    while true do
        for _, v in ipairs(self._leftQueue) do
            self._rightQueue.blood = self._rightQueue.blood - v.attack
            table.insert(self._opList, {
                index = v.index,    -- 攻击者
                damage = v.attack,    -- 受到的伤害值
                target = RightEnemyIndex,     -- 受击者 0代表右侧
                blood = self._rightQueue.blood,
            })
            if self._rightQueue.blood <= 0 then
                return ResultType.Success
            end
        end
        removeList = {}
        leftV = self._leftQueue[1]    -- 攻击左侧第一个
        leftV.blood = leftV.blood - self._rightQueue.attack
        table.insert(self._opList, {
            index = RightEnemyIndex,    -- 攻击者 0代表右侧
            damage = self._rightQueue.attack,    -- 受到的伤害值
            target = leftV.index,     -- 受击者
            blood = leftV.blood,    -- 受击者当前血量 <=0代表此人已死
        })
        for i, v in ipairs(self._leftQueue) do
            if v.blood <= 0 then
                table.insert(removeList, 1, i)
            end
        end
        for _, i in ipairs(removeList) do
            table.remove(self._leftQueue, i)
        end
        if #self._leftQueue == 0 then
            return ResultType.Failed
        end
    end
end

function AprilFoolsTowerBattleDialog:Quit()
    -- [сервер] после Skip (или конца боя) анимация ударов больше не идёт: при поражении окно «Defeat» открывается
    -- поверх боя, и без этого бой продолжался за ним
    if self._quitting then
        return
    end
    self._quitting = true
    if self._actTask then
        ServerGameTimer.RemoveTask(self._actTask)
        self._actTask = nil
    end
    if self._result == ResultType.Failed then
        DialogManager.CreateSingletonDialog("activity.aprilfoolsday.aprilfoolstowerbattlefaileddialog")
    else
        self:RealQuit()
    end
end

function AprilFoolsTowerBattleDialog:RealQuit()
    LuaNotificationCenter.PostNotification(Common.n_AprilFoolsClientBattleProcessOver, self, nil)
    self:Destroy()
end

function AprilFoolsTowerBattleDialog:OnDialogWillDestroy(notification)
    if notification.userInfo._dialogName == "activity.aprilfoolsday.aprilfoolstowerbattlefaileddialog" then
        self:RealQuit()
    end
end

return AprilFoolsTowerBattleDialog
