const $ = id => document.getElementById(id);
let sequence = 0, snapshot = '';
let observations=[];
function chart(){
  const points=observations.slice(-Number($('fx-window').value));
  $('fx-history').hidden=!points.length;
  if(!points.length)return;
  const c=$('fx-chart'),pen=c.getContext('2d'),rates=points.map(p=>p.rate);
  const min=Math.min(...rates),max=Math.max(...rates),width=c.width,height=c.height;
  pen.clearRect(0,0,width,height);pen.strokeStyle='#c9b27e';pen.lineWidth=4;pen.beginPath();
  points.forEach((r,i)=>{
    const x=10+i*(width-20)/Math.max(1,points.length-1);
    const y=max===min?height/2:12+(max-r.rate)*(height-24)/(max-min);
    if(i===0)pen.moveTo(x,y);else pen.lineTo(x,y);
  });
  pen.stroke();$('fx-caption').textContent=$('pair').value+' · '+points[0].date+' to '+points.at(-1).date;
  $('fx-data').replaceChildren(...points.slice().reverse().map(r=>{
    const tr=document.createElement('tr');tr.insertCell().textContent=r.date;tr.insertCell().textContent=r.rate;return tr;
  }));
}
$('fx-window').onchange=chart;
async function refresh() {
  const version = ++sequence, [base, quote] = $('pair').value.split('/');
  observations=[];chart();snapshot = ''; $('explain').hidden = true; $('analysis').textContent = '';
  $('market').textContent = 'Loading daily observations…';
  try {
    const from = new Date(Date.now() - 35 * 86400000).toISOString().slice(0,10);
    const params = new URLSearchParams({base,quotes:quote,providers:'ecb',from});
    const response = await fetch('https://api.frankfurter.dev/v2/rates?' + params,{signal:AbortSignal.timeout(15000)});
    if (!response.ok) throw Error();
    const data = await response.json();
    const prices = data.filter(r => r.base === base && r.quote === quote && Number.isFinite(r.rate) && r.rate > 0).sort((a,b) => a.date.localeCompare(b.date));
    if (version !== sequence) return;
    if (prices.length < 6) throw Error();
    const last = prices.at(-1), five = prices.slice(-5).map(r => r.rate);
    const change = (offset) => ((last.rate / prices.at(-offset-1).rate - 1)*100).toFixed(2) + '%';
    snapshot = base + '/' + quote + ' · ' + last.date + '\nReference rate ' + last.rate + '\nChange from previous observation ' + change(1) + '\nChange over five observations ' + change(5) + '\nRange of last five daily reference rates ' + Math.min(...five) + ' – ' + Math.max(...five);
    observations=prices;chart();$('market').textContent = snapshot;
    $('explain').hidden = !(globalThis.LanguageModel && await LanguageModel.availability().catch(()=>'unavailable') === 'available') || version !== sequence;
  } catch { if (version === sequence) $('market').textContent = 'Daily data unavailable. Choose Refresh analysis to retry.'; }
}
$('refresh').onclick = $('pair').onchange = refresh;
$('explain').onclick = async () => {
  const version = sequence, data = snapshot; if (!data) return;
  let session; $('explain').disabled = true;
  try {
    session = await LanguageModel.create();
    const answer = await session.prompt('Explain these historical FX observations to a beginner in two sentences. Use only these figures. Do not predict prices or recommend trades.\n'+data);
    if (sequence === version) $('analysis').textContent = 'AI commentary · '+answer;
  } catch { if (sequence === version) $('analysis').textContent = 'On-device commentary is unavailable.'; }
  finally { session?.destroy(); $('explain').disabled = false; }
};
refresh();
const key = 'bonuspips.trade-journal.v1';
let trades = [], storageOK = true;
try {
  trades = JSON.parse(localStorage.getItem(key) || '[]');
  if (!Array.isArray(trades) || trades.some(r => !r || typeof r.account !== 'string' || !Number.isFinite(r.net))) throw Error();
} catch { storageOK=false; trades=[]; $('status').textContent='Stored journal could not be opened. Editing is paused.'; }
function save(next) {
  if (!storageOK) throw Error('Storage is unavailable.');
  localStorage.setItem(key, JSON.stringify(next)); trades=next;
}
function identity(r) { return JSON.stringify([r.account,r.currency]); }
function render(preferred=$('view').value) {
  const groups=new Map(trades.map(r=>[identity(r),r.account+' · '+r.currency]));
  $('view').replaceChildren(...Array.from(groups,([id,name])=>new Option(name,id)));
  if(groups.has(preferred)) $('view').value=preferred;
  const current=trades.filter(r=>identity(r)===$('view').value).sort((a,b)=>b.closed.localeCompare(a.closed));
  $('totals').textContent=current.length ? current.length+' closed trades · Net '+current[0].currency+' '+current.reduce((sum,r)=>sum+r.net,0).toFixed(2)+' · Positive '+current.filter(r=>r.net>0).length+' · Negative '+current.filter(r=>r.net<0).length : 'No imported trades yet.';
  $('erase').disabled=!current.length;
  $('rows').replaceChildren(...current.map(r=>{
    const row=document.createElement('tr');
    for(const v of [r.closed,r.ticket,r.symbol,r.net.toFixed(2)]) row.insertCell().textContent=v;
    const note=document.createElement('textarea'); note.rows=1; note.maxLength=500; note.value=r.note||'';
    note.setAttribute('aria-label','Review for ticket '+r.ticket);
    note.onchange=()=>{try {save(trades.map(t=>t.account===r.account&&t.currency===r.currency&&t.ticket===r.ticket?{...t,note:note.value}:t)); $('status').textContent='Review saved.';} catch {$('status').textContent='Review could not be saved.';}};
    row.insertCell().append(note); return row;
  }));
}
$('view').onchange=()=>render();
$('erase').onclick=()=>{const id=$('view').value;if(id&&confirm('Delete all trades and notes for this account in this browser?')){try{save(trades.filter(r=>identity(r)!==id)); render(); $('status').textContent='Account journal deleted.';}catch{$('status').textContent='Could not delete journal.';}}};
function csv(text) {
  const rows=[]; let row=[],field='',quoted=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(c==='"'){if(quoted&&text[i+1]==='"'){field+='"';i++;}else quoted=!quoted;}
    else if(c===','&&!quoted){row.push(field.trim());field='';}
    else if(c==='\n'&&!quoted){row.push(field.trim());rows.push(row);row=[];field='';}
    else field+=c;
  }
  if(quoted) throw Error('Unclosed quotation mark in CSV.');
  row.push(field.trim()); rows.push(row);return rows.filter(r=>r.some(Boolean));
}
$('import').onsubmit=async event=>{
  event.preventDefault();
  try {
    const file=$('file').files[0],account=$('account').value.trim(),currency=$('currency').value;
    if(!account||!file||file.size>2000000)throw Error('Choose an account nickname and a CSV under 2 MB.');
    const rows=csv(await file.text()), header=(rows.shift()||[]).map(h=>h.toLowerCase());
    const cols=['ticket','symbol','closed','net'].map(h=>header.indexOf(h));
    if(cols.includes(-1)||!rows.length)throw Error('Use the example headings and include at least one closed trade.');
    const group=identity({account,currency}),known=new Map(trades.filter(r=>identity(r)===group).map(r=>[r.ticket,r]));
    const added=[];let skipped=0;
    for(const [i,row] of rows.entries()){
      const [ticket,symbol,closed,amount]=cols.map(c=>row[c]||'');
      if(!ticket||ticket.length>80||!symbol||symbol.length>40||!/^\d{4}-\d{2}-\d{2}$/.test(closed)||!Number.isFinite(Date.parse(closed))||new Date(closed).toISOString().slice(0,10)!==closed||!/^[-+]?\d+(\.\d+)?$/.test(amount)||!Number.isFinite(Number(amount)))throw Error('Check data row '+(i+1)+'. Nothing was imported.');
      const net=Number(amount), prior=known.get(ticket);
      if(prior){if(prior.symbol!==symbol||prior.closed!==closed||prior.net!==net)throw Error('Conflicting ticket '+ticket+'. Nothing was imported.');skipped++;continue;}
      const record={account,currency,ticket,symbol,closed,net,note:''};known.set(ticket,record);added.push(record);
    }
    save([...trades,...added]);render(group);$('status').textContent=added.length+' imported · '+skipped+' duplicates skipped.';
  } catch(error){$('status').textContent=error.message;}
};
render();