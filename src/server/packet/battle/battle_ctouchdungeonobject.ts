import CTouchDungeonObject from '../../../data/def/battle/ctouchdungeonobject';

// Касание объекта на этаже: жила маны, алтарь, кристалл маны (data/common/Progress/RandomItems.ts)
export default async function (socket: any, rawData: Buffer) {
    CTouchDungeonObject.DefaultData.keys = [];
    const { sceneId, keys } = CTouchDungeonObject.Unmarshal(rawData);
    await require('../../../data/common/Progress/RandomItems').Touch(socket, Number(sceneId), keys || []);
}
