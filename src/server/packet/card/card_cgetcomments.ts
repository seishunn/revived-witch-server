import CGetComments from '../../../data/def/card/cgetcomments';

// Отзывы о куклах — data/common/Comments/Comments.ts
export default async function(socket:any, rawData:Buffer) {
    const m: any = CGetComments.Unmarshal(rawData);
    require('../../../data/common/Comments/Comments').GetComments(socket, Number(m.roleId), Number(m.commentType), Number(m.lastIndex));
}
