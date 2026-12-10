import { SendInfo } from '../../../data/common/Activity/SummerEcho';

// Summer Echo: карта-остров, ларёк, испытания (баннер 161)
export default async function(socket: any, rawData: Buffer) {
    SendInfo(socket);
};
