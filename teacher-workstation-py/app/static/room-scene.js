/* 教室场景复用挂载器
 * 供工作台首页等处嵌一块"教室大屏"，数据来自服务端 room_payload()，
 * 只读：点座位进学生档案，点黑板进课表 / 值日。 */
(function () {
  var TONE = { '迟到': 'amber', '早退': 'amber', '请假': 'red', '缺勤': 'red' };

  function cut(s, n) {
    s = String(s || '');
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }
  function hm(t) {
    var p = String(t || '0:0').split(':');
    return (+p[0] || 0) * 60 + (+p[1] || 0);
  }
  function nowMin() {
    var d = new Date();
    return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
  }
  function bellState(bell) {
    bell = bell || [];
    var cur = nowMin();
    for (var i = 0; i < bell.length; i++) {
      var s = hm(bell[i].s), e = hm(bell[i].e);
      if (cur >= s && cur < e) return { idx: i, phase: 'now', left: Math.max(1, Math.ceil(e - cur)) };
      if (cur < s) return { idx: i, phase: 'before', left: Math.max(1, Math.ceil(s - cur)) };
    }
    return { idx: Math.max(0, bell.length - 1), phase: 'end', left: 0 };
  }

  function rightLines(R) {
    var L = [];
    L.push(R.duty && R.duty.length
      ? ('值日：' + R.duty.slice(0, 3).join(' ') + (R.duty.length > 3 ? ' 等' + R.duty.length + '人' : ''))
      : '值日：今日未排');
    if (R.hw && R.hw.length) L.push(cut(R.hw[0].subject + '：' + R.hw[0].title, 14));
    else L.push('作业：已全部批改');
    if (R.unit) L.push(cut('进度：' + R.unit.title, 14));
    var leave = (R.students || []).filter(function (s) { return R.att[s.id] === '请假'; }).length;
    L.push(leave ? '今日：请假 ' + leave + ' 人' : '今日：全员到齐');
    return L;
  }

  function buildData(R, bs, extra, opts) {
    var lay = R.layout, seats = {}, views = {};
    (R.students || []).forEach(function (st) {
      if (!st.pos) return;
      seats[st.pos] = { id: st.id, name: st.name, group: st.group || 0, gender: st.gender || 'M' };
      var a = R.att[st.id], v = {};
      if (a && a !== '出勤') {
        v.chip = a; v.chipTone = TONE[a] || 'blue';
        if (a === '请假' || a === '缺勤') v.cls = 'ghost';
      }
      views[st.id] = v;
    });

    var items = [], done = 0;
    for (var i = 0; i < R.bell.length; i++) {
      var nm = R.tt[String(i + 1)] || (i === 8 ? '课后服务' : '自习');
      var stt = i < bs.idx ? 'past' : (i === bs.idx && bs.phase === 'now' ? 'now' : 'next');
      if (stt === 'past') done++;
      items.push({
        t: (i + 1) + ' ' + nm, st: stt,
        mine: !!(R.tt[String(i + 1)] && R.subject && R.tt[String(i + 1)] === R.subject)
      });
    }

    var board = {
      leftTitle: '今日课程 · ' + R.weekday,
      leftProg: done + '/' + R.bell.length,
      leftItems: items,
      rightTitle: '今日事项',
      rightLines: rightLines(R),
      leftAct: '/timetable',
      rightAct: '/duty',
      lTitle: '本周之星', stars: R.stars || [],
      rTitle: '待批作业', rColor: '#14b0a6',
      bdays: (R.hw || []).slice(0, 3).map(function (h) { return { name: h.subject, date: cut(h.title, 7) }; })
    };
    if (bs.phase === 'end') {
      board.screenTop = R.cls + ' · 今日课程已结束';
      board.screenBottom = '明天见';
    } else {
      var curName = R.tt[String(bs.idx + 1)] || (bs.idx === 8 ? '课后服务' : '自习');
      board.screenTop = R.cls + ' · ' + curName;
      board.countText = bs.phase === 'now' ? '距下课' : '距上课';
      board.days = bs.left; board.unit = '分钟';
      board.screenBottom = R.bell[bs.idx].s + ' - ' + R.bell[bs.idx].e;
    }

    return {
      rows: lay.rows, pairs: lay.pairs, per: lay.per,
      side: { l: lay.l, r: lay.r }, extra: extra || 0,
      flip: R.view === 'teacher',
      subjects: R.subjects, seats: seats, views: views, uni: '#2f7ff0',
      hwslot: R.hwslot || null,
      honor: R.honor || null,
      emptyCls: 'quiet',
      teacher: { gender: 'F', label: R.teacher + ' · ' + (R.isHr ? '班主任' : '任课老师') },
      board: board,
      duty: R.duty && R.duty.length ? { names: R.duty, set: true, day: '周' + String(R.weekday).replace('周', '') } : null
    };
  }

  function fitExtra(rows, pairs, per, side, W, H, flip) {
    var ratio = (W - 16) / Math.max(1, H - 16);
    var extra = 0, L0 = ART.layout(rows, pairs, 0, per, side, flip);
    for (var k = 0; k < 6; k++) {
      var diff = L0.H * ratio - L0.W;
      if (Math.abs(diff) < 4) break;
      extra = Math.max(0, extra + Math.round(diff / 2) * 2);
      L0 = ART.layout(rows, pairs, extra, per, side, flip);
    }
    return extra;
  }

  function drawClock(root) {
    var gs = root.querySelectorAll('g.clock');
    if (!gs.length) return;
    var d = new Date(), m = d.getMinutes() + d.getSeconds() / 60, h = (d.getHours() % 12) + m / 60;
    for (var i = 0; i < gs.length; i++) {
      var g = gs[i];
      var cx = parseFloat(g.getAttribute('data-cx')) || 0;
      var cy = parseFloat(g.getAttribute('data-cy')) || 0;
      var hh = g.querySelector('.clock-h'), mm = g.querySelector('.clock-m');
      if (hh) hh.setAttribute('transform', 'rotate(' + (h * 30).toFixed(2) + ' ' + cx + ' ' + cy + ')');
      if (mm) mm.setAttribute('transform', 'rotate(' + (m * 6).toFixed(2) + ' ' + cx + ' ' + cy + ')');
    }
  }

  function mount(host, R, opts) {
    opts = opts || {};
    var inner = document.createElement('div');
    inner.className = 'rs-inner';
    host.appendChild(inner);
    var lastIdx = -1, lastPhase = '';

    function render() {
      var bs = bellState(R.bell);
      var data = buildData(R, bs, 0, opts);
      var W = host.clientWidth || 1200, H = host.clientHeight || 720;
      data.extra = fitExtra(data.rows, data.pairs, data.per, data.side, W, H, data.flip);
      var res = ART.scene(data);
      inner.innerHTML = res.svg;
      var svg = inner.firstChild;
      if (svg) svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      drawClock(inner);
      lastIdx = bs.idx; lastPhase = bs.phase;
      bind();
      window.__roomRefresh = render;
      if (opts.onRender) opts.onRender(inner);
    }

    function bind() {
      var gs = inner.querySelectorAll('.seat');
      for (var i = 0; i < gs.length; i++) {
        (function (g) {
          g.addEventListener('click', function () {
            var sid = g.getAttribute('data-sid');
            if (!sid) return;
            if (opts.onSeat) { opts.onSeat(sid, g); return; }   // 交给页面自己处理（弹档案，不跳页）
            location.href = '/students/' + sid;
          });
        })(gs[i]);
      }
      var bs = inner.querySelectorAll('.board-act');
      for (var j = 0; j < bs.length; j++) {
        (function (g) {
          g.addEventListener('click', function () {
            var go = g.getAttribute('data-sact');
            if (go) location.href = go;
          });
        })(bs[j]);
      }
      var ho = inner.querySelectorAll('.hon-hit');
      for (var n = 0; n < ho.length; n++) {
        (function (g) {
          g.addEventListener('click', function () { if (window.RoomHonor) window.RoomHonor.open(R); });
        })(ho[n]);
      }
      var hs = inner.querySelectorAll('.hwslot');
      for (var k = 0; k < hs.length; k++) {
        (function (g) {
          g.addEventListener('click', function () {
            var sub = g.getAttribute('data-hw');
            if (sub && window.RoomHW) window.RoomHW.open(sub, R);
          });
        })(hs[k]);
      }
    }



    function tick() {
      var bs = bellState(R.bell);
      if (bs.idx !== lastIdx || bs.phase !== lastPhase) { render(); return; }
      var num = inner.querySelector('.scr-num');
      if (num && bs.phase !== 'end' && String(bs.left) !== num.textContent) num.textContent = bs.left;
      drawClock(inner);
    }

    render();
    var timer = setInterval(tick, 1000);
    var rt = null;
    window.addEventListener('resize', function () {
      clearTimeout(rt);
      rt = setTimeout(render, 220);
    });
    return { render: render, inner: inner, stop: function () { clearInterval(timer); } };
  }

  window.RoomScene = { mount: mount, bellState: bellState, hm: hm, nowMin: nowMin };
})();
