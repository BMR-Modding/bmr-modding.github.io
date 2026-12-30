'use strict';

const feed = 'https://raw.githubusercontent.com/BMR-Modding/BMR-Railroader-News/main/news.json';
const categories = new Map([
  ['', ['All news']],
  ['New Mods', ['New mods', 'New mod']],
  ['Mod Updates', ['Mod updates', 'Mod update']],
  ['Official Game Updates', ['Game updates', 'Game update']],
  ['Modding & Development', ['Modding', 'Modding']],
  ['Compatibility Notices', ['Compatibility', 'Compatibility']]
]);
const sources = new Map([
  ['nexusmods.com', 'Nexus Mods'], ['railroadergame.com', 'Railroader'],
  ['steampowered.com', 'Steam'], ['steamcommunity.com', 'Steam'],
  ['github.com', 'GitHub'], ['bmr-modding.com', 'BMR Modding']
]);
const imageHosts = ['images.nexusmods.com', 'staticdelivery.nexusmods.com', 'bmr-modding.com'];
const steamImageHosts = new Set(['clan.akamai.steamstatic.com','clan.fastly.steamstatic.com','clan.cloudflare.steamstatic.com','cdn.akamai.steamstatic.com','cdn.cloudflare.steamstatic.com','cdn.fastly.steamstatic.com','steamcdn-a.akamaihd.net','shared.akamai.steamstatic.com','shared.fastly.steamstatic.com','shared.cloudflare.steamstatic.com']);
function steamImage(photo) {
  try {
    if (!photo || typeof photo.alt !== 'string' || photo.credit !== 'Image via Steam · Railroader developers') return false;
    const u = new URL(photo.url);
    return steamImageHosts.has(safeHost(photo.url)) && !u.search && !u.hash &&
      /^\/(?:images|steamcommunity\/public\/images\/clans|store_item_assets\/steam\/clans)\/[0-9]+\/[a-f0-9]{40}\.(?:jpg|jpeg|png|gif|webp)$/i.test(u.pathname);
  } catch { return false; }
}
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const baseTitle = document.title;
const find = selector => document.querySelector(selector);
const front = find('#front');
const reader = find('#reader');
const query = find('#query');
const edition = find('#edition');
const category = find('#category');
const older = find('#older');
const notice = find('.notice');
const controls = find('.news-controls');
const bar = find('.news-bar');
const size = 6;
let stories = [];
let limit = size + 1;
let lastStory;
let returnY = 0;
let currentDate = '';

// Only a local review copy contains an embedded archive and its image cache.
const preview = find('#preview-data') && JSON.parse(find('#preview-data').textContent);
const previewImageUrls = new Map();

function cachedPreviewImage(url) {
  if (previewImageUrls.has(url)) return previewImageUrls.get(url);
  const value = preview?.images?.[url];
  if (typeof value !== 'string') return undefined;
  const match = /^data:(image\/(?:png|jpeg|gif|webp|avif));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) return undefined;
  try {
    const bytes = Uint8Array.from(atob(match[2]), char => char.charCodeAt(0));
    // Create a browser-owned raster image URL instead of assigning DOM text to src.
    // Cache one URL per image for the lifetime of the local preview document.
    const imageUrl = URL.createObjectURL(new Blob([bytes], {type: match[1]}));
    previewImageUrls.set(url, imageUrl);
    return imageUrl;
  } catch {
    return undefined;
  }
}
const format = date => dateFormat.format(new Date(date + 'T00:00:00Z'));
const words = text => text.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
  .replace(/['’]/g, '').replace(/(?<!\d)\.|\.(?!\d)/g, ' ')
  .replace(/[^\p{Letter}\p{Number}.]+/gu, ' ').trim();
const versionLabel = value => /^\d/.test(value) ? 'v' + value : value;

function element(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}

function link(href, text, className) {
  const el = element('a', className, text);
  el.href = href;
  return el;
}

function day(value) {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
}

function safeHost(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.port) throw Error('Invalid URL');
  return url.hostname;
}

// Shorten standard archive labels only. Keep file names, versions and the author's notes intact.
function nexusParagraph(text) {
  return text
    .replace(/^Nexus file versions for the latest release day: /, 'Nexus files for this release · ')
    .replace(/^Nexus changelog summary: /, 'From the Nexus changelog · ')
    .replace(/ The creator identifies this mod as intended for the Railroader MoW update\. The designation does not establish testing on a specific game patch\.$/,
      ' The author targets MoW. The label alone doesn’t confirm testing on a specific patch.');
}

function readArchive(data) {
  if (data.schema_version !== 1 || !Array.isArray(data.editions)) throw Error('Unexpected archive');
  const ids = new Set();
  const dates = new Set();
  const result = [];
  const text = value => typeof value === 'string' && value.trim();
  for (const issue of data.editions) {
    if (!day(issue.date) || dates.has(issue.date) || !Array.isArray(issue.items)) throw Error('Invalid edition');
    dates.add(issue.date);
    for (const item of issue.items) {
      if (!text(item.id) || !/^[a-z0-9][a-z0-9-]{0,119}$/.test(item.id) || ids.has(item.id) ||
          !item.category || !categories.has(item.category) || !text(item.title) || !text(item.summary) ||
          !text(item.url) || !Array.isArray(item.body) || !item.body.length || !item.body.every(text) ||
          (item.date != null && !day(item.date)) || (item.creator != null && !text(item.creator)) ||
          (item.version != null && !text(item.version))) throw Error('Invalid story');
      ids.add(item.id);
      const host = safeHost(item.url);
      const steamRedirect = host === 'steamstore-a.akamaihd.net' &&
        /^\/news\/externalpost\/steam_community_announcements\/[0-9]+$/.test(new URL(item.url).pathname);
      const domain = steamRedirect ? 'steampowered.com' : [...sources.keys()].find(name => host === name || host.endsWith('.' + name));
      if (!domain) throw Error('Unknown source');
      const photo = item.image;
      const officialSteam = domain === "steampowered.com" || domain === "steamcommunity.com";
      if (photo && (!text(photo.alt) || !text(photo.credit) || !(imageHosts.includes(safeHost(photo.url)) || (officialSteam && item.category === "Official Game Updates" && steamImage(photo))))) {
        throw Error('Invalid image');
      }
      const body = domain === 'nexusmods.com' ? item.body.map(nexusParagraph) : item.body;
      const keywords = words([item.title, item.summary, item.creator, versionLabel(item.version), item.category,
        item.date, issue.date, item.url, ...body].join(' '));
      const steam_images = officialSteam && item.category === "Official Game Updates" && Array.isArray(item.steam_images) ? item.steam_images.filter(steamImage).slice(0,12) : [];
      result.push({ ...item, body, steam_images, edition: issue.date, source: sources.get(domain), keywords });
    }
  }
  return result.sort((a, b) => b.edition.localeCompare(a.edition));
}

function showNotice(heading, description, action, callback) {
  notice.querySelector('h2').textContent = heading;
  notice.querySelector('p').textContent = description;
  const button = notice.querySelector('button');
  button.hidden = !action;
  button.textContent = action || '';
  button.onclick = callback || null;
  notice.hidden = false;
}

function storyLink(story, label, style) {
  const anchor = link('#story=' + story.id, label, style);
  anchor.addEventListener('click', event => {
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      lastStory = anchor;
      returnY = window.scrollY;
    }
  });
  return anchor;
}

function photoFor(story, lazy = false) {
  const img = element('img');
  if (lazy) img.loading = 'lazy';
  img.referrerPolicy = 'no-referrer';
  const photo = story.image;
  const fallback = 'https://bmr-modding.com/assets/bear-mountain-railway.jpg';
  const url = photo?.url || fallback;
  img.alt = photo?.alt || 'Bear Mountain Railway locomotives in the yard';
  img.addEventListener('error', () => {
    if (img.closest('figure')) {
      img.closest('figure').hidden = true;
    } else {
      img.alt = 'Bear Mountain Railway locomotives in the yard';
      img.src = cachedPreviewImage(fallback) || '../assets/bear-mountain-railway.jpg';
    }
  }, {once: true});
  img.src = cachedPreviewImage(url) || photo?.url || '../assets/bear-mountain-railway.jpg';
  return img;
}

function metadata(story, detail = false) {
  const line = element('div', 'story-type');
  const date = element('time');
  date.dateTime = story.edition;
  if (detail) date.append(link('#edition=' + story.edition, format(story.edition) + ' edition'));
  else date.textContent = format(story.edition);
  line.append(element('span', 'kicker', categories.get(story.category)[1]), date);
  return line;
}

function byline(story) {
  const line = element('div', 'byline');
  if (story.creator) line.append(element('span', '', story.creator));
  if (story.version) line.append(element('span', 'version', versionLabel(story.version)));
  return line;
}

function sourceLink(story, style) {
  const anchor = link(story.url, story.source + ' ↗', style);
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  anchor.setAttribute('aria-label', 'Source on ' + story.source + ' (opens in a new tab)');
  return anchor;
}

function card(story, featured = false) {
  const article = element('article', featured ? 'feature' : '');
  const picture = storyLink(story, '', 'picture');
  picture.tabIndex = -1;
  picture.setAttribute('aria-hidden', 'true');
  picture.append(photoFor(story, !featured));
  const text = featured ? element('div', 'intro') : article;
  article.append(picture);
  const heading = element(featured ? 'h2' : 'h3', 'headline');
  heading.append(storyLink(story, story.title));
  text.append(metadata(story), heading, byline(story), element('p', 'summary', story.summary));
  const read = storyLink(story, 'Read story', featured ? 'download' : 'read-link');
  read.setAttribute('aria-label', 'Read story about ' + story.title);
  const arrow = element('span', 'arrow', '→');
  arrow.setAttribute('aria-hidden', 'true');
  read.append(arrow);
  if (featured) {
    const actions = element('div', 'story-links');
    actions.append(read, sourceLink(story));
    text.append(actions);
    article.append(text);
  } else {
    text.append(read);
  }
  return article;
}

function clearFilters() {
  query.value = '';
  category.value = '';
  if (location.hash) location.hash = '';
  else renderList();
  query.focus();
}

function renderList(append = false) {
  if (!stories.length) return;
  const terms = words(query.value).split(' ');
  const results = stories.filter(story =>
    (!edition.value || story.edition === edition.value) &&
    (!category.value || story.category === category.value) &&
    terms.every(word => story.keywords.includes(word)));
  const count = results.length;
  find('#result-count').textContent = count + (count === 1 ? ' story' : ' stories');
  for (const topic of find('.topics').children) {
    topic.setAttribute('aria-pressed', String(topic.value === category.value));
  }
  const grid = find('.stories');
  if (!append) {
    limit = size + 1;
    notice.hidden = true;
    find('#lead').replaceChildren();
    grid.replaceChildren();
    if (count) find('#lead').append(card(results[0], true));
    else showNotice('No matching stories', 'Try a different edition, category or search term.', 'Clear filters', clearFilters);
  } else limit += size;
  const next = grid.childElementCount;
  for (const item of results.slice(1 + next, limit)) grid.append(card(item));
  find('#more').hidden = count < 2;
  older.hidden = limit >= count;
  if (append) grid.children[next]?.querySelector('h3 a').focus();
}

function showStory(story) {
  front.hidden = true;
  reader.hidden = false;
  document.title = story.title + ' | Railroader News';
  const tools = element('div', 'reader-tools');
  const back = link(currentDate ? '#edition=' + currentDate : '#', '← Back to news');
  if (lastStory) back.onclick = event => {
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey) {
      event.preventDefault();
      history.back();
    }
  };
  tools.append(back);
  if (preview) tools.append(element('span', 'preview-label', 'Preview'));
  else {
    const copy = element('button', '', 'Copy story link');
    copy.setAttribute('aria-live', 'polite');
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(location.href);
        copy.textContent = 'Link copied';
      } catch {
        const field = element('input', 'link-fallback');
        field.readOnly = true;
        field.value = location.href;
        field.setAttribute('aria-label', 'Copy this story link');
        copy.replaceWith(field);
        field.select();
      }
    };
    tools.append(copy);
  }
  const article = element('article');
  const title = element('h1', 'headline', story.title);
  title.tabIndex = -1;
  article.append(metadata(story, true), title, byline(story));
  if (story.image) {
    const figure = element('figure');
    figure.append(photoFor(story), element('figcaption', '', story.image.credit));
    article.append(figure);
  }
  const body = element('div', 'prose');
  body.append(element('p', 'summary', story.summary));
  for (const p of story.body) body.append(element('p', '', p));
  for (const photo of story.steam_images || []) {
    if (photo.url === story.image?.url) continue;
    const figure = element('figure');
    figure.append(photoFor({...story, image: photo}, true), element('figcaption', '', photo.credit));
    body.append(figure);
  }
  const links = element('div', 'story-links');
  links.append(sourceLink(story, 'download'), link('#edition=' + story.edition, 'Read the full edition →'));
  if (story.date) body.append(element('p', 'kicker', 'Source dated ' + format(story.date)));
  body.append(links);
  article.append(body);
  article.addEventListener('click', event => {
    if (event.target.closest('a[href^="#edition="]')) lastStory = null;
  });
  reader.replaceChildren(tools, article);
  window.scrollTo(0, 0);
  title.focus({preventScroll: true});
}

function route() {
  if (!stories.length) return;
  const params = new URLSearchParams(location.hash.slice(1));
  const story = stories.find(item => item.id === params.get('story'));
  if (story) return showStory(story);
  const leavingStory = !reader.hidden;
  const date = params.get('edition') || '';
  reader.hidden = true;
  front.hidden = false;
  document.title = baseTitle;
  if (params.has('story') || (date && !stories.some(row => row.edition === date))) {
    controls.hidden = bar.hidden = find('#more').hidden = true;
    find('#lead').replaceChildren();
    showNotice('Story or edition not found', 'Check the link or search the archive.', 'All news', clearFilters);
    lastStory = null;
    return;
  }
  controls.hidden = bar.hidden = false;
  const restore = leavingStory && lastStory?.isConnected && date === currentDate;
  if (restore) {
    lastStory.focus({preventScroll: true});
    window.scrollTo(0, returnY);
  } else {
    if (leavingStory) {
      query.value = category.value = '';
      window.scrollTo(0, 0);
    }
    currentDate = edition.value = date;
    renderList();
  }
  lastStory = null;
  if (date) document.title = format(date) + ' | Railroader News';
}

async function load() {
  showNotice('Loading news…', '');
  try {
    let data = preview?.archive;
    if (!data) {
      const response = await fetch(feed, {credentials: 'omit', signal: AbortSignal.timeout(12000)});
      if (!response.ok) throw Error('Archive unavailable');
      data = await response.json();
    }
    stories = readArchive(data);
  } catch {
    showNotice('We couldn’t load the news archive', 'Check your connection and try again.', 'Try again', load);
    return;
  }
  if (!stories.length) {
    showNotice('No editions yet', '');
    return;
  }
  for (const date of new Set(stories.map(item => item.edition))) edition.add(new Option(format(date), date));
  for (const [value, [label]] of categories) {
    if (value && !stories.some(story => story.category === value)) continue;
    const button = element('button', '', label);
    button.value = value;
    button.onclick = () => { category.value = value; renderList(); };
    find('.topics').append(button);
    category.add(new Option(label, value));
  }
  category.onchange = () => renderList();
  query.oninput = () => renderList();
  older.onclick = () => renderList(true);
  edition.onchange = () => { location.hash = edition.value ? 'edition=' + edition.value : ''; };
  document.addEventListener('keydown', event => {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || front.hidden ||
        controls.hidden || event.target.matches('input,select,textarea')) return;
    event.preventDefault();
    query.focus();
    query.select();
  });
  window.addEventListener('hashchange', route);
  route();
}

if (preview) find('.preview-label').hidden = false;
load();
