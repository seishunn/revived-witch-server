import CCollectLightSpot from '../../../data/def/yard/ccollectlightspot';

// Двор: нажали на световую точку (data/common/Yard/Lamp.ts)
export default async function(socket: any, rawData: Buffer) {
    const { key } = CCollectLightSpot.Unmarshal(rawData);
    const err = await require('../../../data/common/Yard/Lamp').CollectLight(socket, key);
    if (err) console.log(`[Светильник] точка ${key}: ${err}`);
};
