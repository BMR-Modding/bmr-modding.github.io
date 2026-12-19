'use strict';

const base = document.getElementById('base');
const turn = document.getElementById('turn');
const result = document.getElementById('result');
const copy = document.getElementById('copy');
const presets = document.querySelectorAll('[data-turn]');
const warning = document.querySelector('[role="alert"]');
const statusText = document.querySelector('[role="status"]');
const dial = document.querySelector('.dial svg');
const before = document.getElementById('before');
const after = document.getElementById('after');

function angle(text) {
  const value = text.trim().replace('−', '-').replace(/°$/, '').trim().replace(',', '.');
  if (!/^[+-]?(?:[0-9]+(?:[.][0-9]*)?|[.][0-9]+)$/.test(value)) return NaN;
  const number = Number(value);
  return Math.abs(number) <= Number.MAX_SAFE_INTEGER ? number : NaN;
}

function wrap(value) {
  return ((value % 360) + 360) % 360;
}

function update() {
  const current = angle(base.value);
  const change = angle(turn.value);
  const valid = Number.isFinite(current) && Number.isFinite(change);
  const target = valid ? Number(wrap(wrap(current) + wrap(change)).toFixed(6)) % 360 : 0;
  const separator = base.value.includes(',') ? ',' : '.';
  result.value = valid ? String(target).replace('.', separator) : '—';
  base.setAttribute('aria-invalid', String(!Number.isFinite(current)));
  turn.setAttribute('aria-invalid', String(!Number.isFinite(change)));
  presets.forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.turn) === change)));
  warning.hidden = valid;
  copy.disabled = !valid;
  statusText.textContent = '';
  before.style.visibility = Number.isFinite(current) ? 'visible' : 'hidden';
  after.style.visibility = valid ? 'visible' : 'hidden';
  before.setAttribute('transform', 'rotate(' + (Number.isFinite(current) ? wrap(current) : 0) + ' 96 96)');
  after.setAttribute('transform', 'rotate(' + target + ' 96 96)');
  dial.setAttribute('aria-label', valid
    ? 'Before ' + current + ' degrees, after ' + target + ' degrees'
    : 'Heading viewed from above');
}

[base, turn].forEach(field => field.addEventListener('input', update));
presets.forEach(button => button.addEventListener('click', () => {
  turn.value = button.dataset.turn;
  update();
}));
copy.addEventListener('click', async () => {
  const value = result.value;
  try {
    await navigator.clipboard.writeText(value);
    if (value === result.value) statusText.textContent = 'Copied ' + value;
  } catch {
    if (value !== result.value) return;
    const selection = window.getSelection();
    selection?.selectAllChildren(result);
    statusText.textContent = 'Copy the highlighted value manually.';
  }
});
update();
document.querySelector('.calculator').hidden = false;
