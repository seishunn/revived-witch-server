import { OpenAlbum } from '../../../data/common/Yard/Music';
import COpenMusic from '../../../data/def/yard/copenmusic';

export default function (socket: any, rawData: Buffer) {
    if (rawData.length === 4) OpenAlbum(socket, COpenMusic.Unmarshal(rawData).albumId);
}
