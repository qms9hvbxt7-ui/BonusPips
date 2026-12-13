const url='https://bonuspips-practice.dhamex1.chatgpt.site/api/member';
const key='bp.member.session';
export function signed(){try{return !!sessionStorage.getItem(key);}catch{return false;}}
async function call(op,fields={}){
 return fetch(url,{method:'POST',mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',headers:{'Content-Type':'text/plain'},body:JSON.stringify({op,...fields}),signal:AbortSignal.timeout(20000)});
}
export async function record(_,init={}){
 const res=await call(init.method||'GET',{session:sessionStorage.getItem(key),payload:init.body?JSON.parse(init.body):undefined});
 if(res.status===401)sessionStorage.removeItem(key);
 return res;
}
export async function logout(back="/trading/login/"){
 const session=sessionStorage.getItem(key);
 sessionStorage.removeItem(key);try{await call('logout',{session});}finally{location.replace(back);}
}
const decode=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
const encode=buf=>btoa(String.fromCharCode(...new Uint8Array(buf))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
export async function authenticate(op){
 if(!window.PublicKeyCredential||!navigator.credentials)throw Error('Open this page in Safari or Chrome on a device with passkey support.');
 sessionStorage.setItem('bp.check','1');sessionStorage.removeItem('bp.check');
 const res=await call(op);
 if(!res.ok)throw Error('Could not start sign-in. Please try again.');
 const {ticket,options}=await res.json();
 const register=op==='register';
 options.challenge=decode(options.challenge);
 if(register)options.user.id=decode(options.user.id);
 for(const item of options.allowCredentials||options.excludeCredentials||[])item.id=decode(item.id);
 const cred=await navigator.credentials[register?'create':'get']({publicKey:options});
 const r=cred.response;
 const response={clientDataJSON:encode(r.clientDataJSON)};
 if(register){response.attestationObject=encode(r.attestationObject);response.transports=r.getTransports?.()||[];}
 else{response.authenticatorData=encode(r.authenticatorData);response.signature=encode(r.signature);if(r.userHandle)response.userHandle=encode(r.userHandle);}
 const answer={id:cred.id,rawId:encode(cred.rawId),type:cred.type,response,clientExtensionResults:cred.getClientExtensionResults()};
 const result=await call('finish',{ticket,answer});
 if(!result.ok)throw Error('Verification failed. Try again using your BonusPips passkey.');
 const {session}=await result.json();if(!session)throw Error('Missing session. Retry sign-in.');
 sessionStorage.setItem(key,session);
}

export async function workspace(product,change){
 const session=sessionStorage.getItem(key);
 if(!session)throw Error('Sign in to continue.');
 const res=await call(change?'saveWorkspace':'readWorkspace',{session,payload:{product,...change}});
 if(res.status===401){sessionStorage.removeItem(key);throw Error('Your session expired. Sign in again.');}
 if(res.status===409)throw Error('A newer copy exists. Export your work before reloading to see the latest version.');
 if(res.status===413)throw Error('Account storage limit reached. Export a backup and reduce the workspace to 1.5 MB.');
 if(!res.ok)throw Error('Account service unavailable. Try again.');
 return res.json();
}

export async function demoList(){
 const r=await call('demoList',{session:sessionStorage.getItem(key)});
 if(r.status===401)sessionStorage.removeItem(key);
 if(!r.ok)throw Error('Could not load demos. Sign in again.');
 return (await r.json()).demos;
}
