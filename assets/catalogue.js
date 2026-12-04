import { artworkImage, element, enquiryLink, loadWorks, priceLabel, workLink } from '/arts/gallery.js';

const catalogue = document.querySelector('#art-catalogue');
const status = document.querySelector('#art-status');
const availability = document.querySelector('#availability');
const sort = document.querySelector('#sort');
const groups = [...document.querySelectorAll('[data-group]')];
const showMore = document.querySelector('#show-more');
const empty = document.querySelector('#art-empty');
const selection = ['DHMX-BECOMING-01', 'DHMX-STRONG-HERE-01', 'DHMX-INNER-CHILD-01', 'DHMX-GREEN-02', 'DHMX-INNER-CHILD-OG', 'SNACK-001'];
const pageSize = 6;
let works = [];
let group = '';
let limit = pageSize;

function card(work) {
  const article = element('article', 'art-card');
  const link = element('a', 'card-link');
  link.href = workLink(work);
  link.setAttribute('aria-label', 'View ' + work.title);
  const mat = element('div', 'art-mat');
  mat.append(artworkImage(work, true));
  const category = work.collection || 'Dhmx Arts';
  link.append(mat, element('p', 'card-meta', category), element('h3', '', work.title));

  const foot = element('div', 'card-foot');
  const price = element('span', 'card-price');
  if (work.price !== null) price.append(element('span', 'visually-hidden', 'Artist-set asking price '));
  price.append(priceLabel(work.price));
  foot.append(price);
  if (work.status === 'available') {
    const enquire = element('a', 'card-enquiry', 'Enquire');
    enquire.setAttribute('aria-label', 'Enquire about ' + work.title);
    enquire.href = enquiryLink(work);
    foot.append(enquire);
  } else {
    foot.append(element('span', 'card-meta', 'Sold'));
  }
  article.append(link, foot);
  return article;
}

function render() {
  const matching = works.filter(work => (!group || work.collection === group)
    && (!availability.value || work.status === availability.value));
  if (sort.value !== 'gallery') {
    const direction = sort.value === 'low' ? 1 : -1;
    matching.sort((a, b) => {
      if (a.price === null || b.price === null) return Number(a.price === null) - Number(b.price === null);
      return direction * (a.price - b.price);
    });
  }
  const visible = matching.slice(0, limit);
  catalogue.replaceChildren(...visible.map(card));
  status.textContent = visible.length < matching.length
    ? 'Showing ' + visible.length + ' of ' + matching.length + ' works'
    : matching.length + (matching.length === 1 ? ' work' : ' works');
  empty.hidden = matching.length > 0;
  showMore.hidden = visible.length === matching.length;
  showMore.textContent = 'Show more works (' + (matching.length - visible.length) + ')';
  groups.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.group === group)));
}

function resetPage() {
  limit = pageSize;
  render();
}
for (const button of groups) {
  button.addEventListener('click', () => {
    group = button.dataset.group;
    resetPage();
  });
}
availability.addEventListener('change', resetPage);
sort.addEventListener('change', resetPage);
showMore.addEventListener('click', () => {
  const previousLimit = limit;
  limit = works.length;
  render();
  catalogue.children[previousLimit]?.querySelector('a')?.focus();
});
document.querySelector('#reset-filters').addEventListener('click', () => {
  group = '';
  availability.value = '';
  sort.value = 'gallery';
  resetPage();
  groups[0].focus();
});

loadWorks().then(data => {
  const featured = selection.map(id => data.find(work => work.id === id)).filter(Boolean);
  works = [...featured, ...data.filter(work => !selection.includes(work.id))];
  document.querySelector('#catalogue-tools').hidden = !works.length;
  if (works.length) render();
  else status.textContent = 'There are currently no works listed. Email Dhmx.co@gmail.com for collection enquiries.';
}).catch(() => {
  status.textContent = 'The catalogue could not be loaded. Please email Dhmx.co@gmail.com for collection information.';
});
