import { artworkImage, element, enquiryLink, loadWorks, priceLabel } from '/arts/gallery.js';

const root = document.querySelector('#work-view');
const message = document.querySelector('#work-message');

function presentation(work) {
  const figure = element('figure');
  const stage = element('a', 'work-stage');
  stage.href = work.image;
  stage.setAttribute('aria-label', 'Open full-size image of ' + work.title);
  stage.append(artworkImage(work));

  const caption = element('figcaption', 'work-caption');
  const full = element('a', 'text-link', 'Open full-size image');
  full.href = work.image;
  caption.append(full);
  if (work.signatureEmbedded !== true) {
    const signature = element('img', 'signature');
    signature.src = '/assets/dhmx-artist-signature.png';
    signature.alt = 'Samuel Yakub artist signature mark';
    caption.append(signature);
  }
  figure.append(stage, caption);
  return figure;
}

function details(work) {
  const section = element('section', 'work-info');
  const category = element('p', 'eyeline');
  category.append(element('span'), work.collection || 'Dhmx Arts');
  section.append(category, element('h1', '', work.title), element('p', 'work-price', priceLabel(work.price)));
  const availability = work.status === 'sold' ? 'Sold' : 'Available to enquire';
  section.append(element('p', 'availability', work.price === null ? availability : 'Artist-set asking price · ' + availability));
  if (work.status === 'available') {
    const enquire = element('a', 'button work-enquiry', 'Enquire about this work');
    enquire.href = enquiryLink(work);
    section.append(enquire);
  }
  if (work.description) section.append(element('p', 'work-description', work.description));
  const facts = element('dl', 'work-facts');
  for (const [label, value] of [['Artist', work.artist], ['Edition', work.edition], ['Medium', work.medium], ['Dimensions', work.dimensions]]) {
    if (!value) continue;
    const row = element('div');
    row.append(element('dt', '', label), element('dd', '', value));
    facts.append(row);
  }
  section.append(facts);
  if (work.sourceImage === '/assets/dhmx-original-reference.jpg') {
    const source = element('a', 'text-link', 'View source artwork photograph');
    source.href = work.sourceImage;
    section.append(source);
  }
  section.append(element('p', 'fine', 'The online signature is a presentation mark. Physical format, signing and purchase details are confirmed on enquiry.'));
  return section;
}

loadWorks().then(works => {
  const id = new URLSearchParams(location.search).get('id');
  const work = works.find(item => item.id === id);
  if (!work) throw new Error('Unknown artwork');
  document.title = work.title + ' | Dhmx Arts | BonusPips';
  root.className = 'work-layout';
  root.replaceChildren(presentation(work), details(work));
  message.textContent = '';
}).catch(() => {
  message.textContent = 'This artwork could not be loaded. Return to the collection to choose a work or email Dhmx.co@gmail.com.';
});
