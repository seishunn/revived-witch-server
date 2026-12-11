import COpenMail from '../../../data/def/mail/copenmail';
import { MailBox, STATUS } from '../../../data/common/Mail/Mail';

// письмо открыто — помечаем прочитанным (клиент сам меняет вид)
export default async function(socket:any, rawData:Buffer) {
    const id = Number(COpenMail.Unmarshal(rawData).uniqueId);
    const m = MailBox(socket.userData).find(x => x.uniqueId === id);
    if (m && !m.questId && m.status === STATUS.UNREAD) m.status = STATUS.READ;
};
