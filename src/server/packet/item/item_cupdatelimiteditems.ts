import CUpdateLimitedItems from '../../../data/def/item/cupdatelimiteditems';
import { Update } from '../../../data/common/Item/LimitedItems';

export default function (socket: any, rawData: Buffer) {
    if (rawData.length !== 8) return;
    const { itemId, itemKey } = CUpdateLimitedItems.Unmarshal(rawData);
    Update(socket, { id: itemId, key: itemKey });
}
