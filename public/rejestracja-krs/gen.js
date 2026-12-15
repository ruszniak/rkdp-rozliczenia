// Rejestracja spółki w KRS – generator załączników (oświadczenie o wkładach, lista wspólników, zgody członków zarządu, uchwała o powołaniu zarządu).
// Dane zostają w przeglądarce klienta (localStorage, bez numerów PESEL); nic nie jest wysyłane na serwer.
(function () {
  var form = document.getElementById('gen'), doc = document.getElementById('doc'), pick = document.getElementById('pick');
  if (!form || !doc) return;
  var KEY = 'rdp-rejestracja-krs-v1';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var gap = function (v, ph) { return v && String(v).trim() ? esc(String(v).trim()) : '<span class="empty">' + (ph || '……………') + '</span>'; };
  var MON = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
  var dLong = function (s) { if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return ''; var p = s.split('-'); return (+p[2]) + ' ' + MON[+p[1] - 1] + ' ' + p[0] + ' r.'; };
  var num = function (s) { var v = parseFloat(String(s || '').replace(/\s/g, '').replace(',', '.')); return isFinite(v) ? Math.round(v * 100) / 100 : 0; };
  var int = function (s) { return Math.max(0, parseInt(String(s || '').replace(/\D/g, ''), 10) || 0); };
  var zl = function (v) { var p = Math.abs(v).toFixed(2).split('.'); return p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (p[1] === '00' ? '' : ',' + p[1]) + ' zł'; };
  var shares = function (n) { var m10 = n % 10, m100 = n % 100; return n === 1 ? 'udział' : (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) ? 'udziały' : 'udziałów'; };
  var siedz = function (v) { v = (v || '').trim(); if (!v) return '<span class="empty">w ……………</span>'; return /^(w|we)\s/i.test(v) ? esc(v) : 'w ' + esc(v); };

  // kwota słownie (złote, bez groszy)
  var J = ['', 'jeden', 'dwa', 'trzy', 'cztery', 'pięć', 'sześć', 'siedem', 'osiem', 'dziewięć'];
  var N = ['dziesięć', 'jedenaście', 'dwanaście', 'trzynaście', 'czternaście', 'piętnaście', 'szesnaście', 'siedemnaście', 'osiemnaście', 'dziewiętnaście'];
  var D = ['', '', 'dwadzieścia', 'trzydzieści', 'czterdzieści', 'pięćdziesiąt', 'sześćdziesiąt', 'siedemdziesiąt', 'osiemdziesiąt', 'dziewięćdziesiąt'];
  var S = ['', 'sto', 'dwieście', 'trzysta', 'czterysta', 'pięćset', 'sześćset', 'siedemset', 'osiemset', 'dziewięćset'];
  var G = [['', '', ''], ['tysiąc', 'tysiące', 'tysięcy'], ['milion', 'miliony', 'milionów'], ['miliard', 'miliardy', 'miliardów']];
  var form3 = function (n, f) { if (n === 1) return f[0]; var m10 = n % 10, m100 = n % 100; return (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) ? f[1] : f[2]; };
  var tri = function (n) { var s = Math.floor(n / 100), r = n % 100, d = Math.floor(r / 10), j = r % 10, o = [S[s]]; if (d === 1) o.push(N[j]); else { o.push(D[d]); o.push(J[j]); } return o.filter(Boolean).join(' '); };
  var slownie = function (v) {
    v = Math.floor(v); if (!v) return 'zero złotych';
    var out = [], g = 0, n = v;
    while (n > 0) { var t = n % 1000; if (t) out.unshift((g && t === 1 ? '' : tri(t)) + (g ? ' ' + form3(t, G[g]) : '')); n = Math.floor(n / 1000); g++; }
    return out.join(' ').replace(/\s+/g, ' ').trim() + ' ' + form3(v, ['złoty', 'złote', 'złotych']);
  };

  var ZF = ['Prezes Zarządu', 'Wiceprezes Zarządu', 'Członek Zarządu'];
  var rowsDef = {
    wsp: { fields: [['n', 'Wspólnik (imię i nazwisko albo firma)', ''], ['id', 'PESEL / KRS', 'numeric'], ['u', 'Liczba udziałów', 'numeric']] },
    zarz: { fields: [['n', 'Członek zarządu (imię i nazwisko)', ''], ['f', 'Funkcja', 'sel'], ['id', 'PESEL', 'numeric'], ['adr', 'Adres do doręczeń (ulica, nr, kod, miejscowość)', 'wide']] },
  };
  var R = { wsp: [{ n: '', id: '', u: '' }], zarz: [{ n: '', f: ZF[0], id: '', adr: '' }] };

  function drawRows(k) {
    var box = document.getElementById(k), def = rowsDef[k];
    box.innerHTML = R[k].map(function (r, i) {
      var cells = def.fields.map(function (f) {
        var a = 'data-k="' + k + '" data-i="' + i + '" data-f="' + f[0] + '"';
        var input = f[2] === 'sel'
          ? '<select ' + a + '>' + ZF.map(function (o) { return '<option' + (o === r[f[0]] ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select>'
          : '<input ' + a + (f[2] === 'numeric' ? ' inputmode="numeric"' : '') + ' value="' + esc(r[f[0]]) + '">';
        return '<label' + (f[2] === 'wide' ? ' class="wide"' : '') + '>' + f[1] + input + '</label>';
      }).join('');
      var del = R[k].length > 1 ? '<button type="button" class="x" data-del="' + k + '" data-i="' + i + '">Usuń</button>' : '';
      return '<div class="prow">' + cells + del + '</div>';
    }).join('');
  }

  function data() {
    var d = { wsp: R.wsp, zarz: R.zarz };
    Array.prototype.forEach.call(form.elements, function (el) { if (!el.name) return; d[el.name] = el.type === 'checkbox' ? el.checked : el.value; });
    return d;
  }
  function save(d) {
    var c = JSON.parse(JSON.stringify(d));
    c.wsp.forEach(function (w) { w.id = ''; }); c.zarz.forEach(function (z) { z.id = ''; });   // PESEL nie zostaje w przeglądarce
    try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { /* tryb prywatny */ }
  }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }

  // dokumenty
  function common(d) {
    var W = d.wsp.filter(function (w) { return w.n.trim(); }), Z = d.zarz.filter(function (z) { return z.n.trim(); });
    var nom = num(d.nominal), total = W.reduce(function (t, w) { return t + int(w.u); }, 0), cap = nom * total;
    var firma = (d.firma || '').trim();
    return {
      W: W, Z: Z, nom: nom, total: total, cap: cap,
      spolka: '<strong>' + gap(firma, '[NAZWA SPÓŁKI] spółka z ograniczoną odpowiedzialnością') + ' w organizacji</strong> z siedzibą ' + siedz(d.siedziba),
      head: '<p class="place">' + gap(d.miejsce, '[miejscowość]') + ', dnia ' + (dLong(d.data) || '<span class="empty">……………</span>') + '</p>',
      akt: 'Umowa spółki została zawarta w formie aktu notarialnego sporządzonego dnia ' + (dLong(d.akt_data) || '<span class="empty">……………</span>') + ' przed notariuszem ' + gap(d.notariusz) + ' w Kancelarii Notarialnej ' + siedz(d.kancelaria) + ', Rep. A nr ' + gap(d.rep) + '.',
    };
  }
  var sigs = function (list, ph) {
    var L = list.length ? list : [{ n: '', f: ph || '' }];
    return '<div class="sigs">' + L.map(function (z) { return '<div><span class="line"></span>' + gap(z.n, '[imię i nazwisko]') + (z.f ? ' – ' + esc(z.f) : '') + '</div>'; }).join('') + '</div>';
  };

  var DOCS = {
    wklady: { name: 'Oświadczenie zarządu o wniesieniu wkładów', file: 'Oswiadczenie zarzadu o wniesieniu wkladow', html: function (d) {
      var c = common(d), one = c.Z.length === 1;
      var aport = d.aport && d.aport_opis ? ', w tym wkład niepieniężny (aport) w postaci ' + esc(d.aport_opis) + (num(d.aport_wart) ? ' o wartości ' + zl(num(d.aport_wart)) : '') : '';
      return c.head + '<h3>Oświadczenie zarządu</h3><p class="sub">o wniesieniu wkładów na pokrycie kapitału zakładowego<br>(art. 167 § 1 pkt 2 Kodeksu spółek handlowych)</p>'
        + '<p>' + (one ? 'Ja, niżej podpisany/a, stanowiący/a jednoosobowy zarząd spółki ' : 'My, niżej podpisani, stanowiący cały zarząd spółki ') + c.spolka + ', ' + (one ? 'oświadczam' : 'oświadczamy')
        + ', że wkłady na pokrycie kapitału zakładowego spółki w wysokości <strong>' + (c.cap ? zl(c.cap) + ' (słownie: ' + slownie(c.cap) + ')' : '<span class="empty">……………</span>') + '</strong>' + aport
        + ' zostały przez wszystkich wspólników wniesione w całości.</p><p>' + c.akt + '</p>' + sigs(c.Z, ZF[0]);
    } },
    lista: { name: 'Lista wspólników', file: 'Lista wspolnikow', html: function (d) {
      var c = common(d);
      var rows = (c.W.length ? c.W : [{ n: '', id: '', u: '' }]).map(function (w, i) { var u = int(w.u);
        return '<tr><td>' + (i + 1) + '.</td><td>' + gap(w.n) + '</td><td>' + gap(w.id, '') + '</td><td class="r">' + (u || '') + '</td><td class="r">' + (u && c.nom ? zl(u * c.nom) : '') + '</td></tr>'; }).join('');
      return c.head + '<h3>Lista wspólników</h3><p class="sub">spółki ' + c.spolka + '<br>(art. 167 § 1 pkt 3 Kodeksu spółek handlowych)</p>'
        + '<table><tr><th>Lp.</th><th>Imię i nazwisko / firma wspólnika</th><th>PESEL / KRS</th><th>Liczba udziałów</th><th>Wartość udziałów</th></tr>' + rows
        + '<tr><td></td><td><strong>Razem</strong></td><td></td><td class="r"><strong>' + (c.total || '') + '</strong></td><td class="r"><strong>' + (c.cap ? zl(c.cap) : '') + '</strong></td></tr></table>'
        + '<p>Kapitał zakładowy spółki wynosi ' + (c.cap ? zl(c.cap) : '<span class="empty">……………</span>') + ' i dzieli się na ' + (c.total ? c.total + ' ' + shares(c.total) : '<span class="empty">……</span> udziałów') + ' o wartości nominalnej ' + (c.nom ? zl(c.nom) : '<span class="empty">……</span>') + ' każdy.</p>'
        + sigs(c.Z, ZF[0]);
    } },
    zgoda: { name: 'Zgoda na powołanie do zarządu', file: 'Zgoda na powolanie do zarzadu', html: function (d, i) {
      var c = common(d), z = c.Z[i] || { n: '', f: ZF[0], id: '', adr: '' };
      return c.head + '<h3>Zgoda na powołanie do zarządu</h3><p class="sub">wraz ze wskazaniem adresu do doręczeń<br>(art. 19a ust. 5a ustawy o Krajowym Rejestrze Sądowym)</p>'
        + '<p>Ja, niżej podpisany/a <strong>' + gap(z.n, '[imię i nazwisko]') + '</strong>, PESEL ' + gap(z.id) + ', wyrażam zgodę na powołanie mnie do pełnienia funkcji <strong>' + esc((z.f || ZF[2]).replace('Prezes Zarządu', 'Prezesa Zarządu').replace('Wiceprezes Zarządu', 'Wiceprezesa Zarządu').replace('Członek Zarządu', 'Członka Zarządu')) + '</strong> spółki ' + c.spolka + '.</p>'
        + '<p>Jednocześnie wskazuję adres do doręczeń: <strong>' + gap(z.adr, '[ulica, nr, kod pocztowy, miejscowość]') + '</strong>.</p>'
        + '<div class="sigs"><div><span class="line"></span>' + gap(z.n, '[imię i nazwisko]') + '</div></div>';
    } },
    adresy: { name: 'Lista adresów do doręczeń członków zarządu', file: 'Lista adresow do doreczen zarzadu', html: function (d) {
      var c = common(d);
      var rows = (c.Z.length ? c.Z : [{ n: '', f: ZF[0], adr: '' }]).map(function (z, i) { return '<tr><td>' + (i + 1) + '.</td><td>' + gap(z.n) + '</td><td>' + esc(z.f || '') + '</td><td>' + gap(z.adr) + '</td></tr>'; }).join('');
      return c.head + '<h3>Lista adresów do doręczeń</h3><p class="sub">członków zarządu spółki ' + c.spolka + '<br>(art. 19a ust. 5a ustawy o Krajowym Rejestrze Sądowym)</p>'
        + '<table><tr><th>Lp.</th><th>Imię i nazwisko</th><th>Funkcja</th><th>Adres do doręczeń</th></tr>' + rows + '</table>' + sigs(c.Z, ZF[0]);
    } },
    uchwala: { name: 'Uchwała o powołaniu zarządu', file: 'Uchwala o powolaniu zarzadu', html: function (d) {
      var c = common(d), sole = c.W.length === 1;
      var who = (c.Z.length ? c.Z : [{ n: '', f: ZF[0], id: '' }]).map(function (z) { return '<li>' + gap(z.n, '[imię i nazwisko]') + ', PESEL ' + gap(z.id) + ' – na funkcję ' + esc((z.f || ZF[2]).replace('Prezes Zarządu', 'Prezesa Zarządu').replace('Wiceprezes Zarządu', 'Wiceprezesa Zarządu').replace('Członek Zarządu', 'Członka Zarządu')) + ',</li>'; }).join('').replace(/,<\/li>$/, '.</li>');
      return c.head + '<h3>Uchwała nr 1/' + (d.data ? d.data.slice(0, 4) : '……') + '</h3><p class="sub">' + (sole ? 'Jedynego Wspólnika' : 'Zgromadzenia Wspólników') + ' spółki ' + c.spolka + '<br>z dnia ' + (dLong(d.data) || '……………') + ' w sprawie powołania Zarządu</p>'
        + '<p>' + (sole ? 'Jedyny Wspólnik, wykonując uprawnienia zgromadzenia wspólników (art. 156 Kodeksu spółek handlowych), postanawia:' : 'Zgromadzenie Wspólników postanawia:') + '</p>'
        + '<p><strong>§ 1.</strong> Powołuje się do Zarządu spółki pierwszej kadencji:</p><ol>' + who + '</ol>'
        + '<p><strong>§ 2.</strong> Uchwała wchodzi w życie z chwilą podjęcia.</p>'
        + (sole ? '' : '<p>Uchwała została podjęta jednogłośnie, w głosowaniu jawnym. Na zgromadzeniu reprezentowany był cały kapitał zakładowy i nikt z obecnych nie zgłosił sprzeciwu co do odbycia zgromadzenia ani wniesienia spraw do porządku obrad (art. 240 Kodeksu spółek handlowych).</p>')
        + sigs(c.W.map(function (w) { return { n: w.n, f: sole ? 'Jedyny Wspólnik' : 'Wspólnik' }; }), 'Wspólnik');
    } },
  };

  function options(d) {
    var Z = d.zarz.filter(function (z) { return z.n.trim(); }), cur = pick.value, o = [['wklady', DOCS.wklady.name], ['lista', DOCS.lista.name]];
    (Z.length ? Z : [{ n: '' }]).forEach(function (z, i) { o.push(['zgoda:' + i, DOCS.zgoda.name + (z.n.trim() ? ' – ' + z.n.trim() : '')]); });
    o.push(['adresy', DOCS.adresy.name]);
    if (d.uchwala) o.push(['uchwala', DOCS.uchwala.name]);
    pick.innerHTML = o.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === cur ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('');
    if (!o.some(function (x) { return x[0] === cur; })) pick.value = 'wklady';
  }
  function current(d) {
    var p = pick.value.split(':'), k = p[0], t = DOCS[k] || DOCS.wklady, i = +(p[1] || 0), Z = d.zarz.filter(function (z) { return z.n.trim(); });
    return { html: t.html(d, i), file: t.file + (k === 'zgoda' && Z[i] ? ' ' + Z[i].n.trim() : '') + ' ' + (d.firma || '').trim() };
  }
  function render() { var d = data(); save(d); options(d); doc.innerHTML = current(d).html; }

  form.addEventListener('input', function (e) { var t = e.target; if (t.dataset && t.dataset.k) R[t.dataset.k][+t.dataset.i][t.dataset.f] = t.value; render(); });
  form.addEventListener('change', function (e) { var t = e.target; if (t.dataset && t.dataset.k) R[t.dataset.k][+t.dataset.i][t.dataset.f] = t.value; document.getElementById('aport-box').hidden = !form.elements.aport.checked; render(); });
  form.addEventListener('click', function (e) {
    var t = e.target;
    if (t.dataset.add) { R[t.dataset.add].push(t.dataset.add === 'wsp' ? { n: '', id: '', u: '' } : { n: '', f: ZF[2], id: '', adr: '' }); drawRows(t.dataset.add); render(); }
    if (t.dataset.del) { R[t.dataset.del].splice(+t.dataset.i, 1); drawRows(t.dataset.del); render(); }
  });
  pick.addEventListener('change', render);
  var fname = function (s) { return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').replace(/[^\w .-]+/g, '').replace(/\s+/g, ' ').trim(); };
  document.getElementById('print').addEventListener('click', function () { render(); window.print(); });
  document.getElementById('word').addEventListener('click', function () {
    render();
    var c = current(data());
    var css = '@page WordSection1{size:595.3pt 841.9pt;margin:70.9pt 62.4pt 62.4pt 62.4pt}div.WordSection1{page:WordSection1}'
      + 'body{font-family:"Times New Roman",serif;font-size:12pt;line-height:1.5}h3{text-align:center;font-size:15pt;margin:18pt 0 4pt;text-transform:uppercase}'
      + '.sub{text-align:center;margin-bottom:20pt}.place{text-align:right;margin-bottom:24pt}p{text-align:justify;margin:0 0 8pt}li{margin:0 0 3pt}.r{text-align:right}'
      + 'table{border-collapse:collapse;width:100%;margin:8pt 0 12pt}th,td{border:1px solid #000;padding:4pt 6pt;font-size:11pt}.sigs div{margin-top:48pt;text-align:right}.empty{color:#000}';
    var html = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>' + esc(c.file) + '</title><style>' + css + '</style></head><body><div class="WordSection1">'
      + c.html.replace(/<span class="line"><\/span>/g, '……………………………………………<br>') + '</div></body></html>';
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + html], { type: 'application/msword' }));
    a.download = fname(c.file) + '.doc';
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  });
  document.getElementById('clear').addEventListener('click', function () {
    if (!confirm('Wyczyścić wszystkie wpisane dane?')) return;
    try { localStorage.removeItem(KEY); } catch (e) { /* */ }
    location.reload();
  });

  // start
  var saved = load(), today = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  if (!saved.data) saved.data = today;
  if (!saved.nominal) saved.nominal = '50';
  ['wsp', 'zarz'].forEach(function (k) { if (Array.isArray(saved[k]) && saved[k].length) R[k] = saved[k]; drawRows(k); });
  Array.prototype.forEach.call(form.elements, function (el) { if (!el.name || saved[el.name] == null) return; if (el.type === 'checkbox') el.checked = !!saved[el.name]; else el.value = saved[el.name]; });
  document.getElementById('aport-box').hidden = !form.elements.aport.checked;
  render();
})();
