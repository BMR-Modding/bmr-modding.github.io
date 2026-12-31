'use strict';

const search = document.getElementById('search');
const uploader = document.getElementById('uploader');
const count = document.getElementById('count');
const empty = document.querySelector('.empty');
const filters = document.querySelector('.filters');
const buttons = [...filters.querySelectorAll('button')];
const groups = document.querySelectorAll('.catalogue section, .library');
let edition = 'all';

function normalize(text) {
  return text.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

const mods = [...document.querySelectorAll('.catalogue article')].map(card => {
  const mode = card.closest('[data-edition]').dataset.edition;
  const author = card.querySelector('.uploader').textContent;
  const game = mode === 'mow' || mode === 'both' ? 'maintenance of way' : '';
  const keywords = normalize([card.id, card.textContent, card.dataset.tags, 'BMR', game].join(' '));
  return { card, mode, author, keywords };
});

const nexusIds = new Set(mods.map(({ card }) => card.id.slice(4)));

function filterMods() {
  const words = normalize(search.value).replace(/\bpre mow\b/g, 'premow').split(' ');
  let visible = 0;
  for (const { card, mode, author, keywords } of mods) {
    const matchesEdition = edition === 'all' || mode === edition ||
      (mode === 'both' && edition !== 'unknown');
    const matchesAuthor = !uploader.value || author === uploader.value;
    const matchesText = words.every(word => {
      if (nexusIds.has(word)) return card.id === 'mod-' + word;
      if (word === 'mow') return mode === 'mow' || mode === 'both';
      if (word === 'premow') return mode === 'pre' || mode === 'both';
      return keywords.includes(word);
    });
    card.hidden = !(matchesEdition && matchesAuthor && matchesText);
    if (!card.hidden) visible++;
  }
  for (const group of groups) {
    group.hidden = !group.querySelector('article:not([hidden])');
  }
  for (const button of buttons) {
    button.setAttribute('aria-pressed', String(button.dataset.filter === edition));
  }
  count.textContent = visible + (visible === 1 ? ' mod' : ' mods');
  empty.hidden = visible !== 0;
}

search.addEventListener('input', filterMods);
uploader.addEventListener('change', filterMods);
for (const button of buttons) {
  button.addEventListener('click', () => {
    edition = button.dataset.filter;
    filterMods();
  });
}
document.getElementById('clear').addEventListener('click', () => {
  search.value = '';
  uploader.value = '';
  edition = 'all';
  filterMods();
  search.focus();
});
document.addEventListener('keydown', event => {
  if (viewer.open || event.key !== '/' || event.ctrlKey || event.altKey || event.metaKey || event.target === search || event.target === uploader) return;
  event.preventDefault();
  search.focus();
  search.select();
});
window.addEventListener('pageshow', filterMods);
filterMods();
filters.hidden = false;
search.parentElement.hidden = false;

// Without dialog support, image links still open the corresponding Nexus gallery.
const viewer = document.getElementById('viewer');
const frame = viewer.querySelector('.viewer-frame');
viewer.querySelector('button').addEventListener('click', () => viewer.close());
viewer.addEventListener('click', event => {
  if (event.target === viewer) viewer.close();
});
viewer.addEventListener('close', () => frame.replaceChildren());

for (const { card } of mods) {
  const photo = card.querySelector('.photo');
  if (!photo) continue;
  const cover = photo.querySelector('img');
  function handleMissingCover() {
    if (cover.hasAttribute('srcset')) {
      cover.removeAttribute('srcset');
    } else {
      cover.hidden = true;
      photo.classList.add('unavailable');
    }
  }
  cover.addEventListener('error', handleMissingCover);
  if (cover.complete && !cover.naturalWidth) handleMissingCover();

  if (typeof viewer.showModal !== 'function') continue;
  const title = card.querySelector('h2, h3, h4').textContent;
  photo.setAttribute('aria-haspopup', 'dialog');
  photo.setAttribute('aria-label', 'Enlarge image for ' + title);
  photo.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    viewer.querySelector('h2').textContent = title;
    viewer.querySelector('.gallery-link').href = photo.href;
    const report = viewer.querySelector('.report-link');
    if (report) report.href = '../report/?mod=' + card.id.slice(4);
    const preview = cover.cloneNode();
    preview.removeAttribute('loading');
    preview.removeAttribute('srcset');
    preview.src = cover.currentSrc || cover.src;
    const full = document.createElement('img');
    full.alt = cover.alt;
    full.referrerPolicy = 'no-referrer';
    full.addEventListener('load', () => {
      if (frame.contains(preview)) frame.replaceChildren(full);
    });
    full.addEventListener('error', () => {
      if (frame.contains(preview) && preview.hidden) frame.textContent = 'Image unavailable';
    });
    frame.replaceChildren(preview);
    viewer.showModal();
    full.src = photo.dataset.full;
  });
}
