import { HaveSnack } from '../../../data/common/Activity/SummerEcho';

// Summer Echo: выпить напиток — энергия раз в день
export default async function(socket: any, rawData: Buffer) {
    await HaveSnack(socket);
};
