import { SendSnack } from '../../../data/common/Activity/IsleAdventure';

// Isle Adventure: ларёк (Snack Stand)
export default async function(socket: any, rawData: Buffer) {
    SendSnack(socket);
};
