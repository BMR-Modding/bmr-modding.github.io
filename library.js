'use strict';

const search = document.getElementById('search');
const cards = [...document.querySelectorAll('.library article')];
const count = document.getElementById('count');
const empty = document.querySelector('.empty');
const keywords = cards.map(card => card.textContent.toLowerCase());

function filterMods() {
  const words = search.value.toLowerCase().trim().split(/\s+/);
  let visible = 0;
  cards.forEach((card, index) => {
    card.hidden = !words.every(word => keywords[index].includes(word));
    if (!card.hidden) visible++;
  });
  count.textContent = visible + (visible === 1 ? ' mod' : ' mods');
  empty.hidden = visible !== 0;
}

search.addEventListener('input', filterMods);
document.getElementById('clear').addEventListener('click', () => {
  search.value = '';
  filterMods();
  search.focus();
});
document.addEventListener('keydown', event => {
  if (event.key !== '/' || event.ctrlKey || event.altKey || event.metaKey || event.target === search) return;
  event.preventDefault();
  search.focus();
  search.select();
});
window.addEventListener('pageshow', filterMods);
search.parentElement.hidden = false;
filterMods();
