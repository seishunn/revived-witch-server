
import {Buffer} from 'buffer'
import BufferWriter from '../../../util/buffer/BufferWriter';
import BufferReader from '../../../util/buffer/BufferReader';

interface CActivityDailySupply {
	activityId : number;
}

class CActivityDailySupply {
    static DefaultData: CActivityDailySupply = {
	activityId : 0,
    }

    static Unmarshal(buffer: Buffer): CActivityDailySupply { 
	const reader = new BufferReader(buffer)
try{
	CActivityDailySupply.DefaultData.activityId = reader.readInt32()} catch (e) {
	console.error(e);
}
 
	return Object.assign({},CActivityDailySupply.DefaultData);
    }

    static Marshal(data: CActivityDailySupply): Buffer { 
	const buffer=new BufferWriter();
try{
	buffer.writeInt32(data.activityId)} catch (e) {
	console.error(e);
}

	return buffer.getBuffer();
    }
}


export default CActivityDailySupply;