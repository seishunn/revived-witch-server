import CDialogueBuy from '../../../data/def/activity/cdialoguebuy';
import { DialogueBuy } from '../../../data/common/Activity/Lunia';

// Boutique: шоколад за монеты города (иногда букет)
export default async function(socket: any, rawData: Buffer) {
    const { id } = CDialogueBuy.Unmarshal(rawData);
    const err = await DialogueBuy(socket, Number(id));
    if (err) console.log(`[Луния] ${err}`);
};
