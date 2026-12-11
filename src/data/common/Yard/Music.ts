import { CmdID } from '../../CmdID';
import SLockSong from '../../def/yard/slocksong';
import SUnlockSong from '../../def/yard/sunlocksong';
import SMusicCollectionRewardsAchieved from '../../def/yard/smusiccollectionrewardsachieved';
import songsTable from '../../excel/courtyard/caudioplayercell.json';
import floorsTable from '../../excel/courtyard/caudioplayer.json';
import rewardsTable from '../../excel/courtyard/caudioplayerachievement.json';
import { FloorById, GetProgress } from '../Progress/Progress';
import { GetItemCount } from '../Shop/ShopConfig';
import { B, GetYard, Level } from './Yard';

const songs = new Map(Object.values(songsTable.Data).map(song => [song.id, song]));
const required = new Map(Object.values(floorsTable.Data).flatMap(row =>
    row.cellID.map(id => [id, FloorById(row.floor)?.sort ?? Infinity] as const)));
const unlockable = (id: number, progress: number) => progress >= (required.get(id) ?? 0);

function State(user: any): { unlocked: number[]; seen: number[]; claimed: number[] } {
    return user.PlayerInfo.UserInfo.yardMusic ??= { unlocked: [], seen: [], claimed: [] };
}

export function MusicBean(socket: any, level: number) {
    const list: { id: number; statue: number }[] = [];
    if (level > 0) {
        const user = socket.userData;
        const state = State(user);
        const progress = GetProgress(user);
        // Клиент дописывает песни в альбомы при каждом SYardInfo/SInitMusic.
        const sent: Set<number> = socket.yardMusicSongsSent ??= new Set<number>();
        for (const id of songs.keys()) {
            const unlocked = state.unlocked.includes(id);
            if (sent.has(id) || (!unlocked && !unlockable(id, progress))) continue;
            list.push({ id, statue: unlocked ? 2 : state.seen.includes(id) ? 1 : 0 });
            sent.add(id);
        }
    }
    return { id: B.MUSIC, level, songs: list };
}

export function OnProgress(socket: any) {
    if (!socket.yardMusicSongsSent) return;
    const ids = MusicBean(socket, Level(GetYard(socket.userData), B.MUSIC)).songs.map(song => song.id);
    if (ids.length) socket.send(CmdID.yard.slocksong, SLockSong.Marshal({ id: ids }));
}

export function OpenAlbum(socket: any, album: number) {
    const user = socket.userData;
    if (!Level(GetYard(user), B.MUSIC)) return;
    const state = State(user);
    const progress = GetProgress(user);
    for (const song of songs.values()) {
        if (song.album === album && unlockable(song.id, progress) && !state.seen.includes(song.id)) state.seen.push(song.id);
    }
}

export async function Unlock(socket: any, id: number) {
    const user = socket.userData;
    const song = songs.get(id);
    if (!song || !Level(GetYard(user), B.MUSIC)) return;
    const state = State(user);
    if (state.unlocked.includes(id) || !unlockable(id, GetProgress(user))) return;
    const costs = song.unlockItems.map((item, index) => [item, song.itemsAmount[index]] as const);
    if (costs.some(([item, amount]) => GetItemCount(user, item) < amount)) return;
    OnProgress(socket);
    state.unlocked.push(id);
    for (const [item, amount] of costs) await require('../Item/UseItem').default(socket, item, amount);
    socket.send(CmdID.yard.sunlocksong, SUnlockSong.Marshal({ id }));
    SendRewards(socket);
}

function RewardAvailable(state: ReturnType<typeof State>, reward: typeof rewardsTable.Data[number]) {
    if (reward.audioRewardType === 1) return state.unlocked.length >= reward.audioRewardNum;
    const album = [...songs.values()].filter(song => song.album === reward.audioRewardNum);
    return album.length > 0 && album.every(song => state.unlocked.includes(song.id));
}

export function SendRewards(socket: any) {
    if (!Level(GetYard(socket.userData), B.MUSIC)) return;
    const state = State(socket.userData);
    const musicCollectionRewardsStates = rewardsTable.Data.map(reward => ({
        rewardsId: reward.id,
        rewardsStatue: state.claimed.includes(reward.id) ? 3 : RewardAvailable(state, reward) ? 2 : 1,
    }));
    socket.send(CmdID.yard.smusiccollectionrewardsachieved, SMusicCollectionRewardsAchieved.Marshal({ musicCollectionRewardsStates }));
}

export async function ClaimRewards(socket: any, ids: number[]) {
    if (!Level(GetYard(socket.userData), B.MUSIC)) return;
    const state = State(socket.userData);
    const items: [number, number][] = [];
    for (const reward of rewardsTable.Data) {
        if (!ids.includes(reward.id) || state.claimed.includes(reward.id) || !RewardAvailable(state, reward)) continue;
        state.claimed.push(reward.id);
        reward.RewardId.forEach((item, index) => items.push([item, reward.RewardNum[index]]));
    }
    if (items.length) await require('../Item/AddItem').default(socket, items);
    SendRewards(socket);
}
