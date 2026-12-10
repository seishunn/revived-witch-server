import CArriveDeadLine from '../../../data/def/yard/carrivedeadline';

// Зеркало: «Завершить» исследование (data/common/Yard/Mirror.ts)
export default async function(socket: any, rawData: Buffer) {
    const { positionId } = CArriveDeadLine.Unmarshal(rawData);
    const err = await require('../../../data/common/Yard/Mirror').Finish(socket, positionId);
    if (err) console.log(`[Зеркало] завершение ${positionId}: ${err}`);
};
