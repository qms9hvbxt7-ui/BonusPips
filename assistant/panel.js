// SPDX-License-Identifier: Apache-2.0
import {budgetFilter,warrantyDays,fxComparison} from './facts.js';
import {isNews,bulletin,tradingHelp} from './markets.mjs?v=5';
const el = id => document.getElementById(id);
const topics = {
  arts:['Find art within a budget','Explore by artist'],
  ownly:['Draft a seller message','Plan a service reminder'],
  skills:['Practise an interview','Build an evidence statement'],
  fx:['Market news','Margin on $10000 at 1:2000','Referral rules','Review a trade','Explain daily FX rates']
};
const start = new URLSearchParams(location.search).get('area');
el('area').value = Object.hasOwn(topics,start) ? start : 'arts';
let step = '', detail = '', history = [], catalogue, engine, loaded = false, busy = false, timer, generation = 0;
function line(who, text, user=false) {
  const row=document.createElement('article'), tag=document.createElement('b');
  tag.textContent=who;row.classList.toggle('user',user);row.append(tag,document.createTextNode(text));
  const log=el('log');log.append(row);while(log.children.length>24)log.firstElementChild.remove();log.scrollTop=log.scrollHeight;
  return row;
}
function stop(message) {
  generation++;clearTimeout(timer);engine?.terminate();engine=null;loaded=false;busy=false;
  el('stop').hidden=true;el('enable').hidden=false;el('send').disabled=false;
  if(message) el('status').textContent=message;
}
function reset() {
  stop('Guided help is ready.');history=[];step='';detail='';el('log').replaceChildren();el('question').value='';
  el('suggestions').replaceChildren(...topics[el('area').value].map(label=>{
    const b=document.createElement('button');b.textContent=label;b.onclick=()=>submit(label);return b;
  }));
}
el('area').onchange=reset;el('clear').onclick=reset;reset();
async function artResults(q,byArtist) {
  catalogue ||= await fetch('/data/artworks.json').then(r=>{if(!r.ok)throw Error();return r.json();});
  const accepts=budgetFilter(q);
  if(!byArtist&&!accepts)return 'What maximum asking price in pounds would you like to use?';
  const works=catalogue.filter(w=>w.status==='available'&&(byArtist ? String(w.artist).toLowerCase().includes(q.trim().toLowerCase()) : Number.isFinite(w.price)&&accepts(w.price)));
  if(!works.length)return 'No available catalogue entries match that choice. Try another '+(byArtist?'artist name.':'budget.');
  return works.map(w=>w.title+' · '+w.artist+' · '+(w.price==null?'price on enquiry':'£'+w.price.toLocaleString('en-GB'))).join('\n')+'\n\nYou can enter another '+(byArtist?'artist':'budget')+' to refine the list.';
}
async function guided(q) {
  const match = topics[el('area').value].find(t=>t.toLowerCase()===q.toLowerCase());
  if(match){step=match;detail='';return {
    'Find art within a budget':'What maximum asking price in pounds should I use?',
    'Explore by artist':'Which artist would you like to explore? Try Snack or Dhmx.',
    'Draft a seller message':'What item did you buy, and what happened to it?',
    'Plan a service reminder':'Which item and service are you tracking?',
    'Practise an interview':'What role are you practising for?',
    'Build an evidence statement':'What did you personally do? Use a real example and leave out private names.',
    'Review a trade':'What was the reasoning you wrote down before entering the trade?',
    'Explain daily FX rates':'The FX desk compares dated central-bank reference rates. Would you like to explore the five-observation change or the daily range?'
  }[step];}
  const area=el('area').value;
  if (/build (?:me )?(?:a |an )?(?:web\s?site|app)/i.test(q)) {
    step='';detail='';return 'Website building is outside this assistant’s scope. I can help with artwork, purchase records, skills evidence and FX observations. Which would you like to work on?';
  }
  if(area==='arts' && /budget|£|under|below|between|up to|less than/i.test(q)){step='Find art within a budget';return artResults(q,false);}
  if(area==='ownly' && (/warranty|warranties/i.test(q)||step==='warranty')){
    step='warranty';const expiry=q.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
    if(!expiry && !detail.match(/^\d{4}-/)){detail='';return 'What expiry date is written on the warranty? Enter YYYY-MM-DD. I can calculate the days remaining from that date.';}
    const now=new Date(), today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
    const date=expiry||detail, days=warrantyDays(date,today);
    if(days===null)return 'That calendar date is invalid. What expiry date does the paperwork show?';
    detail=date;return 'Using the expiry you supplied ('+date+') and today ('+today+'), '+(days===0?'the warranty date is today.':days>0?days+' days remain.':Math.abs(days)+' days have passed since that date.');
  }
  if(area==='skills' && !step && /evidence|portfolio|prove/i.test(q)){step='Build an evidence statement';return 'Which specific contribution should your portfolio demonstrate? Describe what you did. I can help connect it to an outcome and a source.';}
  if(area==='fx' && /what (?:is|does)|how (?:do|can)|help/i.test(q) && /journal/i.test(q)){
    step='';detail='';
    return 'The BonusPips trade journal keeps closed trades and your review notes in this browser. Read your statement’s CSV headings, map ticket, instrument, closing date and net result, review the preview, then confirm the import. Use the net result after fees in the statement currency. Choose Review a trade above to work through your reasoning and outcome.';
  }
  if(area==='fx' && (/observations?|compar|percent|from .+ to /i.test(q)||step==='rates')){
    const pair=q.match(/(?:from\s+)?(\d+(?:\.\d+)?)\s*(?:to|→|and)\s*(\d+(?:\.\d+)?)/i);
    if(pair){step='';detail='';return fxComparison(Number(pair[1]),Number(pair[2]));}
    step='rates';return 'What were the earlier and later reference rates for the same pair? Enter them as 1.20 to 1.23. You can find dated observations on the FX desk.';
  }
  if(step==='Find art within a budget'||step==='Explore by artist')return artResults(q,step==='Explore by artist');
  if(step&&!detail){detail=q;return {
    'Draft a seller message':'What would you like the seller to do about that?',
    'Plan a service reminder':'What date does the item’s service paperwork give?',
    'Practise an interview':'For the '+q+' role, tell me about one decision you made. What evidence guided it?',
    'Build an evidence statement':'What observable outcome followed your contribution?',
    'Review a trade':'What actually happened, and did you follow your original plan?',
    'Explain daily FX rates':/range/i.test(q)?'The range shows the lowest and highest published observations in the selected period. It does not capture intraday highs or lows. Which pair are you comparing?':'Five-observation change compares the latest rate with the sixth-most-recent one. A move from 1.20 to 1.23 is +2.5%. Which pair are you comparing?'
  }[step];}
  if(step){const answer={
    'Draft a seller message':'Hello,\n\nI’m contacting you about my purchase. '+detail+'\n\nI would appreciate the following resolution: '+q+'\n\nPlease let me know what information you need. Thank you.',
    'Plan a service reminder':'In Ownly, open the item for “'+detail+'” and enter '+q+' as the next service date. Dates & history lets you export it to your calendar.',
    'Practise an interview':'For your '+detail+' interview, your example is “'+q+'”. A follow-up to practise: what result showed your decision worked, and what would you change?',
    'Build an evidence statement':'Contribution: '+detail+'\nOutcome: '+q+'\n\nIn Skill Proof, attach a source you have permission to share and choose the fields a recipient can see.',
    'Review a trade':'Pre-trade reasoning: '+detail+'\nPost-trade observation: '+q+'\n\nFor your journal, identify one decision you controlled, regardless of the financial outcome.',
    'Explain daily FX rates':'For '+q+', choose the pair in the FX desk and compare the dated observations in its history table. The reference rate is historical and can differ from your execution price.'
  }[step];step='';detail='';return answer;}
  return '';
}
function watchdog() {clearTimeout(timer);timer=setTimeout(()=>stop('The device timed out. Guided help is ready.'),180000);}
el('enable').onclick=()=>{
  stop();const version=generation;busy=true;el('send').disabled=true;el('stop').hidden=false;el('enable').hidden=true;
  el('status').textContent='Preparing the on-device model…';
  const frame=document.createElement('iframe'),{port1,port2}=new MessageChannel();
  engine={post:m=>port1.postMessage(m),terminate(){port1.close();port2.close();frame.remove();}};
  frame.hidden=true;frame.title='Local language model';
  frame.onload=()=>{if(generation===version){frame.contentWindow.postMessage('connect-local-chat',location.origin,[port2]);engine.post({type:'load'});}};
  port1.onmessage=({data})=>{
    if(version!==generation)return;watchdog();
    if(data.type==='status')el('status').textContent=data.text;
    if(data.type==='failed')stop('The model could not run on this device. Choose a guided conversation above.');
    if(data.type==='ready'||data.type==='answer'){
      clearTimeout(timer);busy=false;loaded=true;el('send').disabled=false;el('status').textContent='Open-ended AI is ready.';
      if(data.type==='answer'){line('BonusPips AI',data.text);history.push({role:'assistant',content:data.text});}
    }
  };
  frame.src='./model.html';document.body.append(frame);watchdog();
};
el('stop').onclick=()=>stop('AI stopped. Guided help is ready.');
async function submit(raw){
  const q=raw.trim();if(!q||busy)return;const version=generation;busy=true;el('send').disabled=true;
  line('You',q,true);el('question').value='';history.push({role:'user',content:q});history=history.slice(-9);
  try{
    const fx=el('area').value==='fx';
    if(fx&&isNews(q)&&!/(withdraw|deposit|refer|bonus(?!pips)|account|login|sign up|wallet)/i.test(q)){
      step='';detail='';el('status').textContent='Checking official releases…';
      const {text,links}=await bulletin(q);
      if(version!==generation)return;
      const row=line('Market desk',text);
      for(const [title,url] of links){
        const a=document.createElement('a');a.textContent=title;a.href=url;a.rel='noopener noreferrer';a.target='_blank';
        a.style.cssText='display:block;padding:10px 0;color:#124f42;text-decoration:underline;line-height:1.4';row.append(a);
      }
      row.scrollIntoView({block:'start'});history.push({role:'assistant',content:text});
      el('status').textContent=loaded?'Open-ended AI is ready.':'Guided help is ready.';
      busy=false;el('send').disabled=false;return;
    }
    const instant=fx&&!step?tradingHelp(q):'';
    const answer=instant||await guided(q);if(version!==generation)return;
    if(!answer&&loaded){
      engine.post({type:'reply',messages:[{role:'system',content:'You are the BonusPips assistant for '+el('area').selectedOptions[0].textContent+'. Respond briefly to the latest message using prior turns. Never claim to perform actions, verify evidence or know live prices. Give educational information only.'},...history]});watchdog();el('status').textContent='Writing a reply…';return;
    }
    const text=answer||(fx?'I need more detail to answer that reliably. Which instrument and timeframe, or which part of the terminal? Ask “Market news” for official releases, or enable on-device AI for open-ended questions.':'Choose a topic above for guided help, or enable open-ended AI.');
    line('BonusPips guide',text);history.push({role:'assistant',content:text});
  }catch{if(version===generation)line('BonusPips guide','I could not retrieve that information. Please retry or ask about another topic.');}
  if(version===generation){busy=false;el('send').disabled=false;}
}
el('ask').onsubmit=e=>{e.preventDefault();submit(el('question').value);};
window.addEventListener('pagehide',()=>stop());
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&parent!==window)parent.postMessage('bp-assistant-close','*');});
