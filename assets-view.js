'use strict';

(() => {
  // The links in the HTML still open the standalone catalogue without this script.
  const links = document.querySelectorAll('a[data-assets-link]');
  for (const link of links) link.href = '/#assets';

  const frame = document.getElementById('asset-view');
  if (!frame) return;

  const home = document.getElementById('content');
  const assetsLink = document.querySelector('nav a[data-assets-link]');
  const homeLink = document.querySelector('.brand');
  const fallback = document.createElement('a');
  fallback.className = 'wrap';
  fallback.textContent = 'Catalogue slow to load? Open it on its own page.';
  let timer;
  let ready = false;
  let opener;

  // Preserve the Tab position across the switch between the portal and the frame.
  for (const link of links) {
    link.addEventListener('click', event => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      if (frame.hidden) opener = link;
      else frame.focus({preventScroll: true});
    });
  }

  function selectedProp() {
    return new URLSearchParams(location.hash.slice('#assets/'.length)).get('prop') || '';
  }

  function openCatalogue() {
    frame.contentWindow.postMessage({type: 'bmr-open', pid: selectedProp()}, location.origin);
  }

  function showFallback() {
    const pid = selectedProp();
    fallback.href = pid ? '/catalogue/#prop=' + encodeURIComponent(pid) : '/catalogue/';
    frame.before(fallback);
  }

  function showSection() {
    const legacy = /^#mod-(\d+)$/.exec(location.hash);
    if (legacy) {
      location.replace('./mods/#mod-' + legacy[1]);
      return;
    }

    const showAssets = location.hash === '#assets' || location.hash.startsWith('#assets/prop=');
    const entering = showAssets && frame.hidden;
    home.hidden = showAssets;
    frame.hidden = !showAssets;
    (showAssets ? assetsLink : homeLink).setAttribute('aria-current', 'page');
    (showAssets ? homeLink : assetsLink).removeAttribute('aria-current');
    clearTimeout(timer);
    fallback.remove();
    if (showAssets) {
      if (!frame.hasAttribute('src')) frame.src = './catalogue/?embed=1';
      if (ready) openCatalogue();
      else timer = setTimeout(showFallback, 8000);
      window.scrollTo(0, 0);

      const fromSite = document.referrer.startsWith(location.origin + '/') &&
        performance.getEntriesByType('navigation')[0]?.type === 'navigate';
      if (entering && (opener || fromSite)) frame.focus({preventScroll: true});
    } else if (opener) {
      opener.focus({preventScroll: true});
      opener = null;
    }
  }

  window.addEventListener('message', event => {
    if (event.origin !== location.origin || event.source !== frame.contentWindow) return;
    if (event.data?.type === 'bmr-ready') {
      ready = true;
      clearTimeout(timer);
      fallback.remove();
      if (!frame.hidden) openCatalogue();
    } else if (event.data?.type === 'bmr-prop' && !frame.hidden) {
      const hash = event.data.pid ? '#assets/prop=' + encodeURIComponent(event.data.pid) : '#assets';
      history.replaceState(null, '', hash);
    }
  });
  window.addEventListener('hashchange', showSection);
  showSection();
})();
