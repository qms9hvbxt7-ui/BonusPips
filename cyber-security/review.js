const $=id=>document.getElementById(id);
const checks=[
['Accounts','Does everyone use a separate login for work email and business systems?','Replace shared logins with named accounts and review access when roles change.','A dated access review with personal details removed.','IT lead',1],
['Accounts','Is multi-factor authentication required for email and administrator accounts?','Enable a second factor on email and privileged accounts. Record how authorised staff can recover access.','An anonymised enrolment summary.','IT lead',1],
['Devices','Do you know which devices and software hold business information?','List work devices, owners by role and supported software versions.','A current inventory summary.','Operations',2],
['Devices','Do devices receive security updates while still supported?','Enable automatic updates, review exceptions and replace unsupported software.','A dated update coverage report.','IT lead',1],
['Protection','Are device locks, encryption and malware protection enabled?','Check lock timeouts, storage encryption and protection settings on managed devices.','A summary of policy coverage.','IT lead',2],
['Protection','Is access to sensitive customer files limited to the people who need it?','Review file-sharing permissions and remove unused public links.','A redacted access review record.','Data owner',2],
['Recovery','Are critical files backed up separately from everyday access?','Identify essential data and arrange protected backups with separate access.','A recent backup success summary.','Operations',1],
['Recovery','Has your team restored a sample from a backup successfully?','Restore a test file safely and note how long recovery takes.','A dated restore test result.','Operations',2],
['People','Can staff report suspicious messages through a known route?','Share a reporting contact and walk staff through a sample message.','A training record and the reporting procedure.','Team lead',2],
['People','Do staff verify bank detail changes with a known contact before paying?','Require a callback on an independently recorded number and a second approval.','A documented payment change procedure.','Finance',1],
['Response','Does everyone know who coordinates a security incident?','List responsible roles and practise an incident scenario with the team.','An exercise summary and follow-up actions.','Business owner',2],
['Response','Do you remove unneeded supplier and former staff access promptly?','Add access removal to offboarding and review external accounts regularly.','A completed offboarding checklist without names.','Operations',2]
];
const options=['Confirmed with evidence','Partly in place','Missing','Unsure'];
const key='bp.review.v1';
let answers=Array(12).fill(null),owners=checks.map(x=>x[4]),index=0;
const text=(name,content)=>{const e=document.createElement(name);e.textContent=content;return e;};
function button(label,action){const b=text('button',label);b.onclick=action;return b;}
function render(i,focus=true){
 index=i;$('status').textContent='';const count=answers.filter(x=>x!==null).length;
 $('done').textContent=count+' / 12';document.querySelector('.progress').style.setProperty('--arc',count/12*100+'%');
 $('steps').replaceChildren(...checks.flatMap(([section],j)=>{
  if(j%2)return [];
  const b=button(section,()=>render(j));b.append(text('span',answers.slice(j,j+2).filter(x=>x!==null).length+'/2'));
  b.setAttribute('aria-current',String(i===j||i===j+1));return [b];
 }));
 const box=$('question');box.hidden=i===12;$('result').hidden=!box.hidden;
 if(i===12)report();
 else{
  const [section,q,task,evidence]=checks[i],title=text('h2',q),label=text('div',section+' · '+(i+1)+' of 12');label.className='tag';
  const group=document.createElement('div');group.className='options';
  options.forEach((label,n)=>{const b=button(label,()=>{answers[i]=n;render(i,false);$('question').querySelectorAll('.options button')[n].focus({preventScroll:true});});b.setAttribute('aria-pressed',String(answers[i]===n));group.append(b);});
  box.replaceChildren(label,title,text('p','Evidence to look for — '+evidence),group);
  if(answers[i]!=null){const hint=text('div',answers[i]===0?'Keep the evidence dated and review it when your process changes.':task);hint.className='plan';box.append(hint);}
  const row=document.createElement('div');row.className='line';
  const back=button('Back',()=>render(i-1));back.disabled=i===0;
  const next=button(i===11?'Build action plan':'Next check',()=>render(i+1));next.className='dark';row.append(back,next);box.append(row);
 }
 if(focus){const heading=document.querySelector('main h2:not([hidden])');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});document.querySelector('.workspace').scrollIntoView({block:'start'});}}
}
function rows(){
 return checks.map(([section,q,task,evidence,role,priority],i)=>{
 const ok=answers[i]===0;
 return [i,ok?'Maintain':priority===1?'First':'Next',section,q,options[answers[i]]||'Not reviewed',ok?'Check the evidence again when access or systems change.':task,evidence,owners[i]];
 }).sort((a,b)=>['First','Next','Maintain'].indexOf(a[1])-['First','Next','Maintain'].indexOf(b[1]));
}
function report(){
 const box=$('result'),list=rows(),gaps=answers.filter(x=>x===null).length;
 box.replaceChildren(text('h2','Business security action plan'),text('p',new Date().toLocaleDateString('en-GB')+' · Self-assessment only · '+answers.filter(x=>x===0).length+' of 12 confirmed · '+gaps+' unreviewed.'));
 const actions=document.createElement('div');actions.className='actions';actions.append(button('Print / PDF',()=>window.print()),button('Export CSV',csv),button('Review answers',()=>render(Math.max(0,answers.indexOf(null)))));box.append(actions);
 for(const [i,priority,section,q,status,task,evidence,owner] of list){
  const row=document.createElement('div');row.className='reportrow';const tag=text('div',priority+' · '+section);tag.className='tag';
  const label=text('label','Responsible role '),field=document.createElement('input');field.value=owner;field.maxLength=40;field.oninput=()=>owners[i]=field.value;label.append(field);
  row.append(tag,text('h3',q),text('strong',status),text('p',task),text('p','Evidence — '+evidence),label,button('Edit answer',()=>render(i)));box.append(row);
 }
}
function csv(){
 const items=[['Priority','Area','Check','Status','Action','Evidence','Responsible role'],...rows().map(x=>x.slice(1))];
 const content=items.map(r=>r.map(v=>'"'+(/^\s*[=+@-]/.test(v)?"'":"")+v.replaceAll('"','""')+'"').join(',')).join('\r\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+content],{type:'text/csv;charset=utf-8'}));a.download='BonusPips-security-plan.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
$('summary').onclick=()=>render(12);
$('save').onclick=()=>{try{localStorage.setItem(key,JSON.stringify({answers,owners,index}));$('status').textContent='Draft saved on this device. Save again after making changes.';}catch{$('status').textContent='Storage unavailable. Export your action plan instead.';}};
$('clear').onclick=()=>{if(confirm('Remove this review and its saved draft from this browser?')){try{localStorage.removeItem(key);}catch{}answers.fill(null);owners=checks.map(x=>x[4]);render(0);}};
try{
 const d=JSON.parse(localStorage.getItem(key));
 if(d&&d.answers.length===12&&d.answers.every(n=>n===null||[0,1,2,3].includes(n))&&d.owners.length===12&&d.owners.every(v=>typeof v==='string'&&v.length<=40)&&Number.isInteger(d.index)&&d.index>=0&&d.index<=12)({answers,owners,index}=d);
}catch{}
render(index,false);
