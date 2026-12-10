import { ChangeTime } from '../../../data/common/Activity/IsleAdventure';

// Isle Adventure: смена дня и ночи (следующая ступень)
export default async function(socket: any, rawData: Buffer) {
    ChangeTime(socket);
};
