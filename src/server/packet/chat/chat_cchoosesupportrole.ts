import { CmdID } from '../../../data/CmdID';

import CChooseSupportRole from '../../../data/def/chat/cchoosesupportrole';
import SChooseSupportRole from '../../../data/def/chat/schoosesupportrole';

// Выбор помощника на ближайший бой (0 — без помощника) — data/common/Friends/Support.ts
export default async function(socket:any, rawData:Buffer) {
    const client_message= CChooseSupportRole.Unmarshal(rawData);
    require('../../../data/common/Friends/Support').Choose(socket, client_message.userId);
    socket.send(CmdID.chat.schoosesupportrole,
        SChooseSupportRole.Marshal({
            userId: client_message.userId,
        })
    );
}
