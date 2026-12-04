const money = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });
const wholePounds = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0, minimumFractionDigits: 0 });
const imagePath = /^\/(?:assets|arts\/media)\/[\w-]+\.(?:jpe?g|png|webp)$/i;

export function priceLabel(price) {
  if (price === null) return 'Price on enquiry';
  return (Number.isInteger(price) ? wholePounds : money).format(price);
}

export function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function workLink(work) {
  return '/arts/work.html?id=' + encodeURIComponent(work.id);
}

export function enquiryLink(work) {
  return 'mailto:Dhmx.co@gmail.com?subject=' + encodeURIComponent('Dhmx Arts — ' + work.title + ' [' + work.id + ']');
}

export function artworkImage(work, thumbnail = false) {
  const image = element('img');
  image.src = thumbnail && imagePath.test(work.thumbnail) ? work.thumbnail : work.image;
  image.alt = work.imageAlt || work.title;
  image.decoding = 'async';
  if (thumbnail) image.loading = 'lazy';
  return image;
}

export async function loadWorks() {
  const response = await fetch('/data/artworks.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error('Catalogue request failed');
  const data = await response.json();
  if (!Array.isArray(data)) throw new Error('Invalid catalogue');
  return data.filter(work => work && typeof work.id === 'string' && typeof work.title === 'string'
    && imagePath.test(work.image) && typeof work.medium === 'string' && typeof work.dimensions === 'string'
    && ['available', 'sold'].includes(work.status)
    && (work.price === null || (Number.isFinite(work.price) && work.price >= 0)));
}
