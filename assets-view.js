// Keep the mod filters and the catalogue independent under the site's common header.
const assetView = document.getElementById('asset-view');
const modLibrary = document.getElementById('content');
const assetsLink = document.querySelector('nav a[href="./#assets"]');
const modsLink = document.querySelector('nav a[href="./"]');
let catalogueReady = false;

function requestedProp() {
  return new URLSearchParams(location.hash.slice('#assets/'.length)).get('prop') || '';
}

function openCatalogue() {
  if (catalogueReady) {
    assetView.contentWindow.postMessage({type: 'bmr-open', pid: requestedProp()}, location.origin);
  }
}

function showSection() {
  const showAssets = location.hash === '#assets' || location.hash.startsWith('#assets/prop=');
  modLibrary.hidden = showAssets;
  assetView.hidden = !showAssets;
  const current = showAssets ? assetsLink : modsLink;
  const other = showAssets ? modsLink : assetsLink;
  current.setAttribute('aria-current', 'page');
  other.removeAttribute('aria-current');
  if (showAssets) {
    if (!assetView.hasAttribute('src')) assetView.src = './catalogue/?embed=1';
    openCatalogue();
    window.scrollTo(0, 0);
  }
}

window.addEventListener('message', event => {
  if (event.origin !== location.origin || event.source !== assetView.contentWindow) return;
  if (event.data?.type === 'bmr-ready') {
    catalogueReady = true;
    if (!assetView.hidden) openCatalogue();
  } else if (event.data?.type === 'bmr-prop' && !assetView.hidden) {
    const hash = event.data.pid ? '#assets/prop=' + encodeURIComponent(event.data.pid) : '#assets';
    history.replaceState(null, '', hash);
  }
});
window.addEventListener('hashchange', showSection);
showSection();
