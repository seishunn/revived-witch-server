import CDustSynthesis from '../../../data/def/login/cdustsynthesis';
import { DustSynthesis } from '../../../data/common/Role/Rune';

// Обмен зелий усиления (Role/Rune.ts)
export default async function(socket: any, rawData: Buffer) {
    const { dustId, num } = CDustSynthesis.Unmarshal(rawData);
    await DustSynthesis(socket, dustId, num);
};
