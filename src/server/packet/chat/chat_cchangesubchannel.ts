import { ChangeChannel } from '../../../data/common/Friends/WorldChat';
import CChangeSubChannel from '../../../data/def/chat/cchangesubchannel';

export default function (socket: any, rawData: Buffer) {
    if (rawData.length === 4) ChangeChannel(socket, CChangeSubChannel.Unmarshal(rawData).num);
}
