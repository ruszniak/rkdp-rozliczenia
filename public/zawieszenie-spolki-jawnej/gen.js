// Zawieszenie spółki jawnej – generator dokumentów (uchwała o zawieszeniu, oświadczenie o niezatrudnianiu pracowników, uchwała o wznowieniu).
// Dane zostają w przeglądarce klienta (localStorage); nic nie jest wysyłane na serwer.
(function () {
  var form = document.getElementById('gen'), doc = document.getElementById('doc'), pick = document.getElementById('pick');
  if (!form || !doc) return;
  var KEY = 'rdp-zawieszenie-sj-v1';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var gap = function (v, ph) { return v && String(v).trim() ? esc(String(v).trim()) : '<span class="empty">' + (ph || '……………') + '</span>'; };
  var MON = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
  var ok = function (s) { return /^\d{4}-\d{2}-\d{2}$/.test(s || ''); };
  var dLong = function (s) { if (!ok(s)) return ''; var p = s.split('-'); return (+p[2]) + ' ' + MON[+p[1] - 1] + ' ' + p[0] + ' r.'; };
  var dl = function (s) { return dLong(s) || '<span class="empty">……………</span>'; };
  var siedz = function (v) { v = (v || '').trim(); if (!v) return '<span class="empty">w ……………</span>'; return /^(w|we)\s/i.test(v) ? esc(v) : 'w ' + esc(v); };
  var R = [{ n: '', rep: true }, { n: '', rep: true }];

  function drawRows() {
    document.getElementById('wsp').innerHTML = R.map(function (r, i) {
      return '<div class="prow"><label>Wspólnik (imię i nazwisko albo firma)<input data-i="' + i + '" data-f="n" value="' + esc(r.n) + '"></label>'
        + '<label class="chk"><input type="checkbox" data-i="' + i + '" data-f="rep"' + (r.rep ? ' checked' : '') + '> reprezentuje spółkę</label>'
        + (R.length > 1 ? '<button type="button" class="x" data-del="' + i + '">Usuń</button>' : '<span></span>') + '</div>';
    }).join('');
  }
  function data() {
    var d = { wsp: R };
    Array.prototype.forEach.call(form.elements, function (el) { if (el.name) d[el.name] = el.value; });
    return d;
  }
  function addMonths(s, m) { var p = s.split('-').map(Number), d = new Date(Date.UTC(p[0], p[1] - 1 + m, p[2])); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); }
  function days(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1; }
  function okres(d) {
    var el = document.getElementById('okres');
    if (!ok(d.od)) { el.textContent = 'Zawieszenie: od 30 dni do 24 miesięcy. Nie może zacząć się przed dniem złożenia wniosku.'; return; }
    var max = addMonths(d.od, 24);
    if (ok(d.do)) {
      var n = days(d.od, d.do);
      el.innerHTML = n < 30 ? '<span style="color:#A4462F">Okres jest krótszy niż 30 dni – sąd go nie wpisze.</span>' : d.do > max ? '<span style="color:#A4462F">Okres jest dłuższy niż 24 miesiące (najpóźniej do ' + dLong(max) + ').</span>' : 'Okres zawieszenia: ' + n + ' dni.';
    } else el.textContent = 'Bez daty końcowej zawieszenie potrwa najdłużej do ' + dLong(max) + '.';
  }
  var W = function (d) { return d.wsp.filter(function (w) { return w.n.trim(); }); };
  var spolka = function (d) { return '<strong>' + gap(d.firma, '[FIRMA] spółka jawna') + '</strong> z siedzibą ' + siedz(d.siedziba) + ', wpisanej do rejestru przedsiębiorców Krajowego Rejestru Sądowego pod numerem KRS ' + gap(d.krs, '……………'); };
  var head = function (d) { return '<p class="place">' + gap(d.miejsce, '[miejscowość]') + ', dnia ' + dl(d.data) + '</p>'; };
  var sigs = function (list, f) { var L = list.length ? list : [{ n: '' }]; return '<div class="sigs">' + L.map(function (w) { return '<div><span class="line"></span>' + gap(w.n, '[imię i nazwisko]') + ' – ' + f + '</div>'; }).join('') + '</div>'; };
  var vote = function (d) { var n = W(d).length; return '<p>Uchwała została podjęta jednomyślnie przez ' + (n ? 'wszystkich ' + n + ' wspólników' : 'wszystkich wspólników') + ' spółki.</p>'; };

  var DOCS = {
    uchwala: { file: 'Uchwala o zawieszeniu dzialalnosci', html: function (d) {
      var od = dl(d.od), doo = ok(d.do) ? 'do dnia ' + dLong(d.do) : 'na okres 24 miesięcy, tj. do dnia ' + (ok(d.od) ? dLong(addMonths(d.od, 24)) : '……………');
      return head(d) + '<h3>Uchwała nr 1/' + (d.data ? d.data.slice(0, 4) : '……') + '</h3><p class="sub">Wspólników spółki ' + spolka(d) + '<br>z dnia ' + dl(d.data) + ' w sprawie zawieszenia wykonywania działalności gospodarczej</p>'
        + '<p>Działając na podstawie art. 43 Kodeksu spółek handlowych oraz art. 22 i nast. ustawy z dnia 6 marca 2018 r. – Prawo przedsiębiorców, wspólnicy spółki postanawiają:</p>'
        + '<p><strong>§ 1.</strong> Zawiesić wykonywanie działalności gospodarczej przez spółkę od dnia ' + od + ' ' + doo + '.</p>'
        + '<p><strong>§ 2.</strong> Zobowiązać wspólników uprawnionych do reprezentacji spółki do złożenia wniosku o wpis informacji o zawieszeniu wykonywania działalności gospodarczej do Krajowego Rejestru Sądowego.</p>'
        + '<p><strong>§ 3.</strong> Uchwała wchodzi w życie z dniem podjęcia.</p>' + vote(d) + sigs(W(d), 'Wspólnik');
    } },
    oswiadczenie: { file: 'Oswiadczenie o niezatrudnianiu pracownikow', html: function (d) {
      var rep = W(d).filter(function (w) { return w.rep; }), one = rep.length === 1;
      return head(d) + '<h3>Oświadczenie</h3><p class="sub">o niezatrudnianiu pracowników<br>(art. 22a ustawy o Krajowym Rejestrze Sądowym)</p>'
        + '<p>' + (one ? 'Ja, niżej podpisany/a, działając' : 'My, niżej podpisani, działając') + ' w imieniu spółki ' + spolka(d) + ', ' + (one ? 'oświadczam' : 'oświadczamy')
        + ', że spółka nie zatrudnia pracowników w rozumieniu art. 22 ust. 1 ustawy z dnia 6 marca 2018 r. – Prawo przedsiębiorców, to jest na podstawie umowy o pracę, powołania, wyboru, mianowania ani spółdzielczej umowy o pracę'
        + (ok(d.od) ? ', i nie będzie ich zatrudniać w okresie zawieszenia wykonywania działalności gospodarczej rozpoczynającym się dnia ' + dLong(d.od) : '') + '.</p>'
        + sigs(rep, 'Wspólnik');
    } },
    wznowienie: { file: 'Uchwala o wznowieniu dzialalnosci', html: function (d) {
      return head(d) + '<h3>Uchwała nr ……/' + (d.data ? d.data.slice(0, 4) : '……') + '</h3><p class="sub">Wspólników spółki ' + spolka(d) + '<br>z dnia ' + dl(d.data) + ' w sprawie wznowienia wykonywania działalności gospodarczej</p>'
        + '<p>Działając na podstawie art. 43 Kodeksu spółek handlowych oraz art. 22 i nast. ustawy z dnia 6 marca 2018 r. – Prawo przedsiębiorców, wspólnicy spółki postanawiają:</p>'
        + '<p><strong>§ 1.</strong> Wznowić wykonywanie działalności gospodarczej przez spółkę od dnia ' + dl(d.wzn) + '.</p>'
        + '<p><strong>§ 2.</strong> Zobowiązać wspólników uprawnionych do reprezentacji spółki do złożenia wniosku o wpis informacji o wznowieniu wykonywania działalności gospodarczej do Krajowego Rejestru Sądowego.</p>'
        + '<p><strong>§ 3.</strong> Uchwała wchodzi w życie z dniem podjęcia.</p>' + vote(d) + sigs(W(d), 'Wspólnik');
    } },
  };
  function current(d) { var t = DOCS[pick.value] || DOCS.uchwala; return { html: t.html(d).replace(/r\.\.(?=<\/p>)/g, 'r.').replace(/r\.\.(<\/span>)?(?=<\/p>)/g, 'r.$1'), file: t.file + ' ' + (d.firma || '').trim() }; }
  function render() { var d = data(); try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* */ } okres(d); doc.innerHTML = current(d).html; }

  form.addEventListener('input', function (e) { var t = e.target; if (t.dataset.f) R[+t.dataset.i][t.dataset.f] = t.type === 'checkbox' ? t.checked : t.value; render(); });
  form.addEventListener('change', function (e) { var t = e.target; if (t.dataset.f) R[+t.dataset.i][t.dataset.f] = t.type === 'checkbox' ? t.checked : t.value; render(); });
  form.addEventListener('click', function (e) {
    var t = e.target;
    if (t.dataset.add) { R.push({ n: '', rep: true }); drawRows(); render(); }
    if (t.dataset.del) { R.splice(+t.dataset.del, 1); drawRows(); render(); }
  });
  pick.addEventListener('change', render);
  var fname = function (s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').replace(/[^\w .-]+/g, '').replace(/\s+/g, ' ').trim(); };
  document.getElementById('print').addEventListener('click', function () { render(); window.print(); });
  document.getElementById('word').addEventListener('click', function () {
    render();
    var c = current(data());
    var css = '@page WordSection1{size:595.3pt 841.9pt;margin:70.9pt 62.4pt 62.4pt 62.4pt}div.WordSection1{page:WordSection1}'
      + 'body{font-family:"Times New Roman",serif;font-size:12pt;line-height:1.5}h3{text-align:center;font-size:15pt;margin:18pt 0 4pt;text-transform:uppercase}'
      + '.sub{text-align:center;margin-bottom:20pt}.place{text-align:right;margin-bottom:24pt}p{text-align:justify;margin:0 0 8pt}.sigs div{margin-top:48pt;text-align:right}.empty{color:#000}';
    var html = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>' + esc(c.file) + '</title><style>' + css + '</style></head><body><div class="WordSection1">'
      + c.html.replace(/<span class="line"><\/span>/g, '……………………………………………<br>') + '</div></body></html>';
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + html], { type: 'application/msword' }));
    a.download = fname(c.file) + '.doc';
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  });
  document.getElementById('clear').addEventListener('click', function () {
    if (!confirm('Wyczyścić wszystkie wpisane dane?')) return;
    try { localStorage.removeItem(KEY); } catch (e) { /* */ }
    location.reload();
  });

  var saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { /* */ }
  var today = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  if (!saved.data) saved.data = today;
  if (Array.isArray(saved.wsp) && saved.wsp.length) R = saved.wsp;
  drawRows();
  Array.prototype.forEach.call(form.elements, function (el) { if (el.name && saved[el.name] != null) el.value = saved[el.name]; });
  render();
})();
