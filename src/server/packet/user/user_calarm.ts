import { CmdID } from '../../../data/CmdID';
import BufferReader from '../../../util/buffer/BufferReader';
import SAlarm from '../../../data/def/user/salarm';
import { FindUser } from '../../../data/common/Friends/Friends';

export default function (socket: any, rawData: Buffer) {
    const reply = (result: number) => socket.send(CmdID.user.salarm, SAlarm.Marshal({ result }));
    if (rawData.length > 8192) return reply(1);
    let data: any;
    try { data = JSON.parse(new BufferReader(rawData).readString()); } catch { return reply(1); }
    const account = socket.userData.PlayerInfo.UserInfo;
    const targetId = Number(data?.reportId);
    const type = Number.isInteger(data?.type) ? data.type : 0;
    if (!Number.isSafeInteger(targetId) || targetId <= 0 || targetId === Number(account.userid) || !FindUser(targetId)) return reply(1);

    const reports = account.playerReports ??= [];
    const time = Date.now();
    if (reports.some((report: any) => report.targetId === targetId && report.type === type && time - report.time < 60_000)) return reply(0);
    const text = (value: unknown, limit: number) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
    reports.push({ targetId, type, time,
        category: text(data.reportStr, 128), reason: text(data.reportReason, 500), content: text(data.reportContent, 1000) });
    if (reports.length > 100) reports.shift();
    reply(0);
}
