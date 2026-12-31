// Keep the portal and the embedded catalogue independent under the shared header.
const assetView = document.getElementById('asset-view');
const homeContent = document.getElementById('content');
const assetsLink = document.querySelector('nav a[href="./#assets"]');
const homeLink = document.querySelector('.brand');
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
  const legacy = /^#mod-(\d+)$/.exec(location.hash);
  if (legacy) {
    location.replace('./mods/#mod-' + legacy[1]);
    return;
  }
  const showAssets = location.hash === '#assets' || location.hash.startsWith('#assets/prop=');
  homeContent.hidden = showAssets;
  assetView.hidden = !showAssets;
  const current = showAssets ? assetsLink : homeLink;
  const other = showAssets ? homeLink : assetsLink;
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
