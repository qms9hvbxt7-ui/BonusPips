// Offline, synthetic practice model. This module never connects to a broker.
const fx='Forex',metals='Metals',energy='Commodities',crypto='Crypto';
function market(group,name,base,spread,digits,step,contract=100000,leverage=30,usdBase=false){
 return {group,name,base,spread,digits,step,contract,leverage,usdBase};
}
export const MARKETS=Object.freeze({
 EURUSD:market(fx,'Euro / US dollar',1.0845,.00012,5,.00019),
 GBPUSD:market(fx,'Pound / US dollar',1.2682,.00016,5,.00025),
 XAUUSD:market(metals,'Gold / US dollar',2350,.4,2,.65,100,20),
 USDJPY:market(fx,'US dollar / Japanese yen',151.45,.016,3,.035,100000,30,true),
 USDCHF:market(fx,'US dollar / Swiss franc',.89,.00016,5,.00019,100000,30,true),
 USDCAD:market(fx,'US dollar / Canadian dollar',1.36,.00018,5,.00025,100000,30,true),
 AUDUSD:market(fx,'Australian dollar / US dollar',.655,.00014,5,.00015),
 NZDUSD:market(fx,'NZ dollar / US dollar',.61,.00018,5,.00018),
 XAGUSD:market(metals,'Silver / US dollar',28.1,.024,3,.022,5000,20),
 XPTUSD:market(metals,'Platinum / US dollar',980,1.2,2,.9,100,10),
 WTIUSD:market(energy,'WTI crude oil',75,.04,2,.08,1000,10),
 BRNUSD:market(energy,'Brent crude oil',80,.04,2,.09,1000,10),
 NGASUSD:market(energy,'Natural gas',3.15,.006,3,.008,10000,10),
 BTCUSD:market(crypto,'Bitcoin / US dollar',68000,18,2,84,1,2),
 ETHUSD:market(crypto,'Ether / US dollar',3200,1.8,2,5,1,2),
 SOLUSD:market(crypto,'Solana / US dollar',145,.12,2,.34,1,2)
});
export function settings(amount,ratio){
 const starting=Number(amount),leverage=ratio===null||ratio===''?null:Number(ratio);
 if(!Number.isFinite(starting)||starting<.01||starting>2**46||starting!==+starting.toFixed(2))
  throw Error('Enter a positive USD balance with up to two decimals, within the precise currency range ($70,368,744,177,664).');
 if(leverage!==null&&(!Number.isInteger(leverage)||leverage<1||leverage>2000))
  throw Error('Enter a whole leverage ratio from 1 to 2000.');
 return {starting,leverage};
}
export function ratioFor(s,symbol){return s.leverage??config(symbol).leverage;}
function marginPerLot(s,symbol,entry){
 const c=config(symbol);
 return (c.usdBase?1:entry)*c.contract/ratioFor(s,symbol);
}
function perLot(symbol,entry,exit){
 const c=config(symbol);
 return (exit-entry)*c.contract/(c.usdBase?exit:1);
}
const config=s=>{if(typeof s!=='string'||!Object.hasOwn(MARKETS,s))throw Error('Choose a supported market.');return MARKETS[s];};
export const LIMIT=2000;
export function fresh(amount=10000,ratio=null){const opts=settings(amount,ratio);return {version:4,cash:[],currency:defaultCurrency(),...opts,orders:[],revision:0,balance:opts.starting,sequence:0,tick:0,seed:18457,prices:Object.fromEntries(Object.entries(MARKETS).map(([s,c])=>[s,Array.from({length:60},(_,i)=>+(c.base+(Math.sin(i*.19)-Math.sin(59*.19))*c.step*3+(Math.cos(i*.51)-Math.cos(59*.51))*c.step).toFixed(c.digits))])),positions:[],history:[]};}
export function quote(s,symbol){const c=config(symbol),mid=s.prices[symbol].at(-1);return {mid,bid:+(mid-c.spread/2).toFixed(c.digits),ask:+(mid+c.spread/2).toFixed(c.digits)};}
export function pnl(p,exit){return perLot(p.symbol,p.entry,exit)*(p.side==='buy'?1:-1)*p.lots;}
export function exitPrice(s,p){const q=quote(s,p.symbol);return p.side==='buy'?q.bid:q.ask;}
export function metrics(s){const unrealised=s.positions.reduce((a,p)=>a+pnl(p,exitPrice(s,p)),0),margin=s.positions.reduce((a,p)=>a+p.margin,0),equity=s.balance+unrealised;return {balance:s.balance,unrealised,margin,equity,freeMargin:equity-margin,level:margin?equity/margin*100:null};}
function priceLevel(value,symbol){
 const v=Number(value);
 if(!Number.isFinite(v)||v<=0||v>1e12||v!==+v.toFixed(config(symbol).digits))
  throw Error('Use a positive price with up to '+config(symbol).digits+' decimal places.');
 return v;
}
function entryQuote(s,input){
 const {symbol,side,kind='market'}=input,c=config(symbol),q=quote(s,symbol);
 if(kind==='market')return q;
 if(!['limit','stop'].includes(kind)||!['buy','sell'].includes(side))throw Error('Choose a valid pending order.');
 const buy=side==='buy',trigger=priceLevel(input.trigger,symbol),current=buy?q.ask:q.bid;
 const above=buy===(kind==='stop');
 if(above?trigger<=current:trigger>=current)throw Error('Set the trigger '+(above?'above':'below')+' the current '+(buy?'ask ':'bid ')+current.toFixed(c.digits)+'.');
 if(trigger<c.base*.1+c.spread||trigger>c.base*5-c.spread)throw Error('Trigger is outside the simulation range.');
 return buy?{ask:trigger,bid:+(trigger-c.spread).toFixed(c.digits)}:{bid:trigger,ask:+(trigger+c.spread).toFixed(c.digits)};
}
export function place(s,input,now=new Date().toISOString()){
 if(!input.kind||input.kind==='market')return open(s,input,now);
 const {symbol,side,entry:trigger,lots,sl,tp}=preview(s,input);
 const order={id:++s.sequence,kind:input.kind,symbol,side,trigger,lots,sl,tp,createdTick:s.tick};
 s.orders.push(order);
 return order;
}
export function cancel(s,id){
 const index=s.orders.findIndex(o=>o.id===id);
 if(index<0)throw Error('That order is no longer pending.');
 return s.orders.splice(index,1)[0];
}
// Existing positions settle first, then queued orders compete for available margin in submission order.
export function processOrders(s,now=new Date().toISOString(),eligible){
 const events=[];
 for(const o of [...s.orders]){
  if(eligible&&!eligible.has(o.symbol))continue;
  const q=quote(s,o.symbol),v=o.side==='buy'?q.ask:q.bid;
  const above=(o.side==='buy')===(o.kind==='stop');
  if(above?v<o.trigger:v>o.trigger)continue;
  cancel(s,o.id);
  try{
   const position=open(s,{...o,kind:'market'},now);
   events.push({order:o,position});
  }catch(error){events.push({order:o,error:error.message});}
 }
 return events;
}
export function protection(s,id,stop,target){
 const p=s.positions.find(p=>p.id===id);
 if(!p)throw Error('This position has already closed.');
 const buy=p.side==='buy',exit=exitPrice(s,p);
 const sl=priceLevel(stop,p.symbol),tp=target===''||target==null?null:priceLevel(target,p.symbol);
 if(buy?sl>=exit:sl<=exit)throw Error('Stop must be '+(buy?'below':'above')+' the current exit quote.');
 if(tp!==null&&(buy?tp<=Math.max(exit,p.entry):tp>=Math.min(exit,p.entry)))throw Error('Target must be '+(buy?'above':'below')+' both entry and current exit.');
 const atStop=pnl(p,sl),risk=Math.max(0,-atStop);
 const existing=s.positions.reduce((sum,pos)=>sum+(pos===p?0:Math.max(0,-pnl(pos,pos.sl))),0);
 const equity=metrics(s).equity;
 if(risk>Math.max(0,-pnl(p,p.sl))&&(risk>equity*.05+1e-7||existing+risk>equity*.10+1e-7))
  throw Error('Widening this stop would exceed the practice risk limits.');
 return {sl,tp,atStop,atTarget:tp===null?null:pnl(p,tp)};
}
export function modify(s,id,stop,target){
 const {sl,tp}=protection(s,id,stop,target);
 Object.assign(s.positions.find(p=>p.id===id),{sl,tp});
}
export function candles(s,symbol,width){
 const values=s.prices[symbol],bars=[];
 for(const [i,value] of values.entries()){
  const bucket=Math.floor((s.tick+60-values.length+i)/width);
  if(bars.at(-1)?.bucket!==bucket)bars.push({bucket,open:value,high:value,low:value,close:value});
  else{
   const b=bars.at(-1);
   b.high=Math.max(b.high,value);b.low=Math.min(b.low,value);b.close=value;
  }
 }
 return bars;
}

// USD settlement. An entry records the chosen number of currency units per USD.
// Cash flows are interleaved with closes so a withdrawal cannot become a trading loss.
export const defaultCurrency=()=>({code:'USD',rate:1});
export function checkCurrency(code,rate){
 if(typeof code!=='string'||!/^[A-Z]{3}$/.test(code)||!finite(rate,1e-9,1e9)||(code==='USD'&&rate!==1))
  throw Error('Choose a three-letter currency code and a positive rate per USD.');
 return {code,rate};
}
function cashValue(kind,amount,code,rate){
 checkCurrency(code,rate);
 if(!['Deposit','Withdrawal','Referral'].includes(kind)||!finite(amount,1e-8,Number.MAX_SAFE_INTEGER)||
   (kind==='Referral'&&(code!=='USD'||amount%100!==0)))throw Error('Enter a positive virtual amount.');
 const dollars=Math.round(amount/rate*100)/100;
 if(!finite(dollars,.01,2**46))throw Error('Use a value worth at least one US cent and within the balance range.');
 return kind==='Withdrawal'?-dollars:dollars;
}
export function transfer(s,kind,amount,code,rate,at=new Date().toISOString()){
 if(s.cash.length>=500)throw Error('Save a backup and start a fresh session after 500 transfers.');
 const usd=cashValue(kind,amount,code,rate);
 if(usd<0&&-usd>Math.min(s.balance,metrics(s).freeMargin)+1e-8)
  throw Error('The withdrawal exceeds your practice balance or free margin.');
 if(s.balance+usd>2**46)throw Error('This would exceed the precise currency range.');
 s.balance+=usd;
 s.cash.push({kind,amount,code,rate,usd,at,after:s.history.length});
 return usd;
}
function ledger(s){
 const trades=[...s.history].reverse();
 let balance=s.starting,peak=balance,drawdown=0,wins=0,realised=0,i=0;
 for(let n=0;n<=trades.length;n++){
  while(s.cash[i]?.after===n){
   const delta=s.cash[i++].usd;
   if(delta<0&&balance+delta< -1e-8)throw Error('Invalid practice withdrawal.');
   balance+=delta;peak=Math.max(balance,peak+delta);
  }
  if(n===trades.length)break;
  const profit=trades[n].profit;realised+=profit;balance+=profit;peak=Math.max(peak,balance);
  if(peak>0)drawdown=Math.max(drawdown,(peak-balance)/peak*100);
  if(profit>0)wins++;
 }
 return {balance,drawdown,wins,realised};
}
export function performanceStats(s){
 const {drawdown,wins,realised}=ledger(s);
 return {drawdown,wins,average:s.history.length?realised/s.history.length:null};
}
export function preview(s,input){
 const {symbol,side}=input,c=config(symbol),lots=Number(input.lots),sl=Number(input.sl),tp=input.tp===''||input.tp==null?null:Number(input.tp);
 if(!['buy','sell'].includes(side))throw Error('Choose buy or sell.');
 if(!Number.isFinite(lots)||lots<.01||lots>100||Math.abs(lots*100-Math.round(lots*100))>1e-7)throw Error('Volume must be 0.01–100.00 lots in steps of 0.01.');
 const q=entryQuote(s,input),entry=side==='buy'?q.ask:q.bid;
 if(!Number.isFinite(sl)||sl<=0||(side==='buy'?sl>=q.bid:sl<=q.ask))throw Error(side==='buy'?'Stop loss must be below the current bid.':'Stop loss must be above the current ask.');
 if(tp!==null&&(!Number.isFinite(tp)||tp<=0||(side==='buy'?tp<=q.ask:tp>=q.bid)))throw Error(side==='buy'?'Take profit must be above the current ask.':'Take profit must be below the current bid.');
 priceLevel(sl,symbol);if(tp!==null)priceLevel(tp,symbol);
 if(input.kind&&input.kind!=='market'&&s.orders.length>=20)throw Error('You can queue up to 20 pending orders.');
 const m=metrics(s),margin=marginPerLot(s,symbol,entry)*lots,spreadCost=Math.abs(perLot(symbol,entry,side==='buy'?q.bid:q.ask))*lots,risk=Math.abs(perLot(symbol,entry,sl))*lots;
 if(s.positions.length>=20)throw Error('The practice limit is 20 open positions. Close a position first.');
 if(s.positions.length+s.history.length>=LIMIT)throw Error('Export and reset this practice account: the 2,000-trade limit is reached.');
 if(m.equity<=0||margin+spreadCost>m.freeMargin)throw Error('Not enough free virtual margin. Reduce the volume.');
 if(risk>m.equity*.05+1e-7)throw Error('Planned stop loss exceeds the 5% practice limit. Reduce volume or stop distance.');
 const existing=s.positions.reduce((a,p)=>a+Math.max(0,-pnl(p,p.sl)),0);
 if(existing+risk>m.equity*.10+1e-7)throw Error('Combined planned stop losses exceed 10% of virtual equity. Reduce exposure.');
 return {symbol,side,lots,sl,tp,entry,margin,risk,spreadCost,reward:tp===null?null:Math.abs(perLot(symbol,entry,tp))*lots};
}
export function sizeForRisk(s,input,percent){
 const c=config(input.symbol),q=entryQuote(s,input),sl=Number(input.sl),entry=input.side==='buy'?q.ask:q.bid;
 if(!Number.isFinite(sl)||sl<=0||(input.side==='buy'?sl>=q.bid:sl<=q.ask))throw Error('Set a valid stop loss before calculating volume.');
 if(!Number.isFinite(percent)||percent<.1||percent>5)throw Error('Risk budget must be 0.1%–5%.');
 const m=metrics(s),affordable=Math.max(0,m.freeMargin)/(marginPerLot(s,input.symbol,entry)+Math.abs(perLot(input.symbol,entry,input.side==='buy'?q.bid:q.ask)));
 const lots=Math.floor(Math.min(100,m.equity*percent/100/(Math.abs(perLot(input.symbol,entry,sl))),affordable)*100)/100;
 if(lots<.01)throw Error('The minimum 0.01 lot exceeds this budget or available margin.');return lots;
}
export function open(s,input,now=new Date().toISOString()){
 if(input.kind&&input.kind!=='market')throw Error('Queue pending orders first.');
 const p=preview(s,input),position={entryLeverage:ratioFor(s,p.symbol),id:++s.sequence,symbol:p.symbol,side:p.side,lots:p.lots,entry:p.entry,sl:p.sl,tp:p.tp,margin:p.margin,openedAt:now,openedTick:s.tick};s.positions.push(position);return position;
}
export function close(s,id,reason='Manual close',now=new Date().toISOString()){
 const index=s.positions.findIndex(p=>p.id===id);if(index<0)throw Error('This position is already closed.');
 const p=s.positions[index],exit=exitPrice(s,p),profit=pnl(p,exit),trade={...p,exit,profit,reason,closedAt:now,closedTick:s.tick};
 s.balance+=profit;s.positions.splice(index,1);s.history.unshift(trade);return trade;
}
export function settle(s,now=new Date().toISOString(),eligible){
 const closed=[];
 for(const p of [...s.positions]){if(eligible&&!eligible.has(p.symbol))continue;const x=exitPrice(s,p),buy=p.side==='buy';
  if(buy?x<=p.sl:x>=p.sl)closed.push(close(s,p.id,'Stop loss',now));
  else if(p.tp!==null&&(buy?x>=p.tp:x<=p.tp))closed.push(close(s,p.id,'Take profit',now));
 }
 while(s.positions.length&&metrics(s).level<=50){const worst=s.positions.filter(p=>!eligible||eligible.has(p.symbol)).sort((a,b)=>pnl(a,exitPrice(s,a))-pnl(b,exitPrice(s,b)))[0];if(!worst)break;closed.push(close(s,worst.id,'Margin close-out',now));}
 return closed;
}
export function advance(s,events=[]){
 s.tick++;
 for(const [symbol,c] of Object.entries(MARKETS)){
  s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0;
  const next=Math.max(c.base*.1,Math.min(c.base*5,s.prices[symbol].at(-1)+(s.seed/4294967296-.5)*c.step*2));
  s.prices[symbol].push(+next.toFixed(c.digits));if(s.prices[symbol].length>180)s.prices[symbol].shift();
 }
 const closed=settle(s);
 events.push(...processOrders(s));
 return closed;
}
const finite=(x,min=-1e12,max=1e12)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
const integer=(x,min=0)=>Number.isSafeInteger(x)&&x>=min;
const date=x=>typeof x==='string'&&x.length<=40&&Number.isFinite(Date.parse(x));
export function validate(s){
 const fail=()=>{throw Error('Invalid BonusPips practice backup. Your existing session has been kept.');};
 if(!s||![1,2,3,4].includes(s.version)||!integer(s.revision)||!integer(s.sequence)||!integer(s.tick)||!integer(s.seed)||s.seed>4294967295||!finite(s.balance,-1e15,1e15)||!s.prices||!Array.isArray(s.positions)||!Array.isArray(s.history)||s.positions.length>20||s.positions.length+s.history.length>LIMIT)fail();
 const legacy=s.version<3;
 const opts=legacy?settings(10000,null):settings(s.starting,s.leverage);
 if(!legacy&&(s.starting!==opts.starting||s.leverage!==opts.leverage))fail();
 const initial=legacy?fresh().prices:null;
 const out={version:4,cash:[],currency:defaultCurrency(),...opts,orders:[],revision:s.revision,balance:s.balance,sequence:s.sequence,tick:s.tick,seed:s.seed,prices:{},positions:[],history:[]},ids=new Set();
 for(const [symbol,c] of Object.entries(MARKETS)){const p=legacy&&!['EURUSD','GBPUSD','XAUUSD'].includes(symbol)?initial[symbol]:s.prices[symbol];if(!Array.isArray(p)||p.length<2||p.length>180||p.some(x=>!finite(x,c.base*.1,c.base*5)))fail();out.prices[symbol]=p.slice();}
 for(const list of ['positions','history'])for(const p of s[list]){
  if(!p||typeof p.symbol!=='string'||!Object.hasOwn(MARKETS,p.symbol))fail();const c=MARKETS[p.symbol];
  if(!integer(p.id,1)||p.id>s.sequence||ids.has(p.id)||!['buy','sell'].includes(p.side)||!finite(p.lots,.01,100)||Math.abs(p.lots*100-Math.round(p.lots*100))>1e-7||!finite(p.entry,c.base*.1-c.spread,c.base*5+c.spread)||!finite(p.sl,Number.MIN_VALUE)||!(p.tp===null||finite(p.tp,Number.MIN_VALUE))||!finite(p.margin,0)||!date(p.openedAt)||!integer(p.openedTick)||p.openedTick>s.tick)fail();
  const entryLeverage=legacy?c.leverage:p.entryLeverage;
  if(!integer(entryLeverage,1)||entryLeverage>2000||(list==='positions'&&entryLeverage!==ratioFor(out,p.symbol)))fail();
  if((list==='positions'&&(p.side==='buy'?p.sl>=exitPrice(out,p):p.sl<=exitPrice(out,p)))||(p.tp!==null&&(p.side==='buy'?p.tp<=p.entry:p.tp>=p.entry))||Math.abs(p.margin-marginPerLot({leverage:entryLeverage},p.symbol,p.entry)*p.lots)>.00001)fail();
  ids.add(p.id);const item={entryLeverage,id:p.id,symbol:p.symbol,side:p.side,lots:p.lots,entry:p.entry,sl:p.sl,tp:p.tp,margin:p.margin,openedAt:p.openedAt,openedTick:p.openedTick};
  if(list==='history'){
   if(!finite(p.exit,c.base*.1-c.spread,c.base*5+c.spread)||!finite(p.profit)||!['Manual close','Stop loss','Take profit','Margin close-out','Close all'].includes(p.reason)||!date(p.closedAt)||!integer(p.closedTick)||p.closedTick<p.openedTick||p.closedTick>s.tick||Math.abs(p.profit-pnl(p,p.exit))>.00001)fail();
   Object.assign(item,{exit:p.exit,profit:p.profit,reason:p.reason,closedAt:p.closedAt,closedTick:p.closedTick});
  }out[list].push(item);
 }
 const orders=s.version===1&&s.orders===undefined?[]:s.orders;
 if(!Array.isArray(orders)||orders.length>20)fail();
 for(const o of orders){
  if(!o||!integer(o.id,1)||o.id>s.sequence||ids.has(o.id)||!integer(o.createdTick)||o.createdTick>s.tick||
    !['limit','stop'].includes(o.kind)||!finite(o.trigger)||!finite(o.lots)||!finite(o.sl)||!(o.tp===null||finite(o.tp)))fail();
  // Recheck the pending levels without applying current margin or risk limits until the trigger.
  try{
   const q=entryQuote(out,o),buy=o.side==='buy';
   priceLevel(o.sl,o.symbol);if(o.tp!==null)priceLevel(o.tp,o.symbol);
   if(o.lots<.01||o.lots>100||Math.abs(o.lots*100-Math.round(o.lots*100))>1e-7||
      (buy?o.sl>=q.bid:o.sl<=q.ask)||(o.tp!==null&&(buy?o.tp<=q.ask:o.tp>=q.bid)))fail();
  }catch{fail();}
  ids.add(o.id);
  const {id,createdTick,symbol,side,kind,trigger,lots,sl,tp}=o;
  out.orders.push({id,createdTick,symbol,side,kind,trigger,lots,sl,tp});
 }
 if(s.version===4){
  if(!Array.isArray(s.cash)||s.cash.length>500||!s.currency)fail();
  out.currency=checkCurrency(s.currency.code,s.currency.rate);
  let last=0;
  for(const entry of s.cash){
   if(!entry)fail();
   const {kind,amount,code,rate,usd,at,after}=entry;
   if(!integer(after,last)||after>out.history.length||typeof at!=='string'||at.length!==24||!Number.isFinite(Date.parse(at))||
    new Date(at).toISOString()!==at||cashValue(kind,amount,code,rate)!==usd)fail();
   last=after;out.cash.push({kind,amount,code,rate,usd,at,after});
  }
 }
 if(Math.abs(out.balance-ledger(out).balance)>.001)fail();return out;
}
