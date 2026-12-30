'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../../railroader-news/news.js'), 'utf8');
const remote = 'https://images.nexusmods.com/example.png';
const fallback = 'https://bmr-modding.com/assets/bear-mountain-railway.jpg';
const localFallback = '../assets/bear-mountain-railway.jpg';
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+Xv1sAAAAASUVORK5CYII=';

// Use the real photo renderer, with just the browser's image/event surface stubbed.
// The archive bootstrap is deliberately not run: no network or page layout is required.
function renderer(images, inFigure = false) {
  const figure = { hidden: false };
  const preview = images === undefined ? null : { textContent: JSON.stringify({ images }) };
  const document = {
    title: 'Railroader News',
    querySelector: selector => selector === '#preview-data' ? preview : {},
    createElement: () => ({
      listeners: {},
      addEventListener(name, callback) { this.listeners[name] = callback; },
      closest() { return inFigure ? figure : null; },
      trigger(name) { this.listeners[name]?.(); }
    })
  };
  const context = vm.createContext({ document, URL, Blob, atob });
  vm.runInContext(source.replace(/\nload\(\);\s*$/, '\n') + '\nthis.photoFor = photoFor;', context);
  return { photoFor: context.photoFor, figure };
}

const story = { image: { url: remote, alt: 'A test cover' } };

async function assertRasterImage(src) {
  assert.match(src, /^(?:blob:|data:image\/png;base64,)/);
  const response = await fetch(src);
  assert.equal(response.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), Buffer.from(png.split(',')[1], 'base64'));
}

for (const invalid of ['https://unapproved.example/cover.png', 'data:text/plain;base64,SGVsbG8=', 'data:image/svg+xml;base64,PHN2Zy8+', 'data:image/png;base64,not!base64']) {
  test(`rejects a non-raster or malformed cached cover (${invalid.split(',')[0]})`, () => {
    const { photoFor } = renderer({ [remote]: invalid });
    assert.equal(photoFor(story).src, remote);
  });
}

test('a valid cached raster cover still works offline', async () => {
  const { photoFor } = renderer({ [remote]: png });
  const img = photoFor(story, true);
  assert.equal(img.loading, 'lazy');
  assert.equal(img.alt, 'A test cover');
  await assertRasterImage(img.src);
  img.trigger('load');
});

test('rejects an unapproved cached fallback when a cover fails', () => {
  const { photoFor } = renderer({ [fallback]: 'https://unapproved.example/cover.png' });
  const img = photoFor(story);
  img.trigger('error');
  assert.equal(img.src, localFallback);
});

test('uses a valid raster cache for the fallback', async () => {
  const { photoFor } = renderer({ [fallback]: png });
  const img = photoFor(story);
  img.trigger('error');
  await assertRasterImage(img.src);
  img.trigger('load');
});

test('public reader uses its normal remote cover or local fallback', () => {
  const { photoFor } = renderer();
  const img = photoFor(story);
  assert.equal(img.src, remote);
  assert.equal(photoFor({}).src, localFallback);
  img.trigger('error');
  assert.equal(img.src, localFallback);
});

test('a failed image in a figure still hides the figure', () => {
  const { photoFor, figure } = renderer({}, true);
  photoFor(story).trigger('error');
  assert.equal(figure.hidden, true);
});
