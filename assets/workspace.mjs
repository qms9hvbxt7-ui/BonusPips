import {signed,workspace,logout} from '/trading/member.mjs?v=8';
const product=document.body.dataset.product;
const own=product==='ownly',login='/'+product+'/login/';
const $=id=>document.getElementById(id);
let revision, data, busy=false;
const status=$('account-status');
function showError(e){
 status.textContent=e instanceof TypeError?'Connection lost. Check your network and try again.':e.message;
 status.classList.add('failed');
}
async function write(patch){
 if(busy)throw Error('A save is in progress.');
 busy=true;
 $('work-area').inert=true;
 status.classList.remove('failed');
 status.textContent='Saving…';
 try{
  const next={...data,...patch};
  if(new Blob([JSON.stringify(next)]).size>1500000)throw Error('Workspace exceeds 1.5 MB. Export your work and reduce the number of records.');
  const result=await workspace(product,{revision,data:next});
  if(!result.revision)throw Error('No save confirmation. Reload before trying again.');
  revision=result.revision;data=next;
  status.textContent='Saved to your account · '+new Date().toLocaleTimeString('en-GB');
 }catch(e){showError(e);throw e;}
 finally{busy=false;$('work-area').inert=false;}
}
$('logout').onclick=async()=>{
 if(busy)return;
 $('work-area').hidden=true;
 await logout(login);
};
window.addEventListener('beforeunload',e=>{if(busy){e.preventDefault();e.returnValue=true;}});
window.addEventListener('pagehide',()=>{$('work-area').hidden=true;});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
if(!signed())location.replace(login);
else try{
 const loaded=await workspace(product);
 revision=loaded.revision;
 data=loaded.data??(own?{schema:1,items:[]}:{schema:1,draft:null,capsules:[]});
 window.bpAccount={read:()=>data,write};
 await import(own?'/assets/ownly-demo.js?v=9':'/assets/tasky-demo.js?v=9');
 $('work-area').hidden=false;
 $('logout').hidden=false;
 status.textContent='Signed in · '+(revision?'Saved workspace loaded':'New workspace');
}catch(e){
 showError(e);
 $('retry').hidden=false;
}
