// SPDX-License-Identifier: Apache-2.0
export function budgetFilter(question) {
  const q = question.toLowerCase().replaceAll(',', '');
  if (/[$€]|\busd\b|\beur\b/.test(q)) return null;
  const values = [...q.matchAll(/(?:£\s*)?(\d+(?:\.\d+)?)\s*(k\b)?/g)].map(m=>Number(m[1])*(m[2]?1000:1));
  if (!values.length || values.length>2) return null;
  if (values.length===2) return p=>p>=values[0]&&p<=values[1];
  if (/\b(under|below|less than)\b/.test(q)) return p=>p<values[0];
  if (/\b(over|above|more than)\b/.test(q)) return p=>p>values[0];
  return p=>p<=values[0];
}
export function warrantyDays(expiry,today) {
  const date = new Date(expiry+'T00:00:00Z');
  if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0,10)!==expiry) return null;
  return Math.round((date.valueOf()-Date.parse(today+'T00:00:00Z'))/86400000);
}
export function fxComparison(a,b) {
  if (![a,b].every(n=>Number.isFinite(n)&&n>0)) return 'Both observations must be positive rates for the same pair.';
  return 'From '+a+' to '+b+', the quoted rate '+(a===b?'was unchanged':b>a?'rose':'fell')+' ('+((b/a-1)*100).toFixed(2)+'%). This compares the two observations you supplied.';
}
