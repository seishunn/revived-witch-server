// Домик ведьмы: у кукол дошёл таймер восстановления энергии — data/common/Yard/Energy.ts
export default async function(socket: any, rawData: Buffer) {
    require('../../../data/common/Yard/Energy').OnRecovery(socket);
};
