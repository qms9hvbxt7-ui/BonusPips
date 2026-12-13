const endpoint='https://bonuspips-practice.dhamex1.chatgpt.site/api/news';
const sources=[
 ['Federal Reserve','https://www.federalreserve.gov/newsevents/pressreleases.htm'],
 ['ECB','https://www.ecb.europa.eu/press/pr/html/index.en.html'],
 ['Energy','https://www.eia.gov/todayinenergy/'],
 ['SEC','https://www.sec.gov/newsroom/press-releases'],
 ['BIS','https://www.bis.org/press/index.htm']
];
export function isNews(q){return /\b(news|today|yesterday|tonight|tomorrow|latest|now|current|happening|this week|this month|headline[s]?|announcement[s]?|press release|updates?|live|recent|calendar|breaking|why did|why is .+ (up|down|rising|dropping|falling)|what happened|what's happening)\b/i.test(q);}
const usd=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD'});
function topic(q){
 if(/\b(brent|wti|oil|gas|energy|crude|opec)\b/i.test(q))return [/EIA|oil|energy|gas|petrol/i,'Compare inventory changes with expectations and check supply disruptions. A release alone cannot establish why oil moved.'];
 if(/bitcoin|ethereum|crypto|btc|solana|\beth\b/i.test(q))return [/bitcoin|crypto|digital asset|stablecoin|ethereum|tokeniz/i,'Check the statement’s jurisdiction and which assets it actually covers. These feeds cover official policy, not exchange activity.'];
 if(/gold|silver|xau|xag|precious metal/i.test(q))return [/fed|interest rate|monetary|inflation|yield/i,'For metals, compare changes in real yields and the US dollar with the release time. These are possible influences, not proof of a cause.'];
 if(/eur|ecb|eurozone/i.test(q))return [/ECB|euro area|federal reserve|FOMC/i,'For EUR/USD, compare what the ECB and Fed said about future rates with what markets expected.'];
 if(/dollar|fed|fomc|usd|inflation|interest rate|forex/i.test(q))return [/fed|monetary|interest rate|inflation/i,'For FX, compare the expected rate paths in both economies. A widely expected decision may already be reflected in prices.'];
 return [null,'Check the publication date, what changed and what was expected. Indicative prices may already reflect this news.'];
}
export async function bulletin(q){
 const [filter,note]=topic(q);
 try{
  const r=await fetch(endpoint,{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(9500)});
  if(!r.ok)throw Error();
  const data=await r.json();
  if(!Number.isFinite(Date.parse(data.checked))||Math.abs(Date.now()-Date.parse(data.checked))>1800000)throw Error();
  let items=data.items.filter(x=>Number.isFinite(Date.parse(x.date))&&Date.parse(x.date)<=Date.now()+300000&&
   /^https:\/\/(?:www\.)?(?:federalreserve\.gov|ecb\.europa\.eu|eia\.gov|bis\.org|sec\.gov)\//i.test(x.url)&&(!filter||filter.test(x.source+' '+x.title)));
  if(/\btoday\b/i.test(q))items=items.filter(x=>x.date.slice(0,10)===new Date().toISOString().slice(0,10));
  if(!items.length)return {text:'No matching release was verified in the available feeds for that request. Check the publishers directly. '+note,links:sources};
  return {text:'Official releases · checked '+new Date(data.checked).toUTCString()+'. These are dated headlines, not a live price feed or a complete news service.\n\n'+note,links:items.slice(0,5).map(i=>[i.date.slice(0,10)+' · '+i.source+' · '+i.title,i.url])};
 }catch{return {text:'I couldn’t refresh the official feeds, so I can’t confirm current events. Open the publishers below for the latest releases. '+note,links:sources};}
}
export function tradingHelp(q){
 const clean=q.replace(/,/g,'');
 const leverage=clean.match(/\b1\s*:\s*(\d{1,6})\b/);
 const value=clean.match(/(?:USD\s*|\$)(\d+(?:\.\d+)?)/i);
 const risk=clean.match(/(\d+(?:\.\d+)?)\s*%/);
 if(/refer|invit|bonus(?!pips)|reward|qualif/i.test(q))return 'Open Referrals in a signed-in practice account. The newer profile must accept the earlier profile’s code first. Only a single verified simulated withdrawal worth at least £1,000 after that can unlock $100 of practice credit for each person. Smaller amounts do not add up. Use the daily reference rate and keep the eligibility check on. Claim under Referrals. No cash value.';
 if(/withdraw|deposit|wallet|cash out|fund my|currency change|change currency/i.test(q))return 'Open Wallet, choose Deposit or Withdraw, select a currency and enter an amount. Get a daily rate or type your own units per US dollar. Review the conversion before confirming. Withdrawals are limited by the smaller of your balance and free margin. Everything is simulated. Never send money or banking details here.';
 if(/profit guarantee|guaranteed|buy or sell|should i (buy|sell|trade|short|long)|give me a signal|predict|price target|trade signal/i.test(q))return 'I can help compare scenarios but cannot predict the next move or choose a trade for you. What instrument, entry, stop, target and size are you considering? Use the order preview to compare loss at the stop with potential gain before confirming.';
 if(value&&risk&&/risk|loss|equity|balance/i.test(q)&&Number(risk[1])<=100&&Number(value[1])<=2**46)return 'For a practice balance of '+usd(+value[1])+', '+risk[1]+'% is '+usd(value[1]*risk[1]/100)+'. This is a loss budget. Actual losses can exceed it if prices jump past a stop.';
 if(/leverage|margin|1\s*:\s*\d/i.test(q)){
  const ratio=leverage?Number(leverage[1]):100,exposure=value?Number(value[1]):10000;
  if(ratio<1||ratio>2000||exposure>2**46)return 'Account settings accepts whole ratios from 1:1 to 1:2000. Use a smaller example exposure or change the ratio.';
  return 'For '+usd(exposure)+' of exposure at 1:'+ratio+', required margin is '+usd(exposure/ratio)+'. A 1% adverse move still costs about '+usd(exposure/100)+' before costs. Free margin is equity minus used margin. Change leverage under Account settings after closing positions and cancelling pending orders.';
 }
 const replies=[
 [/spread|bid|ask price/i,'The ask opens a buy and the bid closes it. A sell works in reverse. Their difference is the spread. A 0.10-lot EUR/USD position with a 0.00012 spread starts about $1.20 down.'],
 [/stop loss|stop-loss|take profit|take-profit|slippage|trailing stop/i,'A stop triggers an exit when price moves against you. A target closes at a favourable level. Use Edit under Positions. The next executable price can be worse than your stop, especially across a jump.'],
 [/order|pending|place a trade|how .*(trade|buy|sell)|open a position/i,'Choose the asset class and symbol. Select Buy or Sell, enter volume and a stop, review and confirm. Market orders enter now. A buy limit waits below the ask and a buy stop above it. Sells use the bid in reverse. The market terminal needs fresh quotes and an open session. Next step is for offline lessons.'],
 [/position siz|lot|pips?\b|risk|reward/i,'In EUR/USD, one standard lot is 100,000 euros. A pip of 0.0001 is $10 per lot. At 0.10 lots a 20-pip move is about $20. Contracts vary by instrument. Enter a stop and use Size volume to see the practice estimate.'],
 [/drawdown|win rate|performance|expectancy/i,'Drawdown measures the drop from an earlier peak. Falling from $10,000 to $9,500 is 5%. Wallet activity is separate from trading returns. Check the average gain or loss alongside your win rate in History.'],
 [/mt5|metatrader|real money|licen[cs]|broker|regulated/i,'BonusPips uses indicative quotes for practice orders. The offline lesson uses generated prices. There is no live account, payment service or MT5 execution connection. Do not enter broker credentials.'],
 [/log ?in|sign.?up|password|sync|saved account|register/i,'Select Sign up / Log in on BonusPips. Create or select your saved passkey in Safari or Chrome. Wait for Saved to account before switching devices. Guest sessions stay in one browser. Move a guest session using Save backup and Restore backup.'],
 [/support and resistance|candl|chart|trend|technical analysis|indicator|timeframe|time frame|fibonacci|drawing/i,'Candles group observed prices by UTC time. Its body connects the first and last price, and the wicks show the extremes. Choose from 30 seconds to one year. Open Indicators for SMA, EMA, Bollinger bands, RSI, MACD or ATR. To draw, select a tool and tap the chart. More FX explores currency crosses without placing orders. Mark a prior high or low and decide what would disprove your interpretation.'],
 [/news|inflation|fomc|fed\b|nfp|interest rate|payroll|cpi\b/i,'Compare the release with the prior value and consensus. Higher inflation can shift expected interest rates and currencies. A surprise does not determine direction. Ask for market news to check dated releases.'],
 [/gold|xau|xag|silver|platinum/i,'One simulated gold lot represents 100 ounces. At 0.10 lots, a $1 change moves gross P&L by $10. Silver uses 5,000 ounces per lot. Compare spread and margin before placing an order.'],
 [/forex|fx\b|eurusd|gbpusd|usdjpy|currency pair/i,'In a currency pair the first currency is the base. EUR/USD at 1.10 means one euro costs $1.10. A buy gains when that quote rises, before costs. USD/JPY results are converted from yen back to dollars at exit.'],
 [/btc|ethusd|crypto|bitcoin|solana/i,'In this simulator a BTC/USD lot is one bitcoin. A $1,000 move on 0.01 lot changes gross P&L by $10. Practice prices can differ from any individual exchange.'],
 [/brent|wti|oil|commodity|commodities|natural gas/i,'Select Commodities for WTI, Brent or natural gas. A simulated WTI lot is 1,000 barrels. At 0.10 lots a $1 move changes gross P&L by $100 before costs.'],
 [/^hi\b|^hello\b|^hey\b|^help\b/i,'Ask about a market, account or order. Try “Margin on $25000 at 1:200?”, “Risk 2% of $5000” or “Latest gold news”.']
 ];
 return replies.find(([pattern])=>pattern.test(q))?.[1]||'';
}
