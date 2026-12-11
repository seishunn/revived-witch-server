import { CmdID } from '../../CmdID';
import courses from '../../excel/courtyard/clighttrainingcourse.json';
import levels from '../../excel/courtyard/clighttraininglvl.json';
import rarities from '../../excel/courtyard/clighttrainingrarity.json';
import SStartTrain from '../../def/yard/sstarttrain';
import SArriveTrainTime from '../../def/yard/sarrivetraintime';
import SStopTrain from '../../def/yard/sstoptrain';
import SCompleteTrain from '../../def/yard/scompletetrain';
import SSendMsgNotify from '../../def/notify/ssendmsgnotify';
import { GetItemCount } from '../Shop/ShopConfig';
import UpRoleExp, { AtLevelCap } from '../Role/UpRoleExp';
import { B, GetYard, Level } from './Yard';
import { GetRoom, SetRoles } from './Cabin';

const UNSTARTED = 1, RUNNING = 2, COMPLETE = 3;
type Slot = { id: number; roleId: number; endsAt: number };
const courseById = new Map(courses.Data.map(course => [course.id, course]));

function Pick<T>(entries: T[], weight: (entry: T) => number): T {
    let remaining = Math.random() * entries.reduce((sum, entry) => sum + weight(entry), 0);
    return entries.find(entry => (remaining -= weight(entry)) < 0) ?? entries[0];
}

function NewSlot(level: typeof levels.Data[number]): Slot {
    const grades = rarities.Data.filter(grade => (level.gradeproportion[grade.id - 1] ?? 0) > 0);
    const grade = Pick(grades, row => level.gradeproportion[row.id - 1]);
    const course = Pick(courses.Data.filter(row => row.trainingrarity === grade.id), row => row.appearproportion);
    return { id: course.id, roleId: 0, endsAt: 0 };
}

function Room(user: any) {
    const level = Level(GetYard(user), B.TRAIN);
    const config = levels.Data.find(row => row.id === level);
    if (!config) return { level, config, slots: [] as Slot[] };
    const state = user.PlayerInfo.UserInfo;
    const slots: Slot[] = state.trainingCamp ??= [];
    while (slots.length < config.maxcoursenum) slots.push(NewSlot(config));
    return { level, config, slots };
}

function SlotBean(slot: Slot, now = Date.now()) {
    const remaining = Math.max(0, slot.endsAt - now);
    return { id: slot.id, roleId: slot.roleId, leftTime: BigInt(remaining), status: !slot.roleId ? UNSTARTED : remaining > 0 ? RUNNING : COMPLETE };
}

export function TrainRoomBean(user: any) {
    const { level, config, slots } = Room(user);
    const now = Date.now();
    return { id: B.TRAIN, level, trainList: slots.slice(0, config?.maxcoursenum ?? 0).map(slot => SlotBean(slot, now)) };
}

export function IsTraining(user: any, roleId: number) {
    return (user.PlayerInfo.UserInfo.trainingCamp as Slot[] | undefined)?.some(slot => slot.roleId === roleId) ?? false;
}

function SlotAt(room: ReturnType<typeof Room>, index: number) {
    return index >= 0 && index < (room.config?.maxcoursenum ?? 0) ? room.slots[index] : undefined;
}

export async function Start(socket: any, index: number, roleId: number) {
    const user = socket.userData;
    const slot = SlotAt(Room(user), index);
    const course = slot && courseById.get(slot.id);
    const role = user.PlayerInfo.Roles.find((entry: any) => entry.id === roleId);
    if (!slot || !course || slot.roleId || !role || IsTraining(user, roleId)) return;
    const Mirror = require('./Mirror');
    if (Object.values(Mirror.StateOf(user).slots).some((entry: any) => entry.roles.includes(roleId))) return;
    if (GetItemCount(user, course.lightcostitem) < course.lightcostnum) {
        const notify = SSendMsgNotify.Marshal({ msgId: 100077, parameters: [] });
        socket.send(CmdID.notify.ssendmsgnotify, notify);
        return;
    }

    slot.roleId = roleId;
    slot.endsAt = Date.now() + course.trainingtime * 60_000;
    const yard = GetYard(user);
    const cabinLevel = Level(yard, B.ROOM);
    const cabin = GetRoom(yard, cabinLevel);
    for (const [floorId, floor] of Object.entries(cabin.floors)) {
        if (floor.roles.includes(roleId)) SetRoles(socket, cabin, cabinLevel, Number(floorId), floor.roles.filter(id => id !== roleId));
    }
    require('./Alchemy').OnRolesMoved(socket, [roleId]);
    await require('../Item/UseItem').default(socket, course.lightcostitem, course.lightcostnum);
    socket.send(CmdID.yard.sstarttrain, SStartTrain.Marshal({ index, train: SlotBean(slot) }));
}

export function Arrive(socket: any, index: number) {
    const slot = SlotAt(Room(socket.userData), index);
    if (slot?.roleId) socket.send(CmdID.yard.sarrivetraintime, SArriveTrainTime.Marshal({ index, train: SlotBean(slot) }));
}

export function Stop(socket: any, index: number) {
    const slot = SlotAt(Room(socket.userData), index);
    if (!slot?.roleId || slot.endsAt <= Date.now()) return;
    slot.roleId = 0;
    slot.endsAt = 0;
    socket.send(CmdID.yard.sstoptrain, SStopTrain.Marshal({ index }));
}

export async function Complete(socket: any, index: number) {
    const user = socket.userData;
    const room = Room(user);
    const slot = SlotAt(room, index);
    if (!room.config || !slot?.roleId || slot.endsAt > Date.now()) return;
    const course = courseById.get(slot.id);
    const role = user.PlayerInfo.Roles.find((entry: any) => entry.id === slot.roleId);
    if (!course || !role) return;

    const next = room.slots[index] = NewSlot(room.config);
    let resultType: number, result: string;
    if (AtLevelCap(user, role)) {
        const rate = rarities.Data.find(row => row.id === course.trainingrarity)!.manatransfer;
        const mana = Math.floor(course.trainingexpgain * rate / 100);
        await require('../Item/AddItem').default(socket, [[35002, mana]], true);
        resultType = 3;
        result = String(mana);
    } else {
        const before = role.lv;
        const xp = await UpRoleExp(socket, role.id, course.trainingexpgain);
        resultType = role.lv > before ? 2 : 1;
        result = resultType === 2 ? `${xp};${before};${role.lv}` : String(xp);
    }
    socket.send(CmdID.yard.scompletetrain, SCompleteTrain.Marshal({ index, train: SlotBean(next), resultType, result }));
}
