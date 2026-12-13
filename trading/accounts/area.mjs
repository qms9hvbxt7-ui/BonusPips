import {signed,record,workspace,demoList,logout} from '../member.mjs?v=10';
import {fresh,validate,metrics} from '../prototype/engine.mjs?v=7';
const $=id=>document.getElementById(id),cloud=signed(),fmt=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const usd=n=>fmt.format(n),date=n=>new Date(n).toLocaleString('en-GB');
const profiles=[],ready=$('portfolio'),system=matchMedia('(prefers-color-scheme: dark)');
let editing=null,writing=false,limit=30,statement=[];
const field=(tag,text,cls)=>{const el=document.createElement(tag);el.textContent=text;if(cls)el.className=cls;return el;};
const stats=(el,rows)=>{el.replaceChildren();for(const [label,value] of rows){const item=field('div',label);item.append(field('strong',value));el.append(item);}};
function theme(){const value=$('theme').value;document.body.classList.toggle('dark',value==='dark'||value==='system'&&system.matches);try{localStorage.setItem('bp.theme',value);}catch{}}
try{$('theme').value=localStorage.getItem('bp.theme')||'system';}catch{}
theme();$('theme').onchange=theme;system.onchange=theme;
$('layout').onclick=()=>{const list=$('cards').classList.toggle('list');$('inactive').classList.toggle('list',list);$('layout').textContent=list?'Grid view':'List view';};
const main='main',guest='bp.indicative.guest.v1';
function edit(profile){
 if(!cloud){location.assign('/trading/login/');return;}
 editing=profile;
 $('setup').hidden=!!profile;$('details').reset();
 $('form-title').textContent=profile?'Edit nickname':'New demo account';
 $('nickname').value=profile?.data.nickname||'Demo '+profiles.length;
 $('error').textContent='';$('modal').showModal();
}
$('cancel').onclick=()=>$('modal').close();
$('modal').oncancel=e=>{if(writing)e.preventDefault();};
$('create').onclick=()=>edit(null);
async function change(profile,data){
 if(writing)return;
 writing=true;
 $('details').inert=ready.inert=true;
 $('status').textContent='Saving…';
 try{
  const product=profile?.product||Array.from({length:9},(_,i)=>'demo'+(i+1)).find(k=>!profiles.some(p=>p.product===k));
  if(!product)throw Error('All nine additional demos are in use. Restore an archived account to use it again.');
  const {revision}=await workspace(product,{revision:profile?.revision??null,data});
  if(profile)Object.assign(profile,{data,revision});else profiles.push({product,data,revision});
  $('modal').close();render();
 }catch(e){$('status').textContent=$('error').textContent=e.message;}
 finally{writing=false;$('details').inert=ready.inert=false;}
}
$('details').onsubmit=e=>{
 e.preventDefault();
 try{
  const nickname=$('nickname').value.trim();if(!nickname)throw Error('Enter a nickname.');
  const data=editing?{...editing.data,nickname}:{schema:1,created:Date.now(),archived:null,nickname,state:fresh($('funds').value,$('ratio').value)};
  change(editing,data);
 }catch(e){$('error').textContent=e.message;}
};
function card(p){
 const {nickname,state:s,archived}=p.data,base=p.product===main,m=metrics(s),box=field('article','','card');
 box.append(field('div',base?'PRIMARY DEMO  /  USD':'DEMO 0'+p.product.slice(-1)+'  /  USD','tag'),field('h3',nickname),field('div',usd(m.balance),'amount'));
 const numbers=field('div','','stats');stats(numbers,[['Equity',usd(m.equity)],['Floating P&L',usd(m.unrealised)],['Free margin',usd(m.freeMargin)],['Leverage',s.leverage?'1:'+s.leverage:'By market']]);box.append(numbers);
 const actions=field('div','','actions');
 function button(label,fn){const btn=field('button',label);btn.onclick=fn;actions.append(btn);}
 if(archived){box.append(field('p','Manually archived · '+date(archived)));button('Restore',()=>change(p,{...p.data,archived:null}));}
 else{
  const terminal=new URL('/trading/prototype/',location.origin);
  if(!base)terminal.searchParams.set('account',p.product);
  if(!cloud)terminal.searchParams.set('guest','1');
  for(const [label,action] of [['Trade',''],['Deposit','deposit'],['Withdraw','withdraw'],['Settings','settings']]){
   const link=field('a',label,action?'button':'gold'),url=new URL(terminal);
   if(action)url.searchParams.set('action',action);
   link.href=url.href;actions.append(link);
  }
  if(!base){
   button('Rename',()=>edit(p));
   if(!s.positions.length&&!s.orders.length)button('Archive',()=>change(p,{...p.data,archived:Date.now()}));
   else box.append(field('p','Close positions and cancel pending orders before archiving.'));
  }
 }
 button('Statement',()=>{$('filter').value=p.product;report();$('performance').scrollIntoView();});
 box.append(actions);return box;
}
function render(){
 const chosen=$('filter').value,mode=$('sort').value;
 profiles.sort((a,b)=>mode==='free'?metrics(b.data.state).freeMargin-metrics(a.data.state).freeMargin:mode==='name'?a.data.nickname.localeCompare(b.data.nickname):(a.data.created-b.data.created)*(mode==='old'?1:-1));
 $('filter').replaceChildren(new Option('All accounts','all'));
 $('cards').replaceChildren();$('inactive').replaceChildren();
 for(const p of profiles){
  $(p.data.archived?'inactive':'cards').append(card(p));
  $('filter').add(new Option(p.data.nickname,p.product));
 }
 $('filter').value=chosen||'all';$('archive').hidden=!$('inactive').childElementCount;
 $('status').textContent=cloud?$('cards').childElementCount+' active · '+$('inactive').childElementCount+' archived · Virtual funds only':'Guest · Sign in for multiple demo accounts. Virtual funds only.';
 $('create').disabled=profiles.length>=10;
 if(!cloud)$('create').textContent='Sign in to add a demo';
 if(profiles.length>=10)$('create').textContent='10 demo slots used';
 ready.hidden=false;report();
}
function report(reset=true){
 if(reset)limit=30;
 const id=$('filter').value,days=Number($('period').value),since=days?Date.now()-days*86400000:0;
 const selected=profiles.filter(p=>id==='all'||id===p.product);
 const all=selected.flatMap(p=>[...p.data.state.history,...p.data.state.positions].map(t=>({...t,account:p.data.nickname,stamp:Date.parse(t.closedAt||t.openedAt)}))).filter(t=>t.stamp>=since).sort((a,b)=>a.stamp-b.stamp);
 const closed=all.filter(t=>t.closedAt),values=[0];let volume=0;
 for(const t of closed){values.push(values.at(-1)+t.profit);volume+=t.lots;}
 stats($('totals'),[['Net realised',usd(values.at(-1))],['Closed orders',closed.length],['Closed lots',volume.toFixed(2)],['Saved equity',usd(selected.reduce((n,p)=>n+metrics(p.data.state).equity,0))]]);
 const graph=$('curve'),min=Math.min(...values),max=Math.max(...values);
 graph.toggleAttribute('hidden',!closed.length);
 const y=n=>110-(n-min)/(max-min||1)*95;
 const line=document.createElementNS('http://www.w3.org/2000/svg','polyline');
 line.setAttribute('fill','none');line.setAttribute('stroke','currentColor');line.setAttribute('stroke-width',2);
 line.setAttribute('points',values.map((n,i)=>(10+i*700/Math.max(1,closed.length))+','+y(n)).join(' '));graph.replaceChildren(line);
 $('explain').textContent=closed.length?'Cumulative P&L by close, excluding wallet activity. Low '+usd(min)+' · High '+usd(max)+'. Saved equity is the latest snapshot.':'Closed trades will build your performance chart. Wallet activity does not count as profit.';
 const type=$('type').value;statement=all.reverse().filter(t=>type==='all'||(type==='closed')===!!t.closedAt);
 $('range').textContent=statement.length+' orders · '+$('filter').selectedOptions[0].text+' · '+$('period').selectedOptions[0].text+' · Filtered by close date or open date for active positions.';
 $('csv').disabled=!statement.length;$('next').hidden=statement.length<=limit;
 $('rows').replaceChildren();
 for(const t of statement.slice(0,limit)){
  const item=field('details','');item.append(field('summary',t.symbol+' · '+t.side.toUpperCase()+' '+t.lots+' · '+(t.closedAt?usd(t.profit):'Open')+' · '+date(t.stamp)));
  item.append(field('p',t.account+' #'+t.id+' · Entered '+date(t.openedAt)+' at '+t.entry+' · Stop '+t.sl+' · Target '+(t.tp??'—')+(t.closedAt?' · Exit '+t.exit+' · '+t.reason:'')));
  $('rows').append(item);
 }
}
$('next').onclick=()=>{limit+=30;report(false);};
$('sort').onchange=render;
for(const id of ['filter','period','type'])$(id).onchange=()=>report();
$('csv').onclick=()=>{
 const fields=['account','id','symbol','side','lots','openedAt','entry','sl','tp','closedAt','exit','reason','profit'];
 const cell=v=>{let s=String(v??'');if(typeof v==='string'&&/^\s*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
 const csv=[fields.join(','),...statement.map(row=>fields.map(k=>cell(row[k])).join(','))].join('\r\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='bonuspips-demo-usd.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
};
window.onpagehide=()=>{ready.hidden=true;$('modal').close();};window.onpageshow=e=>{if(e.persisted)location.reload();};
try{
 let state;
 if(cloud){
  $('sign').textContent='Log out';$('sign').onclick=e=>{e.preventDefault();if(!writing){ready.hidden=true;logout();}};
  const res=await record();if(!res.ok)throw Error('Sign in again to view your accounts.');
  state=validate((await res.json()).state);
  const demos=await demoList();
  for(const p of demos){p.data.state=validate(p.data.state);profiles.push(p);}
 }else{
  const raw=localStorage.getItem(guest);
  state=raw?validate(JSON.parse(raw)):fresh();
 }
 profiles.push({product:main,data:{nickname:cloud?'Primary demo':'Guest demo',state,created:0,archived:null}});
 render();
}catch(e){$('status').textContent='Accounts unavailable. '+e.message;$('sign').textContent='Sign in again';$('sign').onclick=null;}
