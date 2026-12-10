// Двор: пора появиться световой точке (data/common/Yard/Lamp.ts)
export default async function(socket: any, rawData: Buffer) {
    require('../../../data/common/Yard/Lamp').RandomLight(socket);
};
