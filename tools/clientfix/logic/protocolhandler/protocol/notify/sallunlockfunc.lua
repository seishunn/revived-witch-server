local function positionChatButton(hud)
    local chatButton = hud:GetChild("Chat")
    if chatButton then
        -- The EN lobby places Chat above the top edge of the canvas.
        chatButton:SetAnchor(0, 0, 0, 0)
        chatButton:SetPivotPosition(0.5, 0.5)
        chatButton:SetAnchoredPosition(116, 245)
        chatButton._uiObject.transform:SetAsLastSibling()
        chatButton:SetBlocksRaycasts(true)
        chatButton:SetActive(NekoData.BehaviorManager.BM_Game:IsUnlockFunction(DataCommon.Functions.Chat))
    end
end

local function onUnlockList(protocol)
    NekoData.DataManager.DM_Game:OnSAllUnlockFunc(protocol)

    local BaseMainUI = require("logic.dialog.base.basemainui")
    if not BaseMainUI._chatPositionPatched then
        local onCreate = BaseMainUI.OnCreate
        function BaseMainUI:OnCreate(...)
            onCreate(self, ...)
            positionChatButton(self)
        end
        BaseMainUI._chatPositionPatched = true
    end

    local hud = DialogManager.GetDialog("base.basemainui")
    if hud then positionChatButton(hud) end
end

return { onUnlockList, function() end }
