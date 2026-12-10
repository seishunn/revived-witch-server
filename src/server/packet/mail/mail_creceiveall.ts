import { MailBox, Receive, HasGifts, STATUS } from '../../../data/common/Mail/Mail';

export default async function(socket:any, rawData:Buffer) {
    const ids = MailBox(socket.userData).filter(m => m.status !== STATUS.RECEIVED && HasGifts(m)).map(m => m.uniqueId);
    await Receive(socket, ids);
};
