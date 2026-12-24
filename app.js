(function () {
  'use strict';
  var B = window.BITA;
  var KEY = 'bitaqa.cards.v1';
  var $ = function (s) { return document.querySelector(s); };
  function load() { try { return B.normalize(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return B.normalize({}); } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  var state = load();
  var showing = null;   // {card, revealed}

  function arDate(k) {
    try { return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long' }).format(B.keyToDate(k)); } catch (e) { return k; }
  }
  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function renderReview() {
    var st = B.stats(state, Date.now());
    $('#dueLine').textContent = st.due > 0 ? 'مستحق النهاردة: ' + B.count(st.due, B.U.card) : 'مفيش بطاقات مستحقة النهاردة.';
    if (!state.cards.length) { $('#cardArea').innerHTML = '<p class="empty">لسه مفيش بطاقات. ضيف أول بطاقة من تحت.</p>'; showing = null; return; }
    if (!st.due) {
      var next = state.cards.slice().sort(function (a, b) { return a.due < b.due ? -1 : 1; })[0];
      $('#cardArea').innerHTML = '<p class="empty">أقرب بطاقة ترجع ' + arDate(next.due) + '. تقدر تضيف بطاقات جديدة من تحت.</p>';
      showing = null; return;
    }
    if (!showing || !st.dueCards.some(function (c) { return c.id === showing.card.id; })) {
      showing = { card: st.dueCards[0], revealed: false };
    }
    var c = showing.card;
    var html = '<div class="q">' + escapeHtml(c.front) + '</div>';
    if (showing.revealed) {
      html += '<div class="a">' + escapeHtml(c.back) + '</div>' +
        '<div class="grades">' +
        '<button type="button" class="g hard" data-grade="hard">صعبة</button>' +
        '<button type="button" class="g good" data-grade="good">كويسة</button>' +
        '<button type="button" class="g easy" data-grade="easy">سهلة</button></div>';
    } else {
      html += '<div class="btns"><button type="button" class="primary" id="reveal">ورّي الإجابة</button></div>';
    }
    $('#cardArea').innerHTML = html;
  }

  function renderStats() {
    var st = B.stats(state, Date.now());
    var html = '';
    html += '<div class="stat"><span class="k">كل البطاقات</span><span class="v">' + B.count(st.total, B.U.card) + '</span></div>';
    html += '<div class="stat"><span class="k">مستحق النهاردة</span><span class="v">' + B.toAr(st.due) + '</span></div>';
    html += '<div class="stat"><span class="k">مراجعات النهاردة</span><span class="v">' + B.count(st.todayReviews, B.U.review) + '</span></div>';
    html += '<div class="stat"><span class="k">سلسلة المراجعة</span><span class="v">' + (st.streak ? B.count(st.streak, B.U.day) : '—') + '</span>' +
      '<span class="d">' + (st.streak ? 'أيام متتالية فيها مراجعة واحدة على الأقل.' : 'لسه مفيش سلسلة.') + '</span></div>';
    $('#stats').innerHTML = html;
  }

  function renderList() {
    var list = $('#list');
    if (!state.cards.length) { list.innerHTML = '<li class="empty">مفيش بطاقات.</li>'; return; }
    var sorted = state.cards.slice().sort(function (a, b) { return a.due < b.due ? -1 : (a.due > b.due ? 1 : 0); });
    list.innerHTML = sorted.slice(0, 50).map(function (c) {
      return '<li><div class="row-main"><b>' + escapeHtml(c.front) + '</b>' +
        '<span class="when">' + arDate(c.due) + '</span></div>' +
        (c.back ? '<div class="meta">' + escapeHtml(c.back) + '</div>' : '') +
        '<button class="del" type="button" data-del="' + c.id + '">امسح</button></li>';
    }).join('');
  }

  function render() { renderReview(); renderStats(); renderList(); }
  function showErr(m) { $('#err').textContent = m || ''; }

  $('#form').addEventListener('submit', function (ev) {
    ev.preventDefault(); showErr('');
    var front = $('#front').value.trim(), back = $('#back').value.trim();
    if (!front) { showErr('اكتب سؤال البطاقة (الوجه).'); return; }
    state.cards.push(B.newCard(front, back, Date.now()));
    save();
    $('#front').value = ''; $('#back').value = '';
    render(); $('#front').focus();
  });

  document.addEventListener('click', function (ev) {
    if (ev.target.id === 'reveal' && showing) { showing.revealed = true; renderReview(); return; }
    var g = ev.target.closest('[data-grade]');
    if (g && showing) {
      B.review(showing.card, g.getAttribute('data-grade'), Date.now());
      state.reviews.push({ at: Date.now() });
      save(); showing = null; render(); return;
    }
    var d = ev.target.closest('[data-del]');
    if (d) {
      var id = d.getAttribute('data-del');
      state.cards = state.cards.filter(function (c) { return c.id !== id; });
      save(); showing = null; render();
    }
  });

  $('#export').addEventListener('click', function () {
    if (!state.cards.length) { showErr('مفيش بطاقات تتصدّر.'); return; }
    var blob = new Blob([B.csv(state.cards)], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'bitaqa.csv';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  });

  $('#importBtn').addEventListener('click', function () { $('#importFile').click(); });

  $('#importFile').addEventListener('change', function (ev) {
    var file = ev.target.files && ev.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onerror = function () { showErr('مش قادر أقرا الملف.'); ev.target.value = ''; };
    reader.onload = function () {
      var res;
      try { res = B.parseCsv(reader.result); } catch (e) { showErr('الملف مش CSV صالح.'); ev.target.value = ''; return; }
      if (res.noHeader) { showErr('الملف مفيهوش عمود front — استخدم ملف صدّرته بِطاقة.'); ev.target.value = ''; return; }
      if (!res.cards.length) { showErr('مفيش صفوف صالحة في الملف' + (res.bad ? ' — ' + B.toAr(res.bad) + ' صف ناقص أو غلط' : '') + '.'); ev.target.value = ''; return; }
      var seen = {};
      state.cards.forEach(function (c) { seen[(String(c.front) + '|' + String(c.back)).toLowerCase()] = 1; });
      var added = 0, dup = 0;
      res.cards.forEach(function (c) {
        var k = (c.front + '|' + c.back).toLowerCase();
        if (seen[k]) { dup++; return; }
        seen[k] = 1;
        state.cards.push({ id: B.makeId(), front: c.front, back: c.back, due: c.due, interval: c.interval, reps: c.reps, lapses: c.lapses });
        added++;
      });
      save(); showing = null; render();
      var msg = 'استوردت ' + B.toAr(added) + ' بطاقة';
      if (dup) msg += ' · تجاهلت ' + B.toAr(dup) + ' مكررة';
      if (res.bad) msg += ' · رفضت ' + B.toAr(res.bad) + ' صف ناقص أو غلط';
      showErr(msg + '.');
      ev.target.value = '';
    };
    reader.readAsText(file, 'utf-8');
  });

  render();
  if ('serviceWorker' in navigator) { window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); }); }
})();
