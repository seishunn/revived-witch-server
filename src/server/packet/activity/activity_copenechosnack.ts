import { SendSnack } from '../../../data/common/Activity/SummerEcho';

// Summer Echo: ларёк с напитками — какой напиток сегодня и выпит ли
export default async function(socket: any, rawData: Buffer) {
    SendSnack(socket);
};
