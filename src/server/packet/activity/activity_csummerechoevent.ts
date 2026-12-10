import CSummerEchoEvent from '../../../data/def/activity/csummerechoevent';
import { OnEvent } from '../../../data/common/Activity/SummerEcho';

// Summer Echo: событие на участке — сюжет, бой (lineupID), магазин, бой испытаний
export default async function(socket: any, rawData: Buffer) {
    const { constructionID, eventID, lineupID } = CSummerEchoEvent.Unmarshal(rawData);
    const err = await OnEvent(socket, constructionID, eventID, lineupID);
    if (err) console.log(`[Summer Echo] ${err}`);
};
