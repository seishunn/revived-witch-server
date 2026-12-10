import CLikeComment from '../../../data/def/card/clikecomment';

// Отзывы о куклах — data/common/Comments/Comments.ts
export default async function(socket:any, rawData:Buffer) {
    const m: any = CLikeComment.Unmarshal(rawData);
    require('../../../data/common/Comments/Comments').LikeComment(socket, Number(m.commentKey), Number(m.roleId), Number(m.operate));
}
