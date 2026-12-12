// Downloads begin only after the visitor explicitly enables the model.
import { env, pipeline, TextStreamer } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js';
env.allowLocalModels = false;
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;
export function createEngine(post) {
  let generator;
  let busy = false;
  return async ({ data }) => {
    if (busy) return;
    busy = true;
    try {
      if (data.type === 'load') {
        generator = await pipeline('text-generation', 'HuggingFaceTB/SmolLM2-135M-Instruct', {
          revision: '12fd25f77366fa6b3b4b768ec3050bf629380bac', device: 'wasm', dtype: 'int8',
          progress_callback(event) {
            if (event.status === 'progress' && event.total > 5000000) {
              post({ type: 'status', text: 'Downloading model: ' + Math.floor(event.progress) + '%' });
            }
          }
        });
        post({ type: 'ready' });
      } else if (data.type === 'reply' && generator) {
        const streamer = new TextStreamer(generator.tokenizer, { skip_prompt: true, skip_special_tokens: true,
          callback_function(chunk) { post({ type: 'chunk', text: chunk }); }
        });
        const result = await generator(data.messages, { max_new_tokens: 120, do_sample: false, repetition_penalty: 1.12, no_repeat_ngram_size: 4, return_full_text: false, streamer });
        const out = result[0].generated_text;
        const text = typeof out === 'string' ? out : out.at(-1)?.content;
        if (!text?.trim()) throw Error('Empty answer');
        post({ type: 'answer', text: text.trim() });
      }
    } catch (error) {
      const reason = data.type === 'load' ? String(error.message).replace(/https?:\/\/[^\s"']+/g, url => {
        try { const parsed = new URL(url); return parsed.hostname + parsed.pathname.slice(0, 85); } catch { return 'download'; }
      }).slice(0, 220) : 'The device could not generate this reply.';
      post({ type: 'failed', reason });
    }
    finally { busy = false; }
  };
}
