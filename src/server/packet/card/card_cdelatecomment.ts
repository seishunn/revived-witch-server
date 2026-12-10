import CDelateComment from '../../../data/def/card/cdelatecomment';

// Отзывы о куклах — data/common/Comments/Comments.ts
export default async function(socket:any, rawData:Buffer) {
    const m: any = CDelateComment.Unmarshal(rawData);
    require('../../../data/common/Comments/Comments').DeleteComment(socket, Number(m.commentKey), Number(m.roleid));
}
