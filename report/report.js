'use strict';

const form = document.querySelector('#report');
const review = document.querySelector('#review');
const receipt = document.querySelector('#receipt');
const edit = document.querySelector('#edit');
const send = document.querySelector('#send');
const statusLine = document.querySelector('#status');
const mod = form.elements.namedItem('mod');
let widget;
let config;
let token;
let draft;

async function loadMods() {
  // Read the same catalogue as the home page, including new Nexus imports.
  const response = await fetch('../');
  if (!response.ok) return;
  const page = document.createElement('template');
  page.innerHTML = await response.text();
  const titles = new Set([...mod.list.options].map(option => option.value));
  const selected = new URLSearchParams(location.search).get('mod');
  for (const card of page.content.querySelectorAll('.catalogue article[id^="mod-"]')) {
    const title = card.querySelector('h2,h3,h4')?.textContent.trim();
    if (!title) continue;
    if (!titles.has(title)) {
      mod.list.append(new Option(title, title));
      titles.add(title);
    }
    if (!mod.value && card.id === 'mod-' + selected) mod.value = title;
  }
}

function show(panel) {
  for (const el of [form, review, receipt]) el.hidden = el !== panel;
  (panel === form ? mod : panel).focus({preventScroll:true});
  panel.scrollIntoView({block:'start'});
}

function loadChallenge() {
  return new Promise((resolve,reject) => {
    if (window.turnstile) return resolve();
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.onload = () => window.turnstile ? resolve() : reject();
    script.onerror = reject;
    document.head.append(script);
  });
}

function clearChallenge() {
  send.disabled = true;
  token = null;
  if (widget !== undefined) window.turnstile.remove(widget);
  widget = undefined;
}

async function startChallenge() {
  const current = draft;
  try {
    await loadChallenge();
    if (current !== draft) return;
    widget = window.turnstile.render('#challenge', {
      sitekey:config.sitekey, action:'report', size:'flexible',
      callback(value) {
        if (current !== draft) return;
        token = value;
        send.disabled = false;
      },
      'expired-callback'() { token = null; send.disabled = true; },
      'error-callback'() {
        token = null;
        send.disabled = true;
        statusLine.textContent = 'The spam check failed. Check your connection and try reviewing the report again.';
      }
    });
  } catch {
    statusLine.textContent = 'The report service is unavailable. Your text is still here. Try again later.';
  }
}

form.addEventListener('input', e => e.target.setCustomValidity(''));
form.addEventListener('submit', e => {
  e.preventDefault();
  const list = review.querySelector('dl');
  list.replaceChildren();
  draft = {};
  for (const field of form.querySelectorAll('input,select,textarea')) {
    const value = field.value.trim();
    if (field.required && value.length < field.minLength) {
      field.setCustomValidity('Enter at least ' + field.minLength + ' characters.');
      field.reportValidity();
      return;
    }
    if (!value) continue;
    draft[field.name] = value;
    if (field.hidden) continue;
    const term = document.createElement('dt');
    term.textContent = field.labels[0].firstChild.textContent.trim();
    const description = document.createElement('dd');
    description.textContent = value;
    list.append(term, description);
  }
  statusLine.textContent = '';
  show(review);
  startChallenge();
});

edit.onclick = () => {
  draft = null;
  clearChallenge();
  show(form);
};

send.onclick = async () => {
  if (send.disabled || !token || !draft) return;
  const body = JSON.stringify({...draft, token});
  send.disabled = edit.disabled = true;
  clearChallenge();
  statusLine.textContent = 'Sending…';
  try {
    const res = await fetch(config.endpoint, {
      method:'POST', headers:{'Content-Type':'application/json'}, body,
      credentials:'omit', referrerPolicy:'no-referrer', redirect:'error',
      signal:AbortSignal.timeout(30000)
    });
    if (res.status === 201) {
      const {number} = await res.json();
      if (!Number.isSafeInteger(number) || number < 1) throw Error();
      document.querySelector('#number').textContent = '#' + number;
      form.reset();
      draft = null;
      review.querySelector('dl').replaceChildren();
      show(receipt);
      return;
    }
    statusLine.textContent = ({
      400:'Check the fields and remove any unusual characters or long log entries.',
      403:'The spam check expired. Please complete it again.',
      429:'Too many attempts. Wait a minute before trying again.'
    })[res.status] || 'We couldn’t confirm delivery. Your report is still here. Try again later.';
  } catch {
    statusLine.textContent = 'We couldn’t confirm delivery. Check your connection. Your report is still here.';
  }
  edit.disabled = false;
  startChallenge();
};

async function start() {
  const options = {cache:'no-store', credentials:'omit', referrerPolicy:'no-referrer',
    redirect:'error', signal:AbortSignal.timeout(12000)};
  const res = await fetch('service.json', options);
  if (!res.ok) throw Error();
  config = await res.json();
  if (!/^https:\/\/bmr-bug-reports\.[a-z0-9-]+\.workers\.dev\/report$/.test(config.endpoint) ||
      !config.sitekey) throw Error();
  const readiness = await fetch(new URL('/ready',config.endpoint),options);
  if (readiness.status !== 204) throw Error();
  form.hidden = false;
  loadMods().catch(() => {}); // A player can always type the mod name.
}

start().catch(() => {document.querySelector('#availability').hidden = false;});
