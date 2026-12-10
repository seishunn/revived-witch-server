// Светильник: таймер сбора дошёл до нуля — начислить свет (data/common/Yard/Lamp.ts)
export default async function(socket: any, rawData: Buffer) {
    await require('../../../data/common/Yard/Lamp').OnCollect(socket);
};
