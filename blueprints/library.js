import { validateBlueprint } from './blueprint.js';
import './submit.js?v=2';

const $ = selector => document.querySelector(selector);
const dialog = $('#bp-detail');
const gallery = $('#bp-collections');
let noticeTimer;

function make(tag, cls = '', text = '') {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  return node;
}

function icon(path) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const line = document.createElementNS(svg.namespaceURI, 'path');
  line.setAttribute('d', path);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.append(line);
  return svg;
}

function show(title, ...body) {
  $('#bp-heading').textContent = title;
  $('#bp-body').replaceChildren(...body);
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

dialog.querySelector('.close').onclick = () => dialog.close();
$('#bp-guide').onclick = () => show('Paste a blueprint', $('#bp-instructions').content.cloneNode(true));

function copyButton(item) {
  const button = make('button', 'copy');
  button.setAttribute('aria-label', 'Copy layout for ' + item.title);
  const idle = () => button.replaceChildren(icon('M8 5H5v16h14V5h-3M8 3h8v5H8zM9 12h6m-6 4h4'), 'Copy layout');
  idle();
  let timer;
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(item.raw);
    } catch {
      const box = make('textarea');
      box.readOnly = true;
      box.rows = 9;
      box.value = item.raw;
      box.setAttribute('aria-label', 'Selected Map Editor JSON');
      show('Copy ' + item.title, make('p', '', 'Press Ctrl+C to copy the selected text. In Map Editor, point at the terrain and press Ctrl+V.'), box);
      box.focus();
      box.select();
      return;
    }
    dialog.close();
    button.replaceChildren(icon('M4 12l5 5L20 6'), 'Copied');
    $('#bp-status').textContent = item.title + ' copied. Press Ctrl+V in Map Editor.';
    clearTimeout(timer);
    clearTimeout(noticeTimer);
    timer = setTimeout(idle, 2400);
    noticeTimer = setTimeout(() => $('#bp-status').textContent = '', 4400);
  };
  return button;
}

function preview(item, number) {
  const plate = make(number ? 'button' : 'div', 'plate');
  const image = make('img');
  image.src = item.preview;
  image.alt = item.title + ' layout, ' + item.size;
  plate.append(image);
  if (number) {
    plate.setAttribute('aria-label', 'Preview ' + item.title);
    plate.append(make('span', '', String(number).padStart(2, '0')), icon('M14 5h5v5m0-5-6 6M5 14v5h5m-5 0 6-6'));
  }
  return plate;
}

function details(item, pack) {
  const rows = make('ul');
  for (const [label, qty] of item.parts) {
    const li = make('li');
    li.append(make('span', '', label), make('b', '', '× ' + qty));
    rows.append(li);
  }
  const actions = make('div', 'bp-actions');
  const download = make('a', '', 'Download JSON');
  download.href = item.url;
  download.download = item.id + '.json';
  actions.append(copyButton(item), download);
  show(item.title + ' · ' + item.size,
    preview(item), actions, make('h3', '', 'Placement'),
    make('p', '', item.placement), make('p', '', item.tip),
    make('p', 'fine', 'By ' + pack.author + ' · Requires ' + pack.requires),
    make('h3', '', item.count + ' editable parts'), rows);
}

function card(item, pack, number) {
  const article = make('article');
  const picture = preview(item, number);
  const caption = make('div', 'bp-caption');
  const row = make('div', 'bp-row');
  row.append(make('h3', '', item.title), make('span', '', item.size));
  const actions = make('div', 'bp-actions');
  const parts = make('button', 'secondary', item.count + ' parts');
  parts.setAttribute('aria-label', item.count + ' parts and placement for ' + item.title);
  parts.onclick = picture.onclick = () => details(item, pack);
  actions.append(copyButton(item), parts);
  caption.append(row);
  if (pack.name === 'Community') caption.append(make('small', '', 'By ' + pack.author));
  caption.append(make('p', '', item.summary));
  if (pack.name === 'Community') {
    const packs = make('details', 'bp-packs');
    packs.append(make('summary', '', 'Required packs'), pack.requires);
    caption.append(packs);
  }
  caption.append(actions);
  article.append(picture, caption);
  return article;
}

async function read(url) {
  const response = await fetch(url, {signal: AbortSignal.timeout(15000)});
  if (!response.ok) throw Error('Blueprint unavailable');
  return response.text();
}

// Each submission has its own approval record. Share a grid while keeping its credit and pack list.
function gallerySections(collections) {
  const sections = [];
  const community = [];
  for (const pack of collections) {
    if (!pack.blueprints.length) continue;
    const entries = pack.name === 'Community' ? community : [];
    if (!entries.length) sections.push(entries);
    for (const item of pack.blueprints) entries.push({item, pack});
  }
  return sections;
}

async function load() {
  gallery.textContent = 'Loading blueprints…';
  try {
    const library = JSON.parse(await read('/blueprints/library.json'));
    const content = document.createDocumentFragment();
    const {key, file} = library.download || {};
    const match = /^BMR-Blueprint-Library-\d+\.\d+\.\d+-(\d+-\d+-(?:publish|withdraw))\.zip$/.exec(file);
    if (match && match[1] === key) {
      const link = make('a', '', 'Download library ZIP');
      link.href = 'https://github.com/BMR-Modding/bmr-modding.github.io/releases/download/blueprints-' + key + '/' + file;
      const offline = make('p', 'fine');
      offline.append(link, ' · Extract the ZIP and open index.html to copy layouts offline.');
      content.append(offline);
    }
    let number = 0;
    for (const entries of gallerySections(library.collections)) {
      const {pack} = entries[0];
      const community = pack.name === 'Community';
      const section = make('section');
      const heading = make('div', 'bp-label');
      const count = entries.length + (entries.length === 1 ? ' layout' : ' layouts');
      heading.append(make('h2', '', pack.name), make('span', '', community ? count : count + ' · ' + pack.author));
      const grid = make('div', 'bp-grid');
      // Load the small selections before a click to preserve clipboard activation.
      await Promise.all(entries.map(async ({item}) => {
        if (!/^[a-z0-9-]+$/.test(item.id)) throw Error('Invalid ID');
        item.url = '/blueprints/layouts/' + item.id + '.json';
        item.preview = '/blueprints/previews/' + item.id + '.webp';
        item.raw = await read(item.url);
        const layout = JSON.parse(item.raw);
        if (validateBlueprint(layout)) throw Error('Invalid clipboard format');
        item.count = Object.keys(layout.objects).length;
      }));
      for (const entry of entries) grid.append(card(entry.item, entry.pack, ++number));
      section.append(heading, grid);
      if (!community) {
        const requirements = make('p', 'requirements');
        requirements.append(make('strong', '', 'Required packs'), pack.requires);
        section.append(requirements);
      }
      content.append(section);
    }
    content.append(make('p', 'fine', 'Railroader ' + library.game + ' · Add tracks and turntables separately. Building finishes may vary by pack version.'));
    gallery.replaceChildren(content);
  } catch {
    const retry = make('button', 'secondary', 'Reload layouts');
    retry.onclick = load;
    gallery.replaceChildren(make('p', '', 'The layouts could not be loaded. Check your connection and try again.'), retry);
  }
}
load();
