import Choldparty from '../../../data/def/party/choldparty';
import { Create } from '../../../data/common/Guild/Guild';

// Создание гильдии (Guild/Guild.ts)
export default async function(socket: any, rawData: Buffer) {
    const { partyName, partyDeclaration, autoAcceptApply, avatarId } = Choldparty.Unmarshal(rawData) as any;
    await Create(socket, partyName, partyDeclaration, autoAcceptApply, avatarId);
};
