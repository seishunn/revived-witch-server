import CCompleteTask from '../../../data/def/yard/ccompletetask';
import { Complete } from '../../../data/common/Yard/Yard';

// Забрать готовую стройку (кнопка Finish)
export default async function(socket: any, rawData: Buffer) {
    const { id } = CCompleteTask.Unmarshal(rawData);
    const err = await Complete(socket, id);
    if (err) console.log(`[двор] завершение ${id}: ${err}`);
};
