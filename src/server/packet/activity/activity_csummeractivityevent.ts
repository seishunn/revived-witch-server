import CSummerActivityEvent from '../../../data/def/activity/csummeractivityevent';
import { OnEvent } from '../../../data/common/Activity/IsleAdventure';

// Isle Adventure: событие на участке — сюжет, бой (lineupID), магазин, ларёк, арбузы, витрина
export default async function(socket: any, rawData: Buffer) {
    const { constructionID, eventID, lineupID } = CSummerActivityEvent.Unmarshal(rawData);
    const err = await OnEvent(socket, constructionID, eventID, lineupID);
    if (err) console.log(`[Isle Adventure] ${err}`);
};
