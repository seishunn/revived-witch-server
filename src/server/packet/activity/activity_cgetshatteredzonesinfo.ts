// The Broken Lands: зоны недели, награды, пройденные отряды — data/common/Activity/Broken.ts
export default async function(socket: any, rawData: Buffer) {
    require('../../../data/common/Activity/Broken').SendInfo(socket);
};
