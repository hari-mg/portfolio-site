// The site's one script (under 3 KB): the theme switch (Auto, Light, Dark), the viewer tabs, closing the facts on a phone.
// The page works without it: every sample shows, the theme follows the device.
(function () {
  var d = document.documentElement, mq = matchMedia('(prefers-color-scheme: dark)');
  function stored() { try { var s = localStorage.getItem('theme'); return s === 'light' || s === 'dark' ? s : ''; } catch (e) { return ''; } }
  var btns = document.querySelectorAll('.theme button');
  function apply() {
    var s = stored(); d.dataset.theme = s || (mq.matches ? 'dark' : 'light');
    btns.forEach(function (b) { b.setAttribute('aria-pressed', b.value === (s || 'system')); });
  }
  btns.forEach(function (b) {
    b.onclick = function () { try { localStorage[b.value === 'system' ? 'removeItem' : 'setItem']('theme', b.value); } catch (e) {} apply(); };
  });
  apply();
  mq.addEventListener('change', apply);

  // On a phone the four facts start closed, so all four sit on the first screen.
  if (matchMedia('(max-width: 35em)').matches) {
    [].forEach.call(document.querySelectorAll('.fx details[open]'), function (x) { x.open = false; });
  }

  // The viewer: WAI-ARIA tabs, vertical (arrow keys, Home, End). The choice is kept in the address.
  var list = document.querySelector('.vlist');
  if (!list) return;
  var tabs = [].slice.call(list.querySelectorAll('[role=tab]'));
  function pick(t, focus, keep) {
    tabs.forEach(function (x) {
      var on = x === t;
      x.setAttribute('aria-selected', on);
      x.tabIndex = on ? 0 : -1;
      document.getElementById(x.getAttribute('aria-controls')).classList.toggle('on', on);
    });
    if (focus) t.focus();
    if (keep) history.replaceState(null, '', '#' + t.getAttribute('aria-controls'));
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { pick(t, false, true); });
    t.addEventListener('keydown', function (ev) {
      var k = ev.key, j = -1, n = tabs.length;
      if (k === 'ArrowDown' || k === 'ArrowRight') j = (i + 1) % n;
      else if (k === 'ArrowUp' || k === 'ArrowLeft') j = (i - 1 + n) % n;
      else if (k === 'Home') j = 0;
      else if (k === 'End') j = n - 1;
      if (j >= 0) { ev.preventDefault(); pick(tabs[j], true, true); }
    });
  });
  // Panels are tab panels only while the tabs show (above 900 px); up to 900 every sample is a plain section.
  var wide = matchMedia('(min-width: 56.3125em)');
  function roles() {
    [].forEach.call(document.querySelectorAll('.stage [data-tab]'), function (p) {
      if (wide.matches) { p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', p.dataset.tab); }
      else { p.removeAttribute('role'); p.removeAttribute('aria-labelledby'); }
    });
  }
  roles();
  wide.addEventListener('change', roles);
  function fromHash() {
    var t = location.hash && list.querySelector('[aria-controls="' + location.hash.slice(1).replace(/[^a-z0-9-]/g, '') + '"]');
    if (t) pick(t, false, false);
  }
  fromHash();
  addEventListener('hashchange', fromHash);
})();
