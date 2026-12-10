import CLoverActivityEvent from '../../../data/def/activity/cloveractivityevent';
import { OnEvent } from '../../../data/common/Activity/Lunia';

// Событие на карте Лунии: сюжетная сцена, бой (с отрядом), окна «Gifts of Affection» и «Popularity Contest»
export default async function(socket: any, rawData: Buffer) {
    const { constructionID, eventID, lineupID } = CLoverActivityEvent.Unmarshal(rawData);
    const err = await OnEvent(socket, constructionID, eventID, lineupID);
    if (err) console.log(`[Луния] ${err}`);
};
