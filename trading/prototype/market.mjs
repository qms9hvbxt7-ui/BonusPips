// Indicative prices consumed directly by the visitor. No public data proxy.
import {MARKETS,settle,processOrders,validate} from './engine.mjs?v=7';
export const source=s=>({BRNUSD:'UKOIL',WTIUSD:'USOIL',NGASUSD:'XNGUSD'})[s]||s;
const symbols=Object.keys(MARKETS);
const ny=new Intl.DateTimeFormat('en-GB',{timeZone:'America/New_York',weekday:'short',hourCycle:'h23',hour:'2-digit',minute:'2-digit'});
const london=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',weekday:'short',hourCycle:'h23',hour:'2-digit',minute:'2-digit'});
export function schedule(sym,now=Date.now()){
 const group=MARKETS[sym].group;
 if(group==='Crypto')return true;
 const brent=sym==='BRNUSD';
 const t=Object.fromEntries((brent?london:ny).formatToParts(now).map(p=>[p.type,p.value]));
 const m=Number(t.hour)*60+Number(t.minute),d=t.weekday;
 const utc=new Date(now).toISOString(),date=utc.slice(0,10),h=utc.slice(11,16);
 if(d==='Sat'||date.endsWith('-12-25')||date.endsWith('-01-01'))return false;
 if(date==='2026-12-24'&&group!=='Forex'&&h>=(brent?'19:00':'18:45'))return false;
 if(date==='2026-12-31'&&brent&&h>='20:00')return false;
 if(brent)return d==='Sun'?m>=1381:m<1319&&(d==='Mon'||m>=61);
 const start=group==='Forex'?1025:group==='Metals'?1085:1081;
 return (d!=='Sun'&&m<1019)||(d!=='Fri'&&m>=start);
}
export function readTick(sym,t,now=Date.now()){
 if(!t||t.symbol!==source(sym))return null;
 const time=Date.parse(t.timestamp),m=t.mid,c=MARKETS[sym];
 if(!Number.isFinite(time)||time>now+5000||!Number.isFinite(m)||m<c.base*.1||m>c.base*5)return null;
 return {time,mid:+m.toFixed(c.digits),closed:t.marketState==='closed',
  ok:t.marketState==='open'&&t.stale===false&&Number(t.quoteAgeSeconds)<=30&&Number(t.quoteAgeSeconds)>=0};
}
export function status(sym,t,now=Date.now()){
 if(!schedule(sym,now))return 'Closed · scheduled';
 if(t?.closed)return 'Closed · provider';
 if(!t)return 'Waiting for price';
 if(!t.ok||now-t.time>30000||t.time>now+5000)return 'Price delayed';
 return 'Open';
}
export function applyMarket(s,ticks,now){
 const eligible=new Set();
 for(const sym of symbols){
  const t=ticks[sym];
  if(!t)continue;
  const open=status(sym,t,now)==='Open';
  if(!open&&(s.positions.some(p=>p.symbol===sym)||s.orders.some(o=>o.symbol===sym)))continue;
  s.prices[sym]=[t.mid,t.mid];
  if(open)eligible.add(sym);
 }
 const iso=new Date(now).toISOString();
 const closed=settle(s,iso,eligible),events=processOrders(s,iso,eligible);
 if(events.length||closed.length)validate(s);
 return {closed,events};
}
const url='https://biquote.io/api/';
let cooldown=0;
async function request(path){
 if(Date.now()<cooldown)throw Error('Feed cooling down');
 const res=await fetch(url+path,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(9500)});
 if(res.status===429)cooldown=Date.now()+1000*Math.max(Number(res.headers.get('Retry-After'))||60,60);
 if(!res.ok)throw Error('Quote service unavailable');
 return res.json();
}
export async function latest(){
 const rows=await request('latest?'+symbols.map(s=>'symbols='+source(s)).join('&'));
 return Object.fromEntries(symbols.map(s=>[s,readTick(s,rows[source(s)])]));
}
export function interval(f){
 if(f==='30s')return '';
 if(f.endsWith('m'))return (parseInt(f)%30===0?'30m':parseInt(f)%15===0?'15m':parseInt(f)%5===0?'5m':'1m');
 if(f.endsWith('h'))return parseInt(f)%4===0?'4h':'1h';
 return '1d';
}
export async function history(sym,f){
 const size=interval(f);if(!size)return [];
 const response=await request(source(sym)+'/ohlc?interval='+size+'&limit=1000');
 if(response.symbol!==source(sym)||!Array.isArray(response.bars))return [];
 return response.bars.map(b=>({time:Date.parse(b.openTime),open:b.open,high:b.high,low:b.low,close:b.close}))
  .filter(b=>Number.isFinite(b.time)&&b.time<=Date.now()+5000&&[b.open,b.high,b.low,b.close].every(n=>Number.isFinite(n)&&n>0)&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close))
  .sort((a,b)=>a.time-b.time);
}
