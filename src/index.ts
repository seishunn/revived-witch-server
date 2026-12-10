import { Socket } from 'net';
import { echo } from 'coa-echo';
import { UserData } from './db/UserData';
import { CoaClient, CoaClientPool, CoaTcp } from './util/tcp/index';
import { getHandler } from './server/handler';
//加载配置文件 来初始化服务器
import { Config , GetProtocolType , TextMap , writeJson} from './data/LoadConfig';
import { Varint } from './util/varint';

class RWClient extends CoaClient {
  private buffer: Buffer = Buffer.alloc(0);
  // 接收到数据

  async attachSendMethod(socket: { send: (CmdID: any, Packet_Buffer: Buffer) => void; write: (arg0: Buffer) => void; }) {
    socket.send = (CmdID:number, Packet_Buffer:Buffer) => {
      const protocolName = GetProtocolType(CmdID);
      if (!protocolName) {
        echo.warn(`[Server] ${TextMap.CanotFoundProtocolName}: ${CmdID}`, );
        return;
      }
      echo.green(`[Server] ${TextMap.ReceivedPacket}: ${protocolName}`);
      try {
        const CmdID_Buffer = Varint.encode(CmdID);
        const head = Varint.encode(CmdID_Buffer.length + Packet_Buffer.length);
        const back = Buffer.concat([head, CmdID_Buffer, Packet_Buffer]);
        //console.log(back);
        socket.write(back); // 确保这里处理异步操作
      } catch (error) {
        echo.error(`[Error] ${TextMap.SendPacketError}: ${error}`);
      }
    };
  }
  
  // Очередь обработки: пакеты обрабатываются строго по порядку
  private processing: Promise<void> = Promise.resolve();

  async onData(raw: Buffer) {
    // Сеть может склеить несколько пакетов в один кусок или разрезать пакет на части.
    // Формат пакета: varint(длина) + varint(номер протокола) + данные; длина считает всё после себя.
    this.buffer = Buffer.concat([this.buffer, raw]);
    const packets: Buffer[] = [];
    while (this.buffer.length > 0) {
      let len: number, lenEnd: number;
      try {
        [len, lenEnd] = Varint.decode(this.buffer, 0);
      } catch {
        break; // длина ещё не пришла целиком
      }
      const start = lenEnd + 1;
      if (this.buffer.length < start + len) break; // ждём остаток пакета
      packets.push(this.buffer.subarray(start, start + len));
      this.buffer = this.buffer.subarray(start + len);
    }
    if (this.buffer.length === 0) this.buffer = Buffer.alloc(0);

    for (const packet of packets) {
      this.processing = this.processing.then(() => this.handlePacket(packet));
    }
    await this.processing;
  }

  private async handlePacket(packet: Buffer) {
    try {
      await this.attachSendMethod(this.socket);//增加send方法
      const [protocolType, protocolOffset] = Varint.decode(packet, 0);
      const ProtocolName = GetProtocolType(protocolType);
      const handler = getHandler(ProtocolName);

      if (handler) {
        const handler_buffer = packet.subarray(protocolOffset + 1);
        if (ProtocolName !== 'common_heart' && ProtocolName !== 'battle_crolemove') {
          echo.green(`[Client] ${TextMap.SendPacket}: ${ProtocolName}`);
        }
        await handler(this.socket, handler_buffer);

        // Клиент считает таймаут по времени последнего пакета ОТ сервера.
        // Пока игрок ходит, клиент шлёт только шаги (без пульса), а на шаги ответа нет —
        // через ~60 с клиент рвёт связь. Поэтому сами шлём пульс, если давно молчали.
        const now = Date.now();
        if (ProtocolName !== 'common_heart' && now - (this.socket.lastServerHeart || 0) > 5000) {
          this.socket.lastServerHeart = now;
          this.socket.write(Buffer.from([0x01, 0x64])); // varint(len=1) + varint(100 = common.heart), без данных
        }
      } else {
        echo.warn(`[Server] ${TextMap.NotFoundHandler}: ${ProtocolName} ( ${protocolType} )`);
      }
    } catch (error) {
      echo.error(`[Error] ${TextMap.UnknowError}: ${error}`);
    }
  }

  // 上线
  async onOnline(deviceId: string) {
    echo.cyan(`[Connect] ${deviceId} ${TextMap.ClientLoginSuccess}`)
  }

  // 下线
  async onOffline(deviceId: string) {
    try{
      echo.grey(`[DisConnect] ${deviceId} ${TextMap.ClientDisConnect}`)
      
      this.socket.userData.online = false;
      this.socket.userData.lastLogoutTime = BigInt(Date.now());
      require('./data/common/Friends/Friends').OnOffline(this.socket); // друзьям — «был N минут назад»

      this.socket.displayRole=0;
      await writeJson('src/data/Accounts.json',clientPool.AccountData)

      echo.cyan(`[Save] 服务器保存数据成功`);
    }catch(e){
      echo.error(`[Error] ${TextMap.UnknowError}: ${e}`);
    }
  }
}

class CustomClientPool extends CoaClientPool<RWClient> {
  newClient(socket: Socket) {
    return new RWClient(
      socket,
      `Session:${++this.increment}`,
      'RWClient'
    )
  }
}

// 创建一个客户端连接池
// аккаунты игроков: src/data/Accounts.json (не в git; на новом сервере — пустой список, игроки регистрируются при входе)
import fs from 'fs';
import path from 'path';
const accountsFile = path.join(__dirname, 'data', 'Accounts.json');
if (!fs.existsSync(accountsFile)) fs.writeFileSync(accountsFile, '{}', 'utf8');
const Accounts = JSON.parse(fs.readFileSync(accountsFile, 'utf8'));

const clientPool = new CustomClientPool()
clientPool.AccountData=Accounts;
// 创建一个tcp服务
const tcpServer = new CoaTcp(clientPool, Config.GameServer.port)

import httpServer from './http/http';
// 启动TCP服务
tcpServer.start();
// 启动HTTP服务

httpServer.listen(Config.SdkServer.port, () => {
  echo.cyan(`[SDK] Listening on port ${Config.SdkServer.port}`);
});

setInterval(async () => {
  await writeJson('src/data/Accounts.json',clientPool.AccountData);
  echo.cyan(`[Save] 服务器保存数据成功`);
}, 60000); // 60000毫秒等于1分钟

export default clientPool;
