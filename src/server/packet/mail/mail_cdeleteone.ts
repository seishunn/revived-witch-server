import CDeleteOne from '../../../data/def/mail/cdeleteone';
import { Delete } from '../../../data/common/Mail/Mail';

export default async function(socket:any, rawData:Buffer) {
    Delete(socket, [Number(CDeleteOne.Unmarshal(rawData).uniqueId)]);
};
