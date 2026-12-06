// Motyw (jasny / ciemny) ustawiany przed narysowaniem strony – bez mignięcia jasnego tła.
(function () {
  var t = null;
  try { t = localStorage.getItem('rkdp_theme'); } catch (e) { /* tryb prywatny */ }
  if (t !== 'dark' && t !== 'light') t = 'light';
  document.documentElement.setAttribute('data-theme', t);
  var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', t === 'dark' ? '#1F1F1F' : '#F6F6F7');
  // tabele zwarte – u wszystkich, bez przełącznika
  document.documentElement.setAttribute('data-density', 'compact');
  // wygląd 2026-12: ciepła biel, lżejsze nagłówki, odliczanie terminów, liczniki w menu
  document.documentElement.classList.add('ui-v2');
})();
