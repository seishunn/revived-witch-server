import Cmodifyautoaccept from '../../../data/def/party/cmodifyautoaccept';
import { ModifyAutoAccept } from '../../../data/common/Guild/Guild';

// Вступление с проверкой / без (Guild/Guild.ts)
export default async function(socket: any, rawData: Buffer) {
    const { partyId, autoAcceptApply } = Cmodifyautoaccept.Unmarshal(rawData) as any;
    ModifyAutoAccept(socket, Number(partyId), autoAcceptApply);
};
