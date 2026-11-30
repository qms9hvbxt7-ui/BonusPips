// The examples and destinations are public product data. The classifier is fitted
// once per product. User drafts are only inputs to inference and never training data.
export const products = {
  ownly: {
    name: 'Ownly', host: 'https://ownly-test-preview.dhamex1.chatgpt.site',
    title: 'Review a seller message', label: 'Your seller message',
    example: 'The headphones arrived with a broken hinge. Could you arrange a replacement? My order number is AB-123456.',
    caution: 'Check names, addresses, serial numbers and receipt details before sharing.',
    tasks: [
      { label: 'Open the Action Desk', anchor: 'workspace', tip: 'Include what went wrong, when you noticed it and what you want the seller to do.',
        examples: ['the device arrived broken damaged faulty', 'request a refund return my order to the seller', 'the retailer refused a replacement', 'write a seller message about a purchase fault', 'parcel missing delivery never arrived', 'headphones stopped working'] },
      { label: 'Open dates and history', anchor: 'reminders', tip: 'Check the date against your receipt or warranty terms before adding a reminder.',
        examples: ['warranty expires soon set a reminder', 'schedule service and maintenance', 'log my repair history', 'calendar return deadline date', 'when is my next service due', 'record a repair cost'] },
      { label: 'Open my items', anchor: 'vault-section', tip: 'Keep the item, merchant and purchase date together. Check who can open a receipt link before sharing it.',
        examples: ['save a receipt for my purchase', 'add a new item to inventory', 'organise the things I own', 'store purchase details for a laptop', 'find my item in the vault', 'record the merchant and purchase price'] }
    ]
  },
  skillproof: {
    name: 'Skill Proof', host: 'https://skill-proof-test-preview.dhamex1.chatgpt.site',
    title: 'Review an evidence summary', label: 'Your evidence summary',
    example: 'I reviewed the access list and documented three permissions for the owner to check. The handover is at https://example.org/private.',
    caution: 'Check client names, employer details and confidential project information before sharing.',
    tasks: [
      { label: 'Open Proof Capsules', anchor: 'workspace', tip: 'Describe what you personally did and what evidence you can disclose to a recipient.',
        examples: ['document my contribution to the project', 'share evidence of the work I completed', 'create a proof capsule for the recipient', 'I reviewed an access list and wrote a handover', 'redact confidential client details from evidence', 'present a work sample to a recruiter'] },
      { label: 'Open practice challenges', anchor: 'challenges', tip: 'Choose a challenge and compare your response with its criteria. Record what you would improve.',
        examples: ['practise a technical challenge', 'try a new exercise and get better', 'reflect on my challenge response', 'practice interview tasks for a role', 'work through a mock scenario', 'prepare for a skills assessment'] },
      { label: 'Open my skills profile', anchor: 'skills-profile', tip: 'Connect a skill to an example you can substantiate before adding it to your profile.',
        examples: ['update my skills profile and target role', 'write my professional headline', 'list my strengths for a job', 'choose skills to show in my profile', 'describe career goals', 'edit my profile for a hiring manager'] }
    ]
  }
};

const stop = new Set('a an and are as at be by can could do for from how i in is it me my of on or our the this to was we what when with would you your'.split(' '));
function words(text) {
  return new Set((text.toLowerCase().match(/[a-z]+/g) || []).filter(word => !stop.has(word)));
}

const models = new Map();
function fit(product) {
  const docs = product.tasks.flatMap(task => task.examples.map(example => ({ task, terms: words(example) })));
  const counts = new Map();
  for (const doc of docs) for (const term of doc.terms) counts.set(term, 1 + (counts.get(term) || 0));
  const weights = new Map([...counts].map(([term, n]) => [term, 1 + Math.log((1 + docs.length) / (1 + n))]));
  return { docs, weights };
}

// TF-IDF cosine similarity to labelled examples, with an abstention threshold
// and a minimum lead over the next task to avoid arbitrary recommendations.
export function suggestTask(productId, text) {
  const product = products[productId];
  if (!product || !Object.hasOwn(products, productId)) return null;
  if (!models.has(productId)) models.set(productId, fit(product));
  const { docs, weights } = models.get(productId);
  const query = words(text);
  const norm = terms => Math.sqrt([...terms].reduce((sum, term) => sum + (weights.get(term) || 2) ** 2, 0));
  const queryNorm = norm(query);
  if (!queryNorm) return null;
  const scores = new Map();
  for (const { task, terms } of docs) {
    let dot = 0;
    for (const term of terms) if (query.has(term)) dot += weights.get(term) ** 2;
    const score = dot / (queryNorm * norm(terms));
    scores.set(task, Math.max(scores.get(task) || 0, score));
  }
  const [[best, first], [, second]] = [...scores].sort((a, b) => b[1] - a[1]);
  return first >= 0.22 && first - second >= 0.055 ? best : null;
}
