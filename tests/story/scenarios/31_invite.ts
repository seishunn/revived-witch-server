// Приглашения (User/Invite.ts): «Witch's Invitation» (9) — свой код, «поделиться» раз в неделю, список приглашённых,
// награды за приглашённых по уровням; «Invited gift pack» (8) — ввести код, баннер 8 после этого скрыт.
import {H,run} from '../harness';
const {q,CmdID,s,out,start}=H;
const path=require('path');
const I=q('data/common/User/Invite'),E=q('data/common/Activity/Events'),SC=q('data/common/Shop/ShopConfig'),R=q('data/common/Battle/Rewards');
const names:any={};for(const m of Object.keys(CmdID))for(const [k,v] of Object.entries<any>(CmdID[m]))if(/^s/.test(k))names[v]=k;
const last:any={},all:any={};
const spy=(p:string)=>{const X=q('data/def/'+p).default,m=X.Marshal.bind(X);X.Marshal=(v:any)=>{const k=p.split('/')[1];last[k]=v;(all[k]=all[k]||[]).push(v);return m(v)}};
for(const p of ['activity/sopeninviteshare','activity/sinviteweekshare','activity/sopeninviteelist','activity/sgetinvitationrewardslist','activity/sreceiveinvitationreward','activity/suseinvitationcode','activity/slightinvitationredpoint','notify/ssendmsgnotify'])spy(p);
// сохранённые аккаунты сервера — без запуска сервера
const pool:any={};const idx=require.resolve(path.resolve(__dirname,'../../../src/index'));
(require.cache as any)[idx]={id:idx,filename:idx,loaded:true,exports:{default:{AccountData:pool}}};
const cnt=(u:any,id:number)=>SC.GetItemCount(u,id);
const realNow=Date.now;let shift=0;(Date as any).now=()=>realNow()+shift;
const rw=()=>last.sgetinvitationrewardslist.rewardsList.map((r:any)=>`${r.rewardID}:${r.rewardState}(${r.progress})`).join(' ');
run(async()=>{
 await start(13002);
 // пригласивший — игрок сценария; приглашённые — копии аккаунта с другими номерами
 const me=s.userData;me.PlayerInfo.UserInfo.userid=1000001;delete me.PlayerInfo.UserInfo.invite;
 pool.me=me;
 const mk=(id:number,lv:number)=>{const u=structuredClone(me);u.PlayerInfo.UserInfo.userid=id;u.PlayerInfo.UserInfo.userlevel=lv;delete u.PlayerInfo.UserInfo.invite;u.PlayerInfo.Friends=[];pool['u'+id]=u;return u};
 const others=[mk(2000001,3),mk(2000002,6),mk(2000003,12)];
 const sock=(u:any)=>({userData:u,send(c:any){(sock as any).log.push(names[c]||c)}});(sock as any).log=[];
 const code=I.CodeOf(me);
 I.OpenShare(s);let o=last.sopeninviteshare;out('--- окно: код',o.invitationCode,'| неделя',o.weekshare,'| приглашено',o.inviteeNum,'/',o.limitNum);
 all.slightinvitationredpoint=[];I.OnLogin(s);out('    красные точки',JSON.stringify(all.slightinvitationredpoint.map((x:any)=>x.redpoint)));
 const s0=cnt(me,35008);await I.WeekShare(s);out('--- «поделиться»: Soul +',cnt(me,35008)-s0,'| ответ',!!last.sinviteweekshare);
 const n=(all.sinviteweekshare||[]).length;await I.WeekShare(s);out('    ещё раз на этой неделе: ответов',(all.sinviteweekshare||[]).length-n);
 I.OpenShare(s);out('    окно: неделя',last.sopeninviteshare.weekshare);
 // ввести код
 const a=sock(others[0]);
 await I.UseCode(a,'ZZZZZZ');out('--- чужой несуществующий код: result',last.suseinvitationcode.result,'msg',last.ssendmsgnotify.msgId);
 await I.UseCode(s,code);out('    свой код: result',last.suseinvitationcode.result,'msg',last.ssendmsgnotify.msgId);
 for(const u of others){const x=sock(u);const b0=cnt(u,35008);await I.UseCode(x,code.toLowerCase());out('    игрок',u.PlayerInfo.UserInfo.userid,'(ур.',u.PlayerInfo.UserInfo.userlevel+'): result',last.suseinvitationcode.result,'| Soul +',cnt(u,35008)-b0)}
 await I.UseCode(a,code);out('    повторно: result',last.suseinvitationcode.result,'msg',last.ssendmsgnotify.msgId);
 E.GetEvents().events[8]={enabled:true,start:0,end:0};
 out('    баннер 8: у приглашённого',E.ActiveList(Date.now(),others[0]).some(([id]:any)=>id===8),'| у пригласившего',E.ActiveList(Date.now(),me).some(([id]:any)=>id===8));
 // список и награды
 I.OpenInviteeList(s);out('--- список приглашённых:',last.sopeninviteelist.users.map((u:any)=>`${u.baseUserData.userId}/ур.${u.baseUserData.userLv}/${u.identity}`).join(' '),'| лимит',last.sopeninviteelist.limitNum);
 I.SendRewards(s);out('    награды:',rw());
 const g0=cnt(me,35008);await I.ReceiveReward(s,1);let rr=last.sreceiveinvitationreward;out('--- забрать 1: result',rr.result,'| следующая',`${rr.nextReward.rewardID}:${rr.nextReward.rewardState}(${rr.nextReward.progress})`,'| Soul +',cnt(me,35008)-g0);
 await I.ReceiveReward(s,4);out('    недоступная 4: result',last.sreceiveinvitationreward.result);
 await I.ReceiveReward(s,6);await I.ReceiveReward(s,11);rr=last.sreceiveinvitationreward;out('    6 и 11: result',rr.result,'| следующая у последней',rr.nextReward.rewardID,rr.nextReward.rewardState);
 I.SendRewards(s);out('    награды:',rw());
 // рост уровня приглашённого
 R.AddPlayerExp(others[0],1e7);I.SendRewards(s);out('--- приглашённый вырос до',others[0].PlayerInfo.UserInfo.userlevel,'| награды:',rw());
 // лимит 20
 const st=I.StateOf(me);while(st.invitees.length<20)st.invitees.push(String(3000000+st.invitees.length));
 const z=mk(2000099,1);await I.UseCode(sock(z),code);out('--- 21-й игрок: result',last.suseinvitationcode.result,'msg',last.ssendmsgnotify.msgId);
 // следующая неделя
 shift=7*86400000;I.OpenShare(s);out('--- через неделю: неделя',last.sopeninviteshare.weekshare);shift=0;
});
