import { products, suggestTask } from './review-model.js';

export const MAX_DRAFT = 4000;
const patterns = [
  ['Private link', /\bhttps?:\/\/[^\s<>"']+/gi],
  ['Email', /[\w.%+-]+@[\w.-]+\.[a-z]{2,63}\b/gi],
  ['Access key', /\b(?:sk-(?:proj-)?[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g],
  ['Reference', /\b(?:order|claim|ticket|case|account)\s*(?:(?:number|no\.?|ref(?:erence)?|id)\s*)?(?:is\b\s*)?[:#-]?\s*(?=[a-z\d-]*\d)[a-z\d][a-z\d-]{3,}\b/gi],
  ['Long number', /\b(?:\d[ -]?){12,18}\d\b/g],
  ['Phone', /(?:\+\d{1,3}[\s().-]*(?:\d[\s().-]*){6,13}\d|\b0\d{2,4}[\s().-]*(?:\d[\s().-]*){5,8}\d)\b/g]
];

export function reviewDraft(productId, input) {
  if (!Object.hasOwn(products, productId)) throw Error('Choose a supported product.');
  if (typeof input !== 'string' || !input.trim() || input.length > MAX_DRAFT) throw Error('Enter between 1 and 4,000 characters.');
  const spans = [];
  for (const [kind, regex] of patterns) {
    for (const match of input.matchAll(regex)) {
      const value = kind === 'Private link' ? match[0].replace(/[.,;!?)\]]+$/, '') : match[0];
      spans.push({ kind, start: match.index, end: match.index + value.length });
    }
  }
  // Merge overlaps before rendering. A credential inside a URL or an email must
  // never leave a matching suffix in the preview.
  spans.sort((a, b) => a.start - b.start || b.end - a.end);
  const merged = [];
  for (const span of spans) {
    const last = merged[merged.length - 1];
    if (last && span.start < last.end) last.end = Math.max(last.end, span.end);
    else merged.push(span);
  }
  let preview = '', cursor = 0;
  for (const span of merged) {
    preview += input.slice(cursor, span.start) + '[' + span.kind.toLowerCase() + ' removed]';
    cursor = span.end;
  }
  preview += input.slice(cursor);
  return { preview, count: merged.length, task: suggestTask(productId, preview) };
}
