import BufferReader from '../../../util/buffer/BufferReader';
import potions from '../../../data/excel/item/capitemconfig.json';
import { Recover } from '../item/item_crecoverspirit';

const consumables = new Set(potions.AllIds);

export default async function (socket: any, rawData: Buffer) {
    const reader = new BufferReader(rawData);
    const count = reader.readCompactUInt32();
    if (count * 4 !== rawData.length - reader.offset) return;
    for (let i = 0; i < count; i++) {
        const id = reader.readInt32();
        if (consumables.has(id)) await Recover(socket, id);
    }
}
