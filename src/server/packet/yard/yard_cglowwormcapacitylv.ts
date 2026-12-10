// Светильник: повысить вместимость светлячков (data/common/Yard/Lamp.ts)
export default async function(socket: any, rawData: Buffer) {
    const err = await require('../../../data/common/Yard/Lamp').CapacityUp(socket);
    if (err) console.log(`[Светильник] вместимость: ${err}`);
};
