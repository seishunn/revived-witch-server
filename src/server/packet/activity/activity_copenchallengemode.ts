import { SendChallenge } from '../../../data/common/Activity/SummerEcho';

// Summer Echo: окно испытаний — общий счёт, лучший заход, место
export default async function(socket: any, rawData: Buffer) {
    SendChallenge(socket);
};
