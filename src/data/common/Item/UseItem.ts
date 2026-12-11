import { CmdID } from '../../../data/CmdID';
import {UserData} from '../../../db/UserData';
import SReqCoinNum from '../../../server/import/item/sreqcoinnum';
import BagTypes from '../../../data/bean/item/beans/bagtypes';
import CItemClassToLoad from '../../../data/excel/item/citemclasstoload.json';
import CItemAttr from '../../../data/excel/item/citemattr.json';

import SAddItem from '../../def/item/sadditem';

const ItemEnum = {
    BASEITEM: 1,//道具
    EQUIP: 2,//装备
    SKILL: 3,//技能
    CONSUMAABLE: 4,//可消费
}

const AddItemTypeEnum={
    "货币":ItemEnum.BASEITEM,
    "表情包":ItemEnum.BASEITEM,
    "头像":ItemEnum.BASEITEM,
    "普通物品":ItemEnum.BASEITEM,
    "地宫物品":ItemEnum.BASEITEM,
    "任务物品":ItemEnum.BASEITEM,
    "礼包":ItemEnum.BASEITEM,
    "人偶":ItemEnum.BASEITEM,
    "专属装备":ItemEnum.BASEITEM, // клиент считает уникальное оружие обычным предметом
    "武器":ItemEnum.EQUIP,
    "饰品":ItemEnum.EQUIP,
    "防具":ItemEnum.EQUIP,
    "梦境碎片":ItemEnum.BASEITEM,
    "头像框":ItemEnum.BASEITEM,
    "家具":ItemEnum.BASEITEM,
    "好感度道具":ItemEnum.BASEITEM,
    "魔力结晶":ItemEnum.BASEITEM,
    "外观":ItemEnum.BASEITEM,
    "技能":ItemEnum.SKILL,
};

const AddBagTypeEnum={
    "货币":BagTypes.VALUABLEBAG,
    "表情包":BagTypes.BAG,
    "头像":BagTypes.BAG,
    "普通物品":BagTypes.BAG,
    "地宫物品":BagTypes.BAG,
    "任务物品":BagTypes.VALUABLEBAG,
    "礼包":BagTypes.VALUABLEBAG,
    "人偶":BagTypes.VALUABLEBAG,
    "专属装备":BagTypes.VALUABLEBAG,
    "武器":BagTypes.EQUIPBAG,
    "饰品":BagTypes.EQUIPBAG,
    "防具":BagTypes.EQUIPBAG,
    "梦境碎片":BagTypes.VALUABLEBAG,
    "头像框":BagTypes.BAG,
    "家具":BagTypes.FURNITURE_BAG,
    "好感度道具":BagTypes.BAG, // подарки — в обычной сумке: окно подарков ищет только там (Role/Favour.ts)
    "魔力结晶":BagTypes.VALUABLEBAG,
    "外观":BagTypes.BAG,
    "技能":BagTypes.BAG,
}

export default async function (socket:any,itemID:number,itemNum:number) {
    const User = new UserData(socket.userData);

    const ItemData=Object.values(CItemAttr.Data);
    const ItemType=Object.values(CItemClassToLoad.Data);
    const AddItem = ItemData.find(item=>item.id===itemID).itemtypeid;
    const AddItemType = ItemType.find(item=>item.id===AddItem).name;
    const BagType=AddBagTypeEnum[AddItemType];

    User.PlayerInfo.Bags.forEach(([bagtype, bag]) => {
        if(bagtype===BagType){
            const ModifyItem=bag.items.find(item=>item.id===itemID);
            if(ModifyItem){
                const limited = require('./LimitedItems');
                if (limited.IsLimited(itemID)) {
                    const count = limited.AvailableCount(ModifyItem);
                    if (count < itemNum) return;
                    const now = Date.now();
                    const tracked = (ModifyItem.delTime || []).filter(t => Number(t) > now);
                    const untracked = Math.max(0, count - tracked.length);
                    ModifyItem.delTime = tracked.concat(limited.Deadlines(itemID, untracked, now)).sort((a, b) => Number(a) - Number(b)).slice(itemNum);
                    ModifyItem.number = count;
                }
                ModifyItem.number=ModifyItem.number-itemNum;
                // sadditem вместо smodifyitemnum: клиент падает на smodifyitemnum, если предмета
                // нет в его копии сумки, а sadditem и обновит количество, и создаст предмет
                socket.send(CmdID.item.sadditem,
                    SAddItem.Marshal({ bagType: bagtype, data: [ModifyItem] })
                );
                
            }
        }
    });
    
    await SReqCoinNum(socket);

    socket.userData=User;
    if (itemNum > 0) try { require('../Activity/Puzzle').OnItemSpent(socket, itemID, itemNum); } catch (e) { console.error(e); } // задания пазла: потратить ману / души
    if (itemNum > 0) try { require('../Activity/DreamSpiral').OnItemSpent(socket, itemID, itemNum); } catch (e) { console.error(e); } // поручения Dream Maelstrom: мана, Friend Points, души
}
