const switcher = document.querySelector('.bp-switcher');
if (switcher) {
  const toggle = switcher.querySelector('summary');
  document.addEventListener('pointerdown', event => {
    if (!switcher.contains(event.target)) switcher.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && switcher.open) {
      switcher.open = false;
      toggle.focus();
    }
  });
  switcher.addEventListener('focusout', event => {
    if (event.relatedTarget && !switcher.contains(event.relatedTarget)) switcher.open = false;
  });
  switcher.addEventListener('click', event => {
    if (event.target.closest('a')) switcher.open = false;
  });
  window.addEventListener('pageshow', () => { switcher.open = false; });
}

const assistant = document.querySelector('#bp-dialog');
const opener = document.querySelector('[data-bp-chat]');
if (assistant && opener) {
  const frame = assistant.querySelector('iframe[data-assistant-src]');
  const close = assistant.querySelector('[data-close]');
  const open = () => {
    switcher.open = false;
    if (!frame.src) frame.src = frame.dataset.assistantSrc;
    assistant.showModal();
    close.focus();
  };
  opener.addEventListener('click',open);
  close.onclick = () => assistant.close();
  assistant.addEventListener('close',()=>switcher.querySelector('summary').focus());
  assistant.addEventListener('click',event=>{if(event.target===assistant){
    const r=assistant.getBoundingClientRect();
    if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)assistant.close();
  }});
  window.addEventListener('message',event=>{
    if(event.source===frame.contentWindow && event.origin===new URL(frame.dataset.assistantSrc,location.href).origin && event.data==='bp-assistant-close' && assistant.open)assistant.close();
  });
  const workspace=assistant.querySelector('[data-workspace]');
  if(workspace) {
    const button=assistant.querySelector('[data-view]');
    button.onclick=()=>{
      workspace.hidden=!workspace.hidden;
      frame.hidden=!workspace.hidden;
      button.textContent=workspace.hidden?'Workspace tools':'Back to chat';
    };
  }
  if(location.hash==='#live-chat') open();
}

if(window.visualViewport){
  const updatePanel = () => {
    const view=window.visualViewport;
    document.documentElement.style.setProperty('--bp-height',view.height+'px');
    document.documentElement.style.setProperty('--bp-keyboard',Math.max(0,window.innerHeight-view.height-view.offsetTop)+'px');
  };
  visualViewport.addEventListener('resize',updatePanel);
  visualViewport.addEventListener('scroll',updatePanel);
  updatePanel();
}
