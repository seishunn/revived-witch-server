// Куклы: замок на кукле (crolelock) и выбор двух активных навыков ведьмы (cselectwitchskills).
import {H,run} from '../harness';
const {q,s,out,start}=H;
const last:any={};
const spy=(p:string)=>{const X=q('data/def/'+p).default,m=X.Marshal.bind(X);X.Marshal=(v:any)=>{last[p.split('/')[1]]=v;return m(v)}};
for(const p of ['login/srolelock','skill/srefreshwitchskills'])spy(p);
const W=(p:string,v:any)=>q('data/def/'+p).default.Marshal(v);
const pk=(p:string)=>q('server/packet/'+p.split('/')[0]+'/'+p.replace('/','_')).default;
const SU=q('data/common/Role/SkillUnlock');
run(async()=>{
 await start(13002);
 s.send=()=>{};
 const roles=s.userData.PlayerInfo.Roles,doll=roles.find((r:any)=>!r.isLeader);
 await pk('login/crolelock')(s,W('login/crolelock',{roleId:doll.id}));out('--- замок куклы',doll.id,':',last.srolelock.lock,'| в сохранении',doll.lock);
 await pk('login/crolelock')(s,W('login/crolelock',{roleId:doll.id}));out('    снять:',last.srolelock.lock);
 const w=roles.find((r:any)=>r.isLeader);
 // открыть ведьме ещё навыки, если их мало
 for(const id of [6000101,6000601,6000201])if(!w.contractSkill.some((c:any)=>c.skillItemId===id))w.contractSkill.push({skillItemId:id,skillLevel:id,selected:0,power:0});
 const sk=()=>w.contractSkill.map((c:any)=>`${c.skillItemId}:${c.selected}`).join(' ');
 out('--- навыки ведьмы:',sk(),'| в бой',SU.BattleSkills(w).join(','));
 await pk('skill/cselectwitchskills')(s,W('skill/cselectwitchskills',{skillItemIds:[6000101,6000601]}));
 out('    выбрать 6000101 и 6000601:',last.srefreshwitchskills.changedSkills.map(([k,v]:any)=>`${k}:${v}`).join(' '),'| в бой',SU.BattleSkills(w).join(','));
 last.srefreshwitchskills=null;
 await pk('skill/cselectwitchskills')(s,W('skill/cselectwitchskills',{skillItemIds:[6000101]}));out('    один навык: ответ',!!last.srefreshwitchskills);
 await pk('skill/cselectwitchskills')(s,W('skill/cselectwitchskills',{skillItemIds:[6000101,9999999]}));out('    неоткрытый навык: ответ',!!last.srefreshwitchskills,'|',sk());
});
