import { SendRewards } from '../../../data/common/Activity/SummerEcho';

// Summer Echo: награды за общий счёт испытаний
export default async function(socket: any, rawData: Buffer) {
    SendRewards(socket);
};
