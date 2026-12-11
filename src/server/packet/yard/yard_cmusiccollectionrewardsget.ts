import { ClaimRewards } from '../../../data/common/Yard/Music';
import BufferReader from '../../../util/buffer/BufferReader';

export default async function (socket: any, rawData: Buffer) {
    const reader = new BufferReader(rawData);
    const count = reader.readCompactUInt32();
    if (count * 4 !== rawData.length - reader.offset) return;
    await ClaimRewards(socket, Array.from({ length: count }, () => reader.readInt32()));
}
