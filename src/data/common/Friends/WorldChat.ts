import { CmdID } from '../../CmdID';
import SChangeSubChannel from '../../def/chat/schangesubchannel';
import SSendChatMsg from '../../def/chat/ssendchatmsg';
import SSendMsgNotify from '../../def/notify/ssendmsgnotify';
import config from '../../excel/chat/cchatconfig.json';
import { BaseUserData, Blocks, OnlinePlayers } from './Friends';

const rules = config.Data[0];
const maxChannel = Math.min(rules.channelmax, 50);
const WORLD = 2;
const channelOf = (socket: any) => socket.worldChatChannel ?? rules.channelmin;

export function ChangeChannel(socket: any, channel: number) {
    if (channel >= rules.channelmin && channel <= maxChannel) {
        socket.worldChatChannel = channel;
    } else {
        socket.send(CmdID.notify.ssendmsgnotify, SSendMsgNotify.Marshal({ msgId: 100103, parameters: [] }));
    }
    socket.send(CmdID.chat.schangesubchannel, SChangeSubChannel.Marshal({ num: channelOf(socket) }));
}

export function SendChat(socket: any, data: Pick<Parameters<typeof SSendChatMsg.Marshal>[0], 'msg' | 'channelType' | 'hyperlinks'>) {
    if (!data.msg.trim() || Array.from(data.msg).length > rules.charactermax) return;
    const channel = channelOf(socket);
    if (data.channelType === WORLD) {
        const now = Date.now();
        const remaining = rules.period * 1000 - (now - (socket.lastWorldChatAt ?? 0));
        if (remaining > 0) {
            socket.send(CmdID.notify.ssendmsgnotify, SSendMsgNotify.Marshal({ msgId: 100061, parameters: [String(Math.ceil(remaining / 1000))] }));
            return;
        }
        socket.lastWorldChatAt = now;
    }
    const packet = SSendChatMsg.Marshal({ ...data, baseUserData: BaseUserData(socket.userData), severId: 101 });
    socket.send(CmdID.chat.ssendchatmsg, packet);
    if (data.channelType !== WORLD) return;
    for (const target of OnlinePlayers()) {
        if (target === socket || channelOf(target) !== channel) continue;
        if (Blocks(target.userData, socket.userData) || Blocks(socket.userData, target.userData)) continue;
        target.send(CmdID.chat.ssendchatmsg, packet);
    }
}
