/* بِطاقة — منطق المراجعة المتباعدة. بلا أي مكتبة خارجية. */
(function (root) {
  'use strict';
  var AR = '٠١٢٣٤٥٦٧٨٩';
  function toAr(n) { return String(n).replace(/[0-9]/g, function (d) { return AR[+d]; }); }
  function toEn(s) { return String(s).replace(/[٠-٩]/g, function (d) { return String(AR.indexOf(d)); }).replace(/[^\d]/g, ''); }
  function arPlural(n, f) {
    var m = n % 100;
    if (n === 1) return f.one;
    if (n === 2) return f.two;
    if (m >= 3 && m <= 10) return f.few;
    return f.many;
  }
  var U = {
    card: { one: 'بطاقة', oneFull: 'بطاقة واحدة', two: 'بطاقتين', few: 'بطاقات', many: 'بطاقة' },
    day: { one: 'يوم', oneFull: 'يوم واحد', two: 'يومين', few: 'أيام', many: 'يوم' },
    review: { one: 'مراجعة', oneFull: 'مراجعة واحدة', two: 'مراجعتين', few: 'مراجعات', many: 'مراجعة' }
  };
  function count(n, unit) { if (n === 1) return unit.oneFull; if (n === 2) return unit.two; return toAr(n) + ' ' + arPlural(n, unit); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dayKey(ts) { var d = new Date(ts); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function keyToDate(k) { var p = String(k).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(k, n) { var d = keyToDate(k); d.setDate(d.getDate() + n); return dayKey(d.getTime()); }
  var STEPS = { hard: 1, good: 3, easy: 7 };
  function newCard(front, back, now) {
    return { id: makeId(), front: String(front).slice(0, 200), back: String(back).slice(0, 300), due: dayKey(now || Date.now()), interval: 0, reps: 0, lapses: 0 };
  }
  function review(card, grade, now) {
    var base = STEPS[grade] || 3;
    var next = card.interval > 0 ? Math.max(base, Math.round(card.interval * (grade === 'easy' ? 2.5 : (grade === 'good' ? 1.8 : 0.5)))) : base;
    next = Math.min(next, 365);
    card.interval = next;
    card.due = addDays(dayKey(now || Date.now()), next);
    card.reps += 1;
    if (grade === 'hard') card.lapses += 1;
    return card;
  }
  function dueList(cards, now) {
    var t = dayKey(now || Date.now());
    return cards.filter(function (c) { return c.due <= t; }).sort(function (a, b) { return a.due < b.due ? -1 : (a.due > b.due ? 1 : 0); });
  }
  function streak(reviews, now) {
    var m = {};
    reviews.forEach(function (r) { m[dayKey(r.at)] = true; });
    var k = dayKey(now || Date.now()), n = 0;
    if (!m[k]) k = addDays(k, -1);
    while (m[k]) { n += 1; k = addDays(k, -1); }
    return n;
  }
  function stats(state, now) {
    var due = dueList(state.cards, now);
    var t = dayKey(now || Date.now());
    var todayReviews = state.reviews.filter(function (r) { return dayKey(r.at) === t; }).length;
    return { total: state.cards.length, due: due.length, dueCards: due, todayReviews: todayReviews, streak: streak(state.reviews, now) };
  }
  function csv(cards) {
    var head = 'front,back,due,interval_days,reviews,lapses';
    var lines = cards.map(function (c) {
      var esc = function (x) { return '"' + String(x || '').replace(/"/g, '""') + '"'; };
      return [esc(c.front), esc(c.back), c.due, c.interval, c.reps, c.lapses].join(',');
    });
    return '\ufeff' + head + '\n' + lines.join('\n') + '\n';
  }

  function parseCsv(text) {
    var s = String(text || '').replace(/^\ufeff/, '');
    var rows = [], cur = [], field = '', inQ = false;
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (inQ) {
        if (ch === '"') { if (s[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
        else field += ch;
      } else if (ch === '"') inQ = true;
      else if (ch === ',') { cur.push(field); field = ''; }
      else if (ch === '\n') { cur.push(field); field = ''; rows.push(cur); cur = []; }
      else if (ch !== '\r') field += ch;
    }
    if (field !== '' || cur.length) { cur.push(field); rows.push(cur); }
    rows = rows.filter(function (r) { return r.join('').trim() !== ''; });
    if (!rows.length) return { cards: [], bad: 0, total: 0, noHeader: false };
    var head = rows[0].map(function (h) { return String(h).trim().toLowerCase(); });
    var idx = {}; head.forEach(function (h, i) { idx[h] = i; });
    if (idx.front === undefined) return { cards: [], bad: Math.max(rows.length - 1, 0), total: rows.length - 1, noHeader: true };
    var cards = [], bad = 0;
    rows.slice(1).forEach(function (r) {
      var front = String(r[idx.front] === undefined ? '' : r[idx.front]).trim();
      var back = String(idx.back === undefined ? '' : (r[idx.back] || '')).trim();
      var due = String(idx.due === undefined ? '' : (r[idx.due] || '')).trim();
      var iv = idx.interval_days === undefined ? 0 : +r[idx.interval_days];
      var rp = idx.reviews === undefined ? 0 : +r[idx.reviews];
      var lp = idx.lapses === undefined ? 0 : +r[idx.lapses];
      if (!front) { bad++; return; }
      if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) { bad++; return; }
      if (due && dayKey(keyToDate(due)) !== due) { bad++; return; }
      cards.push({ front: front.slice(0, 200), back: back.slice(0, 300), due: due || dayKey(Date.now()),
        interval: iv > 0 ? iv : 0, reps: rp > 0 ? rp : 0, lapses: lp > 0 ? lp : 0 });
    });
    return { cards: cards, bad: bad, total: rows.length - 1, noHeader: false };
  }

  function normalize(raw) {
    var s = { cards: [], reviews: [] };
    if (raw && Array.isArray(raw.cards)) {
      s.cards = raw.cards.filter(function (c) { return c && c.front; }).map(function (c) {
        return { id: c.id || makeId(), front: String(c.front).slice(0, 200), back: String(c.back || '').slice(0, 300),
          due: c.due || dayKey(Date.now()), interval: c.interval || 0, reps: c.reps || 0, lapses: c.lapses || 0 };
      });
    }
    if (raw && Array.isArray(raw.reviews)) {
      s.reviews = raw.reviews.filter(function (r) { return r && typeof r.at === 'number'; }).map(function (r) { return { at: r.at }; });
    }
    return s;
  }
  function makeId() {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) { var a = new Uint32Array(2); crypto.getRandomValues(a); return a[0].toString(36) + a[1].toString(36); }
    return String(Date.now()) + Math.floor(Math.random() * 1000);
  }
  root.BITA = { toAr: toAr, toEn: toEn, arPlural: arPlural, count: count, U: U, STEPS: STEPS,
    dayKey: dayKey, addDays: addDays, keyToDate: keyToDate, newCard: newCard, review: review,
    dueList: dueList, streak: streak, stats: stats, csv: csv, normalize: normalize, parseCsv: parseCsv, makeId: makeId };
})(window);
