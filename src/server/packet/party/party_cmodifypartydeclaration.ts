import Cmodifypartydeclaration from '../../../data/def/party/cmodifypartydeclaration';
import { ModifyDeclaration } from '../../../data/common/Guild/Guild';

// Изменить описание гильдии (Guild/Guild.ts)
export default async function(socket: any, rawData: Buffer) {
    const { partyId, partyDeclaration } = Cmodifypartydeclaration.Unmarshal(rawData) as any;
    ModifyDeclaration(socket, Number(partyId), partyDeclaration);
};
