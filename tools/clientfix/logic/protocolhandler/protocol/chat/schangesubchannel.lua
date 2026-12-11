local World = require("protocols.bean.protocol.chat.channeltype").CHANNEL_WORLD

local function onSubChannelChanged(protocol)
    local request = LuaNetManager.GetProtocolDef("protocol.chat.cchangesubchannel")
    local chat = NekoData.DataManager.DM_Chat
    local previous = NekoData.BehaviorManager.BM_Chat:GetSubChannel()
    local changed = protocol.num > 0 and protocol.num ~= previous

    if protocol.num == request.FLAG_CHANNEL_FULL then
        NekoData.BehaviorManager.BM_Message:SendMessageById(100186)
    elseif protocol.num == request.FLAG_CHANNEL_INEXISTENT then
        NekoData.BehaviorManager.BM_Message:SendMessageById(100187)
    elseif changed then
        chat:OnSChangeSubChannel(protocol)
        NekoData.Data.chat[World] = {}
        chat._chatShowTime[World] = nil
        if chat._cacheMsgInfo then chat._cacheMsgInfo[World] = nil end

        local dialog = DialogManager.GetDialog("chat.chatmaindialog")
        if dialog and dialog._curChannel == World then dialog:RefreshChatInfo() end
    end

    LuaNotificationCenter.PostNotification(Common.n_SubChannelChange, nil, nil)
end

return { onSubChannelChanged, function() end }
