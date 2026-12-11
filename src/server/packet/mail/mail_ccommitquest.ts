import BufferReader from '../../../util/buffer/BufferReader';
import { MailBox, Receive, STATUS } from '../../../data/common/Mail/Mail';
import surveys from '../../../data/excel/mail/csurveyconfig.json';
import questions from '../../../data/excel/mail/csurveyquestions.json';

export default async function (socket: any, rawData: Buffer) {
    if (rawData.length > 8192) return;
    const reader = new BufferReader(rawData);
    const id = Number(reader.readInt64());
    const answer = reader.readString().trim();
    if (!answer || reader.offset + 1 !== rawData.length) return;
    const mail = MailBox(socket.userData).find(entry => entry.uniqueId === id);
    const survey = surveys.Data.find(entry => entry.id === mail?.questId);
    if (!mail || !survey || mail.status === STATUS.RECEIVED || mail.surveyAnswer || (mail.deleteTime && mail.deleteTime <= Date.now())) return;

    const pages = survey.pages.flatMap(page => (page.match(/\d+/g) ?? []).map(Number));
    const checks = questions.Data.filter(question => pages.includes(question.id) && question.questionType === 4);
    const entries = answer.split(';').filter(Boolean);
    if (!entries.length || entries.some(entry => !pages.includes(Number(entry.split('@', 1)[0])))) return;
    if (checks.some(check => !entries.includes(`${check.id}@${check.confirmAnswer}`))) return;
    mail.surveyAnswer = answer;
    await Receive(socket, [id]);
}
