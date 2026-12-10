import { CmdID } from '../../../data/CmdID';
import SDeleteMails from '../../../data/def/mail/sdeletemails';
import { DropExpired } from '../../../data/common/Mail/Mail';

export default async function(socket:any, rawData:Buffer) {
    const gone = DropExpired(socket.userData);
    SDeleteMails.DefaultData.uniqueIds = [];
    socket.send(CmdID.mail.sdeletemails, SDeleteMails.Marshal({ uniqueIds: gone.map(id => ({ uniqueId: BigInt(id), result: 1 })) } as any));
};
