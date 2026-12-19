'use strict';

const search = document.getElementById('search');
const uploader = document.getElementById('uploader');
const count = document.getElementById('count');
const empty = document.querySelector('.empty');
const filters = document.querySelector('.filters');
const buttons = [...filters.querySelectorAll('button')];
const groups = document.querySelectorAll('.catalogue section, .library, .listing');
let edition = 'all';

function normalize(text) {
  return text.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

const mods = [...document.querySelectorAll('.catalogue article')].map(card => {
  const mode = card.closest('[data-edition]').dataset.edition;
  const author = card.querySelector('.uploader').textContent;
  const game = mode === 'pre' ? '' : 'maintenance of way';
  const keywords = normalize([card.id, card.textContent, card.dataset.tags, 'BMR', game].join(' '));
  return { card, mode, author, keywords };
});

const nexusIds = new Set(mods.map(({ card }) => card.id.slice(4)));

function filterMods() {
  const words = normalize(search.value).replace(/\bpre mow\b/g, 'premow').split(' ');
  let visible = 0;
  for (const { card, mode, author, keywords } of mods) {
    const matchesEdition = edition === 'all' || mode === 'both' || mode === edition;
    const matchesAuthor = !uploader.value || author === uploader.value;
    const matchesText = words.every(word => {
      if (nexusIds.has(word)) return card.id === 'mod-' + word;
      if (word === 'mow') return mode !== 'pre';
      if (word === 'premow') return mode !== 'mow';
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
  if (event.key !== '/' || event.ctrlKey || event.altKey || event.metaKey || event.target === search || event.target === uploader) return;
  event.preventDefault();
  search.focus();
  search.select();
});
window.addEventListener('pageshow', filterMods);
filterMods();
filters.hidden = false;
search.parentElement.hidden = false;
