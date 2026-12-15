/* 随机点名动效（大屏 /room 与工作台首页课堂场景共用）
 * 用法：RoomPick.init({ host: 含 svg 的容器, room: R, praise: '/room/praise' }).roll()
 */
(function () {
  var NS = 'http://www.w3.org/2000/svg';

  var FACE =
    '<svg viewBox="0 0 48 48" aria-hidden="true">' +
    '<path d="M13 15.4c0-6.3 4.9-9.6 11-9.6s11 3.3 11 9.6z" fill="#24262b"/>' +
    '<rect x="7.4" y="13.8" width="33.2" height="4.4" rx="2.2" fill="#24262b"/>' +
    '<circle cx="24" cy="29.2" r="12.6" fill="#24262b"/>' +
    '<circle cx="19" cy="27.4" r="4.2" fill="#fff"/>' +
    '<circle cx="29" cy="27.4" r="4.2" fill="#fff"/>' +
    '<circle cx="19.7" cy="27.9" r="1.7" fill="#24262b"/>' +
    '<circle cx="29.7" cy="27.9" r="1.7" fill="#24262b"/>' +
    '<path d="M20.8 34.4c2 1.5 4.4 1.5 6.4 0" stroke="#fff" stroke-width="1.6" stroke-linecap="round" fill="none"/>' +
    '</svg>';

  function init(opt) {
    var host = opt.host;
    host.classList.add('rk-host');
    var R = opt.room || { students: [], att: {} };
    var att = R.att || {};
    var praiseUrl = opt.praise || '/room/praise';
    var byId = {};
    (R.students || []).forEach(function (s) { byId[s.id] = s; });

    var card = document.createElement('div');
    card.className = 'rk-card';
    card.innerHTML =
      '<div class="rk-tag">请回答问题</div>' +
      '<div class="rk-row">' +
      '<span class="rk-face">' + FACE + '</span>' +
      '<div class="rk-main"><b></b><i></i></div>' +
      '<div class="rk-btns"><button class="good">回答很棒 +1</button>' +
      '<button class="again">再抽一个</button></div>' +
      '</div>' +
      '<button class="rk-x" title="关闭">×</button>';
    document.body.appendChild(card);
    if (opt.top != null) card.style.top = opt.top + 'px';

    var nameEl = card.querySelector('.rk-main b');
    var subEl = card.querySelector('.rk-main i');
    var faceEl = card.querySelector('.rk-face');
    var goodBtn = card.querySelector('.good');
    var againBtn = card.querySelector('.again');
    var xBtn = card.querySelector('.rk-x');

    var ring = null, winSeat = null, picked = null, rolling = false, timer = null;

    function svg() { return host.querySelector('svg'); }

    function ensureRing() {
      var s = svg();
      ring = null;
      if (!s) return;
      var old = s.querySelector('#rkRing');
      if (old) old.parentNode.removeChild(old);
      ring = document.createElementNS(NS, 'rect');
      ring.setAttribute('id', 'rkRing');
      ring.setAttribute('rx', '12');
      ring.setAttribute('fill', 'none');
      ring.setAttribute('stroke', '#2f7ff0');
      ring.setAttribute('stroke-width', '3.2');
      ring.style.opacity = '0';
      s.appendChild(ring);
    }

    function ringAt(g, ms) {
      if (!ring || !g) return;
      var h = g.querySelector('.hit'), b = h ? h.getBBox() : g.getBBox();
      var t = ms || 0;
      ring.style.transition = t
        ? ('x ' + t + 'ms linear, y ' + t + 'ms linear, width ' + t + 'ms linear, height ' + t + 'ms linear')
        : 'none';
      ring.setAttribute('x', (b.x - 3).toFixed(1));
      ring.setAttribute('y', (b.y - 5).toFixed(1));
      ring.setAttribute('width', (b.width + 6).toFixed(1));
      ring.setAttribute('height', (b.height + 7).toFixed(1));
      ring.style.opacity = '1';
    }

    function clear(keepCard) {
      var hs = host.querySelectorAll('.seat.rk-hot, .seat.rk-win, .seat.rk-hand');
      for (var i = 0; i < hs.length; i++) hs[i].classList.remove('rk-hot', 'rk-win', 'rk-hand');
      host.classList.remove('rk-mode');
      if (ring) {
        ring.style.opacity = '0';
        ring.style.animation = '';
        ring.style.transition = 'none';
      }
      winSeat = null;
      if (!keepCard) {
        card.classList.remove('on', 'busy');
        picked = null;
      }
    }

    function reset() {
      clearTimeout(timer);
      rolling = false;
      clear(false);
      ensureRing();
    }

    function pool() {
      var out = [], gs = host.querySelectorAll('.seat[data-sid]');
      for (var i = 0; i < gs.length; i++) {
        var g = gs[i], sid = g.getAttribute('data-sid'), a = att[sid];
        if (a === '请假' || a === '缺勤') continue;
        out.push(g);
      }
      if (!out.length) for (var j = 0; j < gs.length; j++) out.push(gs[j]);
      return out;
    }

    function rc(key) {
      var m = /^(\d+)-(\d+)$/.exec(key || '');
      if (m) return { r: +m[1], c: +m[2] };
      var m2 = /^([LR])(\d+)$/.exec(key || '');
      if (m2) return { r: 900 + (m2[1] === 'L' ? 0 : 1), c: +m2[2] };
      return { r: 999, c: 0 };
    }

    function ringOrder(list) {
      var ok = {}, arr = [], gs, i, g;
      for (i = 0; i < list.length; i++) ok[list[i].getAttribute('data-sid')] = 1;
      gs = host.querySelectorAll('.seat[data-sid]');
      for (i = 0; i < gs.length; i++) {
        g = gs[i];
        if (ok[g.getAttribute('data-sid')]) arr.push(g);
      }
      arr.sort(function (a, b) {
        var pa = rc(a.getAttribute('data-seat')), pb = rc(b.getAttribute('data-seat'));
        return (pa.r - pb.r) || (pa.c - pb.c);
      });
      return arr;
    }

    function finish(g) {
      rolling = false;
      if (!g) { clear(false); return; }
      var sid = g.getAttribute('data-sid'), st = byId[sid] || {};
      g.classList.remove('rk-hot');
      g.classList.add('rk-win', 'rk-hand');
      winSeat = g;
      picked = sid;
      ringAt(g, 0);
      if (ring) ring.style.animation = '';

      nameEl.textContent = st.name || (g.querySelector('.lbl') || {}).textContent || '';
      subEl.textContent = st.no ? ('学号 ' + st.no) : '本班学生';
      if (faceEl && window.ART && ART.avatar) {
        try { faceEl.innerHTML = ART.avatar(st, 48, { bg: false }); } catch (e) { }
      }

      goodBtn.classList.remove('done');
      goodBtn.textContent = '回答很棒 +1';
      if (st.praise) { goodBtn.classList.add('done'); goodBtn.textContent = '已 +' + st.praise; }

      card.classList.remove('busy');
      card.classList.add('on');
      if (opt.onPick) opt.onPick(st, g);
    }

    function roll() {
      if (rolling) return;
      var list = pool();
      if (!list.length) return;
      clear(true);
      ensureRing();
      var order = ringOrder(list);
      if (!order.length) return;
      rolling = true;
      if (ring) ring.style.animation = 'none';

      card.classList.add('on', 'busy');
      host.classList.add('rk-mode');
      subEl.textContent = '';

      var seq = [], k, d = 72;
      for (k = 0; k < 14; k++) seq.push(46);
      for (k = 0; k < 7; k++) { seq.push(Math.round(d)); d *= 1.42; }

      var idx = Math.floor(Math.random() * order.length), n = 0, cur = null;

      function show(g) {
        var st = g ? byId[g.getAttribute('data-sid')] : null;
        nameEl.textContent = st ? st.name : (g ? (g.querySelector('.lbl') || {}).textContent || '' : '');
        nameEl.classList.remove('tick');
        void nameEl.offsetWidth;
        nameEl.classList.add('tick');
      }

      ringAt(order[idx], 0);
      cur = order[idx];
      cur.classList.add('rk-hot');
      show(cur);

      function step() {
        if (!rolling) return;
        idx = (idx + 1) % order.length;
        n++;
        var gap = seq[Math.min(n - 1, seq.length - 1)];
        if (cur) cur.classList.remove('rk-hot');
        cur = order[idx];
        cur.classList.add('rk-hot');
        show(cur);
        ringAt(cur, Math.max(34, Math.round(gap * 0.66)));
        if (n >= seq.length) {
          timer = setTimeout(function () { if (rolling) finish(cur); }, 170);
          return;
        }
        timer = setTimeout(step, seq[n - 1]);
      }
      timer = setTimeout(step, seq[0]);
    }

    againBtn.addEventListener('click', function () { againBtn.blur(); roll(); });
    xBtn.addEventListener('click', function () { clear(false); });
    goodBtn.addEventListener('click', function () {
      if (!picked) return;
      var b = goodBtn, fd = new FormData();
      fd.append('sid', picked);
      fetch(praiseUrl, { method: 'POST', body: fd })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          if (j && j.ok) {
            b.textContent = '已 +' + j.n;
            b.classList.add('done');
            var st = byId[picked];
            if (st) st.praise = j.n;
          }
        })
        .catch(function () {});
    });

    window.addEventListener('resize', function () {
      clearTimeout(timer);
      rolling = false;
      clear(false);
    });

    return { roll: roll, reset: reset, card: card, busy: function () { return rolling; } };
  }

  window.RoomPick = { init: init };
})();
