import { LikeFriends } from '../../../data/common/Friends/Friends';
import CLikeFriends from '../../../data/def/chat/clikefriends';

export default async function (socket: any, rawData: Buffer) {
    if (rawData.length !== 8) return;
    await LikeFriends(socket, CLikeFriends.Unmarshal(rawData).userId);
}
