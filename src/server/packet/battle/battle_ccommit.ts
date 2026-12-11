import { CmdID } from '../../../data/CmdID';

import CCommit from '../../../data/def/battle/ccommit';
import SCommit from '../../../data/def/battle/scommit';

export default async function(socket:any, rawData:Buffer) { 
    const client_message= CCommit.Unmarshal(rawData);
    // kind 1 — сюжетное событие этажа завершено: запоминаем, чтобы одноразовое не повторялось (DungeonEvents.ts)
    if (client_message.kind === 1) {
        require('../../../data/common/Progress/DungeonEvents').FinishEvent(socket.userData, client_message.value);
        console.log(`[Событие] ${client_message.value} завершено`);
        if (Number(socket.openEvent) === Number(client_message.value)) socket.openEvent = 0;
    }

    socket.send(CmdID.battle.scommit,
        SCommit.Marshal({
            kind:client_message.kind,
            kindValue:client_message.value
        })
    );
    // kind 2 — разговор с NPC закончен: NPC может выдать сюжетное задание (ServerEvents.ts, TASK_GIVERS)
    // сценка может выдать задание (Tasks.ts, EVENT_TASKS) — после ответа, когда игра закончила сценку
    // сценка может отдать предмет-«флажок» задания (StoryItems.ts, EVENT_ITEMS) — до заданий
    if (client_message.kind === 1) {
        const storyItems = require('../../../data/common/Progress/StoryItems');
        await storyItems.OnEventFinished(socket, client_message.value);
        require('../../../data/common/Progress/Tasks').OnEventFinished(socket, client_message.value);
        if (client_message.value === 100205) await storyItems.RecoverOpenedBoxItems(socket);
        require('../../../data/common/Dev/Snapshots').AutoSaveNow(socket, 'После сценки ' + require('../../../data/common/Dev/Rewind').EventLabel(client_message.value));
    }
    // NPC может отдать сюжетный предмет (StoryItems.ts) — до заданий: «найти предмет» проверяется сразу
    if (client_message.kind === 2) {
        await require('../../../data/common/Progress/StoryItems').OnNpcTalkEnd(socket, client_message.value);
        if (require('../../../data/common/Progress/ServerEvents').OnNpcTalkEnd(socket, client_message.value))
            require('../../../data/common/Dev/Snapshots').AutoSaveNow(socket, `После разговора с NPC ${client_message.value}`);
    }
};

