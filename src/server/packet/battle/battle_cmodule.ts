// Сюжетный бой-«модуль» (Дилукка на 1-3 и т.п.): игра просит перейти к следующему этапу — StoryModules.ts
import CModule from '../../../data/def/battle/cmodule';
import { OnModuleRequest } from '../../../data/common/Progress/StoryModules';

export default async function (socket: any, rawData: Buffer) {
  const { id } = CModule.Unmarshal(rawData);
  await OnModuleRequest(socket, id);
}
