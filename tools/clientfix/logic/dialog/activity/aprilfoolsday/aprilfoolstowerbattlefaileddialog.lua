local CStringRes = BeanManager.GetTableByName("message.cstringres")

---@class AprilFoolsTowerBattleFailedDialog : Dialog
local AprilFoolsTowerBattleFailedDialog = class("AprilFoolsTowerBattleFailedDialog", Dialog)

AprilFoolsTowerBattleFailedDialog.AssetBundleName = "ui/layouts.activityaprilfools"
AprilFoolsTowerBattleFailedDialog.AssetName = "ActivityAprilFoolsLoose"

function AprilFoolsTowerBattleFailedDialog:Ctor(...)
	AprilFoolsTowerBattleFailedDialog.super.Ctor(self, ...)
    self._groupName = "Tip"
end

function AprilFoolsTowerBattleFailedDialog:OnCreate()
    ---@type Window
    self._finish = self:GetChild("Finish")
    ---@type Text
    self._text = self:GetChild("Text")
    ---@type Text
    self._tipsTxt = self:GetChild("Finish/Frame/TipText")
    
    -- [сервер] в макете клиента 0.2.2 у окна поражения нет надписей Text и Finish/Frame/TipText: без проверки окно
    -- падало, не подписавшись на нажатие, и не закрывалось
    if self._text then
        self._text:SetText(TextManager.GetText(CStringRes:GetRecorder(1479).msgTextID))
    end
    if self._tipsTxt then
        self._tipsTxt:SetText(TextManager.GetText(CStringRes:GetRecorder(1853).msgTextID))
    end

    self._finish:Subscribe_StateExitEvent(self.OnStateExit, self)

    LuaNotificationCenter.AddObserver(self, self.OnGlobalPointerDown, Common.n_GlobalPointerWillDown, nil)

    self._finish:SetAnimatorTrigger("End")
end

function AprilFoolsTowerBattleFailedDialog:OnDestroy()
    LuaNotificationCenter.RemoveObserver(self)
end

function AprilFoolsTowerBattleFailedDialog:OnStateExit(handle, statename, normalizedTime)
    if statename == "towerfinish" then
        -- self:Destroy()
    end
end

function AprilFoolsTowerBattleFailedDialog:OnGlobalPointerDown()
    self:Destroy()
end

return AprilFoolsTowerBattleFailedDialog
