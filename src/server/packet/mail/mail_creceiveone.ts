import CReceiveOne from '../../../data/def/mail/creceiveone';
import { Receive } from '../../../data/common/Mail/Mail';

export default async function(socket:any, rawData:Buffer) {
    await Receive(socket, [Number(CReceiveOne.Unmarshal(rawData).uniqueId)]);
};
