import { HaveSnack } from '../../../data/common/Activity/IsleAdventure';

// Isle Adventure: поесть в ларьке — энергия
export default async function(socket: any, rawData: Buffer) {
    await HaveSnack(socket);
};
