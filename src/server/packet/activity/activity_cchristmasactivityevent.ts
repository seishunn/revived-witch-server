import CChristmasActivityEvent from '../../../data/def/activity/cchristmasactivityevent';
import { OnEvent } from '../../../data/common/Activity/Christmas';

// Событие на двери рождественской карты: сюжет, бой, выбор ветки, ужин, переход между картами
export default async function(socket: any, rawData: Buffer) {
    const { constructionID, eventID, lineupID } = CChristmasActivityEvent.Unmarshal(rawData);
    const err = await OnEvent(socket, constructionID, eventID, lineupID);
    if (err) console.log(`[Рождество] ${err}`);
};
