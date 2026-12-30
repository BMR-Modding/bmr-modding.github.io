'use strict';

const chapters = document.querySelector('.chapters');
const links = [...chapters.querySelectorAll('a')];
const reader = document.querySelector('.reader');
const page = reader.querySelector('.manual-page');
const image = page.querySelector('img');
const previous = document.getElementById('previous');
const next = document.getElementById('next');
const compact = window.matchMedia('(max-width: 52rem)');
let current = 1;

function showPage() {
  const match = /^#page=(\d+)$/.exec(window.location.hash);
  const number = match ? Number(match[1]) : 1;
  current = number >= 1 && number <= links.length ? number : 1;
  const selected = links[current - 1];
  links.forEach(link => {
    if (link === selected) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
  document.getElementById('page-number').textContent = 'Page ' + current + ' of ' + links.length;
  document.getElementById('page-title').textContent = selected.lastChild.textContent;
  previous.disabled = current === 1;
  next.disabled = current === links.length;
  page.href = selected.href;
  image.alt = 'Open page ' + current + ' of the Whittier Lumber Company manual in the PDF';
  image.src = 'whittier-lumber/page-' + String(current).padStart(2, '0') + '.jpg?v=0.1.34-r11';
}

function goTo(number) {
  if (number < 1 || number > links.length) return;
  window.location.hash = 'page=' + number;
  if (compact.matches) chapters.open = false;
  if (compact.matches || reader.getBoundingClientRect().top < 0) {
    reader.scrollIntoView({ block: 'start' });
  }
}

links.forEach((link, index) => {
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    goTo(index + 1);
  });
});
previous.addEventListener('click', () => goTo(current - 1));
next.addEventListener('click', () => goTo(current + 1));
window.addEventListener('hashchange', showPage);
document.addEventListener('keydown', event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  goTo(current + (event.key === 'ArrowRight' ? 1 : -1));
});

chapters.open = !compact.matches;
reader.querySelector('.page-bar').hidden = false;
showPage();
