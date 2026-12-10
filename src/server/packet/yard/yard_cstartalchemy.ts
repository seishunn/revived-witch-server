import CStartAlchemy from '../../../data/def/yard/cstartalchemy';

// Лаборатория: варка по рецепту — data/common/Yard/Alchemy.ts
export default async function(socket: any, rawData: Buffer) {
    const { formulaId, formulaNum } = CStartAlchemy.Unmarshal(rawData);
    const A = require('../../../data/common/Yard/Alchemy');
    const err = await A.Start(socket, formulaId, formulaNum);
    if (err) { console.log(`[Алхимия] рецепт ${formulaId} ×${formulaNum}: ${err}`); A.Dispatch(socket, A.StateOf(socket.userData).role); }
};
