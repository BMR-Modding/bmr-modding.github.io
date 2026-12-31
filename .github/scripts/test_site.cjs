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
  await page.route('**/*', request => {
    const url = new URL(request.request().url());
    if (url.hostname === 'raw.githubusercontent.com') {
      return request.fulfill({headers: {'Access-Control-Allow-Origin': site}, json: archive});
    }
    if (url.hostname === 'challenges.cloudflare.com') {
      return request.fulfill({contentType: 'application/javascript',
        body: 'window.turnstile = {render(el, options) { options.callback("test"); }, remove() {}};'});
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
