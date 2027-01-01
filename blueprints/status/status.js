import { service } from '../service.js';

const labels = new Map(Object.entries({
  new:'Received', review:'Under review', changes:'Changes requested', approved:'Approved',
  publishing:'Publishing', partial:'Partially published', published:'Published',
  rejected:'Declined', withdrawn:'Withdrawn'
}));
const heading = document.querySelector('#review-status');
const note = document.querySelector('#review-note');
const button = document.querySelector('#submit-blueprint');

async function check() {
  const match = /^#([1-9]\d*)\.([a-f0-9]{64})$/.exec(location.hash);
  if (!match || !Number.isSafeInteger(Number(match[1]))) {
    heading.textContent = 'Open the complete private link you saved after submitting.';
    return;
  }
  const credentials = {number:Number(match[1]), receipt:match[2]};
  const config = await service();
  const response = await fetch(new URL('/blueprint/status', config.endpoint), {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(credentials),
    cache:'no-store', redirect:'error', signal:AbortSignal.timeout(12000)
  });
  if ([400, 403, 404, 410].includes(response.status)) {
    heading.textContent = 'This link is invalid or has expired.';
    return;
  }
  if (!response.ok) throw Error();
  const {status, revision, feedback} = await response.json();
  if (!labels.has(status) || !Number.isSafeInteger(revision) || revision < 1) throw Error();
  heading.textContent = '#' + credentials.number + ' · Revision ' + revision + ' · ' + labels.get(status);
  note.textContent = typeof feedback === 'string' ? feedback : '';
  if (status !== 'changes') return;

  // Reuse just the library's submission dialog. Keep other page scripts inert.
  const template = document.createElement('template');
  const library = await fetch('/', {redirect:'error'});
  template.innerHTML = await library.text();
  button.after(template.content.querySelector('dialog#submission'));
  const {enableCorrection} = await import('../submit.js');
  enableCorrection({...credentials, revision}, () => {
    button.hidden = true;
    heading.textContent = 'Correction received';
    note.textContent = 'Open your saved link again to check the new review.';
  });
  button.hidden = false;
}

window.addEventListener('hashchange', () => location.reload());
check().catch(() => {
  heading.textContent = 'Review unavailable. Try your saved link again later.';
});
