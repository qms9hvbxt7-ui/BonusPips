import {signed,record as primary,logout,workspace} from '../member.mjs?v=10';
import {latest,status,applyMarket} from './market.mjs?v=7';
const query=new URLSearchParams(location.search),lesson=query.get('lesson')==='1',linked=!lesson;
const cloud=linked&&!query.has('guest')&&signed();
const extra=linked&&/^demo[1-9]$/.test(query.get('account'))?query.get('account'):null;
let selected;
if(extra&&!cloud){location.replace('/trading/login/');throw Error('Sign in required');}
async function record(path,init){
 if(!extra)return primary(path,init);
 if(init.method==='PUT'){
  const {token,state}=JSON.parse(init.body);
  const {revision}=await workspace(extra,{revision:token,data:{...selected,state}});
  return Response.json({token:revision});
 }
 if(init.method)throw Error('Referrals use your main demo.');
 const {revision,data}=await workspace(extra);
 if(!data||data.archived)throw Error('Unavailable account');
 selected=data;
 $('demo-title').textContent=data.nickname+' · Demo '+extra.slice(-1);
 $('invite-open').hidden=true;
 return Response.json({token:revision,state:data.state});
}
let quotes={},offline=false,triggerEdited=false,initial=true;
function session(sym){return lesson?'Lesson':status(sym,quotes[sym]);}
function allowed(sym){return lesson||session(sym)==='Open'&&state.prices[sym].at(-1)===quotes[sym].mid;}
function guard(sym){if(!allowed(sym))throw Error(session(sym)==='Open'?'Refreshing the quote. Please retry.':session(sym)+' · Orders paused for '+sym+'.');}
import {studio} from './chart.mjs?v=10';
import {transfer,checkCurrency,ratioFor,settings,MARKETS,fresh,quote,pnl,exitPrice,metrics,preview as orderPreview,sizeForRisk,place,protection,modify,cancel,candles,performanceStats,close as closePosition,advance,validate} from './engine.mjs?v=7';
const $=id=>document.getElementById(id),KEY=lesson?'bonuspips.practice.v1':'bp.indicative.guest.v1';
const dollars=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(n);
const formatMoney=(n,c)=>c.code==='USD'?dollars(n):new Intl.NumberFormat('en-US',{style:'currency',currency:c.code,currencyDisplay:'code',minimumFractionDigits:2,maximumFractionDigits:4}).format(n*c.rate);
const money=n=>formatMoney(n,state.currency);
const price=(n,s=symbol)=>Number(n).toFixed(MARKETS[s].digits);
const date=s=>new Date(s).toLocaleString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});
let state=fresh(),symbol='EURUSD',side='buy',timer=null,toastTimer=null,storageOK=true,confirmAction=null,confirmFocus=null;

let watch=null,busyWatch=false,lastWatch=0,lastPulse=0;
let invite,inviteBusy=false,syncToken,writing=false,queued=null,failed=false;
if(cloud){
 $('main').hidden=true;$('loading').hidden=false;
 try{
  const response=await record('/api/account',{cache:'no-store'});
  if(response.status===401){location.replace('/trading/login/');throw Error();}
  if(!response.ok)throw Error();
  const saved=await response.json();
  state=validate(saved.state);syncToken=saved.token;invite=saved.invite;
  $('main').hidden=false;
  $('loading').hidden=true;
  const login=document.querySelector('.account-links .login');login.textContent='Log out';login.href='/trading/login/';
  login.onclick=async e=>{e.preventDefault();if(writing||inviteBusy||busyWatch)return notify('Wait for the current save to finish.');$('main').hidden=true;await logout();};
  document.querySelector('.session-tools h2').textContent='Saved practice account';
  document.querySelector('.session-tools p').textContent='Check that your changes are saved before switching devices. Download a backup to keep a separate copy.';
 }catch{
  $('loading').textContent='Your demo account could not load. Check your connection and sign in again.';
  throw Error('Account unavailable');
 }
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
 window.addEventListener('pagehide',()=>{$('main').hidden=true;});
 window.addEventListener('beforeunload',e=>{if(inviteBusy||writing||failed){e.preventDefault();e.returnValue=true;}});
}
async function saveCloud(){
 queued=JSON.stringify(state);
 if(writing||failed)return;
 writing=true;
 $('save-status').textContent='Saving…';
 try{
  while(queued){
   const snapshot=queued;queued=null;
   const r=await record('/api/account',{method:'PUT',headers:{'Content-Type':'application/json','X-Practice':'1'},body:'{"token":'+JSON.stringify(syncToken)+',"state":'+snapshot+'}'});
   if(!r.ok)throw Error(r.status===409?'Account changed on another device.':'Account sync interrupted.');
   syncToken=(await r.json()).token;
  }
  if(watch?.enabled){watch.active=!!(state.orders.length||state.positions.length);watch.checked=0;watch.coverage='';monitorView();}
  $('save-status').textContent='Saved to account';
 }catch(err){
  failed=true;stop();$('save-status').textContent='Unsaved changes';
  storageWarning(err.message+' Download a backup to keep this version, then reload before continuing.');
 }finally{writing=false;}
}
if(!cloud)try{const saved=localStorage.getItem(KEY);if(saved)state=validate(JSON.parse(saved));}
catch{storageOK=false;storageWarning('Saved data could not be read, or browser storage is unavailable. This is a temporary account. Save a backup before leaving; reset or restore to retry saving.');}
function storageWarning(message){$('storage-warning').textContent=message;$('storage-warning').hidden=false;}
function notify(message,error=false){clearTimeout(toastTimer);$('status').textContent=message;$('status').classList.toggle('error',error);$('status').hidden=false;toastTimer=setTimeout(()=>$('status').hidden=true,6500);}
function stop(){if(timer)clearInterval(timer);timer=null;renderControls();}
function renderControls(){
 if(linked){
  $('market-state').textContent=session(symbol)+' · '+symbol;
  const t=quotes[symbol];
  $('feed-info').textContent=(offline?'Feed interrupted. ':'')+(t?'Last quote '+new Date(t.time).toUTCString():'Waiting for an indicative quote.');
  return;
 }const playing=!!timer;$('play').textContent=playing?'Pause simulation':'Run simulation';$('play').setAttribute('aria-pressed',playing);$('market-state').classList.toggle('running',playing);$('market-state').innerHTML='<i aria-hidden="true"></i> Simulation '+(playing?'running':'paused');}
function persist(){
 if(cloud){saveCloud();return;}
 if(storageOK)try{localStorage.setItem(KEY,JSON.stringify(state));$('storage-warning').hidden=true;}
 catch{storageOK=false;storageWarning('Your browser could not save this session. It will continue in memory. Download a backup before leaving.');}
 $('save-status').textContent=storageOK?'Saved on this device':'Temporary session · export backup';
}
$('monitor-panel').hidden=lesson;
$('monitor-controls').hidden=!cloud;
$('monitor-login').hidden=cloud;
if(!cloud)$('monitor-label').textContent='Saved demos only';
function monitorView(){
 if(!cloud||!watch)return;
 $('monitor-label').textContent=watch.enabled?'On':'Off';
 $('monitor-toggle').textContent=watch.enabled?'Disable checks':'Enable checks';
 const text=watch.active?'Waiting for completed prices':'No open or pending orders';
 $('monitor-status').textContent=watch.enabled?
 [watch.coverage||text,watch.checked?'Last attempt '+date(watch.checked)+' (local time)':''].filter(Boolean).join(' · '):
 'Keep this terminal visible to process orders.';
 $('monitor-events').replaceChildren(...watch.events.map(e=>{
  const item=document.createElement('li');
  item.textContent=date(e.at)+' · '+e.symbol+' #'+e.id+' · '+e.action+(e.price==null?'':' at '+price(e.price,e.symbol));
  return item;
 }));
}
async function monitorCheck(enabled){
 if(!cloud||busyWatch||failed||writing||inviteBusy)return;
 const version=syncToken;
 busyWatch=true;lastWatch=Date.now();
 $('monitor-toggle').disabled=$('monitor-refresh').disabled=true;
 $('monitor-status').textContent='Checking saved demo…';
 try{
  const r=await primary(null,{method:'monitor',body:JSON.stringify({product:extra||'main',enabled,version})});
  if(!r.ok)throw Error();
  const info=await r.json();
  if(typeof info.enabled!=='boolean'||typeof info.version!=='string'||!Array.isArray(info.events))throw Error();
  if(info.version!==syncToken){
   const response=await record('/api/account',{cache:'no-store'});
   if(!response.ok||version!==syncToken||writing||failed)throw Error();
   const saved=await response.json();
   if(saved.token!==info.version)throw Error();
   const freshState=validate(saved.state);
   if(enabled===undefined){
    for(const id of ['confirm-dialog','edit-dialog','settings','wallet'])if($(id).open)$(id).close();
    state=freshState;invite=saved.invite;
    render();notify('Saved demo updated. Review account activity before continuing.');
   }
   syncToken=saved.token;
  }
  watch=info;monitorView();
 }catch{
  watch=null;
  $('monitor-status').textContent='Could not confirm background checks. Check again or reload the account.';
  $('monitor-label').textContent='Status unknown';
 }finally{
  busyWatch=false;
  $('monitor-toggle').disabled=!watch;
  $('monitor-refresh').disabled=false;
 }
}
$('monitor-toggle').onclick=()=>{if(watch)monitorCheck(!watch.enabled)};
$('monitor-refresh').onclick=()=>monitorCheck();
function pulse(){
 if(!cloud||Date.now()-lastPulse<60000)return;
 lastPulse=Date.now();
 fetch('https://bonuspips-practice.dhamex1.chatgpt.site/api/monitor',{method:'POST',body:'check',credentials:'omit',referrerPolicy:'no-referrer'}).catch(()=>{});
}
function syncBeforeAction(){
 if(busyWatch){notify('Checking this demo. Try again in a moment.');return false;}
 if(cloud)return !failed&&!inviteBusy;
 if(!storageOK)return true;
 try{const raw=localStorage.getItem(KEY);if(!raw)return true;const other=validate(JSON.parse(raw));
  if(other.revision!==state.revision){state=other;stop();render();notify('Another tab updated this account. Review the latest values and try again.',true);return false;}
 }catch{storageOK=false;storageWarning('Local storage changed or became unavailable. Save a backup; this tab is continuing temporarily.');}
 return true;
}
function mutate(fn){
 if(!syncBeforeAction())return false;const next=structuredClone(state);
 try{fn(next);next.revision=state.revision+1;state=validate(next);persist();render();return true;}
 catch(e){stop();notify(e.message,true);return false;}
}
let mode=4,editingId=null;
const tabs=['positions','pending','history'];
function inputs(){
 const kind=$('kind').value;
 return {symbol,side,kind,trigger:$('trigger').value,lots:$('lots').value,sl:$('stop-loss').value,tp:$('take-profit').value};
}
let customLevels=false;
function defaults(){
 customLevels=false;triggerEdited=false;
 const q=quote(state,symbol),c=MARKETS[symbol],kind=$('kind').value,buy=side==='buy',above=buy===(kind==='stop');
 $('trigger-box').hidden=kind==='market';
 $('trigger-side').textContent=buy?'Ask':'Bid';
 $('trigger-note').textContent='Wait for the '+(buy?'ask':'bid')+' to reach this price or '+(above?'higher.':'lower.')+' No margin reserved until filled.';
 $('trigger').value=price((buy?q.ask:q.bid)+(above?1:-1)*c.step*3);
 for(const id of ['trigger','stop-loss','take-profit'])$(id).step=String(10**-c.digits);
 setLevels();
}
function setLevels(){
 const q=quote(state,symbol),c=MARKETS[symbol],dist=(linked?q.mid:c.base)*.002,buy=side==='buy';
 const anchor=$('kind').value==='market'?(buy?q.ask:q.bid):Number($('trigger').value);
 if(anchor>0){
  $('stop-loss').value=price(anchor+(buy?-1:1)*(dist+c.spread));
  $('take-profit').value=price(anchor+(buy?1:-1)*dist*2);
 }
}
function renderCandles(values,y,grid){
 const bars=candles(state,symbol,mode),w=660/bars.length;
 const marks=bars.map((bar,i)=>{
  const cx=20+w*(i+.5),body=Math.max(2,Math.min(24,w*.65)),fill=bar.close>=bar.open?'#edcc89':'#f69986';
  const top=y(Math.max(bar.open,bar.close)),h=Math.max(2,Math.abs(y(bar.open)-y(bar.close)));
  return '<g fill="'+fill+'"><title>O '+price(bar.open)+' H '+price(bar.high)+' L '+price(bar.low)+' C '+price(bar.close)+'</title>'+
   '<line x1="'+cx+'" x2="'+cx+'" y1="'+y(bar.high)+'" y2="'+y(bar.low)+'" stroke="'+fill+'" stroke-width="2"/>'+
   '<rect x="'+(cx-body/2)+'" y="'+top+'" width="'+body+'" height="'+h+'"/></g>';
 }).join('');
 const bar=bars.at(-1);
 const legend=['open','high','low','close'].map(k=>k[0].toUpperCase()+' '+price(bar[k])).join('   ');
 $('ohlc').textContent=legend;
 $('price-chart').innerHTML='<title id="chart-title">'+symbol+' · '+mode+' steps per candle</title><desc id="chart-desc">Synthetic mid-prices. Latest candle '+legend+'</desc>'+grid+marks+
  '<path d="M20 '+y(values.at(-1))+' h670" stroke="#dce6ff" stroke-opacity=".5" stroke-dasharray="6 6"/>';
}
function renderActivity(){
 $('ticket-symbol').textContent=symbol;
 $('pending-count').textContent=state.orders.length;
 $('pending-note').textContent=state.orders.length?'No margin reserved. Orders are checked again when triggered.':'No pending orders. Choose Limit or Stop in the order form to set one.';
 $('pending-list').innerHTML=state.orders.map(o=>
  '<div class="queued"><div><strong>'+o.symbol+' · '+o.side.toUpperCase()+' '+o.kind+'</strong><small>#'+o.id+' · '+o.lots.toFixed(2)+' lots</small></div>'+
  '<div><strong>'+price(o.trigger,o.symbol)+'</strong><small>Trigger · '+(o.side==='buy'?'ask':'bid')+'</small></div>'+
  '<div>SL '+price(o.sl,o.symbol)+'<small>'+(o.tp===null?'No target':'TP '+price(o.tp,o.symbol))+'</small></div>'+
  '<button class="outline compact" data-cancel="'+o.id+'" aria-label="Cancel pending order '+o.id+'">Cancel</button></div>').join('');
 const stats=performanceStats(state),n=state.history.length;
 $('insights').hidden=!n;
 if(n)$('insights').innerHTML=[['Win rate',(100*stats.wins/n).toFixed(1)+'%'],['Avg. trade',money(stats.average)],['Max balance drawdown',stats.drawdown.toFixed(2)+'%']].map(([k,v])=>'<div><small>'+k+'</small><strong>'+v+'</strong></div>').join('');
 for(const table of ['positions','history']){
  const body=$(table+'-body');
  const headers=[...body.closest('table').querySelectorAll('th')].map(h=>h.textContent);
  for(const row of body.rows)for(const cell of row.cells)cell.dataset.label=headers[cell.cellIndex];
 }
}
function editPreview(){
 try{
  const change=protection(state,editingId,$('edit-stop').value,$('edit-target').value);
  $('edit-estimate').textContent='At stop '+money(change.atStop)+(change.tp===null?' · No target':' · At target '+money(change.atTarget))+'. Fills can differ if a step crosses a level.';
  $('edit-error').textContent='';$('save-levels').disabled=false;
 }catch(err){$('edit-estimate').textContent='';$('edit-error').textContent=err.message;$('save-levels').disabled=true;}
}
function editPosition(p){
 stop();editingId=p.id;
 $('edit-title').textContent=p.symbol+' · '+p.side.toUpperCase()+' #'+p.id;
 $('edit-details').innerHTML=grid([['Entry',price(p.entry,p.symbol)],['Current exit',price(exitPrice(state,p),p.symbol)]]);
 $('edit-stop').value=price(p.sl,p.symbol);
 $('edit-target').value=p.tp===null?'':price(p.tp,p.symbol);
 $('break-even').disabled=pnl(p,exitPrice(state,p))<=0;
 editPreview();$('edit-dialog').showModal();
}
function preview(){
 const quick=$('quick').checked&&$('kind').value==='market';
 const label=quick?'Place demo '+side.toUpperCase()+' now':'Review practice order →';
 if($('review').textContent!==label)$('review').textContent=label;
 try{guard(symbol);const p=orderPreview(state,inputs());$('planned-loss').textContent=money(p.risk)+' · '+(p.risk/metrics(state).equity*100).toFixed(2)+'%';$('after-fill').textContent=money(metrics(state).freeMargin-p.margin-p.spreadCost);$('required-margin').textContent=money(p.margin);$('spread-cost').textContent=money(p.spreadCost);$('reward-risk').textContent=p.reward===null?'No target':(p.reward/p.risk).toFixed(2)+' : 1';$('order-error').textContent='';$('review').disabled=false;}
 catch(e){for(const id of ['planned-loss','required-margin','spread-cost','reward-risk','after-fill'])$(id).textContent='—';$('order-error').textContent=e.message;$('review').disabled=true;}
}
const stars=new Set(),alerts=new Map();
try{for(const key of JSON.parse(localStorage.getItem('bp.stars')||'[]'))if(Object.hasOwn(MARKETS,key))stars.add(key);}catch{}
$('quick').onchange=preview;
$('star').onclick=()=>{
 if(stars.has(symbol))stars.delete(symbol);else stars.add(symbol);
 try{localStorage.setItem('bp.stars',JSON.stringify([...stars]));}catch{notify('Favourites will last until you close this page.');}
 filterMarkets();render();
};
function alertList(){
 const box=$('alert-list');box.replaceChildren();
 for(const [id,a] of alerts){
  const item=document.createElement('p'),remove=document.createElement('button');
  item.textContent=id+' '+(a.up?'≥ ':'≤ ')+price(a.value,id)+' ';
  remove.textContent='Remove';remove.className='outline compact';
  remove.onclick=()=>{alerts.delete(id);alertList();};item.append(remove);box.append(item);
 }
 $('alerts').textContent=alerts.size?'Alerts · '+alerts.size:'Alerts';
}
$('alerts').onclick=()=>{
 $('alert-label').textContent=symbol+' · Alert above or below current mid';
 $('threshold').value=allowed(symbol)?price(quote(state,symbol).mid):'';
 $('alert-error').textContent='';alertList();$('alert-modal').showModal();
};
$('alert-form').onsubmit=e=>{
 e.preventDefault();const value=Number($('threshold').value),mid=quote(state,symbol).mid;
 if(!allowed(symbol)||!(value>0)||value===mid||+price(value)!==value){
  $('alert-error').textContent='Choose a different valid price during an open session.';return;
 }
 alerts.set(symbol,{value,up:value>mid});alertList();$('alert-modal').close();
 notify('Alert set for '+symbol+' at '+price(value)+'.');
};
function checkAlerts(){
 const hits=[];
 for(const [id,a] of alerts){
  if(!allowed(id))continue;
  const mid=quote(state,id).mid;
  if(a.up?mid>=a.value:mid<=a.value){hits.push(id+' reached '+price(mid,id));alerts.delete(id);}
 }
 if(hits.length){
  alertList();const message=hits.join(' · ');
  $('alert-strip').hidden=false;$('alert-strip').textContent='Price alert · '+message+' · '+new Date().toISOString().slice(11,19)+' UTC';
  notify(message);
 }
}
function setupMarkets(){for(const [s,c] of Object.entries(MARKETS)){const b=document.createElement('button');b.type='button';b.className='market-row';b.dataset.symbol=s;b.innerHTML=`<span><strong>${s}</strong><small data-ratio></small></span><span><strong data-price></strong><small data-ask></small></span>`;b.addEventListener('click',()=>{symbol=s;defaults();render();});$('watchlist').append(b);}}
const plot=studio($('price-studio'));
for(const [id,c] of Object.entries(MARKETS))$('cx-symbol').add(new Option(id+' · '+c.name,id));
$('cx-symbol').onchange=()=>{
 stop();symbol=$('cx-symbol').value;$('group').value=MARKETS[symbol].group;filterMarkets();defaults();render();
};
function chart(){
 $('cx-symbol').value=symbol;
 const spec=MARKETS[symbol];
 const pos=state.positions.filter(p=>p.symbol===symbol).at(-1);
 const levels=pos?[{label:pos.side.toUpperCase(),price:pos.entry},{label:'SL',price:pos.sl},...(pos.tp===null?[]:[{label:'TP',price:pos.tp}])]:[];
 $('level-note').hidden=!pos;
 $('level-note').textContent=pos?'Position #'+pos.id+' · '+pos.lots.toFixed(2)+' lots · '+levels.map(l=>l.label+' '+price(l.price)).join(' · '):'';
 plot({levels,market:linked,quote:quotes[symbol],symbol,prices:state.prices[symbol],tick:state.tick,base:spec.base,increment:spec.step,digits:spec.digits});
 if(linked)return;
 const values=state.prices[symbol],c=MARKETS[symbol],lo=Math.min(...values),hi=Math.max(...values),pad=Math.max((hi-lo)*.22,c.step*3),min=lo-pad,max=hi+pad;
 const x=i=>20+i/(values.length-1)*660,y=v=>260-(v-min)/(max-min)*230,path=values.map((v,i)=>(i?'L':'M')+x(i).toFixed(2)+','+y(v).toFixed(2)).join(' ');
 let grid='';for(let i=0;i<5;i++){const v=min+(max-min)*i/4,yp=y(v);grid+=`<line x1="20" y1="${yp}" x2="690" y2="${yp}" stroke="#33564c" stroke-dasharray="3 5"/><text x="702" y="${yp+4}" fill="#b5c9bf" font-size="17" font-family="Arial">${price(v)}</text>`;}
 if(mode)return renderCandles(values,y,grid);
 $('ohlc').textContent='Mid-price · '+values.length+' observations';
 const last=values.at(-1);
 $('price-chart').innerHTML=`<title id="chart-title">${symbol} synthetic mid-price chart</title><desc id="chart-desc">Last ${values.length} generated prices. Current synthetic mid-price ${price(last)}. Not live market data.</desc><defs><linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#edcc89" stop-opacity=".18"/><stop offset="100%" stop-color="#edcc89" stop-opacity="0"/></linearGradient></defs>${grid}<path d="${path} L680,280 L20,280 Z" fill="url(#chart-fill)"/><path d="${path}" fill="none" stroke="#edcc89" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="680" cy="${y(last)}" r="4" fill="#edcc89"/><text x="20" y="295" fill="#b5c9bf" font-size="10" font-family="Arial">EARLIER STEPS</text><text x="648" y="295" fill="#b5c9bf" font-size="10" font-family="Arial">NOW</text>`;
}
function colour(el,n){el.classList.toggle('positive',n>1e-6);el.classList.toggle('negative',n<-.000001);}
function paintSessions(){
 const c=MARKETS[symbol],forex=c.group==='Forex',pip=c.digits===3?.01:.0001;
 $('spread-text').textContent='Spread '+(forex?(c.spread/pip).toFixed(1)+' pips':price(c.spread));
 $('quote-state').textContent=session(symbol).split(' · ')[0];
 $('quote-state').classList.toggle('available',allowed(symbol));
 const qt=quotes[symbol];
 $('quote-clock').textContent=lesson?'Step '+state.tick:qt&&allowed(symbol)?Math.max(0,Math.floor((Date.now()-qt.time)/1000))+'s ago':new Date().toISOString().slice(11,19)+' UTC';
 if(!linked)return;
 for(const row of document.querySelectorAll('.market-row')){
  const id=row.dataset.symbol,t=quotes[id];
  const show=t&&allowed(id),q=show?quote(state,id):null;
  row.querySelector('[data-price]').textContent=show?price(q.bid,id):t?price(t.mid,id):'—';
  row.querySelector('[data-ask]').textContent=show?price(q.ask,id):t?'Last mid':'—';
  row.querySelector('[data-ratio]').textContent=session(id).split(' · ')[0];
  row.dataset.open=String(!!show);
 }
 const t=quotes[symbol];$('mid-price').textContent=t?price(t.mid):'—';
 if(!allowed(symbol))for(const id of ['buy-price','sell-price'])$(id).textContent='—';
 for(const b of document.querySelectorAll('[data-close-position],[data-edit]')){
  const p=state.positions.find(p=>p.id===Number(b.dataset.closePosition||b.dataset.edit));
  if(p)b.disabled=!allowed(p.symbol);
 }
 $('close-all').disabled=!state.positions.length||state.positions.some(p=>!allowed(p.symbol));
}
function render(){
 $('star').textContent=stars.has(symbol)?'★':'☆';
 $('star').setAttribute('aria-pressed',String(stars.has(symbol)));
 checkAlerts();
 const m=metrics(state),q=quote(state,symbol);
 for(const el of document.querySelectorAll('[data-unit]'))el.textContent=state.currency.code;
 $('unit-note').hidden=state.currency.code==='USD';
 $('unit-note').textContent='Display rate · 1 USD = '+state.currency.rate+' '+state.currency.code+' · Settles in USD';
 $('starting').textContent=money(state.starting)+' start · '+(state.leverage?'1:'+state.leverage:'Market defaults');
 const detail=MARKETS[symbol].contract.toLocaleString('en-US')+' units per lot · '+price(MARKETS[symbol].spread)+' spread · 1:'+ratioFor(state,symbol);
 $('specs').textContent=detail+'.';$('contract-info').textContent=detail;
 for(const [id,key] of [['balance','balance'],['equity','equity'],['unrealised','unrealised'],['free-margin','freeMargin']])$(id).textContent=money(m[key]);
 colour($('unrealised'),m.unrealised);colour($('free-margin'),m.freeMargin<0?m.freeMargin:0);
 $('margin-caption').textContent=m.level===null?'No margin in use':'Margin level '+m.level.toFixed(1)+'% · used '+money(m.margin);
 document.querySelectorAll('.market-row').forEach(el=>{el.querySelector('[data-ratio]').textContent='1:'+ratioFor(state,el.dataset.symbol);el.setAttribute('aria-pressed',el.dataset.symbol===symbol);const q=quote(state,el.dataset.symbol);el.querySelector('[data-price]').textContent=price(q.bid,el.dataset.symbol);el.querySelector('[data-ask]').textContent=price(q.ask,el.dataset.symbol);});
 $('market-title').textContent=symbol;$('market-name').textContent=MARKETS[symbol].name;$('mid-price').textContent=price(q.mid);$('buy-price').textContent=price(q.ask);$('sell-price').textContent=price(q.bid);$('buy').setAttribute('aria-pressed',side==='buy');$('sell').setAttribute('aria-pressed',side==='sell');$('tick-label').textContent='Step '+state.tick;
 $('position-count').textContent=state.positions.length;$('history-count').textContent=state.history.length;$('positions-empty').hidden=state.positions.length>0;$('positions-table').hidden=!state.positions.length;$('close-all').disabled=!state.positions.length;
 $('positions-body').innerHTML=state.positions.map(p=>{const out=exitPrice(state,p),profit=pnl(p,out);return `<tr><td><strong>${p.symbol}</strong><small>${p.side.toUpperCase()} · #${p.id}</small></td><td>${p.lots.toFixed(2)}</td><td>${price(p.entry,p.symbol)}</td><td>${price(out,p.symbol)}</td><td>${price(p.sl,p.symbol)}<small>${p.tp===null?'No target':price(p.tp,p.symbol)}</small></td><td class="${profit>=0?'positive':'negative'}">${money(profit)}</td><td class="trade-actions"><button data-edit="${p.id}" aria-label="Edit position ${p.id} ${p.symbol}">Edit</button> <button data-close-position="${p.id}" aria-label="Close practice position ${p.id} ${p.symbol}">Close</button></td></tr>`;}).join('');
 $('history-body').innerHTML=state.history.slice(0,100).map(p=>`<tr><td><strong>${p.symbol}</strong><small>${p.side.toUpperCase()} · #${p.id}</small></td><td>${p.lots.toFixed(2)}</td><td>${price(p.entry,p.symbol)} → ${price(p.exit,p.symbol)}</td><td>${date(p.closedAt)}<small>${lesson?'Step '+p.closedTick:'Demo #'+p.id}</small></td><td>${p.reason}</td><td class="${p.profit>=0?'positive':'negative'}">${money(p.profit)}</td></tr>`).join('');
 const wins=state.history.filter(t=>t.profit>0).length;$('history-summary').textContent=state.history.length?`${state.history.length} closed · ${wins} profitable · realised ${money(state.history.reduce((sum,p)=>sum+p.profit,0))} · simulated results only`:'No closed trades yet. Close a position or advance to its stop or target.';renderActivity();chart();preview();renderControls();paintSessions();
}
function reviewDialog(title,body,label,action){stop();confirmFocus=document.activeElement;confirmAction=action;$('confirm-title').textContent=title;$('confirm-body').innerHTML=body;$('confirm-action').textContent=label;$('confirm-dialog').showModal();}
function grid(items){return '<div class="review-grid">'+items.map(([label,value])=>`<div><small>${label}</small><strong>${value}</strong></div>`).join('')+'</div>';}
function reviewOrder(event){
 event.preventDefault();stop();if(!syncBeforeAction())return;
 try{
  const input=inputs(),p=orderPreview(state,input),queued=input.kind!=='market';
  guard(symbol);const notes=queued?'Estimates use your trigger. When the price reaches it, the simulator checks margin, stops and risk again. The order can fill at a different price or be rejected.':lesson?'Virtual funds and a generated quote.':'Indicative market price, simulated fill. The price can move before confirmation.';
  const submit=()=>{
    let fill;
    if(mutate(s=>{guard(input.symbol);fill=place(s,input);})){
     $('order-update').hidden=false;
     $('order-update').textContent='Demo #'+fill.id+' · '+fill.symbol+' '+fill.side.toUpperCase()+' '+fill.lots.toFixed(2)+' lots · '+(queued?'Queued at '+price(fill.trigger):'Filled at '+price(fill.entry))+' · '+new Date().toISOString().slice(11,19)+' UTC';
     activityTab(queued?'pending':'positions');
     notify(queued?'Pending practice order saved.':'Practice position opened.');
    }
  };
  if(!queued&&$("quick").checked)return submit();
  reviewDialog(queued?'Review pending order':'Review practice order',
   grid([['Market / direction',p.symbol+' · '+p.side.toUpperCase()],['Type',input.kind.toUpperCase()],['Volume',p.lots.toFixed(2)+' lots'],[queued?'Trigger':'Entry quote',price(p.entry)],['Virtual margin',money(p.margin)],['Spread cost',money(p.spreadCost)],['Stop loss',price(p.sl)],['Take profit',p.tp===null?'None':price(p.tp)],['Planned stop loss',money(p.risk)]])+
   '<p class="modal-note">'+notes+' No real trade will be sent.</p>',
   queued?'Queue practice order':'Place practice order',submit);
 }catch(e){notify(e.message,true);}
}
function step(){
 if(linked)return;
 let closed=[];const events=[];
 if(!mutate(s=>{closed=advance(s,events);}))return;
 const messages=closed.map(p=>p.symbol+' · '+p.reason+' ('+money(p.profit)+')');
 if(events.length){
  const results=events.map(({order:o,error,position:p})=>o.symbol+' #'+o.id+(error?' rejected · '+error:' filled at '+price(p.entry,p.symbol)+' → position #'+p.id));
  $('order-update').hidden=false;$('order-update').textContent='Step '+state.tick+' · '+results.join(' • ');
  messages.push(...results);
  if(events.some(x=>x.position))activityTab('positions');
 }
 if(messages.length)notify(messages.join(' · '));
}
function download(name,content,type){const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
function activityTab(name,focus=false){for(const tab of tabs){const active=tab===name;$(tab+'-tab').setAttribute('aria-selected',active);$(tab+'-tab').tabIndex=active?0:-1;$(tab+'-panel').hidden=!active;}if(focus)$(name+'-tab').focus();}
setupMarkets();defaults();render();$('save-status').textContent=cloud?'Signed in · sync on':storageOK?'Guest · this device':'Temporary session · export backup';
function filterMarkets(){
 const group=$('group').value;
 $('no-stars').hidden=group!=='Favourites'||stars.size>0;
 if(group==='Favourites'){
  for(const row of document.querySelectorAll('.market-row'))row.hidden=!stars.has(row.dataset.symbol);
  if(stars.size&&!stars.has(symbol)){symbol=[...stars][0];defaults();render();}
  return;
 }
 for(const row of document.querySelectorAll('.market-row'))row.hidden=group!=='All markets'&&MARKETS[row.dataset.symbol].group!==group;
 if(group!=='All markets'&&MARKETS[symbol].group!==group){
  symbol=Object.keys(MARKETS).find(s=>MARKETS[s].group===group);
  defaults();render();
 }
}
function settingsPreview(){
 try{
  const opts=settings($('funds').value,$('ratio').value),r=ratioFor(opts,symbol);
  if(opts.starting===state.starting&&opts.leverage!==state.leverage&&(state.orders.length||state.positions.length))
   throw Error('Close positions and cancel pending orders first.');
  $('margin-example').textContent='At 1:'+r+', $10,000 of '+symbol+' exposure needs about '+dollars(10000/r)+' margin. A 1% move against you still costs about $100 before costs.';
  $('apply-settings').disabled=false;$('setting-error').textContent='';
  return opts;
 }catch(err){$('setting-error').textContent=err.message;$('apply-settings').disabled=true;$('margin-example').textContent='';}
}
$('configure').onclick=()=>{
 stop();$('funds').value=state.starting;$('ratio').value=state.leverage??'';
 settingsPreview();$('settings').showModal();
};
$('settings-form').oninput=settingsPreview;
$('settings-form').onsubmit=event=>{
 event.preventDefault();const opts=settingsPreview();if(!opts)return;
 const restart=opts.starting!==state.starting;
 $('settings').close();
 reviewDialog(restart?'Start a new simulation?':'Apply leverage?',grid([['Starting balance',dollars(opts.starting)],['Leverage',opts.leverage?'1:'+opts.leverage:'Market defaults']])+
 '<p class="modal-note">'+(restart?'This clears open positions, pending orders, wallet activity and history for this session. Save a backup first to keep them.':'Closed trades will stay in your history.')+'</p>',restart?'Start fresh':'Save settings',()=>{
  if(mutate(s=>{
   if(restart)Object.assign(s,fresh(opts.starting,opts.leverage),{currency:s.currency});
   else s.leverage=opts.leverage;
  })){
   if(restart){defaults();render();activityTab('positions');$('order-update').hidden=true;}
   notify('Practice settings saved.');
  }
 });
};
$('group').onchange=()=>{stop();filterMarkets();};
filterMarkets();

for(const id of ['lots','stop-loss','take-profit'])$(id).addEventListener('input',preview);
for(const s of ['buy','sell'])$(s).addEventListener('click',()=>{side=s;defaults();render();});
for(const [button,delta] of [['less',-1],['more',1]])$(button).onclick=()=>{
 const lots=Math.round((Number($('lots').value)||0)*100)+delta;
 $('lots').value=(Math.max(1,Math.min(10000,lots))/100).toFixed(2);preview();
};
$('size-risk').addEventListener('click',()=>{try{$('lots').value=sizeForRisk(state,inputs(),Number($('risk-percent').value)).toFixed(2);preview();notify('Volume calculated within budget and available margin. Review before placing.');}catch(e){notify(e.message,true);}});
$('order-form').addEventListener('submit',reviewOrder);$('step').addEventListener('click',step);$('play').addEventListener('click',()=>{if(timer)stop();else{timer=setInterval(step,1500);renderControls();}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});window.addEventListener('pagehide',stop);
document.querySelector('.activity').addEventListener('focusin',stop);document.querySelector('.activity').addEventListener('pointerdown',stop);document.querySelector('[data-bp-chat]')?.addEventListener('click',stop);
$('confirm-action').addEventListener('click',()=>{const action=confirmAction;$('confirm-dialog').close();if(action)action();});
$('confirm-dialog').addEventListener('close',()=>{confirmAction=null;if(confirmFocus?.isConnected)confirmFocus.focus();});
document.querySelectorAll('[data-dismiss]').forEach(el=>el.addEventListener('click',()=>el.closest('dialog').close()));
for(const [button,dialog] of [['guide-open','guide-dialog'],['rules-open','rules-dialog']])$(button).addEventListener('click',()=>{stop();$(dialog).showModal();});
$('positions-body').addEventListener('click',event=>{
 const edit=event.target.closest('[data-edit]');
 if(edit){const p=state.positions.find(item=>item.id===Number(edit.dataset.edit));if(p)editPosition(p);return;}
 const b=event.target.closest('[data-close-position]');if(!b)return;const id=Number(b.dataset.closePosition),p=state.positions.find(p=>p.id===id);if(!p)return;
 reviewDialog('Close practice position?',grid([['Position',`${p.symbol} · ${p.side.toUpperCase()}`],['Virtual P&L',money(pnl(p,exitPrice(state,p)))],['Exit quote',price(exitPrice(state,p),p.symbol)],['Volume',p.lots.toFixed(2)+' lots']]),'Close position',()=>{if(mutate(s=>{guard(p.symbol);closePosition(s,id);})){notify('Practice position closed and added to history.');$('positions-tab').focus();}});
});
$('close-all').addEventListener('click',()=>reviewDialog('Close all practice positions?',`<p class="modal-note">Close ${state.positions.length} positions at current practice quotes. Pending orders remain queued. Combined virtual P&amp;L: <strong>${money(metrics(state).unrealised)}</strong>.</p>`,'Close all positions',()=>{if(mutate(s=>{for(const p of [...s.positions]){guard(p.symbol);closePosition(s,p.id,'Close all');}})){notify('All practice positions closed.');activityTab('history',true);}}));
for(const id of ['stop-loss','take-profit'])$(id).addEventListener('input',()=>{customLevels=true;});
$('kind').addEventListener('change',()=>{stop();defaults();preview();});
$('trigger').addEventListener('input',()=>{triggerEdited=true;if(!customLevels)setLevels();preview();});
for(const button of document.querySelectorAll('[data-mode]')){
 button.addEventListener('click',()=>{
  mode=Number(button.dataset.mode);
  for(const option of document.querySelectorAll('[data-mode]'))option.setAttribute('aria-pressed',option===button);
  chart();
 });
}
$('pending-list').addEventListener('click',e=>{
 const button=e.target.closest('[data-cancel]');if(!button)return;
 const o=state.orders.find(item=>item.id===Number(button.dataset.cancel));if(!o)return;
 reviewDialog('Cancel pending order?',grid([['Order',o.symbol+' · #'+o.id],['Trigger',price(o.trigger,o.symbol)]]),'Cancel order',()=>{
  if(mutate(s=>cancel(s,o.id))){notify('Pending order cancelled.');$('pending-tab').focus();}
 });
});
$('edit-form').addEventListener('input',editPreview);
$('break-even').addEventListener('click',()=>{
 const p=state.positions.find(p=>p.id===editingId);if(!p)return;
 $('edit-stop').value=price(p.entry,p.symbol);editPreview();
});
$('edit-form').addEventListener('submit',e=>{
 e.preventDefault();editPreview();if($('save-levels').disabled)return;
 const stop=$('edit-stop').value,target=$('edit-target').value;
 $('edit-dialog').close();
 if(mutate(s=>{guard(s.positions.find(p=>p.id===editingId).symbol);modify(s,editingId,stop,target);})){notify('Practice stop and target updated.');$('positions-tab').focus();}
});
for(const [i,tab] of tabs.entries()){
 $(tab+'-tab').addEventListener('click',()=>activityTab(tab));
 $(tab+'-tab').addEventListener('keydown',e=>{
  const keys={Home:0,End:tabs.length-1,ArrowLeft:(i+tabs.length-1)%tabs.length,ArrowRight:(i+1)%tabs.length};
  if(Object.hasOwn(keys,e.key)){e.preventDefault();activityTab(tabs[keys[e.key]],true);}
 });
}
$('export-csv').addEventListener('click',()=>{
 if(!state.history.length){notify('Close a practice trade before exporting history.');return;}
 const headers=['simulation_only','id','symbol','side','lots','entry','exit','stop_loss','take_profit','profit_usd','opened_at','closed_at','reason'],rows=state.history.map(t=>['YES',t.id,t.symbol,t.side,t.lots,t.entry,t.exit,t.sl,t.tp??'',t.profit.toFixed(2),new Date(t.openedAt).toISOString(),new Date(t.closedAt).toISOString(),t.reason]),cell=x=>'"'+String(x).replaceAll('"','""')+'"';
 download('bonuspips-simulated-history.csv','\uFEFF'+[headers,...rows].map(row=>row.map(cell).join(',')).join('\r\n'),'text/csv;charset=utf-8');notify('Simulated trade history exported.');
});
$('backup').addEventListener('click',()=>{download('bonuspips-practice-backup.json',JSON.stringify({...state,marketMode:linked?'indicative':'lesson'},null,2),'application/json');notify('Backup downloaded. Keep it to restore this practice account.');});
$('restore').addEventListener('click',()=>{stop();$('restore-file').click();});
$('restore-file').addEventListener('change',async()=>{
 const file=$('restore-file').files[0];$('restore-file').value='';if(!file)return;
 try{if(file.size>2000000)throw Error('Choose a BonusPips JSON backup smaller than 2 MB.');const raw=JSON.parse(await file.text());if((raw.marketMode==='indicative')!==linked&&(raw.positions?.length||raw.orders?.length))throw Error('Close positions and cancel pending orders before moving between price modes.');const imported=validate(raw);if(!syncBeforeAction())return;
  reviewDialog('Restore practice account?',`<p class="modal-note">Replace the current practice account with the backup: <strong>${dollars(imported.balance)+' USD'}</strong> balance, ${imported.orders.length} pending orders, ${imported.positions.length} open positions and ${imported.history.length} closed trades. Save the current account first if you want to keep it.</p>`,'Restore backup',()=>{if(!syncBeforeAction())return;const revision=state.revision+1;state=imported;state.revision=revision;storageOK=true;$('order-update').hidden=true;persist();defaults();render();activityTab('positions');notify('Practice backup restored.');});
 }catch(e){notify(e instanceof SyntaxError?'Invalid JSON backup. Your current session has been kept.':e.message,true);}
});
$('reset').addEventListener('click',()=>reviewDialog('Start a fresh practice account?','<p class="modal-note">Clear this prototype’s pending orders, positions, wallet activity and history and restart with your selected virtual balance. Save a backup first to keep the session. Your market desk journal and other BonusPips tools are unaffected.</p>','Reset practice account',()=>{if(!syncBeforeAction())return;const revision=state.revision+1;state={...fresh(state.starting,state.leverage),currency:state.currency};state.revision=revision;storageOK=true;$('order-update').hidden=true;persist();defaults();render();activityTab('positions');notify('New practice account ready.');}));
window.addEventListener('storage',event=>{
 if(cloud)return;
 if(event.key!==KEY&&event.key!==null)return;stop();$('order-update').hidden=true;$('settings').close();if($('wallet').open)$('wallet').close();if($('edit-dialog').open)$('edit-dialog').close();if($('confirm-dialog').open)$('confirm-dialog').close();
 try{state=event.newValue?validate(JSON.parse(event.newValue)):fresh();storageOK=true;defaults();render();$('save-status').textContent='Updated from another tab';notify('Account updated in another tab.');}
 catch{storageOK=false;storageWarning('Another tab wrote unreadable data. Your current session remains available; export a backup.');}
});

// Wallet dialog: rates are explicit simulation inputs, never trade execution prices.
const currencies='AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HRK HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SLL SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XCG XDR XOF XPF XSU YER ZAR ZMW ZWG ZWL'.split(' ');
const unitName=code=>{try{return new Intl.DisplayNames([document.documentElement.lang],{type:'currency'}).of(code);}catch{return code;}};
let rateRequest=0;
function currencyCode(){return $('ccy').value==='other'?$('other-code').value.trim().toUpperCase():$('ccy').value;}
function walletAction(){
 const code=currencyCode(),kind=$('cash-kind').value,amount=Number($('cash-amount').value);
 const currency=checkCurrency(code,code==='USD'?1:Number($('unit-rate').value));
 const next=structuredClone(state);
 const usd=kind==='Display'?0:transfer(next,kind,amount,code,currency.rate);
 return {kind,amount,currency,usd,balance:next.balance};
}
function cashPreview(){
 $('verify-box').hidden=!(cloud&&invite?.joined&&!invite.eligible&&$('cash-kind').value==='Withdrawal');
 $('amount-box').hidden=$('cash-kind').value==='Display';
 try{
  const {currency:c,usd,balance}=walletAction();
  $('cash-preview').textContent=(usd?dollars(usd)+' USD · ':'')+'New balance '+formatMoney(balance,c)+' ('+dollars(balance)+' USD)';
  $('cash-submit').disabled=false;
 }catch(e){$('cash-preview').textContent=e.message;$('cash-submit').disabled=true;}
}
function chooseUnit(){
 ++rateRequest;const code=currencyCode();
 $('other-box').hidden=$('ccy').value!=='other';$('rate-box').hidden=code==='USD';
 $('unit-rate').value=code===state.currency.code?state.currency.rate:'';
 $('rate-source').textContent=code===state.currency.code?'Current practice rate.':'Get a reference rate or enter your own.';
 cashPreview();
}
$('reference').onclick=async()=>{
 const id=++rateRequest,code=currencyCode();
 $('rate-source').textContent='Checking daily reference…';
 try{
  const r=await fetch('https://open.er-api.com/v6/latest/USD',{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(6500)});
  if(!r.ok)throw Error();
  const data=await r.json(),value=data.rates?.[code],date=new Date(data.time_last_update_unix*1000);
  if(data.result!=='success'||data.base_code!=='USD'||!Number.isFinite(value)||value<=0||!Number.isFinite(+date))throw Error();
  if(id!==rateRequest)return;
  $('unit-rate').value=value;$('rate-source').textContent='Reference · '+date.toUTCString();cashPreview();
 }catch{if(id===rateRequest)$('rate-source').textContent='Rate unavailable. Enter a practice rate manually.';}
};
$('wallet-open').onclick=()=>{
 stop();$('verify').checked=true;const c=state.currency;
 const codes=[...new Set(['USD','GBP','NGN','EUR',c.code,...currencies])];
 $('ccy').replaceChildren(...codes.map(v=>new Option(v+' · '+unitName(v),v)),new Option('Other · custom code','other'));
 $('ccy').value=c.code;$('cash-kind').value='Deposit';$('cash-amount').value='';
 $('available').textContent='Balance '+money(state.balance)+' · Available '+money(Math.max(0,Math.min(state.balance,metrics(state).freeMargin)));
 $('cash-log').replaceChildren(...state.cash.slice().reverse().map(e=>{
  const li=document.createElement('li');li.textContent=date(e.at)+' · '+e.kind+' · '+e.amount+' '+e.code+' · '+dollars(e.usd)+' USD at '+e.rate+' per USD';return li;
 }));
 if(!state.cash.length)$('cash-log').textContent='No wallet activity yet.';
 chooseUnit();$('wallet').showModal();
};
$('ccy').onchange=chooseUnit;$('other-code').oninput=chooseUnit;
$('unit-rate').oninput=()=>{++rateRequest;$('rate-source').textContent='Custom practice rate.';};
$('cash-form').oninput=cashPreview;
$('cash-form').onsubmit=e=>{
 e.preventDefault();let request;try{request=walletAction();}catch{cashPreview();return;}
 const {kind,amount,currency:c,usd,balance}=request,revision=state.revision,verify=!$('verify-box').hidden&&$('verify').checked;
 if(cloud&&(busyWatch||inviteBusy||writing||failed)){$('cash-preview').textContent='Wait for your account to finish saving. If the save failed, reload your session.';return;}
 $('wallet').close();
 reviewDialog('Review virtual '+(usd?kind.toLowerCase():'currency'),grid([['Display',c.code],['Units per USD',c.rate],...(usd?[['Amount',amount+' '+c.code],['Settlement',dollars(usd)+' USD']]:[]),['Balance',formatMoney(balance,c)]])+'<p class="modal-note">Simulation only. No real money moves.</p>','Confirm simulation',()=>{
  if(state.revision!==revision)return notify('Reopen your wallet to check your updated balance.',true);
  if(verify)return checkWithdrawal(amount,c);
  if(mutate(s=>{if(usd)transfer(s,kind,amount,c.code,c.rate);s.currency=c;}))notify('Practice wallet updated.');
 });
};
async function checkWithdrawal(amount,c){
 if(busyWatch||writing||inviteBusy||failed)return notify('Refresh your account before retrying.',true);
 inviteBusy=true;$('save-status').textContent='Verifying withdrawal…';
 try{
  const r=await record('/api/account',{method:'POST',headers:{'Content-Type':'application/json','X-Practice':'1'},body:JSON.stringify({action:'withdraw',token:syncToken,amount,code:c.code,rate:c.rate}),signal:AbortSignal.timeout(14000)});
  const data=await r.json();
  if(!r.ok){$('save-status').textContent='Withdrawal not saved';notify(data.error||'Sign in again to continue.',true);return;}
  state=validate(data.state);syncToken=data.token;invite=data.invite;render();$('save-status').textContent='Saved to account';
  notify(invite.eligible?'Withdrawal saved. Both profiles can now claim $100 in Referrals.':'Withdrawal saved. It did not meet the £1,000 reference threshold.');
 }catch{failed=true;stop();storageWarning('Reload your account to verify the withdrawal before continuing.');}
 finally{inviteBusy=false;}
}
function showInvite(){
 if(!cloud)return;
 $('invite-guest').hidden=true;$('invite-member').hidden=false;
 $('my-invite').value=location.origin+'/trading/login/?ref='+invite.code;
 $('credits').textContent=(invite.joined?(invite.eligible?'Your withdrawal qualified. ':'Waiting for a £1,000 practice withdrawal. '):'')+invite.total+' joined · '+invite.qualified+' qualified · '+invite.available+' available · '+invite.claimed+' claimed';
 $('claim').hidden=invite.available<1;$('redeem').hidden=invite.joined;
}
async function invitation(action){
 if(!cloud||inviteBusy||busyWatch)return;
 const feedback=$('invite-result');
 if(writing||failed){feedback.textContent=failed?'Reload the saved account first.':'Wait until the account finishes saving.';return;}
 inviteBusy=true;feedback.textContent='Checking account…';
 try{
  const r=await record('/api/account',{method:'POST',headers:{'Content-Type':'application/json','X-Practice':'1'},body:JSON.stringify({action,token:syncToken,code:$('invite-code').value.trim().toUpperCase()}),signal:AbortSignal.timeout(12000)});
  const data=await r.json();
  if(!r.ok){feedback.textContent=data.error||'Sign in again to continue.';return;}
  if(data.state){state=validate(data.state);syncToken=data.token;render();$('save-status').textContent='Saved to account';}
  invite=data.invite;showInvite();
  feedback.textContent=action==='claim'?'$100 in virtual funds added.':action==='join'?'Invitation accepted. A single verified £1,000 practice withdrawal is required.':'Up to date.';
 }catch{feedback.textContent='Could not verify the result. Reload your account to check.';}
 finally{inviteBusy=false;}
}
$('invite-open').onclick=()=>{stop();showInvite();$('invites').showModal();if(cloud)invitation('refresh');};
$('copy-link').onclick=async()=>{try{await navigator.clipboard.writeText($('my-invite').value);$('invite-result').textContent='Link copied.';}catch{$('my-invite').select();$('invite-result').textContent='Copy the selected link.';}};
$('refresh-invite').onclick=()=>invitation('refresh');
$('claim').onclick=()=>invitation('claim');
$('redeem').onsubmit=e=>{e.preventDefault();invitation('join');};
if(cloud&&!extra){
 const code=new URLSearchParams(location.search).get('ref');
 if(code&&/^[A-F0-9]{16}$/.test(code)&&!invite.joined){$('invite-code').value=code;showInvite();$('invites').showModal();}
}

const viewFX=studio($('fx-studio'),{expand:false});
let fetchId=0,fxSource='';
const fxPair=()=>$('fx-base').value+'/'+$('fx-quote').value;
function resetFX(){
 ++fetchId;fxSource='';$('fx-anchor').value='';$('fx-studio').hidden=true;
 const same=$('fx-base').value===$('fx-quote').value;
 $('fx-rate').disabled=same;$('fx-plot').disabled=same;
 $('fx-status').textContent=same?'Choose two different currencies.':fxPair()+' · Select Get reference or enter a rate.';
}
$('more-fx').onclick=()=>{
 stop();const codes=[...new Set(['GBP','USD','EUR','NGN',state.currency.code,...currencies])];
 for(const id of ['fx-base','fx-quote'])$(id).replaceChildren(...codes.map(v=>new Option(v+' · '+unitName(v),v)));
 $('fx-quote').value='USD';resetFX();$('fx-explorer').showModal();
};
$('fx-base').onchange=resetFX;$('fx-quote').onchange=resetFX;
$('fx-anchor').oninput=()=>{++fetchId;fxSource='';$('fx-studio').hidden=true;$('fx-status').textContent=fxPair()+' · Custom rate';};
function plotPair(){
 const base=Number($('fx-anchor').value),pair=fxPair();
 if(!Number.isFinite(base)||base<1e-10||base>1e10){$('fx-status').textContent='Enter a positive exchange rate between 0.0000000001 and 10 billion.';return;}
 $('fx-studio').hidden=false;
 $('fx-status').textContent=pair+' · '+(fxSource||'Custom rate')+' · Synthetic';
 const digits=Math.min(14,Math.max(0,5-Math.floor(Math.log10(base))));
 viewFX({symbol:pair+' @ '+base,prices:[],base,tick:state.tick,increment:base*.0002,digits});
}
$('fx-plot').onclick=plotPair;
$('fx-rate').onclick=async()=>{
 const id=++fetchId;$('fx-status').textContent='Checking reference rates…';
 try{
  const r=await fetch('https://open.er-api.com/v6/latest/USD',{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(6500)});
  if(!r.ok)throw Error();
  const data=await r.json();if(id!==fetchId)return;
  const value=data.rates?.[$('fx-quote').value]/data.rates?.[$('fx-base').value];
  if(data.result!=='success'||data.base_code!=='USD'||!Number.isFinite(value)||value<=0)throw Error();
  $('fx-anchor').value=+value.toPrecision(10);
  fxSource='Reference '+new Date(data.time_last_update_unix*1000).toISOString().slice(0,10);plotPair();
 }catch{if(id===fetchId)$('fx-status').textContent='Reference unavailable. Enter a practice rate and tap Draw chart.';}
};

if(linked&&query.get('action')==='settings')$('configure').click();
if(linked&&['deposit','withdraw'].includes(query.get('action'))){
 $('wallet-open').click();
 if(query.get('action')==='withdraw'){$('cash-kind').value='Withdrawal';cashPreview();}
}
if(lesson){
 document.querySelector('.notice p').textContent='Offline lesson · Generated prices and separate guest history. Market hours do not apply.';
 document.querySelector('.chart-disclaimer').textContent='Each step advances the synthetic clock by 30 seconds. No orders reach a broker.';
 document.querySelector('.markets .micro').textContent='LESSON';
 document.querySelector('.market-note').lastChild.textContent=' Generated prices.';
 document.querySelector('.quote-summary small').textContent='Generated mid-price';
}else{
 $('step').parentElement.hidden=true;document.querySelector('.cx-legacy').hidden=true;
 let fetching=false,lastPoll=0;
 async function updateFeed(){
  if(document.hidden||fetching||inviteBusy||failed||Date.now()-lastPoll<2500)return;
  fetching=true;lastPoll=Date.now();
  try{
   if(cloud&&Date.now()-lastWatch>=60000)await monitorCheck();
   pulse();
   const incoming=await latest();
   if(document.hidden||busyWatch||inviteBusy||failed||!syncBeforeAction())return;
   const next=structuredClone(state);
   for(const [id,t] of Object.entries(incoming))if(t&&t.time<(quotes[id]?.time||0))incoming[id]=null;
   const {closed,events}=applyMarket(next,incoming,Date.now());
   const arrived=!quotes[symbol]&&incoming[symbol];
   quotes=incoming;offline=false;state=next;
   if(closed.length||events.length){
    state.revision++;persist();
    $('order-update').hidden=false;
    $('order-update').textContent=[...closed.map(t=>t.symbol+' · '+t.reason),...events.map(e=>e.order.symbol+' · '+(e.error||'Filled'))].join(' · ');
   }
   if(!customLevels&&!triggerEdited&&(initial||arrived||$('kind').value==='market'))defaults();
   initial=false;render();
  }catch{offline=true;quotes={};paintSessions();renderControls();preview();}
  finally{fetching=false;}
 }
 function clock(){if(document.hidden)return;paintSessions();renderControls();preview();}
 setInterval(clock,1000);setInterval(updateFeed,5000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){lastWatch=lastPoll=0;clock();updateFeed();}});
 window.addEventListener('online',updateFeed);
 updateFeed();
}
