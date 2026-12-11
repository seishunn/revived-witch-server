
import {Buffer} from 'buffer'
import BufferWriter from '../../../util/buffer/BufferWriter';
import BufferReader from '../../../util/buffer/BufferReader';
import hyperlinks from '../../bean/chat/hyperlink';

interface CSendChatMsg {
	channelType : number;
	msg : string;
	hyperlinks : typeof hyperlinks.DefaultData[];
}

class CSendChatMsg {
    static DefaultData: CSendChatMsg = {
	channelType : 0,
	msg : "",
	hyperlinks : [],
    }

    static Unmarshal(buffer: Buffer): CSendChatMsg {
        const reader = new BufferReader(buffer);
        const channelType = reader.readInt32();
        const msg = reader.readString();
        const count = reader.readCompactUInt32();
        // В записи Hyperlink три поля фиксированного размера: int64, int32, int32.
        if (count * 16 !== buffer.length - reader.offset) throw new RangeError('Invalid chat hyperlinks');
        const links: CSendChatMsg['hyperlinks'] = [];
        for (let i = 0; i < count; i++) links.push(hyperlinks.Unmarshal(reader));
        return { channelType, msg, hyperlinks: links };
    }

    static Marshal(data: CSendChatMsg): Buffer { 
	const buffer=new BufferWriter();
try{
	buffer.writeInt32(data.channelType)
	buffer.writeString(data.msg)
	buffer.writeCompactInt32(Object.keys(data.hyperlinks).length);
	data.hyperlinks.forEach((value) => {
		buffer.writeBuffer(hyperlinks.Marshal(value))
	});} catch (e) {
	console.error(e);
}

	return buffer.getBuffer();
    }
}


export default CSendChatMsg;
