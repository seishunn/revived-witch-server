import C from '../../../data/def/activity/cchoosemazecard';
import { ChooseCard } from '../../../data/common/Activity/ChronoGifts';

// Chrono Maze: ход на выбранное число клеток
export default async function(socket: any, rawData: Buffer) {
    const { card } = C.Unmarshal(rawData);
    await ChooseCard(socket, Number(card));
};
