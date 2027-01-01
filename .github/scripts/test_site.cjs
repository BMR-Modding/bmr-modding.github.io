'use strict';

// Run with node --test .github/scripts/test_site.cjs and Playwright Chromium.
// All requests are served from the checkout or intercepted before leaving the browser.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '../..');
const site = 'https://bmr.test';
const archive = { schema_version: 1, editions: [{ date: '2026-12-30', items: [{
  id: 'sample', title: 'Test article', category: 'New Mods', summary: 'Test summary',
  url: 'https://www.nexusmods.com/railroader/mods/2073', body: ['Article text.']
}] }] };
let browser;
before(async () => { browser = await chromium.launch({executablePath: process.env.BMR_TEST_BROWSER}); });
after(async () => { await browser?.close(); });

async function open(t, route, reports = []) {
  const page = await browser.newPage({viewport: {width: 390, height: 844}});
  t.after(() => page.close());
  page.setDefaultTimeout(5000);
  // Never write test layouts to the player's system clipboard.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {value: {
      async writeText(text) {
        if (window.blockClipboard) throw new DOMException('Blocked', 'NotAllowedError');
        window.copiedText = text;
      }
    }});
  });
  await page.route('**/*', request => {
    const url = new URL(request.request().url());
    if (url.hostname === 'raw.githubusercontent.com') {
      return request.fulfill({headers: {'Access-Control-Allow-Origin': site}, json: archive});
    }
    if (url.hostname === 'challenges.cloudflare.com') {
      return request.fulfill({contentType: 'application/javascript',
        body: 'window.turnstile = {render(el, o) { window.testAction = o.action; o.callback("test"); return "mock"; }, remove() {}};'});
    }
    if (url.hostname.endsWith('.workers.dev')) {
      const headers = {'Access-Control-Allow-Origin': site, 'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Methods': 'POST'};
      if (request.request().method() !== 'POST') return request.fulfill({headers, status: 204});
      reports.push(request.request().postDataJSON());
      return request.fulfill({headers, status: 201, json: {number: 42}});
    }
    if (url.origin !== site) return request.abort();
    const file = url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname;
    return request.fulfill({path: path.join(root, file)}).catch(() => request.abort());
  });
  await page.goto(site + route);
  return page;
}

for (const [route, visible] of [
  ['/#assets', '#asset-view'],
  ['/guide/#map-04-b', '#map-04 .view-links [aria-current]'],
  ['/manuals/#page=5', 'section[id="page=5"]'],
  ['/manuals/reader.html#page=9', '.manual-page[href$="#page=9"]'],
  ['/railroader-news/#story=sample', '#reader article'],
  ['/railroader-news/#edition=2026-12-30', '#lead a']
]) {
  test('Skip to content preserves ' + route, async t => {
    const page = await open(t, route);
    await page.locator(visible).first().waitFor();
    await page.focus('.skip');
    await page.keyboard.press('Enter');
    assert.equal(page.url(), site + route);
    assert.ok(await page.locator(visible).first().isVisible());
    assert.equal(await page.evaluate(() => document.activeElement.id),
      route === '/#assets' ? 'asset-view' : 'content');
    await page.keyboard.press('Tab');
    assert.ok(await page.evaluate(() => {
      const active = document.activeElement;
      if (active.id === 'asset-view') return !!active.contentDocument.querySelector(':focus');
      return active.closest('main') && active.matches('a, button, input, select');
    }));
  });
}

for (const [id, edition, edit] of [['2073', 'MoW'], ['1728', 'Pre-MoW'], ['1728', 'Pre-MoW', true]]) {
  test(edit ? 'Editing a prefill removes the old release' : 'A report retains the selected release ' + id, async t => {
    const reports = [];
    const page = await open(t, '/report/?mod=' + id, reports);
    const playerMod = page.locator('input[name=mod]');
    await page.waitForFunction(() => document.querySelector('input[name=mod]').value);
    const label = 'Whittier Central (' + edition + ' · Nexus ' + id + ')';
    assert.equal(await playerMod.inputValue(), label);
    const options = await page.locator('#mods option').evaluateAll(nodes => nodes.map(n => n.value));
    assert.equal(options.filter(o => o.startsWith('Whittier Central (')).length, 2);
    assert.ok(options.every(o => o.length <= 90));
    await page.fill('[name=summary]', 'Test summary');
    await page.fill('[name=actual]', 'Fictional test report');
    await page.click('form button[type=submit]');
    assert.ok((await page.innerText('#review')).includes(label));
    if (edit) {
      await page.click('#edit');
      await playerMod.fill('My custom pack');
      await page.click('form button[type=submit]');
    }
    await page.click('#send');
    await page.waitForSelector('#receipt');
    assert.equal(reports.length, 1);
    assert.equal(reports[0].mod, edit ? 'My custom pack' : label);
  });
}

for (const route of ['/', '/manuals/', '/manuals/reader.html']) {
  test('The home link includes the visible brand in its accessible name on ' + route, async t => {
    const page = await open(t, route);
    const home = page.getByRole('link', {name: /Bear Mountain Railway/}).and(page.locator('a.brand'));
    assert.equal(await home.count(), 1);
    assert.equal(await home.evaluate(a => a.href), site + '/');
  });
}

test('A failed map has a PDF and can be retried without losing the selected panel', async t => {
  const page = await open(t, '/guide/#map-04-b');
  const viewer = page.locator('#map-04 .viewer');
  const png = await page.locator('#map-04 .original').evaluate(link => link.href);
  const pdf = await page.locator('#map-04 .download').evaluate(link => link.href);
  await page.route(png, r => r.abort(), {times: 1});
  await page.reload();
  await viewer.locator('.map-error').waitFor();
  assert.equal(await viewer.locator('.map-error a').evaluate(link => link.href), pdf);
  assert.equal(await viewer.locator('.view-links').isVisible(), false);
  await viewer.getByRole('button', {name: 'Retry map'}).click();
  await viewer.locator('.map-window').waitFor();
  assert.equal(await viewer.locator('.view-links [aria-current]').getAttribute('href'), '#map-04-b');
});

test('Printing a zoomed map restores the full sheet width', async t => {
  const page = await open(t, '/guide/#map-04-b');
  const viewer = page.locator('#map-04 .viewer');
  const width = () => viewer.locator('.map-frame').evaluate(frame => frame.offsetWidth / frame.parentElement.clientWidth);
  await viewer.getByRole('button', {name: 'Zoom in'}).click({clickCount: 2});
  assert.ok(await width() > 1.9);
  await page.emulateMedia({media: 'print'});
  assert.ok(Math.abs(await width() - 1) < 0.01);
});

for (const colorScheme of ['light', 'dark']) {
  test('Catalogue selections stay highlighted on hover in ' + colorScheme + ' mode', async t => {
    const page = await open(t, '/catalogue/');
    await page.setViewportSize({width: 1440, height: 960});
    await page.emulateMedia({colorScheme});
    await page.addStyleTag({content: 'button { transition: none !important }'});
    const changed = [];
    for (const selector of ['#pager [aria-current=page]', '#themes [aria-pressed=true]', '.angle-picker [aria-pressed=true]']) {
      if (selector.startsWith('.angle-picker')) await page.locator('button[data-open]').first().click();
      const selected = page.locator(selector);
      const background = () => selected.evaluate(el => getComputedStyle(el).backgroundColor);
      const before = await background();
      await selected.hover();
      if (await background() !== before) changed.push(selector);
    }
    assert.deepEqual(changed, []);
  });
}

test('Portal shows the eight public destinations in a responsive grid', async t => {
  const page = await open(t, '/');
  assert.equal(await page.getByRole('heading', {level: 1}).count(), 1);
  assert.equal(await page.locator('.catalogue article').count(), 0);
  const cards = page.locator('#portal-links a.portal-card');
  const targets = ['/mods/', '/#assets', '/railroader-news/', '/guide/', '/tools/',
    '/manuals/', '/report/', 'https://discord.gg/bmr-modding'];
  assert.deepEqual(await cards.evaluateAll(links => links.map(a => a.href)), targets.map(url => new URL(url, site).href));
  for (const [width, columns] of [[320, 1], [390, 1], [768, 2], [1440, 4]]) {
    await page.setViewportSize({width, height: 844});
    const layout = await cards.evaluateAll(links => ({
      columns: new Set(links.map(link => link.offsetLeft)).size,
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      firstCardVisible: links[0].getBoundingClientRect().top < window.innerHeight
    }));
    assert.deepEqual(layout, {columns, overflow: false, firstCardVisible: true}, width + 'px');
  }
});

test('Readers can open the full team greeting and collapse it again', async t => {
  const page = await open(t, '/');
  const greeting = page.locator('.team-message details');
  const summary = greeting.locator('summary');
  const signature = greeting.getByText('The BMR Modding Team', {exact: true});
  assert.ok(await summary.isVisible());
  assert.equal(await signature.isVisible(), false);
  await summary.click();
  assert.ok(await signature.isVisible());
  assert.ok(await greeting.getByText(/worked five minutes ago/).isVisible());
  await summary.click();
  assert.equal(await signature.isVisible(), false);
});

test('Mobile navigation puts Report a bug beside Discord', async t => {
  const page = await open(t, '/');
  const nav = page.locator('header nav');
  const report = nav.getByRole('link', {name: /^Report a bug/i});
  const discord = nav.locator('.discord');
  assert.equal(await report.evaluate(a => a.href), site + '/report/');
  for (const width of [320, 390, 580, 768]) {
    await page.setViewportSize({width, height: 844});
    const a = await report.boundingBox();
    const b = await discord.boundingBox();
    assert.ok(a && b && a.y < b.y + b.height && b.y < a.y + a.height, width + 'px');
  }
});

test('The portal Mods card opens a searchable catalogue', async t => {
  const page = await open(t, '/');
  await page.locator('#portal-links a[href="./mods/"]').click();
  await page.waitForURL(site + '/mods/');
  await page.locator('#search').fill('2073');
  assert.equal(await page.locator('#count').innerText(), '1 mod');
  assert.equal(await page.locator('.catalogue article:visible').count(), 1);
  assert.ok(await page.locator('#mod-2073').isVisible());
  assert.equal(await page.locator('.brand').evaluate(a => a.href), site + '/');
});

test('Old mod anchors open the matching mod on its new page', async t => {
  const page = await open(t, '/#mod-2073');
  await page.waitForURL(site + '/mods/#mod-2073');
  assert.ok(await page.locator('#mod-2073').isVisible());
});

test('Asset navigation preserves the embedded catalogue and returns home', async t => {
  const page = await open(t, '/');
  await page.locator('#portal-links a[data-assets-link]').click();
  await page.locator('#asset-view').waitFor();
  assert.equal(page.url(), site + '/#assets');
  assert.equal(await page.locator('#portal-links').isVisible(), false);
  await page.locator('.brand').click();
  await page.locator('#portal-links').waitFor();
  assert.equal(await page.locator('#asset-view').isVisible(), false);
});

test('Keyboard entry from Assets puts the next Tab inside the catalogue, and Back restores the portal', async t => {
  const page = await open(t, '/');
  const card = page.locator('#portal-links a[data-assets-link]');
  await card.press('Enter');
  const frame = page.frameLocator('#asset-view');
  await frame.locator('button[data-open]').first().waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'asset-view');
  await page.keyboard.press('Tab');
  assert.ok(await frame.locator('body :focus').isVisible());
  await page.goBack();
  await card.waitFor();
  assert.equal(page.url(), site + '/');
  assert.ok(await card.evaluate(node => node === document.activeElement));
});

test('Assets links still open the standalone catalogue when its navigation script fails', async t => {
  const page = await open(t, '/');
  const links = page.locator('a[data-assets-link]');
  const hrefs = () => links.evaluateAll(nodes => nodes.map(a => a.href));
  assert.deepEqual(await hrefs(), [site + '/#assets', site + '/#assets']);
  await page.route('**/assets-view.js*', r => r.abort());
  await page.reload();
  assert.deepEqual(await hrefs(), [site + '/catalogue/', site + '/catalogue/']);
  await page.locator('nav a[data-assets-link]').click();
  await page.locator('button[data-open]').first().waitFor();
});

test('A slow embedded catalogue offers the same prop on its standalone page', async t => {
  const page = await open(t, '/');
  await page.route('**/catalogue/?embed=1', request => request.abort());
  await page.clock.install();
  await page.goto(site + '/#assets/prop=bmr%2Fwl-brick-office-9m');
  await page.locator('#asset-view').waitFor();
  await page.clock.fastForward(8100);
  const fallback = page.getByRole('link', {name: /Catalogue slow to load/});
  assert.equal(await fallback.evaluate(a => a.href), site + '/catalogue/#prop=bmr%2Fwl-brick-office-9m');
  await fallback.click();
  await page.locator('#detail[open]').waitFor();
  assert.equal(await page.locator('#objectName').innerText(), 'Brick Office');
});

test('Mods navigation from the report page points to the separate catalogue', async t => {
  const page = await open(t, '/report/');
  assert.equal(await page.getByRole('navigation').getByRole('link', {name:'Mods', exact:true}).evaluate(a => a.href), site + '/mods/');
});

test('The mod image viewer keeps the report link on the correct release', async t => {
  const page = await open(t, '/mods/#mod-2073');
  await page.locator('#mod-2073 .photo').click();
  await page.locator('#viewer[open]').waitFor();
  assert.equal(await page.locator('.report-link').evaluate(a => a.href), site + '/report/?mod=2073');
});

test('An embedded asset deep link still selects the specified prop', async t => {
  const page = await open(t, '/#assets/prop=bmr%2Fwl-brick-office-9m');
  const dialog = page.frameLocator('#asset-view').locator('#detail[open]');
  await dialog.waitFor();
  assert.match(await dialog.locator('#objectName').innerText(), /Brick Office/i);
  assert.equal(page.url(), site + '/#assets/prop=bmr%2Fwl-brick-office-9m');
});

test('Each portal card has a dedicated, loadable illustration', async t => {
  const page = await open(t, '/');
  const cards = page.locator('#portal-links .portal-card');
  const illustrations = new Set();
  for (let i = 0; i < await cards.count(); i++) {
    const img = cards.nth(i).locator('img');
    await img.scrollIntoViewIfNeeded();
    await img.waitFor();
    // A single atlas may supply multiple illustrations through distinct crop positions.
    illustrations.add(await img.evaluate(async node => {
      await node.decode();
      const rect = node.getBoundingClientRect();
      const parent = node.parentElement.getBoundingClientRect();
      return [node.currentSrc, getComputedStyle(node).objectPosition,
        Math.round(rect.left - parent.left), Math.round(rect.top - parent.top)].join(' ');
    }));
  }
  assert.equal(illustrations.size, 8);
});

const blueprintsPath = '/#assets/blueprints';
const plans = require('../../blueprints/library.json').collections.flatMap(group => group.blueprints);
const layout = id => require(path.join(root, 'blueprints/layouts', id + '.json'));

test('Assets switches between the catalogue and blueprints on a small screen', async t => {
  const page = await open(t, '/#assets');
  await page.setViewportSize({width: 320, height: 760});
  await page.locator('#blueprints-link').click();
  await page.waitForURL(site + blueprintsPath);
  const gallery = page.locator('main#blueprints');
  await gallery.locator('article').first().waitFor();
  assert.equal(await page.locator('#asset-view').isVisible(), false);
  assert.equal(await page.locator('#blueprints-link').getAttribute('aria-current'), 'page');
  await page.locator('.skip').press('Enter');
  assert.ok(await gallery.evaluate(node => node === document.activeElement));
  assert.equal(page.url(), site + blueprintsPath);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await gallery.locator('article .plate').first().click();
  const details = page.locator('dialog[open]');
  await details.waitFor();
  assert.ok((await details.innerText()).includes(plans[0].placement));
  assert.ok(await details.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await page.keyboard.press('Escape');
  await page.locator('#catalogue-link').click();
  await page.locator('#asset-view').waitFor();
  assert.equal(await gallery.isVisible(), false);
  await page.goBack();
  await gallery.waitFor();
  assert.equal(page.url(), site + blueprintsPath);
});

test('Community shares one grid but each card keeps its own credit and required packs', async t => {
  const page = await open(t, '/#assets');
  const official = require('../../blueprints/library.json').collections[0];
  const submission = (item, author, requires) => ({
    name: 'Community', author, requires, blueprints: [item]
  });
  const collections = [
    {...official, blueprints: [plans[0]]},
    submission(plans[1], 'Mira', 'Depot Kit 1.2'),
    {...official, name: 'Engine service', blueprints: [plans[2]]},
    submission(plans[3], 'Sam', 'Roundhouse Kit 2.0')
  ];
  await page.route('**/blueprints/library.json', r => r.fulfill({json: {game: '0.6.3', collections}}));
  await page.locator('#blueprints-link').click();
  const gallery = page.locator('#bp-collections');
  await gallery.locator('article').first().waitFor();
  assert.deepEqual(await gallery.locator('h2').allTextContents(), [official.name, 'Community', 'Engine service']);
  const community = gallery.locator('section').filter({has: page.getByRole('heading', {name: 'Community', exact: true})});
  assert.equal(await community.locator('.bp-grid').count(), 1);
  assert.match(await community.locator('.bp-label').innerText(), /2 layouts/);
  assert.equal(await community.locator('article').count(), 2);
  for (const [i, group] of [collections[1], collections[3]].entries()) {
    const card = community.locator('article').nth(i);
    assert.equal(await card.locator('h3').textContent(), group.blueprints[0].title);
    assert.ok((await card.innerText()).includes(group.author));
    await card.getByText('Required packs', {exact: true}).click();
    assert.ok((await card.innerText()).includes(group.requires));
    await card.locator('.plate').click();
    const details = await page.locator('#bp-detail').innerText();
    assert.ok(details.includes(group.author) && details.includes(group.requires));
    await page.keyboard.press('Escape');
  }
});

test('Only link to a matching Blueprint Library ZIP on the website repository', async t => {
  const page = await open(t, '/#assets');
  const file = 'BMR-Blueprint-Library-0.1.0-12-1-publish.zip';
  const download = {key: '12-1-publish', file};
  await page.route('**/blueprints/library.json', route => route.fulfill({
    json: {...require('../../blueprints/library.json'), download}
  }));
  await page.locator('#blueprints-link').click();
  await page.locator('#blueprints article').first().waitFor();
  const link = page.getByRole('link', {name: 'Download library ZIP'});
  assert.equal(await link.count(), 1);
  assert.equal(await link.getAttribute('href'),
    'https://github.com/BMR-Modding/bmr-modding.github.io/releases/download/blueprints-12-1-publish/' + file);
  download.key = '12-1-withdraw';
  await page.reload();
  await page.locator('#blueprints article').first().waitFor();
  assert.equal(await link.count(), 0);
});

test('Each blueprint preview loads and copies the matching native Map Editor selection', async t => {
  const page = await open(t, blueprintsPath);
  await page.setViewportSize({width: 1440, height: 900});
  const cards = page.locator('#blueprints article');
  await cards.nth(plans.length - 1).waitFor();
  assert.equal(await cards.count(), plans.length);
  for (const [i, plan] of plans.entries()) {
    const card = cards.nth(i);
    const expected = layout(plan.id);
    assert.equal(Object.keys(expected.objects).length, plan.parts.reduce((n, [, qty]) => n + qty, 0));
    assert.ok((await card.innerText()).includes(plan.title));
    await card.scrollIntoViewIfNeeded();
    await card.locator('.plate img').evaluate(img => img.decode());
    await page.evaluate(() => { window.copiedText = null; });
    await card.locator('button.copy').click();
    await page.waitForFunction(() => !!window.copiedText);
    assert.deepEqual(JSON.parse(await page.evaluate(() => window.copiedText)), expected, plan.id);
  }
});

test('Blocked clipboard access leaves all the layout text selected for manual copying', async t => {
  const page = await open(t, blueprintsPath);
  await page.evaluate(() => { window.blockClipboard = true; });
  await page.locator('#blueprints article button.copy').first().click();
  const fallback = page.locator('dialog[open] textarea[readonly]');
  await fallback.waitFor();
  assert.deepEqual(JSON.parse(await fallback.inputValue()), layout(plans[0].id));
  assert.ok(await fallback.evaluate(el => document.activeElement === el &&
    el.selectionStart === 0 && el.selectionEnd === el.value.length));
});

const contributor = {
  title: 'Visitor depot', author: 'Railfan42', packs: 'Railway Facilities and Placeable Lights',
  description: 'Align the entrance with the approach track.'
};

async function startSubmission(page) {
  await page.locator('#blueprints article').first().waitFor();
  await page.locator('#submit-blueprint').click();
  const form = page.locator('dialog#submission');
  for (const [name, text] of Object.entries(contributor)) await form.locator('[name=' + name + ']').fill(text);
  return form;
}

test('Blueprint review requires consent and rejects malformed JSON, maps, non-props and oversized groups', async t => {
  const requests = [];
  const page = await open(t, blueprintsPath, requests);
  const form = await startSubmission(page);
  const review = form.locator('button[type=submit]');
  const valid = layout('engine-shed-24m');
  const prop = Object.values(valid.objects)[0];
  const many = Object.fromEntries(Array.from({length: 201}, (_, i) => ['id-' + i, prop]));
  for (const [i, input] of [
    JSON.stringify(valid), '{', '{"objects":{}}',
    JSON.stringify({...valid, objects: {track: {...prop, kind: 'Track'}}}),
    JSON.stringify({...valid, objects: many})
  ].entries()) {
    if (i === 1) await form.locator('[name=consent]').check();
    await form.locator('[name=layout]').fill(input);
    if (await review.isEnabled()) await review.click();
    assert.ok(await review.isVisible());
    assert.equal(await page.locator('#send-blueprint').isVisible(), false);
  }
  assert.equal(requests.length, 0);
});

test('A rate-limited blueprint keeps its draft and requires fresh verification', async t => {
  const requests = [];
  const page = await open(t, blueprintsPath, requests);
  const form = await startSubmission(page);
  await page.route('**/blueprint', request => request.fulfill({
    status: 429, headers: {'Access-Control-Allow-Origin':site}, json:{}
  }));
  const raw = JSON.stringify(layout('engine-shed-24m'));
  await form.locator('[name=layout]').fill(raw);
  await form.locator('[name=consent]').check();
  await form.locator('button[type=submit]').click();
  await form.locator('#send-blueprint').click();
  await form.locator('#bp-retry').waitFor();
  assert.equal(await form.locator('#send-blueprint').isDisabled(), true);
  assert.match(await form.locator('#bp-feedback').innerText(), /wait a minute/i);
  assert.equal(await form.locator('#blueprint-receipt').isVisible(), false);
  await form.locator('#bp-edit').click();
  assert.equal(await form.locator('[name=layout]').inputValue(), raw);
  assert.equal(await form.locator('[name=author]').inputValue(), contributor.author);
});

for (const source of ['clipboard', 'file']) {
  test('Review keeps the ' + source + ' blueprint local until the player sends it for moderation', async t => {
    const requests = [];
    const page = await open(t, blueprintsPath, requests);
    const posts = [];
    page.on('request', req => {
      if (req.method() === 'POST') posts.push(new URL(req.url()).pathname);
    });
    const form = await startSubmission(page);
    const blueprint = structuredClone(layout('roundhouse-full'));
    if (source === 'file') {
      await form.locator('input[type=file]').setInputFiles({
        name: 'private-file-name.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(blueprint))
      });
      await page.waitForFunction(() => !!document.querySelector('#submission [name=layout]').value);
    } else {
      Object.assign(Object.values(blueprint.objects)[0], {
        folder: 'Depot', enabled: true, styles: {'Renderer.body': {color: '#E1020C'}}
      });
      await form.locator('[name=layout]').fill(JSON.stringify(blueprint));
    }
    await form.locator('[name=consent]').check();
    await form.locator('button[type=submit]').click();
    await form.locator('#send-blueprint').waitFor();
    assert.deepEqual(posts, []);
    assert.ok((await form.innerText()).includes(contributor.title));
    if (source === 'clipboard') {
      await form.locator('#bp-edit').click();
      assert.deepEqual(JSON.parse(await form.locator('[name=layout]').inputValue()), blueprint);
      await form.locator('[name=consent]').check();
      await form.locator('button[type=submit]').click();
      assert.deepEqual(posts, []);
    }
    await form.locator('#send-blueprint').click();
    const receipt = page.locator('#blueprint-receipt');
    await receipt.waitFor();
    assert.match(await receipt.innerText(), /#42/);
    assert.equal(await page.evaluate(() => window.testAction), 'blueprint');
    assert.deepEqual(posts, ['/blueprint']);
    assert.deepEqual(requests, [{...contributor, blueprint, website: '', consent: true, token: 'test'}]);
  });
}

const secret = 'ab'.repeat(32);
const statusPath = '/blueprints/status/#42.' + secret;

test('Private receipt opens review feedback and verifies a requested correction', async t => {
  const requests = [];
  const page = await open(t, blueprintsPath, requests);
  const headers = {'Access-Control-Allow-Origin':site};
  const urls = [];
  page.on('request', req => urls.push(req.url()));
  await page.route('**/blueprint', route => route.fulfill({headers, status:201, json:{number:42, receipt:secret}}));
  const blueprint = layout('engine-shed-24m');
  async function submit(form) {
    await form.locator('[name=layout]').fill(JSON.stringify(blueprint));
    await form.locator('[name=consent]').check();
    await form.locator('button[type=submit]').click();
    await form.locator('#send-blueprint').click();
    await form.locator('#blueprint-receipt').waitFor();
  }
  await submit(await startSubmission(page));
  const link = page.locator('#blueprint-receipt a');
  assert.equal(await link.evaluate(a => a.href), site + statusPath);
  await page.unroute('**/blueprint');
  let status = 'review';
  const feedback = 'Move <img src=x> north.';
  await page.route('**/blueprint/status', route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({headers, json:{status, revision:2, feedback}});
  });
  await link.click();
  await page.getByText(feedback, {exact:true}).waitFor();
  assert.equal(await page.locator('#submit-blueprint').isVisible(), false);
  status = 'changes';
  await page.reload();
  await page.locator('#submit-blueprint').click();
  const form = page.locator('#submission');
  for (const [name, text] of Object.entries(contributor)) await form.locator('[name=' + name + ']').fill(text);
  assert.equal(page.url(), site + '/blueprints/status/');
  await submit(form);
  assert.equal(await page.evaluate(() => window.testAction), 'blueprint');
  assert.deepEqual(requests[0], {number:42, receipt:secret});
  assert.deepEqual(requests.at(-1), {...contributor, blueprint, consent:true, website:'', number:42, receipt:secret, revision:2, token:'test'});
  assert.equal(await page.locator('#submit-blueprint').isVisible(), false);
  assert.ok(urls.every(url => !url.includes(secret)));
});

test('An issue number alone never queries the review service', async t => {
  const requests = [];
  const page = await open(t, '/blueprints/status/#42', requests);
  await page.getByText(/complete private link/i).waitFor();
  assert.deepEqual(requests, []);
  assert.equal(await page.locator('#submit-blueprint').isVisible(), false);
});

test('Expired private links show no correction form or private details', async t => {
  const page = await open(t, blueprintsPath);
  await page.route('**/blueprint/status', route => route.fulfill({
    headers:{'Access-Control-Allow-Origin':site}, status:404, json:{feedback:'Private note'}
  }));
  await page.goto(site + statusPath);
  await page.getByText(/invalid or has expired/i).waitFor();
  assert.doesNotMatch(await page.locator('body').innerText(), /Private note/);
  assert.equal(await page.locator('#submit-blueprint').isVisible(), false);
  assert.equal(await page.locator('#submission').count(), 0);
});
