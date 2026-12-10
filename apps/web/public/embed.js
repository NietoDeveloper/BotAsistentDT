/*! María Saenz — snippet de incrustación.
 *  <script src="https://TU-WEB/embed.js" defer></script>
 *  Opcional: data-src="https://TU-WEB" si el script se sirve desde otro dominio. */
(function () {
  var s = document.currentScript;
  var base = (s && s.getAttribute('data-src')) || (s && new URL(s.src).origin);
  if (!base) return;
  var f = document.createElement('iframe');
  f.src = base.replace(/\/$/, '') + '/embed';
  f.title = 'María Saenz — Asistente de Software DT';
  f.setAttribute('allowtransparency', 'true');
  f.style.cssText = 'position:fixed;right:12px;bottom:12px;width:min(456px,calc(100vw - 24px));height:96px;border:0;background:transparent;z-index:2147483000;transition:height .2s ease;color-scheme:normal';
  window.addEventListener('message', function (e) {
    if (e.source !== f.contentWindow || !e.data || e.data.type !== 'maria:state') return;
    f.style.height = e.data.open ? 'min(560px,calc(100vh - 24px))' : '96px';
  });
  function mount() { document.body.appendChild(f); }
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
})();
