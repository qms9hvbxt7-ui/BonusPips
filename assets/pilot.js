// Opt-in pilot counters. Sending feedback is a separate visitor action.
const panel = document.querySelector('[data-pilot]');
if (panel) {
  const product = panel.dataset.pilot;
  const key = 'bp.use-pilot.' + product;
  const toggle = panel.querySelector('input'), status = panel.querySelector('output'), share = panel.querySelector('a');
  let data;
  try { data = JSON.parse(localStorage.getItem(key)); } catch {}
  function render(){
    toggle.checked = Boolean(data);
    status.textContent = data ? 'First task: '+(data.first?'complete':'pending')+' · Return task on a later day: '+(data.returned?'complete':'pending') : '';
    share.hidden = !data;
    share.href = 'mailto:dhmx.co@gmail.com?subject='+encodeURIComponent(product+' pilot feedback')+'&body='+encodeURIComponent(product+' pilot\n'+status.textContent);
  }
  function persist(next) {
    try { if(next)localStorage.setItem(key,JSON.stringify(next));else localStorage.removeItem(key); data=next;render(); }
    catch {render();status.textContent='Browser storage unavailable.';}
  }
  toggle.onchange=()=>persist(toggle.checked?{first:'',returned:false}:null);
  window.addEventListener('bp:task',event=>{
    if (!data || data.returned) return;
    const today = new Date().toLocaleDateString('en-CA');
    if (!data.first && event.detail==='completed') persist({first:today,returned:false});
    else if (data.first && today!==data.first && event.detail==='repeat') persist({...data,returned:true});
  });
  render();
}
