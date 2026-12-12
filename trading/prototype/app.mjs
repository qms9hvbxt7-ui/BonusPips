import {MARKETS,fresh,quote,pnl,exitPrice,metrics,preview as orderPreview,sizeForRisk,open as openPosition,close as closePosition,advance,validate} from './engine.mjs';
const $=id=>document.getElementById(id),KEY='bonuspips.practice.v1';
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(n);
const price=(n,s=symbol)=>Number(n).toFixed(MARKETS[s].digits);
const date=s=>new Date(s).toLocaleString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});
let state=fresh(),symbol='EURUSD',side='buy',timer=null,toastTimer=null,storageOK=true,confirmAction=null,confirmFocus=null;
try{const saved=localStorage.getItem(KEY);if(saved)state=validate(JSON.parse(saved));}
catch{storageOK=false;storageWarning('Saved data could not be read, or browser storage is unavailable. This is a temporary account. Save a backup before leaving; reset or restore to retry saving.');}
function storageWarning(message){$('storage-warning').textContent=message;$('storage-warning').hidden=false;}
function notify(message,error=false){clearTimeout(toastTimer);$('status').textContent=message;$('status').classList.toggle('error',error);$('status').hidden=false;toastTimer=setTimeout(()=>$('status').hidden=true,6500);}
function stop(){if(timer)clearInterval(timer);timer=null;renderControls();}
function renderControls(){const playing=!!timer;$('play').textContent=playing?'Pause simulation':'Run simulation';$('play').setAttribute('aria-pressed',playing);$('market-state').classList.toggle('running',playing);$('market-state').innerHTML='<i aria-hidden="true"></i> Simulation '+(playing?'running':'paused');}
function persist(){
 if(storageOK)try{localStorage.setItem(KEY,JSON.stringify(state));$('storage-warning').hidden=true;}
 catch{storageOK=false;storageWarning('Your browser could not save this session. It will continue in memory. Download a backup before leaving.');}
 $('save-status').textContent=storageOK?'Saved on this device':'Temporary session · export backup';
}
function syncBeforeAction(){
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
function inputs(){return {symbol,side,lots:$('lots').value,sl:$('stop-loss').value,tp:$('take-profit').value};}
function defaults(){const q=quote(state,symbol),c=MARKETS[symbol],dist=c.base*.002;$('stop-loss').value=price(side==='buy'?q.bid-dist:q.ask+dist);$('take-profit').value=price(side==='buy'?q.ask+dist*2:q.bid-dist*2);$('stop-loss').step=$('take-profit').step=String(10**-c.digits);}
function preview(){
 try{const p=orderPreview(state,inputs());$('planned-loss').textContent=money(p.risk)+' · '+(p.risk/metrics(state).equity*100).toFixed(2)+'%';$('required-margin').textContent=money(p.margin);$('spread-cost').textContent=money(p.spreadCost);$('reward-risk').textContent=p.reward===null?'No target':(p.reward/p.risk).toFixed(2)+' : 1';$('order-error').textContent='';$('review').disabled=false;}
 catch(e){for(const id of ['planned-loss','required-margin','spread-cost','reward-risk'])$(id).textContent='—';$('order-error').textContent=e.message;$('review').disabled=true;}
}
function setupMarkets(){for(const [s,c] of Object.entries(MARKETS)){const b=document.createElement('button');b.type='button';b.className='market-row';b.dataset.symbol=s;b.innerHTML=`<span><strong>${s}</strong><small>${s==='XAUUSD'?'Precious metal':'Forex pair'}</small></span><span><strong data-price></strong><small>${c.leverage}:1 simulation</small></span>`;b.addEventListener('click',()=>{symbol=s;defaults();render();});$('watchlist').append(b);}}
function chart(){
 const values=state.prices[symbol],c=MARKETS[symbol],lo=Math.min(...values),hi=Math.max(...values),pad=Math.max((hi-lo)*.22,c.step*3),min=lo-pad,max=hi+pad;
 const x=i=>20+i/(values.length-1)*660,y=v=>260-(v-min)/(max-min)*230,path=values.map((v,i)=>(i?'L':'M')+x(i).toFixed(2)+','+y(v).toFixed(2)).join(' ');
 let grid='';for(let i=0;i<5;i++){const v=min+(max-min)*i/4,yp=y(v);grid+=`<line x1="20" y1="${yp}" x2="690" y2="${yp}" stroke="#2b394c" stroke-dasharray="3 5"/><text x="702" y="${yp+4}" fill="#9cacc2" font-size="11" font-family="Arial">${price(v)}</text>`;}
 const last=values.at(-1);
 $('price-chart').innerHTML=`<title id="chart-title">${symbol} synthetic mid-price chart</title><desc id="chart-desc">Last ${values.length} generated prices. Current synthetic mid-price ${price(last)}. Not live market data.</desc><defs><linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#d2f578" stop-opacity=".18"/><stop offset="100%" stop-color="#d2f578" stop-opacity="0"/></linearGradient></defs>${grid}<path d="${path} L680,280 L20,280 Z" fill="url(#chart-fill)"/><path d="${path}" fill="none" stroke="#d2f578" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="680" cy="${y(last)}" r="4" fill="#d2f578"/><text x="20" y="295" fill="#9cacc2" font-size="10" font-family="Arial">EARLIER STEPS</text><text x="648" y="295" fill="#9cacc2" font-size="10" font-family="Arial">NOW</text>`;
}
function colour(el,n){el.classList.toggle('positive',n>1e-6);el.classList.toggle('negative',n<-.000001);}
function render(){
 const m=metrics(state),q=quote(state,symbol);
 for(const [id,key] of [['balance','balance'],['equity','equity'],['unrealised','unrealised'],['free-margin','freeMargin']])$(id).textContent=money(m[key]);
 colour($('unrealised'),m.unrealised);colour($('free-margin'),m.freeMargin<0?m.freeMargin:0);
 $('margin-caption').textContent=m.level===null?'No margin in use':'Margin level '+m.level.toFixed(1)+'% · used '+money(m.margin);
 document.querySelectorAll('.market-row').forEach(el=>{el.setAttribute('aria-pressed',el.dataset.symbol===symbol);el.querySelector('[data-price]').textContent=price(quote(state,el.dataset.symbol).mid,el.dataset.symbol);});
 $('market-title').textContent=symbol;$('market-name').textContent=MARKETS[symbol].name;$('mid-price').textContent=price(q.mid);$('buy-price').textContent=price(q.ask);$('sell-price').textContent=price(q.bid);$('buy').setAttribute('aria-pressed',side==='buy');$('sell').setAttribute('aria-pressed',side==='sell');$('tick-label').textContent='Step '+state.tick;
 $('position-count').textContent=state.positions.length;$('history-count').textContent=state.history.length;$('positions-empty').hidden=state.positions.length>0;$('positions-table').hidden=!state.positions.length;$('close-all').disabled=!state.positions.length;
 $('positions-body').innerHTML=state.positions.map(p=>{const out=exitPrice(state,p),profit=pnl(p,out);return `<tr><td><strong>${p.symbol}</strong><small>${p.side.toUpperCase()} · #${p.id}</small></td><td>${p.lots.toFixed(2)}</td><td>${price(p.entry,p.symbol)}</td><td>${price(out,p.symbol)}</td><td>${price(p.sl,p.symbol)}<small>${p.tp===null?'No target':price(p.tp,p.symbol)}</small></td><td class="${profit>=0?'positive':'negative'}">${money(profit)}</td><td><button data-close-position="${p.id}" aria-label="Close practice position ${p.id} ${p.symbol}">Close</button></td></tr>`;}).join('');
 $('history-body').innerHTML=state.history.slice(0,100).map(p=>`<tr><td><strong>${p.symbol}</strong><small>${p.side.toUpperCase()} · #${p.id}</small></td><td>${p.lots.toFixed(2)}</td><td>${price(p.entry,p.symbol)} → ${price(p.exit,p.symbol)}</td><td>${date(p.closedAt)}<small>Step ${p.closedTick}</small></td><td>${p.reason}</td><td class="${p.profit>=0?'positive':'negative'}">${money(p.profit)}</td></tr>`).join('');
 const wins=state.history.filter(t=>t.profit>0).length;$('history-summary').textContent=state.history.length?`${state.history.length} closed · ${wins} profitable · realised ${money(state.balance-10000)} · simulated results only`:'No closed trades yet. Close a position or advance to its stop or target.';chart();preview();renderControls();
}
function reviewDialog(title,body,label,action){stop();confirmFocus=document.activeElement;confirmAction=action;$('confirm-title').textContent=title;$('confirm-body').innerHTML=body;$('confirm-action').textContent=label;$('confirm-dialog').showModal();}
function grid(items){return '<div class="review-grid">'+items.map(([label,value])=>`<div><small>${label}</small><strong>${value}</strong></div>`).join('')+'</div>';}
function reviewOrder(event){
 event.preventDefault();stop();if(!syncBeforeAction())return;
 try{const input=inputs(),p=orderPreview(state,input);reviewDialog('Review practice order',grid([['Market / direction',`${p.symbol} · ${p.side.toUpperCase()}`],['Volume',p.lots.toFixed(2)+' lots'],['Entry quote',price(p.entry)],['Virtual margin',money(p.margin)],['Stop loss',price(p.sl)],['Take profit',p.tp===null?'None':price(p.tp)],['Planned stop loss',money(p.risk)],['Spread cost',money(p.spreadCost)]])+'<p class="modal-note">Virtual funds and a synthetic quote. Simulation is paused for review. Stops may fill beyond the selected level. No real trade will be sent.</p>','Place practice order',()=>{if(mutate(s=>openPosition(s,input)))notify('Practice position opened. Advance the simulation to see how it changes.');});}catch(e){notify(e.message,true);}
}
function step(){let closed=[];if(mutate(s=>{closed=advance(s);})&&closed.length)notify(closed.map(p=>`${p.symbol}: ${p.reason} (${money(p.profit)})`).join(' · '));}
function download(name,content,type){const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
function activityTab(name,focus=false){for(const tab of ['positions','history']){const active=tab===name;$(tab+'-tab').setAttribute('aria-selected',active);$(tab+'-tab').tabIndex=active?0:-1;$(tab+'-panel').hidden=!active;}if(focus)$(name+'-tab').focus();}
setupMarkets();defaults();render();$('save-status').textContent=storageOK?'Session stays on this device':'Temporary session · export backup';
for(const id of ['lots','stop-loss','take-profit'])$(id).addEventListener('input',preview);
for(const s of ['buy','sell'])$(s).addEventListener('click',()=>{side=s;defaults();render();});
$('size-risk').addEventListener('click',()=>{try{$('lots').value=sizeForRisk(state,inputs(),Number($('risk-percent').value)).toFixed(2);preview();notify('Volume calculated within budget and available margin. Review before placing.');}catch(e){notify(e.message,true);}});
$('order-form').addEventListener('submit',reviewOrder);$('step').addEventListener('click',step);$('play').addEventListener('click',()=>{if(timer)stop();else{timer=setInterval(step,1500);renderControls();}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});window.addEventListener('pagehide',stop);
document.querySelector('.activity').addEventListener('focusin',stop);document.querySelector('.activity').addEventListener('pointerdown',stop);document.querySelector('[data-bp-chat]').addEventListener('click',stop);
$('confirm-action').addEventListener('click',()=>{const action=confirmAction;$('confirm-dialog').close();if(action)action();});
$('confirm-dialog').addEventListener('close',()=>{confirmAction=null;if(confirmFocus?.isConnected)confirmFocus.focus();});
document.querySelectorAll('[data-dismiss]').forEach(el=>el.addEventListener('click',()=>el.closest('dialog').close()));
for(const [button,dialog] of [['guide-open','guide-dialog'],['rules-open','rules-dialog']])$(button).addEventListener('click',()=>{stop();$(dialog).showModal();});
$('positions-body').addEventListener('click',event=>{
 const b=event.target.closest('[data-close-position]');if(!b)return;const id=Number(b.dataset.closePosition),p=state.positions.find(p=>p.id===id);if(!p)return;
 reviewDialog('Close practice position?',grid([['Position',`${p.symbol} · ${p.side.toUpperCase()}`],['Virtual P&L',money(pnl(p,exitPrice(state,p)))],['Exit quote',price(exitPrice(state,p),p.symbol)],['Volume',p.lots.toFixed(2)+' lots']]),'Close position',()=>{if(mutate(s=>closePosition(s,id))){notify('Practice position closed and added to history.');$('positions-tab').focus();}});
});
$('close-all').addEventListener('click',()=>reviewDialog('Close all practice positions?',`<p class="modal-note">Close ${state.positions.length} positions at current synthetic exit quotes. Combined virtual P&amp;L: <strong>${money(metrics(state).unrealised)}</strong>.</p>`,'Close all positions',()=>{if(mutate(s=>{for(const p of [...s.positions])closePosition(s,p.id,'Close all');})){notify('All practice positions closed.');activityTab('history',true);}}));
for(const tab of ['positions','history']){$(tab+'-tab').addEventListener('click',()=>activityTab(tab));$(tab+'-tab').addEventListener('keydown',e=>{if(['ArrowRight','ArrowLeft','Home','End'].includes(e.key)){e.preventDefault();activityTab(e.key==='Home'?'positions':e.key==='End'?'history':tab==='positions'?'history':'positions',true);}});}
$('export-csv').addEventListener('click',()=>{
 if(!state.history.length){notify('Close a practice trade before exporting history.');return;}
 const headers=['simulation_only','id','symbol','side','lots','entry','exit','stop_loss','take_profit','profit_usd','opened_at','closed_at','reason'],rows=state.history.map(t=>['YES',t.id,t.symbol,t.side,t.lots,t.entry,t.exit,t.sl,t.tp??'',t.profit.toFixed(2),new Date(t.openedAt).toISOString(),new Date(t.closedAt).toISOString(),t.reason]),cell=x=>'"'+String(x).replaceAll('"','""')+'"';
 download('bonuspips-simulated-history.csv','\uFEFF'+[headers,...rows].map(row=>row.map(cell).join(',')).join('\r\n'),'text/csv;charset=utf-8');notify('Simulated trade history exported.');
});
$('backup').addEventListener('click',()=>{download('bonuspips-practice-backup.json',JSON.stringify(state,null,2),'application/json');notify('Backup downloaded. Keep it to restore this practice account.');});
$('restore').addEventListener('click',()=>{stop();$('restore-file').click();});
$('restore-file').addEventListener('change',async()=>{
 const file=$('restore-file').files[0];$('restore-file').value='';if(!file)return;
 try{if(file.size>2000000)throw Error('Choose a BonusPips JSON backup smaller than 2 MB.');const imported=validate(JSON.parse(await file.text()));
  reviewDialog('Restore practice account?',`<p class="modal-note">Replace this browser’s practice account with the backup: <strong>${money(imported.balance)}</strong> balance, ${imported.positions.length} open positions and ${imported.history.length} closed trades. Save the current account first if you want to keep it.</p>`,'Restore backup',()=>{const revision=state.revision+1;state=imported;state.revision=revision;storageOK=true;persist();defaults();render();notify('Practice backup restored. Simulation remains paused.');});
 }catch(e){notify(e instanceof SyntaxError?'Invalid JSON backup. Your current session has been kept.':e.message,true);}
});
$('reset').addEventListener('click',()=>reviewDialog('Start a fresh practice account?','<p class="modal-note">Clear this prototype’s positions and history on this browser and restart with $10,000 virtual funds. Save a backup first to keep the session. Your market desk journal and other BonusPips tools are unaffected.</p>','Reset practice account',()=>{const revision=state.revision+1;state=fresh();state.revision=revision;storageOK=true;persist();defaults();render();notify('New practice account ready.');}));
window.addEventListener('storage',event=>{
 if(event.key!==KEY&&event.key!==null)return;stop();if($('confirm-dialog').open)$('confirm-dialog').close();
 try{state=event.newValue?validate(JSON.parse(event.newValue)):fresh();storageOK=true;defaults();render();$('save-status').textContent='Updated from another tab';notify('Account updated in another tab. Simulation is paused.');}
 catch{storageOK=false;storageWarning('Another tab wrote unreadable data. Your current session remains available; export a backup.');}
});
