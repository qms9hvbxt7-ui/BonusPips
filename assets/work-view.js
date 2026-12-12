import { artworkImage, element, enquiryLink, loadWorks, priceLabel } from '/arts/gallery.js';

const root = document.querySelector('#work-view');
const message = document.querySelector('#work-message');

function presentation(work) {
  const figure = element('figure');
  const source = work.sourceImage === '/assets/dhmx-original-reference.jpg' ? work.sourceImage : null;
  const stage = element('a', 'work-stage');
  const image = artworkImage(work);
  stage.append(image);

  const caption = element('figcaption', 'work-caption');
  const controls = element('div', 'work-views');
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', 'Artwork views');
  const note = element('p', 'view-caption');
  note.setAttribute('aria-live', 'polite');
  const full = element('a', 'text-link', 'Open full-size image');
  const fullAlt = image.alt;
  const views = [{
    label: 'Full work',
    src: work.image,
    caption: work.id === 'NS-MC-001' ? 'Photograph of the drawing on paper.' : 'Full catalogue image.',
    alt: fullAlt
  }];
  if (work.detailView) {
    const { caption: detail, x, y } = work.detailView;
    views.push({
      label: 'Detail', src: source || work.image,
      caption: detail + (source ? ' Crop of the source photograph.' : ' Crop of the catalogue image.'),
      alt: detail, focalPoint: x + '% ' + y + '%'
    });
  }
  if (source) {
    views.push({ label: 'Source photo', src: source,
      caption: 'The two original portraits photographed together.',
      alt: 'The orange-haired portrait and the green-glasses portrait drawn on facing pages.' });
  }

  function showView(view) {
    stage.classList.toggle('is-detail', Boolean(view.focalPoint));
    image.style.setProperty('--detail-point', view.focalPoint || 'center');
    image.src = view.src;
    image.alt = view.alt;
    stage.href = full.href = view.src;
    stage.setAttribute('aria-label', 'Open full-size image of ' + work.title);
    note.textContent = view.caption;
    Array.from(controls.children).forEach((button, index) => {
      button.setAttribute('aria-pressed', String(views[index] === view));
    });
  }
  for (const view of views) {
    const button = element('button', '', view.label);
    button.type = 'button';
    button.addEventListener('click', () => showView(view));
    controls.append(button);
  }
  caption.append(controls, note, full);
  if (work.signatureEmbedded !== true) {
    const signature = element('img', 'signature');
    signature.src = '/assets/dhmx-artist-signature.png';
    signature.alt = 'Samuel Yakub artist signature mark';
    caption.append(signature);
  }
  showView(views[0]);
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
  const planned = work.plannedSize;
  const factsToShow = [
    ['Artist', work.artist], ['Edition', work.edition], ['Medium', work.medium],
    ['Measured size', work.measuredDimensions || 'Awaiting measurements'],
    ['Framing', work.framing || 'Awaiting confirmation']
  ];
  if (planned?.status === 'planned_outer_presentation') {
    factsToShow.push(['Planned outer size', planned.heightCm + ' cm high × ' + planned.widthCm + ' cm wide']);
  }
  for (const [label, value] of factsToShow) {
    if (!value) continue;
    const row = element('div');
    row.append(element('dt', '', label), element('dd', '', value));
    facts.append(row);
  }
  section.append(facts);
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
