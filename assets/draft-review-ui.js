import { products } from './review-model.js';
import { reviewDraft } from './draft-review.js';

const panel = document.querySelector('[data-draft-review]');
if (panel) {
  const productId = panel.dataset.draftReview;
  const product = products[productId];
  const get = name => panel.querySelector('[data-review-' + name + ']');
  const input = get('input'), result = get('result'), preview = get('preview'), status = get('status');
  const next = get('next'), tip = get('tip'), copy = get('copy');
  function resetResult() {
    result.hidden = true;
    preview.textContent = tip.textContent = status.textContent = '';
    next.removeAttribute('href');
    next.textContent = '';
  }
  function clear() {
    input.value = '';
    resetResult();
  }
  get('example').addEventListener('click', () => {
    resetResult();
    input.value = product.example;
    input.focus();
  });
  get('clear').addEventListener('click', () => { clear(); input.focus(); });
  input.addEventListener('input', resetResult);
  get('run').addEventListener('click', () => {
    resetResult();
    try {
      const review = reviewDraft(productId, input.value);
      status.textContent = review.count ? 'Masked ' + review.count + (review.count === 1 ? ' detail.' : ' details.') : 'No matching details found.';
      preview.textContent = review.preview;
      tip.textContent = review.task?.tip || 'Choose a workspace tool for your next step.';
      next.hidden = !review.task;
      if (review.task) {
        next.textContent = review.task.label;
        next.href = (panel.dataset.hosted === 'true' ? '' : product.host + '/') + '#' + review.task.anchor;
      }
      copy.hidden = !navigator.clipboard?.writeText;
      result.hidden = false;
    } catch (error) {
      status.textContent = error.message;
      input.focus();
    }
  });
  copy.addEventListener('click', async () => {
    const value = preview.textContent;
    try {
      await navigator.clipboard.writeText(value);
      if (preview.textContent === value) status.textContent = 'Preview copied.';
    } catch {
      if (preview.textContent === value) status.textContent = 'Select the preview text to copy it.';
    }
  });
  window.addEventListener('pagehide', clear);
  window.addEventListener('pageshow', event => { if (event.persisted) clear(); });
}
