import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh,quote,preview,metrics,open,close,settle,advance,validate,sizeForRisk} from '../trading/prototype/engine.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<.000001,`${a} != ${b}`);
const buy={symbol:'EURUSD',side:'buy',lots:.1,sl:1.08,tp:1.09};
test('buy spread is charged once and closing preserves the account identity',()=>{const s=fresh();const p=open(s,buy);near(p.entry,1.08456);near(metrics(s).unrealised,-1.2);near(s.balance,10000);close(s,p.id);near(s.balance,9998.8);near(metrics(s).equity,s.balance);assert.equal(s.positions.length,0);assert.equal(validate(s).history.length,1);assert.throws(()=>close(s,p.id));});
test('sell exits at ask and gains when price falls',()=>{const s=fresh();const p=open(s,{...buy,side:'sell',sl:1.09,tp:1.08});near(p.entry,1.08444);s.prices.EURUSD.push(1.0835);const t=close(s,p.id);near(t.profit,8.8);near(s.balance,10008.8);});
test('gold uses ounces and a distinct leverage assumption',()=>{const s=fresh();const p=open(s,{symbol:'XAUUSD',side:'buy',lots:.1,sl:2340,tp:2370});near(p.margin,1175.1);near(metrics(s).unrealised,-4);s.prices.XAUUSD.push(2351);near(close(s,p.id).profit,6);});
test('gapped stop fills at next executable quote, not stop price',()=>{const s=fresh();open(s,buy);s.prices.EURUSD.push(1.079);const [t]=settle(s);assert.equal(t.reason,'Stop loss');near(t.exit,1.07894);near(t.profit,-56.2);assert.equal(s.positions.length,0);});
test('sell take profit triggers on ask side',()=>{const s=fresh();open(s,{...buy,side:'sell',sl:1.09,tp:1.08});s.prices.EURUSD.push(1.08002);assert.equal(settle(s).length,0);s.prices.EURUSD.push(1.0798);assert.equal(settle(s)[0].reason,'Take profit');});
test('zero, nonfinite, fractional volume, wrong stops, excessive risk and insufficient margin are rejected',()=>{const s=fresh();for(const lots of [0,-1,.001,Infinity,NaN,101])assert.throws(()=>preview(s,{...buy,lots}));assert.throws(()=>preview(s,{...buy,sl:1.1}));assert.throws(()=>preview(s,{...buy,tp:1.07}));assert.throws(()=>preview(s,{...buy,lots:1,sl:1.07}),/5%/);assert.throws(()=>preview(s,{...buy,lots:4,sl:1.084}),/margin/);assert.throws(()=>preview(s,{...buy,symbol:'__proto__'}));});
test('risk sizing rounds down and remains within budget',()=>{const s=fresh();const lots=sizeForRisk(s,buy,1);const p=preview(s,{...buy,lots});assert.ok(p.risk<=100);assert.ok(p.risk>90);assert.ok(p.margin+p.spreadCost<=10000);});
test('combined planned stop loss limit prevents accumulation',()=>{const s=fresh();open(s,{...buy,lots:.01,sl:.65,tp:null});open(s,{...buy,lots:.01,sl:.65,tp:null});assert.throws(()=>open(s,{...buy,lots:.01,sl:.65,tp:null}),/Combined/);});
test('margin close-out executes and restores margin level or closes all',()=>{const s=fresh();const p=open(s,{...buy,lots:2.7,sl:1.084,tp:null});p.sl=.2;s.prices.EURUSD.push(1.06);const closed=settle(s);assert.equal(closed[0].reason,'Margin close-out');assert.equal(s.positions.length,0);assert.ok(s.balance>0);validate(s);});
test('synthetic feed is reproducible, history bounded and backup round-trips',()=>{const a=fresh(),b=fresh();open(a,buy);open(b,buy);for(let i=0;i<300;i++){advance(a);advance(b);}assert.deepEqual(a.prices,b.prices);assert.equal(a.prices.EURUSD.length,180);assert.equal(a.tick,300);assert.deepEqual(validate(JSON.parse(JSON.stringify(a))),a);});
test('backup rejects tampered balance, prices, duplicate IDs, injected symbol and profit',()=>{const s=fresh();const p=open(s,buy);close(s,p.id);for(const tamper of [x=>x.balance=99999,x=>x.prices.EURUSD=[null,null],x=>x.history.push(x.history[0]),x=>x.history[0].symbol='<img onerror=alert(1)>',x=>x.history[0].profit=90]){const x=structuredClone(s);tamper(x);assert.throws(()=>validate(x));}assert.throws(()=>validate({}));assert.throws(()=>validate(null));});

import {place,cancel,processOrders,modify,protection,candles,performanceStats} from '../trading/prototype/engine.mjs';
for(const side of ['buy','sell'])for(const kind of ['limit','stop']){
 test(side+' '+kind+' checks the executable quote and fills at next price',()=>{
  const s=fresh(),isBuy=side==='buy',above=isBuy===(kind==='stop');
  const trigger=above?1.085:1.084,spreadSide=isBuy?.00006:-.00006;
  const order={...buy,side,kind,trigger,sl:isBuy?1.08:1.09,tp:isBuy?1.09:1.08};
  assert.throws(()=>place(s,{...order,trigger:above?1.084:1.085}));
  place(s,order);assert.equal(metrics(s).margin,0);
  assert.deepEqual(validate(s).orders,s.orders);
  s.prices.EURUSD.push(trigger-spreadSide+(above?-.00001:.00001));
  assert.equal(processOrders(s).length,0);
  s.prices.EURUSD.push(trigger-spreadSide+(above?.00007:-.00007));
  const [fill]=processOrders(s);
  near(fill.position.entry,trigger+(above?.00007:-.00007));assert.equal(s.orders.length,0);
  near(metrics(s).unrealised,-1.2);validate(s);
 });
}
test('cancellation, migration and invalid backup protection',()=>{
 const s=fresh();s.version=1;delete s.orders;const migrated=validate(s);
 const order=place(migrated,{...buy,kind:'limit',trigger:1.084});
 const corrupt=structuredClone(migrated);corrupt.orders[0].trigger=1.1;
 assert.throws(()=>validate(corrupt));cancel(migrated,order.id);
 assert.throws(()=>cancel(migrated,order.id));assert.equal(migrated.orders.length,0);
});
test('pending orders recheck free margin and stop validity on a price gap',()=>{
 const s=fresh(),order={...buy,kind:'limit',trigger:1.084,sl:1.083,lots:2};
 place(s,order);place(s,order);s.prices.EURUSD.push(1.0839);
 const [first,second]=processOrders(s);assert.ok(first.position);assert.match(second.error,/margin/);
 const b=fresh();place(b,order);b.prices.EURUSD.push(1.082);
 assert.match(processOrders(b)[0].error,/Stop loss/);assert.equal(b.positions.length,0);
});
test('move stop through entry after price rises and settle at a profit',()=>{
 const s=fresh(),p=open(s,buy);
 assert.throws(()=>modify(s,p.id,p.entry,''));assert.throws(()=>modify(s,p.id,1,1.09));
 s.prices.EURUSD.push(1.086);modify(s,p.id,p.entry,'');assert.equal(p.tp,null);
 near(protection(s,p.id,1.085,'').atStop,4.4);modify(s,p.id,1.085,1.09);validate(s);
 s.prices.EURUSD.push(1.085);settle(s);validate(s);assert.equal(s.history[0].reason,'Stop loss');
 near(s.history[0].profit,3.8);
});
test('sell stop moves down, new target must stay below exit and entry',()=>{
 const s=fresh(),p=open(s,{...buy,side:'sell',sl:1.09,tp:1.08});
 s.prices.EURUSD.push(1.083);assert.throws(()=>modify(s,p.id,1.084,1.084));
 modify(s,p.id,1.084,1.081);validate(s);
});
test('candles stay anchored to steps, drawdown is measured from realised peaks',()=>{
 const s=fresh();s.prices.EURUSD=[1.08,1.09,1.075,1.085];const [bar]=candles(s,'EURUSD',4);
 assert.deepEqual(bar,{bucket:14,open:1.08,high:1.09,low:1.075,close:1.085});
 advance(s);assert.equal(candles(s,'EURUSD',4).length,2);
 s.history=[{profit:20},{profit:-150},{profit:100}];const stats=performanceStats(s);
 near(stats.average,-10);near(stats.drawdown,150/10100*100);assert.equal(stats.wins,2);
});

import {MARKETS,ratioFor} from '../trading/prototype/engine.mjs';
test('all 16 markets support both directions at 1:2000 and persist their positions',()=>{
 assert.equal(Object.keys(MARKETS).length,16);
 for(const [symbol,c] of Object.entries(MARKETS)) for(const side of ['buy','sell']){
  const s=fresh(123456.78,2000);
  const sl=+(c.base*(side==='buy'?.995:1.005)).toFixed(c.digits);
  const p=open(s,{symbol,side,lots:.01,sl,tp:null});
  near(p.margin,(c.usdBase?1:p.entry)*c.contract*.01/2000);
  assert.equal(validate(s).positions[0].symbol,symbol);
  assert.ok(close(s,p.id).profit<0);
  s.leverage=1;
  assert.equal(validate(s).history[0].entryLeverage,2000);
 }
});
test('USD as base uses the closing exchange rate for realised profit',()=>{
 for(const symbol of ['USDJPY','USDCAD','USDCHF']){
  const s=fresh(50000,100),c=MARKETS[symbol];
  const p=open(s,{symbol,side:'buy',lots:1,sl:+(c.base*.999).toFixed(c.digits),tp:null});
  near(p.margin,1000);s.prices[symbol].push(c.base*1.01);
  const t=close(s,p.id);near(t.profit,(t.exit-p.entry)*100000/t.exit);
  near(validate(s).balance,50000+t.profit);
 }
});
test('custom balances, leverage bounds and tamper checks',()=>{
 for(const n of [0,-1,NaN,Infinity,.001,2**47])assert.throws(()=>fresh(n));
 for(const n of [0,2.5,2001,Infinity,-1])assert.throws(()=>fresh(10000,n));
 for(const amount of [.01,789.12,9999999999,2**46])near(validate(fresh(amount,1)).balance,amount);
 const s=fresh(35000,2000);open(s,buy);
 assert.throws(()=>validate({...s,leverage:100}));
 assert.throws(()=>validate({...s,starting:50000}));
 assert.throws(()=>validate({...s,leverage:2001}));
});
test('legacy three-market sessions retain positions and get the additional markets',()=>{
 const s=fresh();open(s,buy);s.version=2;delete s.starting;delete s.leverage;delete s.positions[0].entryLeverage;
 for(const symbol in s.prices)if(!['EURUSD','GBPUSD','XAUUSD'].includes(symbol))delete s.prices[symbol];
 const restored=validate(s);
 assert.equal(restored.starting,10000);assert.equal(restored.positions[0].entryLeverage,30);
 assert.equal(ratioFor(restored,'XAUUSD'),20);assert.equal(Object.keys(restored.prices).length,16);
});

import {transfer} from '../trading/prototype/engine.mjs';
import {isNews,tradingHelp,bulletin} from '../assistant/markets.mjs';
test('cash is separate from returns, mixed currencies round-trip, rates validated',()=>{
 const s=fresh();transfer(s,'Deposit',800,'GBP',.8);
 near(s.balance,11000);const t=open(s,buy);close(s,t.id);
 transfer(s,'Withdrawal',1500000,'NGN',1500);
 near(validate(s).balance,9998.8);near(performanceStats(s).average,-1.2);
 near(performanceStats(s).drawdown,1.2/11000*100);
 assert.throws(()=>transfer(s,'Withdrawal',9999,'USD',1));
 assert.throws(()=>transfer(s,'Deposit',1,'USD',2));
 assert.throws(()=>transfer(s,'Deposit',2,'EUR',0));
 const old=fresh();delete old.currency;delete old.cash;old.version=3;
 assert.equal(validate(old).currency.code,'USD');
 s.cash[0].rate=.5;assert.throws(()=>validate(s));
});
test('open positions reserve margin against virtual withdrawals',()=>{
 const s=fresh();open(s,buy);assert.throws(()=>transfer(s,'Withdrawal',9900,'USD',1));assert.equal(s.balance,10000);
});
test('trading chat calculates margin, checks referral condition and handles absent feeds',async()=>{
 assert.match(tradingHelp('Margin on $10000 at 1:2000'),/\$5\.00/);
 assert.match(tradingHelp('Risk 2% of $5000'),/\$100\.00/);
 assert.match(tradingHelp('Referral rules'),/£1,000/);assert.ok(isNews('Latest gold news'));
 const saved=globalThis.fetch;
 try{
  globalThis.fetch=async()=>{throw Error('offline');};
  assert.match((await bulletin('news')).text,/couldn’t refresh/);
  const date=new Date().toISOString();
  globalThis.fetch=async()=>Response.json({checked:date,items:[{source:'Fed',title:'Test',date,url:'https://www.federalreserve.gov/test'},{source:'Fed',title:'Fake',date,url:'https://invalid.example'}]});
  assert.equal((await bulletin('news')).links.length,1);
 }finally{globalThis.fetch=saved;}
});

import {frames,series,studies} from '../trading/prototype/chart.mjs';
test('24 UTC timeframes preserve current quotes and valid OHLC in all 16 markets',()=>{
 const state=fresh();advance(state);advance(state);assert.equal(Object.keys(frames).length,24);
 for(const [symbol,c] of Object.entries(MARKETS))for(const f in frames){
  const prices=state.prices[symbol],bars=series({symbol,prices,tick:state.tick,base:c.base,increment:c.step,digits:c.digits},f);
  assert.equal(bars.at(-1).close,prices.at(-1));
  bars.forEach((b,i)=>{
   assert.ok(b.time<b.end&&b.low>0&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close));
   if(i){assert.equal(bars[i-1].close,b.open);assert.equal(bars[i-1].end,b.time);}
  });
  if(f==='1Y')assert.equal(new Date(bars.at(-1).time).getUTCMonth(),0);
  if(f==='30s')assert.equal(bars.at(-1).end-bars.at(-1).time,30000);
 }
});
test('simple rising series has expected averages, oscillators, ATR and bands',()=>{
 const candles=Array.from({length:120},(_,i)=>({open:i,close:i+1,high:i+1,low:i}));
 const last=studies(candles,20).at(-1);
 near(last.sma,110.5);near(last.rsi,100);near(last.atr,1);
 assert.ok(Math.abs(last.ema-110.5)<.001&&Math.abs(last.macd-7)<.01&&Math.abs(last.signal-7)<.01);
 near(last.upper-last.sma,last.sma-last.lower);
});


import {status,schedule,readTick,applyMarket,source} from '../trading/prototype/market.mjs';
import {observedBars} from '../trading/prototype/chart.mjs';
test('London and New York sessions, breaks, weekends, holidays and DST',()=>{
 const open=(s,d)=>schedule(s,Date.parse(d+'Z'));
 assert.equal(open('EURUSD','2026-12-13T22:04'),false);
 assert.equal(open('EURUSD','2026-12-13T22:05'),true);
 assert.equal(open('EURUSD','2026-07-12T21:05'),true);
 assert.equal(open('EURUSD','2026-12-11T21:59'),false);
 assert.equal(open('EURUSD','2026-12-09T22:02'),false);
 assert.equal(open('XAUUSD','2026-12-13T22:45'),false);
 assert.equal(open('WTIUSD','2026-12-13T23:02'),true);
 assert.equal(open('BRNUSD','2026-12-14T00:02'),true);
 assert.equal(open('BRNUSD','2026-12-15T00:02'),false);
 assert.equal(open('ETHUSD','2026-12-12T12:00'),true);
 assert.equal(open('EURUSD','2026-12-25T10:00'),false);
 assert.equal(open('XAUUSD','2026-12-24T19:00'),false);
});
test('missing, stale and closed prices cannot execute orders',()=>{
 const now=Date.parse('2026-12-14T13:00Z'),symbol='EURUSD',tick={symbol,marketState:'open',stale:false,quoteAgeSeconds:0,timestamp:new Date(now).toISOString(),mid:1.075};
 const t=readTick(symbol,tick,now);
 assert.equal(status(symbol,t,now),'Open');
 assert.equal(status(symbol,t,now+31000),'Price delayed');
 assert.equal(readTick(symbol,{...tick,mid:0},now),null);
 const s=fresh();open(s,buy);
 for(const v of [null,{...t,closed:true},{...t,ok:false}]){applyMarket(s,{EURUSD:v},now);assert.equal(s.positions.length,1);}
 applyMarket(s,{EURUSD:t},now);assert.equal(s.positions.length,0);assert.equal(s.history[0].reason,'Stop loss');validate(s);
 assert.equal(source('NGASUSD'),'XNGUSD');
});
test('indicative candles group real samples without synthetic backfill',()=>{
 const m=Date.parse('2026-12-14T13:00Z');
 const bars=observedBars([],[{time:m,mid:1},{time:m+10000,mid:1.1},{time:m+65000,mid:1.2}],'1m');
 assert.equal(bars.length,2);near(bars[0].high,1.1);near(bars[1].close,1.2);
 assert.equal(observedBars([],[],'1D').length,0);
});

test('Public BonusPips service offers sign-in and registration on the website origin',async()=>{
 const origin='https://bonuspips.co.uk';
 for(const op of ['login','register']){
  const res=await fetch('https://bonuspips-practice.dhamex1.chatgpt.site/api/member',{method:'POST',headers:{'Content-Type':'text/plain',Origin:origin},body:JSON.stringify({op}),signal:AbortSignal.timeout(15000),redirect:'manual'});
  console.log('PUBLIC ACCOUNT CHECK',op,res.status,res.headers.get('access-control-allow-origin'));
  assert.equal(res.status,200);
  assert.equal(res.headers.get('access-control-allow-origin'),origin);
  const {options}=await res.json();
  assert.equal(options.rpId||options.rp?.id,'bonuspips.co.uk');
  assert.ok(options.challenge);
 }
});
