import { MailBox, Delete, HasGifts, STATUS } from '../../../data/common/Mail/Mail';

// удалить прочитанные: без подарков — прочитанные, с подарками — только уже полученные
export default async function(socket:any, rawData:Buffer) {
    const ids = MailBox(socket.userData)
        .filter(m => m.status === STATUS.RECEIVED || (m.status === STATUS.READ && !HasGifts(m)))
        .map(m => m.uniqueId);
    Delete(socket, ids);
};
