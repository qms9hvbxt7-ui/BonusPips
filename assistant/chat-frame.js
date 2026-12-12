async function connect(event) {
  if (event.source !== parent || event.origin !== location.origin ||
      event.data !== 'connect-local-chat' || !event.ports[0]) return;
  window.removeEventListener('message', connect);
  const port = event.ports[0];
  try {
    const { createEngine } = await import('./chat-engine.js');
    port.onmessage = createEngine(data => port.postMessage(data));
  } catch {
    port.postMessage({type: 'failed', reason: 'The local AI runtime could not load.'});
  }
}
window.addEventListener('message', connect);
