import { SendBuildList } from '../../../data/common/Activity/IsleAdventure';

// Isle Adventure: постройки, которые сейчас можно купить
export default async function(socket: any, rawData: Buffer) {
    SendBuildList(socket);
};
