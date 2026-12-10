import { SendInfo } from '../../../data/common/Activity/Christmas';

// Открыть событие «Рождество» (кнопка в окне события, возврат после боя)
export default async function(socket: any, rawData: Buffer) {
    SendInfo(socket);
};
