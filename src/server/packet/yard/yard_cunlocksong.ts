import { Unlock } from '../../../data/common/Yard/Music';
import CUnlockSong from '../../../data/def/yard/cunlocksong';

export default async function (socket: any, rawData: Buffer) {
    if (rawData.length === 4) await Unlock(socket, CUnlockSong.Unmarshal(rawData).id);
}
