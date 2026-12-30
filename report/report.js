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
const picker = document.querySelector('#files');
const selected = document.querySelector('#selected');
const reviewing = document.querySelector('#review-files');
const fileError = document.querySelector('#file-error');
const attachments = [];
const MiB = 1024 * 1024;
const totalBytes = files => files.reduce((sum,file)=>sum+file.size,0);
const size = bytes => bytes < MiB ? Math.ceil(bytes/1024)+' KiB' : (bytes/MiB).toFixed(2)+' MiB';

async function prepareFile(file) {
  const ext = file.name.match(/\.(png|jpe?g|webp|txt|log)$/i)?.[1].toLowerCase().replace('jpeg','jpg');
  if (!ext || !file.size) throw Error('Choose a nonempty PNG, JPG, WebP, LOG or TXT file.');
  if (file.size > 5*MiB) throw Error('One of these files exceeds 5 MiB. Choose a smaller file.');
  if (ext==='log' || ext==='txt') {
    let text;
    try { text = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()); }
    catch { throw Error('Save your log as UTF-8 plain text and try again.'); }
    if (!text.trim() || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(text)) throw Error('Choose a plain text log.');
    text = text.replace(/((?:[a-z]:[\\/]users|\/users|\/home)[\\/])[^\\/\r\n]+(?=[\\/]|$)/gim,'$1[user]');
    const blob = new Blob([text],{type:'text/plain'});
    if (blob.size>5*MiB) throw Error('The masked log exceeds 5 MiB. Choose a shorter excerpt.');
    return {name:file.name,blob,ext,size:blob.size};
  }
  const header = String.fromCharCode(...new Uint8Array(await file.slice(0,12).arrayBuffer()));
  const actual = header.startsWith('\x89PNG\r\n\x1a\n') ? 'png' :
    header.startsWith('\xff\xd8\xff') ? 'jpg' :
    header.startsWith('RIFF') && header.endsWith('WEBP') ? 'webp' : '';
  if (ext!==actual) throw Error(file.name+' does not match its file extension. Export it as PNG, JPEG or WebP.');
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  try { await img.decode(); }
  catch { URL.revokeObjectURL(url); throw Error('This image could not be opened. Choose another screenshot.'); }
  return {name:file.name,blob:file,ext,size:file.size,url};
}

function uploadName(file,index) {
  if (file.url) return 'screenshot-'+(index+1)+'.'+file.ext;
  if (['Player.log','Player-prev.log'].includes(file.name) &&
      !attachments.slice(0,index).some(f=>f.name===file.name)) return file.name;
  return 'log-'+(index+1)+'.'+file.ext;
}

function renderFiles(list) {
  list.replaceChildren();
  attachments.forEach((file,index)=>{
    const item = document.createElement('li');
    const title = document.createElement('strong');
    title.textContent = (list===selected ? file.name : uploadName(file,index))+' · '+size(file.size);
    item.append(title);
    if (list===selected) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label','Remove '+file.name);
      remove.onclick = ()=>{
        if (picker.disabled) return;
        if (file.url) URL.revokeObjectURL(file.url);
        attachments.splice(index,1);
        fileError.textContent = '';
        renderFiles(selected);
        picker.focus();
      };
      item.append(remove);
    }
    if (file.url) {
      const img = new Image();
      img.alt = 'Screenshot '+(index+1);
      img.src = file.url;
      item.append(img);
    } else {
      const details = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = 'Preview log';
      const pre = document.createElement('pre');
      details.ontoggle = async ()=>{
        if (details.open && !pre.textContent) pre.textContent = await file.blob.text();
      };
      details.append(summary,pre);
      item.append(details);
    }
    list.append(item);
  });
  document.querySelector('#usage').textContent = attachments.length ?
    attachments.length+' of 5 files · '+size(totalBytes(attachments))+' of 10 MiB' : '';
}

picker.onchange = async ()=>{
  const chosen = [...picker.files];
  picker.value = '';
  fileError.textContent = '';
  const next = [];
  const submit = form.querySelector('button[type=submit]');
  submit.disabled = picker.disabled = true;
  try {
    if (attachments.length+chosen.length>5) throw Error('Select up to five files in total.');
    if (totalBytes(attachments)+totalBytes(chosen)>10*MiB) throw Error('Together the files exceed 10 MiB.');
    for (const file of chosen) next.push(await prepareFile(file));
    if (totalBytes(attachments)+totalBytes(next)>10*MiB) throw Error('Together the files exceed 10 MiB.');
    attachments.push(...next);
  } catch (err) {
    for (const file of next) if (file.url) URL.revokeObjectURL(file.url);
    fileError.textContent = 'No new files added. '+err.message;
  } finally {
    submit.disabled = picker.disabled = false;
    renderFiles(selected);
  }
};

async function loadMods() {
  // Read the same catalogue as the home page, including new Nexus imports.
  const response = await fetch('../');
  if (!response.ok) return;
  const page = document.createElement('template');
  page.innerHTML = await response.text();
  const defaults = new Map([...mod.list.options].map(option => [option.value, option]));
  const editions = {mow: 'MoW', pre: 'Pre-MoW', both: 'MoW & Pre-MoW'};
  const selected = new URLSearchParams(location.search).get('mod');
  for (const card of page.content.querySelectorAll('.catalogue article[id^="mod-"]')) {
    const title = card.querySelector('h2,h3,h4')?.textContent.trim();
    const id = card.id.slice(4);
    if (!title || !/^\d+$/.test(id)) continue;
    const edition = editions[card.closest('[data-edition]')?.dataset.edition] || 'Edition unconfirmed';
    // One editable value keeps the review, GitHub issue and Discord notice in sync.
    const suffix = ' (' + edition + ' · Nexus ' + id + ')';
    const room = mod.maxLength - suffix.length;
    const name = title.length <= room ? title : title.slice(0, room - 1).replace(/[\uD800-\uDBFF]$/, '') + '…';
    const label = name + suffix;
    defaults.get(title)?.remove();
    mod.list.append(new Option(label, label));
    if (!mod.value && id === selected) mod.value = label;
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
  if (picker.disabled) return;
  const list = review.querySelector('dl');
  list.replaceChildren();
  draft = {};
  for (const field of form.querySelectorAll('input,select,textarea')) {
    if (field===picker) continue;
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
  renderFiles(reviewing);
  show(review);
  startChallenge();
});

edit.onclick = () => {
  reviewing.replaceChildren();
  draft = null;
  clearChallenge();
  show(form);
};

send.onclick = async () => {
  if (send.disabled || !token || !draft) return;
  const json = JSON.stringify({...draft, token});
  const body = attachments.length ? new FormData() : json;
  if (attachments.length) {
    body.set('report',json);
    attachments.forEach((file,index)=>body.append('file',file.blob,uploadName(file,index)));
  }
  send.disabled = edit.disabled = true;
  clearChallenge();
  statusLine.textContent = 'Sending…';
  try {
    const res = await fetch(config.endpoint, {
      method:'POST', headers:attachments.length ? {} : {'Content-Type':'application/json'}, body,
      credentials:'omit', referrerPolicy:'no-referrer', redirect:'error',
      signal:AbortSignal.timeout(attachments.length ? 120000 : 30000)
    });
    if (res.status === 201) {
      const {number} = await res.json();
      if (!Number.isSafeInteger(number) || number < 1) throw Error();
      document.querySelector('#number').textContent = '#' + number;
      form.reset();
      for (const file of attachments) if (file.url) URL.revokeObjectURL(file.url);
      attachments.length = 0;
      selected.replaceChildren();
      reviewing.replaceChildren();
      draft = null;
      review.querySelector('dl').replaceChildren();
      show(receipt);
      return;
    }
    statusLine.textContent = ({
      400:'Check your fields and file types. Use original screenshots and plain text logs.',
      413:'Choose up to five files, at most 5 MiB each and 10 MiB in total.',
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
