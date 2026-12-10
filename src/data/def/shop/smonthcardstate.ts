import {Buffer} from 'buffer'
import BufferWriter from '../../../util/buffer/BufferWriter';
import BufferReader from '../../../util/buffer/BufferReader';

// Как в клиенте (protocols/def/protocol/shop/smonthcardstate.lua): тип карты, сколько осталось (мс), дата окончания строкой
interface SMonthCardState {
	monthCardType : number;
	remainTime : bigint;
	endTime : string;
}

class SMonthCardState {
    static DefaultData: SMonthCardState = {
	monthCardType : 0,
	remainTime : 0n,
	endTime : '',
    }

    static Unmarshal(buffer: Buffer): SMonthCardState { 
	const reader = new BufferReader(buffer)
try{
	SMonthCardState.DefaultData.monthCardType = reader.readInt32()
	SMonthCardState.DefaultData.remainTime = reader.readInt64()
	SMonthCardState.DefaultData.endTime = reader.readString()} catch (e) {
	console.error(e);
}
 
	return Object.assign({},SMonthCardState.DefaultData);
    }

    static Marshal(data: SMonthCardState): Buffer { 
	const buffer=new BufferWriter();
try{
	buffer.writeInt32(data.monthCardType)
	buffer.writeInt64(BigInt(data.remainTime))
	buffer.writeString(data.endTime)} catch (e) {
	console.error(e);
}

	return buffer.getBuffer();
    }
}


export default SMonthCardState;
