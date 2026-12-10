import { CmdID } from '../../../data/CmdID';
import SSendMailList from '../../../data/def/mail/ssendmaillist';
import { MailBox, DropExpired, ToProto } from '../../../data/common/Mail/Mail';

export default async function(socket:any) {
    DropExpired(socket.userData);
    const mails = MailBox(socket.userData).map(ToProto);
    SSendMailList.DefaultData.mails = [];
    socket.send( CmdID.mail.ssendmaillist ,
        SSendMailList.Marshal({
            mails : mails as any,
	        maxNum : Math.max(100, mails.length),
      } as any)
    );
}
