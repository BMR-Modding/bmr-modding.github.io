import { service } from './service.js';
import { validateBlueprint } from './blueprint.js';

const modal = document.querySelector('#submission');
const $ = selector => modal.querySelector(selector);
const form = $('#bp-form');
const fields = form.elements;
const layout = fields.namedItem('layout');
const check = $('#bp-check');
const initialHint = check.textContent;
const review = $('#bp-review');
const feedback = $('#bp-feedback');
const retry = $('#bp-retry');
const send = $('#send-blueprint');
const edit = $('#bp-edit');
const receipt = $('#blueprint-receipt');
const file = $('input[type=file]');
const labels = {title: 'Blueprint name', author: 'Creator credit', packs: 'Required packs', description: 'Placement notes'};
let correction, onCorrected;
export function enableCorrection(details, complete) {
  correction = details;
  onCorrected = complete;
  editing();
}

let draft, token, endpoint, widget, scriptLoad;
let generation = 0;
let posting = false;
let fileRead = 0;

function problem(text) {
  layout.setCustomValidity(text);
  check.textContent = text;
  check.dataset.error = '';
}

function validate() {
  layout.setCustomValidity('');
  delete check.dataset.error;
  check.textContent = initialHint;
  if (!layout.value.trim()) return;
  let selection;
  try {
    selection = JSON.parse(layout.value.trim());
  } catch {
    return problem('This is not valid JSON. Copy the selection again from Map Editor.');
  }
  const error = validateBlueprint(selection);
  if (error === 413) return problem('Select fewer props. The limit is 200 props and 55,000 bytes of compact JSON.');
  if (error) return problem('Select only props in Map Editor and press Ctrl+C. Check that each prop has a position, rotation and scale.');
  const props = Object.values(selection.objects);
  const count = new Set(props.map(prop => prop.identifier)).size;
  check.textContent = props.length + (props.length === 1 ? ' prop' : ' props') + ' · ' +
    count + (count === 1 ? ' distinct ID' : ' distinct IDs') + ' · Valid Map Editor selection';
  return selection;
}

layout.oninput = () => { ++fileRead; validate(); };
file.onchange = async () => {
  const selected = file.files[0];
  if (!selected) return;
  const current = ++fileRead;
  file.value = '';
  layout.value = '';
  if (selected.size > 262144 || !/\.json$/i.test(selected.name)) {
    return problem('Choose a JSON selection up to 256 KiB, or paste it directly.');
  }
  try {
    const text = new TextDecoder('utf-8', {fatal:true}).decode(await selected.arrayBuffer());
    if (fileRead !== current) return;
    layout.value = text;
    validate();
    if (!text.trim()) problem('The selected file is empty.');
  } catch {
    if (fileRead === current) problem('Cannot read this file. Paste the selection directly.');
  }
};

function show(section, heading) {
  $('#submission-heading').textContent = heading;
  for (const node of [form, review, receipt]) node.hidden = node !== section;
  modal.scrollTop = 0;
}

function clearChallenge() {
  ++generation;
  send.disabled = true;
  token = null;
  if (widget !== undefined) window.turnstile.remove(widget);
  widget = undefined;
  $('#bp-challenge').replaceChildren();
}

function message(text, error = false) {
  feedback.toggleAttribute('data-error', error);
  feedback.textContent = text;
}

function failed(text) {
  clearChallenge();
  retry.hidden = false;
  message(text, true);
}

function loadScript() {
  if (window.turnstile) return Promise.resolve();
  if (!scriptLoad) scriptLoad = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    const fail = () => {
      script.remove();
      scriptLoad = undefined;
      clearTimeout(timer);
      reject(Error('Verification unavailable'));
    };
    const timer = setTimeout(fail, 15000);
    script.onload = () => {
      clearTimeout(timer);
      if (window.turnstile) resolve();
      else fail();
    };
    script.onerror = fail;
    document.head.append(script);
  });
  return scriptLoad;
}

async function verify() {
  clearChallenge();
  const current = generation;
  retry.hidden = true;
  message('Waiting for verification…');
  try {
    const get = url => fetch(url, {cache:'no-store', redirect:'error', signal:AbortSignal.timeout(12000)});
    const config = await service();
    if ((await get(new URL('/ready', config.endpoint))).status !== 204) throw Error('Service unavailable');
    if (current !== generation) return;
    await loadScript();
    if (current !== generation) return;
    endpoint = new URL('/blueprint', config.endpoint);
    const expired = () => {
      if (current === generation && !posting) failed('Verification expired. Please verify again.');
    };
    widget = window.turnstile.render('#bp-challenge', {
      sitekey:config.sitekey, action:'blueprint',
      size:modal.clientWidth < 380 ? 'compact' : 'flexible',
      callback(value) {
        if (current !== generation || posting) return;
        token = value;
        send.disabled = false;
        message('');
      },
      'expired-callback': expired,
      'timeout-callback': expired,
      'error-callback'() {
        if (current === generation && !posting) failed('Could not verify this request. Please try again.');
        return true;
      }
    });
  } catch {
    if (current === generation) failed('Verification is unavailable. Your draft is still here. Try again later.');
  }
}

function summarize() {
  const list = document.createElement('dl');
  const props = Object.values(draft.blueprint.objects);
  const counts = new Map();
  for (const prop of props) counts.set(prop.identifier, 1 + (counts.get(prop.identifier) || 0));
  for (const [name, label] of Object.entries(labels)) {
    const term = document.createElement('dt');
    const value = document.createElement('dd');
    term.textContent = label;
    value.textContent = draft[name];
    list.append(term, value);
  }
  const details = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = 'Selection · ' + props.length + (props.length === 1 ? ' prop' : ' props');
  const parts = document.createElement('ul');
  for (const [id, count] of counts) {
    const item = document.createElement('li');
    item.textContent = count + ' × ' + id;
    parts.append(item);
  }
  details.append(summary, parts);
  $('#bp-summary').replaceChildren(list, details);
}

function editing() {
  clearChallenge();
  draft = null;
  show(form, correction ? 'Correct blueprint #' + correction.number : 'Submit a blueprint');
}

document.querySelector('#submit-blueprint').onclick = () => {
  if (!posting && !receipt.hidden) editing();
  // Hide the private fragment before loading third-party verification.
  if (correction) history.replaceState(null, '', location.pathname);
  modal.showModal();
  modal.scrollTop = 0;
};
$('.close').onclick = () => modal.close();
modal.onclose = () => { if (!posting) editing(); };
form.addEventListener('input', event => {
  if (event.target !== layout) event.target.setCustomValidity('');
});
form.onsubmit = event => {
  event.preventDefault();
  const blueprint = validate();
  if (!blueprint) {
    if (!layout.value.trim()) problem('Paste your selection or choose a file.');
    layout.reportValidity();
    return;
  }
  const entry = {blueprint, consent:fields.namedItem('consent').checked, website:fields.namedItem('website').value};
  for (const name of Object.keys(labels)) {
    const field = fields.namedItem(name);
    const value = field.value.trim();
    if (value.length < field.minLength || /<|[\x00-\x09\x0b-\x1f\x7f-\x9f\p{Cs}\u2028-\u202e\u2066-\u2069]/u.test(value)) {
      field.setCustomValidity('Enter at least ' + field.minLength + ' characters. Remove tabs, control characters and < symbols.');
      field.reportValidity();
      return;
    }
    entry[name] = value;
  }
  draft = entry;
  summarize();
  show(review, 'Review your blueprint');
  edit.focus({preventScroll:true});
  verify();
};
edit.onclick = () => { editing(); layout.focus({preventScroll:true}); };
retry.onclick = verify;

send.onclick = async () => {
  if (!token || !draft || posting) return;
  const payload = JSON.stringify({...draft, token, ...correction});
  posting = true;
  clearChallenge();
  edit.disabled = true;
  message('Sending your blueprint…');
  try {
    const res = await fetch(endpoint, {
      method:'POST', headers:{'Content-Type':'application/json'}, body:payload,
      redirect:'error', signal:AbortSignal.timeout(30000)
    });
    if (res.status !== 201) {
      const errors = {
        400:'Check your text and Map Editor selection before sending again.',
        403:'Verification failed. Please verify again.',
        409:'The review changed. Reopen your saved link to check the latest revision.',
        413:'The selection is too large. Try a smaller group of props.',
        429:'Too many submissions. Wait a minute before trying again.'
      };
      return failed(errors[res.status] || 'The submission service is unavailable. Your draft is still here.');
    }
    const {number, receipt:secret} = await res.json();
    if (!Number.isSafeInteger(number) || number < 1) throw Error('No receipt');
    if (correction) {
      if (number !== correction.number) throw Error('Unexpected reference');
      onCorrected();
      receipt.textContent = 'BMR received your correction for #' + number + '. Keep your original private link to check for updates.';
    } else {
      receipt.textContent = 'Thanks, ' + draft.author + '! BMR received blueprint #' + number + ' for private review. ';
      if (typeof secret === 'string' && /^[a-f0-9]{64}$/.test(secret)) {
        const link = document.createElement('a');
        link.href = '/blueprints/status/#' + number + '.' + secret;
        link.rel = 'noreferrer';
        link.textContent = 'Check review status';
        receipt.append('Save this private link and check back for feedback. Anyone with it can view feedback and submit requested corrections. ', link);
      } else {
        receipt.append('Keep this reference. To make corrections without a private link, submit a new blueprint.');
      }
    }
    show(receipt, correction ? 'Correction received' : 'Blueprint received');
    form.reset();
    validate();
    draft = null;
    $('#bp-summary').replaceChildren();
    if (!modal.open && !correction) modal.showModal();
  } catch {
    failed('Delivery could not be confirmed. Your draft is still here. Check with BMR before sending a second copy.');
  } finally {
    edit.disabled = false;
    posting = false;
  }
};
