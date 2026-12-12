import { createEngine } from './chat-engine.js';
self.onmessage = createEngine(data => self.postMessage(data));
