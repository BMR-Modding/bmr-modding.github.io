'use strict';

(() => {
  // The links in the HTML still open the standalone catalogue without this script.
  const links = document.querySelectorAll('a[data-assets-link]');
  for (const link of links) link.href = '/#assets';

  const frame = document.getElementById('asset-view');
  if (!frame) return;

  const home = document.getElementById('content');
  const tabs = document.getElementById('asset-tabs');
  const blueprints = document.getElementById('blueprints');
  const homeTitle = document.title;
  let library;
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
      if (!home.hidden) opener = link;
      else if (!frame.hidden) frame.focus({preventScroll: true});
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

    const catalogue = location.hash === '#assets' || location.hash.startsWith('#assets/prop=');
    const layouts = location.hash === '#assets/blueprints';
    const showAssets = catalogue || layouts;
    const entering = catalogue && frame.hidden;
    home.hidden = showAssets;
    tabs.hidden = !showAssets;
    frame.hidden = !catalogue;
    blueprints.hidden = !layouts;
    document.title = layouts ? 'Blueprint Library | BMR Modding' : homeTitle;
    for (const tab of tabs.querySelectorAll('a')) {
      if (tab.hash === (layouts ? '#assets/blueprints' : '#assets')) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    }
    (showAssets ? assetsLink : homeLink).setAttribute('aria-current', 'page');
    (showAssets ? homeLink : assetsLink).removeAttribute('aria-current');
    clearTimeout(timer);
    fallback.remove();
    if (layouts) {
      if (!library) {
        library = import('./blueprints/library.js?v=5').catch(() => {
          document.getElementById('bp-collections').textContent = 'The library could not load. Refresh the page to try again.';
        });
      }
      window.scrollTo(0, 0);
    } else {
      for (const modal of blueprints.querySelectorAll('dialog[open]')) modal.close();
    }
    if (catalogue) {
      if (!frame.hasAttribute('src')) frame.src = './catalogue/?embed=1';
      if (ready) openCatalogue();
      else timer = setTimeout(showFallback, 8000);
      window.scrollTo(0, 0);

      const fromSite = document.referrer.startsWith(location.origin + '/') &&
        performance.getEntriesByType('navigation')[0]?.type === 'navigate';
      if (entering && (opener || fromSite)) frame.focus({preventScroll: true});
    } else if (!showAssets && opener) {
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
