import {history as marketHistory,interval} from './market.mjs?v=7';
// Practice chart. All periods share a virtual UTC clock, 30-second quotes and a synthetic backfill.
const step=30000,day=86400000,epoch=Date.UTC(2026,11,13,9),week=day*7;
export const frames={'30s':step,'1m':60000,'3m':180000,'5m':300000,'10m':600000,'15m':900000,'30m':1800000,'45m':2700000,'1h':3600000,'2h':7200000,'3h':10800000,'4h':14400000,'6h':21600000,'8h':28800000,'12h':43200000,'1D':day,'2D':day*2,'3D':day*3,'1W':week,'2W':week*2,'1M':-1,'3M':-3,'6M':-6,'1Y':-12};
function boundary(t,frame,offset=0){
 const period=frames[frame];
 if(!period)throw Error('Unknown chart period');
 if(period>0){
  const shift=period>=week?4*day:0;
  return (Math.floor((t-shift)/period)+offset)*period+shift;
 }
 const d=new Date(t),months=-period;
 return Date.UTC(d.getUTCFullYear(),months*(Math.floor(d.getUTCMonth()/months)+offset),1);
}
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const hash=s=>Array.from(s).reduce((n,c)=>Math.imul(n^c.charCodeAt(0),16777619)>>>0,2166136261);
function noise(n,seed){
 let v=Math.imul(n^seed,0x45d9f3b);v=Math.imul(v^(v>>>16),0x45d9f3b);return ((v^(v>>>16))>>>0)/2147483648-1;
}
function motion(index,seed){
 let sum=0;
 for(let n=1;n<=33554432;n*=4){
  const u=index/n,j=Math.floor(u),w=u-j;
  sum+=(noise(j,seed^n)*(1-w)+noise(j+1,seed^n)*w)*n**.39;
 }
 return sum;
}
export function series({symbol,prices,tick,base,increment,digits},frame){
 const now=epoch+tick*step,seed=hash(symbol),first=tick-prices.length+1;
 const scale=Math.min(base*.00026,increment*.8),origin=motion(-59,seed);
 const round=n=>+n.toFixed(digits);
 function at(index){
  if(prices.length&&index>=first)return prices[Math.min(index-first,prices.length-1)];
  return round(base*Math.exp((motion(index,seed)-origin)*scale/base));
 }
 const bars=[],size=frame==='1Y'?65:frame==='6M'?110:frame==='3M'?190:310;
 // The terminal's actual synthetic ticks take priority over the pre-session model.
 for(let i=1-size;i<=0;i++){
  const time=boundary(now-1,frame,i),end=Math.min(now,boundary(now-1,frame,i+1));
  const a=(time-epoch)/step,b=(end-epoch)/step,open=at(a),close=at(b);
  let high=Math.max(open,close),low=Math.min(open,close);
  const stride=Math.max(1,Math.ceil((b-a)/64));
  for(let j=a+stride;j<b;j+=stride){const v=at(j);high=Math.max(high,v);low=Math.min(low,v);}
  if(stride>1&&prices.length)for(let j=Math.max(a,first);j<b;j++){const v=at(j);high=Math.max(high,v);low=Math.min(low,v);}
  bars.push({time,end,open,high,low,close});
 }
 return bars;
}
export function observedBars(source,ticks,f){
 const rows=new Map();
 for(const b of source){
  const t=boundary(b.time,f),v=rows.get(t);
  if(!v)rows.set(t,{...b,time:t});
  else{v.high=Math.max(v.high,b.high);v.low=Math.min(v.low,b.low);v.close=b.close;}
 }
 const cutoff=source.at(-1)?.time??0;
 for(const t of ticks){
  if(t.time<cutoff)continue;
  const time=boundary(t.time,f),v=rows.get(time);
  if(v){v.high=Math.max(v.high,t.mid);v.low=Math.min(v.low,t.mid);v.close=t.mid;}
  else rows.set(time,{time,open:t.mid,high:t.mid,low:t.mid,close:t.mid});
 }
 return [...rows.values()].sort((a,b)=>a.time-b.time).slice(-500);
}
function ema(values,n){
 let v=values[0];return values.map(x=>(v+=2*(x-v)/(n+1)));
}
export function studies(bars,n=20){
 const c=bars.map(b=>b.close),e=ema(c,n),slow=ema(c,26),macd=ema(c,12).map((x,i)=>x-slow[i]),signal=ema(macd,9);
 let gain=0,loss=0,atr=0;
 return bars.map((b,i)=>{
  const prev=c[i-1]??b.open,diff=c[i]-prev,len=Math.min(i+1,14);
  gain+=(Math.max(diff,0)-gain)/Math.max(1,Math.min(i,14));
  loss+=(Math.max(-diff,0)-loss)/Math.max(1,Math.min(i,14));
  atr+=(Math.max(b.high-b.low,Math.abs(b.high-prev),Math.abs(b.low-prev))-atr)/len;
  const window=c.slice(Math.max(0,i-n+1),i+1),mean=window.reduce((a,v)=>a+v,0)/window.length;
  const sd=Math.sqrt(window.reduce((a,v)=>a+(v-mean)**2,0)/window.length);
  return {...b,sma:i>=n-1?mean:null,ema:i>=n-1?e[i]:null,upper:i>=n-1?mean+2*sd:null,lower:i>=n-1?mean-2*sd:null,
    rsi:i<14?null:gain+loss?100*gain/(gain+loss):50,atr:i>=13?atr:null,macd:i>=25?macd[i]:null,signal:i>=33?signal[i]:null};
 });
}
const stamp=t=>new Date(t).toISOString().slice(0,19).replace('T',' ');
const palette={ema:'#f6c77d',sma:'#8ac6ff',upper:'#c7b4ff',lower:'#c7b4ff',rsi:'#ceb6ff',macd:'#81d2ff',signal:'#fec37e',atr:'#8bd5aa'};
const toolNames={pan:'Pan / inspect',trend:'Trend line',horizontal:'Horizontal level',vertical:'Vertical line',box:'Rectangle',fib:'Fibonacci',measure:'Measure',arrow:'Arrow'};
const options=entries=>Object.entries(entries).map(([v,label])=>'<option value="'+v+'">'+label+'</option>').join('');
const units={'30s':'30 seconds','1m':'1 minute','1h':'1 hour','1D':'1 day','1W':'1 week','1M':'1 month','1Y':'1 year'};
const label=f=>units[f]||f.slice(0,-1)+' '+({m:'minutes',h:'hours',D:'days',W:'weeks',M:'months'}[f.at(-1)]);
// Use a comparable public symbol. Never send account data or order parameters.
export function externalChart(symbol,frame){
 const special={WTIUSD:'WTICOUSD',BRNUSD:'BCOUSD',NGASUSD:'NATGASUSD'};
 if(!/^[A-Z]{6,7}$/.test(symbol)||!Object.hasOwn(frames,frame))throw Error('Unsupported market');
 const source=['BTCUSD','ETHUSD','SOLUSD'].includes(symbol)?'COINBASE':'OANDA';
 const period=frame==='30s'?'30S':frame==='1Y'?'12M':/[mh]$/.test(frame)?String(frames[frame]/60000):frame;
 return 'https://www.tradingview.com/chart/?'+new URLSearchParams({symbol:source+':'+(special[symbol]||symbol),interval:period});
}
export function studio(host,{expand=true}={}){
 host.classList.add('bpchart');
 host.innerHTML=`<div class="cxbar">
 <select aria-label="Timeframe" data-cx="frame">${Object.keys(frames).map(f=>'<option value="'+f+'">'+label(f)+'</option>').join('')}</select>
 <select data-cx="style" aria-label="Chart type"><option>Candles</option><option>Line</option><option>OHLC bars</option><option>Area</option></select>
 <button data-cx="indicators" aria-expanded="false">ƒ Indicators</button>
 ${expand?'<button data-cx="expand" aria-pressed="false">⛶ Full screen</button><a data-cx="tv" target="_blank" rel="noopener noreferrer">TradingView ↗</a>':''}</div>
 <div data-cx="studies" class="cxstudy" hidden>
 <label>Period <select data-cx="period">${[5,9,14,20,26,50,100,200].map(n=>'<option>'+n+'</option>').join('')}</select></label>
 <label><input type="checkbox" value="ema"> EMA</label><label><input type="checkbox" value="sma"> SMA</label><label><input type="checkbox" value="bands"> Bollinger ±2σ</label>
 <label>Lower panel <select data-cx="osc"><option value="">None</option><option value="rsi">RSI 14</option><option value="macd">MACD 12,26,9</option><option value="atr">ATR 14</option></select></label>
 ${expand?'<button data-cx="save-preset">Save layout</button><button data-cx="load-preset">Load layout</button><span role="status" data-cx="preset-result"></span>':''}</div>
 <div class="cxbar"><select data-cx="tool" aria-label="Drawing tool">${options(toolNames)}</select>
 <button data-cx="undo" disabled>Undo</button><button data-cx="out" aria-label="Zoom out">−</button><button data-cx="in" aria-label="Zoom in">+</button><button data-cx="reset">Latest</button></div>
 <div data-cx="details" class="cxdetails"></div>
 <canvas tabindex="0" role="img" aria-label="Simulated price chart"></canvas>
 <div class="cxhint" data-cx="hint"></div>`;
 const el=id=>host.querySelector('[data-cx="'+id+'"]'),canvas=host.querySelector('canvas'),ctx=canvas.getContext('2d');
 let config,bars=[],key='',cursor,anchor,drag,offset=0,count=0,layout,shapes=[],store=new Map(),lastWidth;
 const frame=()=>el('frame').value,tool=()=>el('tool').value;
 el('period').value='20';el('frame').value='1m';
 let feedKey='',candles=[],samples=[],fetched=0,requestId=0,requesting=false;
 function refresh(){
  if(!config)return;
  if(expand)el('tv').href=externalChart(config.symbol,frame());
  const next=config.symbol+'-'+frame();
  if(key!==next){offset=0;cursor=anchor=null;shapes=store.get(next)||[];store.set(next,shapes);key=next;}
  if(config.market){
   const size=interval(frame()),want=config.symbol+'|'+size;
   if(want!==feedKey){candles=[];fetched=0;feedKey=want;requestId++;requesting=false;}
   if(size&&!requesting&&Date.now()-fetched>60000){
    const id=++requestId;requesting=true;fetched=Date.now();
    marketHistory(config.symbol,frame()).then(list=>{if(requestId===id)candles=list;}).catch(()=>{}).finally(()=>{if(requestId===id){requesting=false;refresh();}});
   }
   bars=studies(observedBars(candles,samples,frame()),+el('period').value);
   if(!bars.length){
    ctx.clearRect(0,0,canvas.width,canvas.height);layout=null;el('details').textContent=requesting?'Loading market history…':'No verified observations yet.';
    return;
   }
   if(cursor&&cursor.i>=bars.length)cursor=null;
  }else bars=studies(series(config,frame()),+el('period').value);
  draw();
 }
 function guide(){
  el('hint').textContent=tool()==='pan'?'Drag to pan · Tap to inspect · + / − to zoom':(['horizontal','vertical'].includes(tool())?'Tap a level.':anchor?'Tap the end point.':'Tap a starting point, then an end point.')+' Use Indicators to save the current layout locally.';
  el('undo').disabled=!shapes.length&&!anchor;
 }
 function draw(){
  guide();
  const W=Math.floor(canvas.clientWidth),H=Math.floor(canvas.clientHeight);
  if(!bars.length||W<80||H<100)return;
  if(!count)count=W<450?36:76;
  const visible=Math.min(count,bars.length);
  offset=clamp(offset,0,bars.length-visible);
  const start=bars.length-visible-offset,part=bars.slice(start,start+visible),end=part.at(-1);
  const ratio=Math.min(3,window.devicePixelRatio||1);
  if(canvas.width!==Math.round(W*ratio)||canvas.height!==Math.round(H*ratio)){canvas.width=Math.round(W*ratio);canvas.height=Math.round(H*ratio);}
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,W,H);
  ctx.font='11px ui-monospace, monospace';ctx.textBaseline='middle';
  const osc=el('osc').value,active=Array.from(host.querySelectorAll('input:checked'),x=>x.value);
  const lines=active.flatMap(x=>x==='bands'?['upper','lower']:x);
  const fmt=v=>v==null?'—':v.toFixed(config.digits);
  const right=Math.max(65,ctx.measureText(fmt(end.close)).width+12);
  const width=Math.max(32,W-right),top=12,bottom=H-27-(osc?Math.round(H*.27):0),dx=width/Math.max(10,visible);
  const values=part.flatMap(b=>[b.low,b.high,...lines.map(k=>b[k]).filter(v=>v!=null)]);
  const linesForTrade=offset?[]:config.levels||[];
  for(const level of linesForTrade)values.push(level.price);
  const min=Math.min(...values),max=Math.max(...values),pad=Math.max((max-min)*.09,10**-config.digits*2);
  const x=i=>(i-start+.5)*dx,y=v=>bottom-(v-min+pad)/(max-min+2*pad)*(bottom-top);
  layout={width,top,bottom,dx,start,visible,x,y,get:(px,py)=>({i:clamp(Math.floor(px/dx)+start,start,start+visible-1),v:min-pad+(bottom-clamp(py,top,bottom))/(bottom-top)*(max-min+2*pad)})};
  const line=(x1,y1,x2,y2,color,weight=1,dash=[])=>{ctx.strokeStyle=color;ctx.lineWidth=weight;ctx.setLineDash(dash);ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();ctx.setLineDash([]);};
  const text=(t,x,y,color='#bed1c9',align='left')=>{ctx.fillStyle=color;ctx.textAlign=align;ctx.fillText(t,x,y);};
  const shade=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h);};
  const grid='#ffffff17',up='#72d7b4',down='#ef9685',gold='#edd19a';
  for(let i=0;i<=5;i++){
   const val=min-pad+(max-min+2*pad)*i/5;
   line(0,y(val),width,y(val),grid);text(fmt(val),W-4,y(val),'#c2d5ce','right');
  }
  const scale=frames[frame()],stride=Math.ceil(visible/Math.max(2,Math.floor(width/85)));
  for(let i=start+Math.floor(stride/2);i<start+visible;i+=stride){
   const t=stamp(bars[i].time),s=frame()==='1Y'?t.slice(0,4):scale<0?t.slice(0,7):scale>=day?t.slice(2,10):scale>=3600000?t.slice(5,10)+' '+t.slice(11,13)+'h':t.slice(11,frame()==='30s'?19:16);
   line(x(i),top,x(i),H-24,grid);text(s,clamp(x(i),32,width-16),H-12,'#b6cdc4','center');
  }
  function path(k,map,color){
   ctx.beginPath();let started=false;
   part.forEach((b,j)=>{if(b[k]===null)return;const px=x(start+j),py=map(b[k]);if(!started)ctx.moveTo(px,py);else ctx.lineTo(px,py);started=true;});
   ctx.lineWidth=1.6;ctx.strokeStyle=color;ctx.stroke();
  }
  const style=el('style').value;
  if(style==='Line'||style==='Area'){
   path('close',y,up);
   if(style==='Area'){ctx.lineTo(width-dx/2,bottom);ctx.lineTo(dx/2,bottom);ctx.closePath();ctx.fillStyle='#72d7b426';ctx.fill();}
  }else part.forEach((b,j)=>{
   const px=x(start+j),w=Math.max(1,dx*.68),c=b.close>=b.open?up:down;
   line(px,y(b.high),px,y(b.low),c);
   if(style==='Candles')shade(px-w/2,Math.min(y(b.open),y(b.close)),w,Math.max(1,Math.abs(y(b.close)-y(b.open))),c);
   else{line(px-w/2,y(b.open),px,y(b.open),c,1.5);line(px,y(b.close),px+w/2,y(b.close),c,1.5);}
  });
  lines.forEach(k=>path(k,y,palette[k]));
  const badge=(v,c)=>{const h=clamp(y(v),11,bottom-5);line(0,h,width,h,c,1,[3,4]);shade(width,h-9,right,18,c);text(fmt(v),W-4,h,'#08261e','right');};
  if(!offset){
   const drawn=[];
   for(const level of linesForTrade){
    const at=y(level.price),c=level.label==='SL'?down:level.label==='TP'?up:gold;
    line(0,at,width,at,c,1,[6,5]);
    const caption=level.label+' '+fmt(level.price),w=ctx.measureText(caption).width+10;
    let yy=clamp(at,top+8,bottom-9);
    while(drawn.some(v=>Math.abs(v-yy)<18))yy+=18;
    if(yy>bottom-8){yy=bottom-8;while(drawn.some(v=>Math.abs(v-yy)<18))yy-=18;}
    drawn.push(yy);
    shade(0,yy-8,w,16,'#08261e');text(caption,5,yy,c);
   }
  }
  if(!offset)badge(end.close,end.close>=end.open?up:down);
  const focus=cursor?bars[cursor.i]||end:end;
  if(osc){
   const top2=bottom+16,bottom2=H-28,vs=part.flatMap(b=>osc==='macd'?[b.macd,b.signal]:[b[osc]]).filter(n=>n!=null);
   const lo=osc==='rsi'||!vs.length?0:Math.min(...vs,0),hi=osc==='rsi'?100:Math.max(...vs,0);
   const map=v=>bottom2-(v-lo)/(hi-lo||1)*(bottom2-top2);
   line(0,top2-8,W,top2-8,'#ffffff40');
   for(const level of (osc==='rsi'?[30,70]:[0])){line(0,map(level),width,map(level),grid,1,[4,4]);text(String(level),width+6,map(level));}
   if(osc==='macd')path('signal',map,palette.signal);
   path(osc,map,palette[osc]);text(osc.toUpperCase()+' '+(focus[osc]?.toFixed(osc==='rsi'?1:config.digits+1)??'—'),4,top2+6,palette[osc]);
  }
  ctx.save();ctx.beginPath();ctx.rect(0,top,width,bottom-top);ctx.clip();
  function mark(type,a,b){
   const l=x(a.i),r=x(b.i),v=y(a.v),z=y(b.v);
   if(type==='vertical')line(l,top,l,bottom,gold,1.5);
   else if(type==='horizontal'){line(0,v,width,v,gold,1.5);text(fmt(a.v),4,v-9,gold);}
   else if(type==='box'){shade(l,v,r-l,z-v,'#ebd09822');ctx.strokeStyle=gold;ctx.strokeRect(l,v,r-l,z-v);}
   else if(type==='fib'){
    for(const f of [0,.236,.382,.5,.618,.786,1]){
     const val=b.v+(a.v-b.v)*f,py=y(val);
     line(Math.min(l,r),py,width,py,f===.5?up:gold);text(f+' · '+fmt(val),width-6,py-8,gold,'right');
    }
   }else{
    line(l,v,r,z,gold,1.8);
    if(type==='arrow'){const angle=Math.atan2(z-v,r-l);for(const d of [-.55,.55])line(r,z,r-10*Math.cos(angle+d),z-10*Math.sin(angle+d),gold,2);}
    if(type==='measure'){
     shade(l,v,r-l,z-v,'#ebd09820');
     const t=fmt(b.v-a.v)+' · '+((b.v-a.v)/a.v*100).toFixed(2)+'% · '+Math.abs(a.i-b.i)+' bars';
     const ty=clamp((v+z)/2,top+12,bottom-12);shade(0,ty-10,width,20,'#091c18de');text(t,width/2,ty,gold,'center');
    }
   }
  }
  const index=p=>({...p,i:Math.round((p.time-bars[0].time)/Math.max(1,(bars[1]?.time||bars[0].time+step)-bars[0].time))});
  const resolve=p=>{
   if(p.time<bars[0].time)return index(p);
   const i=bars.findIndex(b=>b.time===p.time);return {...p,i:i<0?bars.length:i};
  };
  for(const item of shapes)mark(item.type,resolve(item.a),resolve(item.b));
  if(anchor){mark(tool(),resolve(anchor),cursor||resolve(anchor));shade(x(resolve(anchor).i)-3,y(anchor.v)-3,6,6,gold);}
  ctx.restore();
  if(cursor){
   line(x(cursor.i),top,x(cursor.i),H-24,'#fff9',1,[4,4]);badge(cursor.v,gold);
  }
  const detail=stamp(focus.time)+' UTC  ·  '+frame()+'\nO '+fmt(focus.open)+'  H '+fmt(focus.high)+'  L '+fmt(focus.low)+'  C '+fmt(focus.close);
  el('details').textContent=(config.market?(requesting?'Loading history…':!candles.length?'Sampled quotes only':'biquote · '+bars.length+' bars')+'\n':'')+detail+(lines.length?'\n'+lines.map(k=>k.toUpperCase()+' '+el('period').value+' '+fmt(focus[k])).join('  '):'');
  canvas.setAttribute('aria-label',config.symbol+(config.market?' · Indicative · ':' · Synthetic · ')+detail);
  canvas.dataset.count=visible;canvas.dataset.drawings=shapes.length;
 }
 const point=e=>{const box=canvas.getBoundingClientRect();return layout.get(e.clientX-box.left,e.clientY-box.top);};
 function place(p){
  cursor=p;
  if(tool()!=='pan'){
   const current={time:bars[p.i].time,v:p.v};
   if(!anchor&&!['vertical','horizontal'].includes(tool()))anchor=current;
   else{
    shapes.push({type:tool(),a:anchor||current,b:current});if(shapes.length>100)shapes.shift();
    anchor=null;cursor=null;el('tool').value='pan';
   }
  }
  draw();
 }
 canvas.onpointerdown=e=>{if(!layout||!e.isPrimary)return;canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,offset};};
 canvas.onpointermove=e=>{
  if(!layout||!e.isPrimary)return;
  if(drag&&tool()==='pan'&&Math.abs(drag.x-e.clientX)>5){
   drag.moved=true;cursor=null;offset=drag.offset+Math.round((e.clientX-drag.x)/layout.dx);
  }else if(e.pointerType==='mouse'||drag)cursor=point(e);
  draw();
 };
 canvas.onpointerup=e=>{if(!drag||!e.isPrimary)return;const moved=drag.moved;drag=null;if(!moved)place(point(e));};
 canvas.onpointercancel=()=>{drag=null;};
 canvas.onpointerleave=e=>{if(!drag&&e.pointerType==='mouse'){cursor=null;draw();}};
 function zoom(factor){count=clamp(Math.round(count*factor),10,Math.min(260,bars.length));cursor=null;draw();}
 canvas.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey){e.preventDefault();zoom(e.deltaY<0?.8:1.25);}},{passive:false});
 canvas.onkeydown=e=>{
  if(!layout)return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
   e.preventDefault();const i=clamp((cursor?.i??layout.start+layout.visible-1)+(e.key==='ArrowLeft'?-1:1),0,bars.length-1);
   if(i<layout.start)offset++;else if(i>=layout.start+layout.visible)offset--;
   cursor={i,v:bars[i].close};draw();
  }else if(e.key==='Enter'&&cursor){e.preventDefault();place(cursor);}
  else if(e.key==='+'||e.key==='-')zoom(e.key==='+'?.8:1.25);
 };
 el('indicators').onclick=()=>{el('studies').hidden=!el('studies').hidden;el('indicators').setAttribute('aria-expanded',String(!el('studies').hidden));};
 el('studies').onchange=refresh;
 el('tool').onchange=()=>{anchor=cursor=null;draw();};
 el('style').onchange=draw;el('frame').onchange=refresh;
 el('undo').onclick=()=>{if(anchor)anchor=null;else shapes.pop();cursor=null;draw();};
 el('in').onclick=()=>zoom(.76);el('out').onclick=()=>zoom(1.35);
 el('reset').onclick=()=>{offset=count=0;anchor=cursor=null;el('tool').value='pan';draw();};
 if(expand){
  const storageKey=()=>'bp.chart.'+(config.market?'market.':'lesson.')+config.symbol;
  const selects=['frame','style','period','osc'];
  el('save-preset').onclick=()=>{
   try{
    const values=selects.map(k=>el(k).value);
    const studies=[...host.querySelectorAll('input:checked')].map(i=>i.value);
    localStorage.setItem(storageKey(),JSON.stringify({values,studies,shapes}));
    el('preset-result').textContent='Saved '+config.symbol+' '+frame()+' layout and drawings in this browser.';
   }catch{el('preset-result').textContent='Browser storage unavailable.';}
  };
  el('load-preset').onclick=()=>{
   try{
    const data=JSON.parse(localStorage.getItem(storageKey()));
    if(!data){el('preset-result').textContent='No saved layout for '+config.symbol+'.';return;}
    if(!selects.every((k,i)=>[...el(k).options].some(o=>o.value===data.values[i]))||
      !Array.isArray(data.studies)||!Array.isArray(data.shapes)||data.shapes.length>200||
      !data.shapes.every(s=>[s.a,s.b].every(point=>Number.isFinite(point?.v)&&Number.isFinite(point?.time))))throw Error();
    selects.forEach((k,i)=>el(k).value=data.values[i]);
    for(const item of host.querySelectorAll('input[type=checkbox]'))item.checked=data.studies.includes(item.value);
    store.set(config.symbol+'-'+frame(),data.shapes);key='';count=0;refresh();
    el('preset-result').textContent='Restored '+config.symbol+' '+frame()+'.';
   }catch{el('preset-result').textContent='Could not restore this layout.';}
  };
  const section=host.closest('#charts'),dialog=document.createElement('dialog'),slot=document.createComment('inline chart');
  dialog.className='cx-full theatre';dialog.setAttribute('aria-label','Full screen chart');document.body.append(dialog);
  let native=false;
  document.addEventListener('fullscreenchange',()=>{
   if(native&&!document.fullscreenElement&&dialog.open)dialog.close();
   native=dialog.open&&document.fullscreenElement===document.documentElement;
  });
  el('expand').onclick=()=>{
   if(dialog.open){dialog.close();return;}
   section.before(slot);dialog.append(section);dialog.showModal();el('expand').textContent='Exit full screen';el('expand').setAttribute('aria-pressed','true');el('expand').focus({preventScroll:true});
   if(document.fullscreenEnabled&&!document.fullscreenElement&&document.documentElement.requestFullscreen){
    try{document.documentElement.requestFullscreen({navigationUI:'hide'}).catch(()=>{});}catch{}
   }
  };
  dialog.onclose=()=>{if(native&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});native=false;slot.replaceWith(section);el('expand').textContent='⛶ Full screen';el('expand').setAttribute('aria-pressed','false');el('expand').focus({preventScroll:true});};
 }
 new ResizeObserver(()=>{if(lastWidth!==canvas.clientWidth){lastWidth=canvas.clientWidth;count=0;}draw();}).observe(canvas);
 return data=>{
  if(data.market){
   if(config?.symbol!==data.symbol)samples=[];
   if(data.quote&&(!samples.length||data.quote.time>samples.at(-1).time)){samples.push(data.quote);if(samples.length>4000)samples.shift();}
  }
  if(!data.market&&config&&data.symbol===config.symbol&&data.tick===config.tick&&data.prices===config.prices&&data.base===config.base)return;
  if(config&&data.symbol===config.symbol&&data.tick!==config.tick)cursor=null;
  config=data;refresh();
 };
}
