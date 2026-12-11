import { CmdID } from '../../../data/CmdID';
import SSendMsgNotify from '../../../data/def/notify/ssendmsgnotify';
import BufferReader from '../../../util/buffer/BufferReader';
import { ReadSettings } from '../../../admin/SettingsFile';
import { PutMail } from '../../../data/common/Mail/Mail';
import attrs from '../../../data/excel/item/citemattr.json';

type Code = { items: [number, number][]; expiresAt?: string };
const itemIds = new Set(attrs.AllIds);

export default function (socket: any, rawData: Buffer) {
    const notify = (msgId: number) => socket.send(CmdID.notify.ssendmsgnotify, SSendMsgNotify.Marshal({ msgId, parameters: [] }));
    if (rawData.length > 128) return notify(100182);
    const code = new BufferReader(rawData).readString().trim().toUpperCase();
    if (!code) return notify(100183);
    if (!/^[A-Z0-9][A-Z0-9_-]{0,63}$/.test(code)) return notify(100182);
    const codes = ReadSettings<Record<string, Code>>('redeem_codes.json') ?? {};
    const entry = codes[code];
    if (!entry?.items?.length || !entry.items.every(([id, n]) => itemIds.has(id) && Number.isSafeInteger(n) && n > 0)) return notify(100182);
    if (entry.expiresAt !== undefined && !(Date.parse(entry.expiresAt) > Date.now())) return notify(100205);
    const redeemed: string[] = socket.userData.PlayerInfo.UserInfo.redeemedCodes ??= [];
    if (redeemed.includes(code)) return notify(100180);
    redeemed.push(code);
    PutMail(socket, { title: 'Redeem Code', content: 'Your redemption reward.', items: entry.items });
    notify(100230);
}
