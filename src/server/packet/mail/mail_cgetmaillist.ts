import SSendMailList from '../../import/mail/ssendmaillist';

export default async function(socket:any, rawData:Buffer) {
    await SSendMailList(socket);
};
