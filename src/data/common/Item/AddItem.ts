import { CmdID } from '../../../data/CmdID';

import CItemClassToLoad from '../../../data/excel/item/citemclasstoload.json';
import CItemAttr from '../../../data/excel/item/citemattr.json';
import BagTypes from '../../../data/bean/item/beans/bagtypes';
import Item from '../../bean/item/beans/item';
import {UserData} from '../../../db/UserData';
import ItemInfo from '../../bean/item/beans/iteminfo';

import SReceiveItems from '../../def/item/sreceiveitems';
import SAddItem from '../../def/item/sadditem';
import { IsEquip, AddEquips, EquipSlotOf } from '../Equip/Equip';
import { IsFurnitureId, AddFurniture } from '../Yard/Furniture';
import SModifyItemNum from '../../def/item/smodifyitemnum';
import SReqCoinNum from '../../../server/import/item/sreqcoinnum';

const ItemEnum = {
    BASEITEM: 1,//道具
    EQUIP: 2,//装备
    SKILL: 3,//技能
    CONSUMAABLE: 4,//可消费
}

// silent=true — не показывать окно «Получены предметы» (например, во время анимации призыва)
export default async function (socket:any,items:[number,number][],silent:boolean=false) {
    // Предметы-наряды сразу становятся нарядами (Role/Skins.ts)
    try { require("../User/Achievement").OnItems(socket, items); } catch (e) { console.error(e); } // счётчики достижений
    items = require('../Role/Skins').TakeSkinItems(socket, items);
    // Chrono Crystal во время Chrono Gifts — опыт пасса, не предмет (Activity/ChronoGifts.ts)
    let chronoCrystals = 0;
    try { const cg = require('../Activity/ChronoGifts').TakeCrystals(socket, items); items = cg.items; chronoCrystals = cg.crystals; } catch (e) { console.error(e); }
    const User = new UserData(socket.userData);
    const AddItemInfos:typeof ItemInfo.DefaultData[]=[];
    const AddItemDatas:typeof Item.DefaultData[]=[];

    // Снаряжение — отдельные предметы со своими характеристиками (см. Equip.ts)
    const equipIds: number[] = [];
    items = items.filter(([id, num]) => {
        if (!IsEquip(id)) return true;
        for (let i = 0; i < num; i++) equipIds.push(id);
        return false;
    });
    if (equipIds.length) {
        try { require("../User/Achievement").Count(socket.userData, "equips", equipIds.length); } catch {}
        const made = AddEquips(socket, equipIds);
        for (const e of made) AddItemInfos.push({ gain: 0, id: e.id, itemtype: 2, bagtype: BagTypes.EQUIPBAG, number: 1, delTime: [] } as any);
    }
    // Мебель — каждая вещь отдельно (у каждой свой ключ, см. Yard/Furniture.ts)
    const furniture = items.filter(([id]) => IsFurnitureId(id));
    if (furniture.length) {
        items = items.filter(([id]) => !IsFurnitureId(id));
        AddItemInfos.push(...AddFurniture(socket, furniture));
    }
    
    try {
        const ItemData=Object.values(CItemAttr.Data);
        const ItemType=Object.values(CItemClassToLoad.Data);
    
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
    
        const newItemsByBag = new Map<number, typeof Item.DefaultData[]>();
        items.forEach(([itemid,num])=>{
            const AddItem = ItemData.find(item=>item.id===itemid);
            if(AddItem){
                const AddItemType = ItemType.find(item=>item.id===AddItem.itemtypeid).name;
    
                let gain=0;
                
                if("技能"===AddItemType){
                    gain=1;
                }
                const BagType=AddBagTypeEnum[AddItemType];
        
                const deadlines = require('./LimitedItems').Deadlines(itemid, num);
                const AddItemInfo:typeof ItemInfo.DefaultData={
                    gain:gain,
                    id:itemid,
                    itemtype:AddItemTypeEnum[AddItemType],
                    bagtype:BagType,
                    number:num,
                    delTime: deadlines,
                }
        
                const AddItemData:typeof Item.DefaultData={
                    id : itemid,
                    itemtype : AddItemTypeEnum[AddItemType],
                    flags : 0,
                    key : itemid,
                    position : 0,
                    number : num,
                    delTime : deadlines,
                    extra : { //不是装备就忽略
                        equipType : 0,//--装备类型
                        stage : 0,//--突破等级
                        level : 0,//--强化等级
                        exp : 0,//--当前强化等级的经验
                        power : 0,//--装备评分
                        baseAttr : [],//--基础属性
                        finalAttr : [],//--最终属性
                        randomEntry : [],//--随机词条
                        preRandomEntry : [],
                        skillRandomEntry : {
                            index : 0,
                            randomId : 0,
                            kind : 0,
                            attr : 0,
                            attrValue : 0,
                            skill : 0,
                        },
                        finalAttrRandomEntry : {
                            index : 0,
                            randomId : 0,
                            kind : 0,
                            attr : 0,
                            attrValue : 0,
                            skill : 0,
                        },
                        preFinalAttrRandomEntry : {
                            index : 0,
                            randomId : 0,
                            kind : 0,
                            attr : 0,
                            attrValue : 0,
                            skill : 0,
                        },
                        roleId : 0,//--装备所在的角色KEY 为0表示未装备
                        lock : 0,//--装备是否锁定
                        viewDetails : 0,//0未查看 1已查看
                        range : [],//--属性成长值
                        recommend : 0,//--推荐值
                        luck : 0,
                        nextEnchantCost : 0,
                        enchant : 0,//-- 是否附魔过
                    },
                }
                AddItemInfos.push(AddItemInfo);
        
                
                User.PlayerInfo.Bags.forEach(([bagtype,data])=>{
                    if(bagtype===BagType){
                        const BagItem = data.items.find(data=>data.id===itemid);
                        if(BagItem===undefined){
                            data.items.push(AddItemData);
                            AddItemDatas.push(AddItemData); // только новые предметы, иначе клиент выставит число = прибавке
                            data.capacity+=1;
                            const newItems = newItemsByBag.get(BagType);
                            if (newItems) newItems.push(AddItemData);
                            else newItemsByBag.set(BagType, [AddItemData]);
                        }else{
                            const Itemindex=data.items.findIndex(data=>data.id===itemid);
                            data.items[Itemindex].number+=num;
                            if (deadlines.length) BagItem.delTime = (BagItem.delTime || []).concat(deadlines);
                            // sadditem вместо smodifyitemnum (клиент падает, если предмета нет в его сумке)
                            socket.send(CmdID.item.sadditem,
                                SAddItem.Marshal({ bagType: BagType, data: [data.items[Itemindex]] })
                            );
                        }
                    }
                });
            }
            
        });
        
        if (chronoCrystals > 0) AddItemInfos.push({ gain: 0, id: 35058, itemtype: ItemEnum.BASEITEM, bagtype: BagTypes.VALUABLEBAG, number: chronoCrystals, delTime: [] } as any); // только в окне наград
        if(!silent) socket.send(CmdID.item.sreceiveitems,
            SReceiveItems.Marshal({
                itemList: AddItemInfos,
            })
        );
        for (const [bagType, data] of newItemsByBag) {
            socket.send(CmdID.item.sadditem,
                SAddItem.Marshal({
                    bagType,
                    data,
                })
            );
        }
    } catch (e) {
        console.error(e);
    }
    
    await SReqCoinNum(socket);

    socket.userData=User;
    require('../User/Heads').SyncHeads(socket); // предмет рамки — новая рамка
    require('../Progress/Tasks').OnChange(socket); // задания «собрать предмет» — Tasks.ts
    try { require('../Activity/ChronoGifts').FlushPass(socket); } catch (e) { console.error(e); } // пасс Chrono Gifts вырос
    try { await require('../Activity/DreamSpiral').OnItemsAdded(socket, items); } catch (e) { console.error(e); } // Dream Shards -> уровни Dream Maelstrom
    try { require("../User/Achievement").Check(socket); } catch (e) { console.error(e); }
    return {AddItemInfos,AddItemDatas};
}
