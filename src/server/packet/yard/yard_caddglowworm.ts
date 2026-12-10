import CAddGlowworm from '../../../data/def/yard/caddglowworm';

// Светильник: поставить/убрать светлячков у сборщика (data/common/Yard/Lamp.ts)
export default async function(socket: any, rawData: Buffer) {
    const { taskId, addNums } = CAddGlowworm.Unmarshal(rawData);
    const err = await require('../../../data/common/Yard/Lamp').AddFlies(socket, taskId, addNums);
    if (err) console.log(`[Светильник] сборщик ${taskId} ${addNums}: ${err}`);
};
