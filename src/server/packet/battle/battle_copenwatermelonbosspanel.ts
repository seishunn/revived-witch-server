import { SendMelons } from '../../../data/common/Activity/IsleAdventure';

// Isle Adventure: арбузы — рекорды урона и награды
export default async function(socket: any, rawData: Buffer) {
    SendMelons(socket);
};
