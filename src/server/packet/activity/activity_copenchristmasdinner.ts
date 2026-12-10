import { SendDinner } from '../../../data/common/Activity/Christmas';

// Рождественский ужин: какое угощение сейчас и съедено ли
export default async function(socket: any, rawData: Buffer) {
    SendDinner(socket);
};
