// Offline, synthetic practice model. This module never connects to a broker.
export const MARKETS=Object.freeze({
 EURUSD:{name:'Euro / US dollar',base:1.0845,spread:.00012,contract:100000,leverage:30,digits:5,step:.00019},
 GBPUSD:{name:'Pound / US dollar',base:1.2682,spread:.00016,contract:100000,leverage:30,digits:5,step:.00025},
 XAUUSD:{name:'Gold / US dollar',base:2350,spread:.4,contract:100,leverage:20,digits:2,step:.65}
});
const config=s=>{if(!Object.hasOwn(MARKETS,s))throw Error('Choose a supported market.');return MARKETS[s];};
export const LIMIT=2000;
export function fresh(){return {version:1,revision:0,balance:10000,sequence:0,tick:0,seed:18457,prices:Object.fromEntries(Object.entries(MARKETS).map(([s,c])=>[s,Array.from({length:60},(_,i)=>+(c.base+(Math.sin(i*.19)-Math.sin(59*.19))*c.step*3+(Math.cos(i*.51)-Math.cos(59*.51))*c.step).toFixed(c.digits))])),positions:[],history:[]};}
export function quote(s,symbol){const c=config(symbol),mid=s.prices[symbol].at(-1);return {mid,bid:+(mid-c.spread/2).toFixed(c.digits),ask:+(mid+c.spread/2).toFixed(c.digits)};}
export function pnl(p,exit){return (exit-p.entry)*(p.side==='buy'?1:-1)*p.lots*config(p.symbol).contract;}
export function exitPrice(s,p){const q=quote(s,p.symbol);return p.side==='buy'?q.bid:q.ask;}
export function metrics(s){const unrealised=s.positions.reduce((a,p)=>a+pnl(p,exitPrice(s,p)),0),margin=s.positions.reduce((a,p)=>a+p.margin,0),equity=s.balance+unrealised;return {balance:s.balance,unrealised,margin,equity,freeMargin:equity-margin,level:margin?equity/margin*100:null};}
export function preview(s,input){
 const {symbol,side}=input,c=config(symbol),lots=Number(input.lots),sl=Number(input.sl),tp=input.tp===''||input.tp==null?null:Number(input.tp);
 if(!['buy','sell'].includes(side))throw Error('Choose buy or sell.');
 if(!Number.isFinite(lots)||lots<.01||lots>100||Math.abs(lots*100-Math.round(lots*100))>1e-7)throw Error('Volume must be 0.01–100.00 lots in steps of 0.01.');
 const q=quote(s,symbol),entry=side==='buy'?q.ask:q.bid;
 if(!Number.isFinite(sl)||sl<=0||(side==='buy'?sl>=q.bid:sl<=q.ask))throw Error(side==='buy'?'Stop loss must be below the current bid.':'Stop loss must be above the current ask.');
 if(tp!==null&&(!Number.isFinite(tp)||tp<=0||(side==='buy'?tp<=q.ask:tp>=q.bid)))throw Error(side==='buy'?'Take profit must be above the current ask.':'Take profit must be below the current bid.');
 const m=metrics(s),margin=entry*c.contract*lots/c.leverage,spreadCost=c.spread*c.contract*lots,risk=Math.abs(entry-sl)*c.contract*lots;
 if(s.positions.length>=20)throw Error('The practice limit is 20 open positions. Close a position first.');
 if(s.positions.length+s.history.length>=LIMIT)throw Error('Export and reset this practice account: the 2,000-trade limit is reached.');
 if(m.equity<=0||margin+spreadCost>m.freeMargin)throw Error('Not enough free virtual margin. Reduce the volume.');
 if(risk>m.equity*.05+1e-7)throw Error('Planned stop loss exceeds the 5% practice limit. Reduce volume or stop distance.');
 const existing=s.positions.reduce((a,p)=>a+Math.max(0,-pnl(p,p.sl)),0);
 if(existing+risk>m.equity*.10+1e-7)throw Error('Combined planned stop losses exceed 10% of virtual equity. Reduce exposure.');
 return {symbol,side,lots,sl,tp,entry,margin,risk,spreadCost,reward:tp===null?null:Math.abs(tp-entry)*c.contract*lots};
}
export function sizeForRisk(s,input,percent){
 const c=config(input.symbol),q=quote(s,input.symbol),sl=Number(input.sl),entry=input.side==='buy'?q.ask:q.bid;
 if(!Number.isFinite(sl)||sl<=0||(input.side==='buy'?sl>=q.bid:sl<=q.ask))throw Error('Set a valid stop loss before calculating volume.');
 if(!Number.isFinite(percent)||percent<.1||percent>5)throw Error('Risk budget must be 0.1%–5%.');
 const m=metrics(s),affordable=Math.max(0,m.freeMargin)/(entry*c.contract/c.leverage+c.spread*c.contract);
 const lots=Math.floor(Math.min(100,m.equity*percent/100/(Math.abs(entry-sl)*c.contract),affordable)*100)/100;
 if(lots<.01)throw Error('The minimum 0.01 lot exceeds this budget or available margin.');return lots;
}
export function open(s,input,now=new Date().toISOString()){
 const p=preview(s,input),position={id:++s.sequence,symbol:p.symbol,side:p.side,lots:p.lots,entry:p.entry,sl:p.sl,tp:p.tp,margin:p.margin,openedAt:now,openedTick:s.tick};s.positions.push(position);return position;
}
export function close(s,id,reason='Manual close',now=new Date().toISOString()){
 const index=s.positions.findIndex(p=>p.id===id);if(index<0)throw Error('This position is already closed.');
 const p=s.positions[index],exit=exitPrice(s,p),profit=pnl(p,exit),trade={...p,exit,profit,reason,closedAt:now,closedTick:s.tick};
 s.balance+=profit;s.positions.splice(index,1);s.history.unshift(trade);return trade;
}
export function settle(s,now=new Date().toISOString()){
 const closed=[];
 for(const p of [...s.positions]){const x=exitPrice(s,p),buy=p.side==='buy';
  if(buy?x<=p.sl:x>=p.sl)closed.push(close(s,p.id,'Stop loss',now));
  else if(p.tp!==null&&(buy?x>=p.tp:x<=p.tp))closed.push(close(s,p.id,'Take profit',now));
 }
 while(s.positions.length&&metrics(s).level<=50){const worst=[...s.positions].sort((a,b)=>pnl(a,exitPrice(s,a))-pnl(b,exitPrice(s,b)))[0];closed.push(close(s,worst.id,'Margin close-out',now));}
 return closed;
}
export function advance(s){
 s.tick++;
 for(const [symbol,c] of Object.entries(MARKETS)){
  s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0;
  const next=Math.max(c.base*.1,Math.min(c.base*5,s.prices[symbol].at(-1)+(s.seed/4294967296-.5)*c.step*2));
  s.prices[symbol].push(+next.toFixed(c.digits));if(s.prices[symbol].length>180)s.prices[symbol].shift();
 }return settle(s);
}
const finite=(x,min=-1e12,max=1e12)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
const integer=(x,min=0)=>Number.isSafeInteger(x)&&x>=min;
const date=x=>typeof x==='string'&&x.length<=40&&Number.isFinite(Date.parse(x));
export function validate(s){
 const fail=()=>{throw Error('Invalid BonusPips practice backup. Your existing session has been kept.');};
 if(!s||s.version!==1||!integer(s.revision)||!integer(s.sequence)||!integer(s.tick)||!integer(s.seed)||s.seed>4294967295||!finite(s.balance)||!s.prices||!Array.isArray(s.positions)||!Array.isArray(s.history)||s.positions.length>20||s.positions.length+s.history.length>LIMIT)fail();
 const out={version:1,revision:s.revision,balance:s.balance,sequence:s.sequence,tick:s.tick,seed:s.seed,prices:{},positions:[],history:[]},ids=new Set();
 for(const [symbol,c] of Object.entries(MARKETS)){const p=s.prices[symbol];if(!Array.isArray(p)||p.length<2||p.length>180||p.some(x=>!finite(x,c.base*.1,c.base*5)))fail();out.prices[symbol]=p.slice();}
 for(const list of ['positions','history'])for(const p of s[list]){
  if(!p||!Object.hasOwn(MARKETS,p.symbol))fail();const c=MARKETS[p.symbol];
  if(!integer(p.id,1)||p.id>s.sequence||ids.has(p.id)||!['buy','sell'].includes(p.side)||!finite(p.lots,.01,100)||Math.abs(p.lots*100-Math.round(p.lots*100))>1e-7||!finite(p.entry,c.base*.1-c.spread,c.base*5+c.spread)||!finite(p.sl,Number.MIN_VALUE)||!(p.tp===null||finite(p.tp,Number.MIN_VALUE))||!finite(p.margin,0)||!date(p.openedAt)||!integer(p.openedTick)||p.openedTick>s.tick)fail();
  if((p.side==='buy'?p.sl>=p.entry:p.sl<=p.entry)||(p.tp!==null&&(p.side==='buy'?p.tp<=p.entry:p.tp>=p.entry))||Math.abs(p.margin-p.entry*p.lots*c.contract/c.leverage)>.00001)fail();
  ids.add(p.id);const item={id:p.id,symbol:p.symbol,side:p.side,lots:p.lots,entry:p.entry,sl:p.sl,tp:p.tp,margin:p.margin,openedAt:p.openedAt,openedTick:p.openedTick};
  if(list==='history'){
   if(!finite(p.exit,c.base*.1-c.spread,c.base*5+c.spread)||!finite(p.profit)||!['Manual close','Stop loss','Take profit','Margin close-out','Close all'].includes(p.reason)||!date(p.closedAt)||!integer(p.closedTick)||p.closedTick<p.openedTick||p.closedTick>s.tick||Math.abs(p.profit-pnl(p,p.exit))>.00001)fail();
   Object.assign(item,{exit:p.exit,profit:p.profit,reason:p.reason,closedAt:p.closedAt,closedTick:p.closedTick});
  }out[list].push(item);
 }
 if(Math.abs(out.balance-(10000+out.history.reduce((a,p)=>a+p.profit,0)))>.001)fail();return out;
}
