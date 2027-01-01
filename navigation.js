'use strict';

// The fragment identifies the active catalogue, map or news story. Keep it intact.
document.querySelector('.skip').addEventListener('click', event => {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const target = document.querySelector('#asset-view:not([hidden]), #blueprints:not([hidden])') || document.getElementById('content');
  event.preventDefault();
  if (target.tagName === 'MAIN') target.tabIndex = -1;
  target.focus({preventScroll: true});
  target.scrollIntoView({block: 'start'});
});
