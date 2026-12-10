import { SendInfo } from '../../../data/common/Activity/IsleAdventure';

// Isle Adventure: остров (баннер 21); при первом входе — вступление
export default async function(socket: any, rawData: Buffer) {
    SendInfo(socket);
};
