import CNewComment from '../../../data/def/card/cnewcomment';

// Отзывы о куклах — data/common/Comments/Comments.ts
export default async function(socket:any, rawData:Buffer) {
    const m: any = CNewComment.Unmarshal(rawData);
    require('../../../data/common/Comments/Comments').NewComment(socket, Number(m.roleId), m.comment);
}
