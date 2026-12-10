import CCollectProduct from '../../../data/def/yard/ccollectproduct';

// Зеркало: забрать добычу (data/common/Yard/Mirror.ts)
export default async function(socket: any, rawData: Buffer) {
    const { id } = CCollectProduct.Unmarshal(rawData);
    const err = await require('../../../data/common/Yard/Mirror').Collect(socket, id);
    if (err) console.log(`[Зеркало] добыча ${id}: ${err}`);
};
