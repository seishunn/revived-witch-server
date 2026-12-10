import CChooseBattleEvent from '../../../data/def/activity/cchoosebattleevent';
import { ChooseEvent } from '../../../data/common/Activity/SummerEcho';

// Summer Echo: событие между боями испытаний
export default async function(socket: any, rawData: Buffer) {
    const { eventId } = CChooseBattleEvent.Unmarshal(rawData);
    ChooseEvent(socket, eventId);
};
