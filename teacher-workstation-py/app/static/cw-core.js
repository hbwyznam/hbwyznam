/* 课堂互动课件引擎 —— 从原版 workstation-teacher 抽出的 13 个模块段，零依赖，只用 CW.* 与浏览器接口 */
var CW_PARTS = [];
CW_PARTS.push(function (CW) {
  CW.W = 1600; CW.H = 900; CW.HEAD = 76;
  CW.types = {}; CW.order = [];
  /* 页面类型：{ name, sub[学科], ico, desc, ai(给推理模型看的参数说明), fields(编辑器表单), presets[{ name, desc, p }], norm(p), mount(host, p, env) } */
  CW.def = function (type, d) { d.type = type; CW.types[type] = d; CW.order.push(type); };

  /* ---------- 小工具 ---------- */
  CW.esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); };
  CW.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  CW.lerp = function (a, b, t) { return a + (b - a) * t; };
  CW.num = function (v, d, a, b) { v = parseFloat(v); if (isNaN(v)) v = d; if (a !== undefined) v = Math.max(a, v); if (b !== undefined) v = Math.min(b, v); return v; };
  CW.str = function (v, max) { v = v == null ? '' : String(v); return max ? v.slice(0, max) : v; };
  CW.arr = function (v) { return Array.isArray(v) ? v : []; };
  CW.fx = function (v, d) { if (v === null || v === undefined || isNaN(v) || !isFinite(v)) return '—'; d = d === undefined ? 2 : d; var s = (+v).toFixed(d); if (/^-0\.?0*$/.test(s)) s = s.slice(1); return s; };
  CW.trim0 = function (v, d) { var s = CW.fx(v, d === undefined ? 2 : d); return s.indexOf('.') >= 0 ? s.replace(/0+$/, '').replace(/\.$/, '') : s; };
  CW.rad = function (d) { return d * Math.PI / 180; };
  CW.deg = function (r) { return r * 180 / Math.PI; };
  CW.uid = function (p) { return (p || 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };
  CW.el = function (tag, cls, html, host) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; if (host) host.appendChild(e); return e; };
  CW.COL = { blue: '#2f7ff0', red: '#e5483b', green: '#1d9a57', amber: '#e89a0c', violet: '#7a5af5', teal: '#14b0a6', ink: '#171717', ink2: '#5c5c5a', ink3: '#9a9a97', line: '#e6e6e3', pink: '#e2569a' };
  CW.PAL = ['#2f7ff0', '#e5483b', '#1d9a57', '#e89a0c', '#7a5af5', '#14b0a6', '#e2569a', '#8a6d3b'];
  /* 颜色调淡、调深、调透明：老一点的浏览器不认 CSS 的 color-mix，这几种颜色在这里算好了再交给样式用。
     k 是这种颜色占的比例（0–1）；to 写 'w' 掺白、'k' 掺黑，写 'a' 得到一个半透明的颜色 */
  CW.mix = function (hex, k, to) { var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '') || [0, '2f', '7f', 'f0'], c = [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)]; if (to === 'a') return 'rgba(' + c.join(',') + ',' + k + ')'; var b = to === 'k' ? 0 : 255; return 'rgb(' + c.map(function (v) { return Math.round(v * k + b * (1 - k)); }).join(',') + ')'; };
  /* 一组配套的颜色变量：--c 本色，--c1 很淡的底，--c2 深一点的字，--c3 半透明的光晕，--c4 浅浅的高亮 */
  CW.tones = function (hex) { return '--c:' + hex + ';--c1:' + CW.mix(hex, 0.15, 'w') + ';--c2:' + CW.mix(hex, 0.8, 'k') + ';--c3:' + CW.mix(hex, 0.34, 'a') + ';--c4:' + CW.mix(hex, 0.2, 'a'); };

  /* 带公式的文字：工作台里用它自己的公式渲染（CW.mx）；导出的课件里，每一段 $…$ 去查预先渲染好的对照表（CW.mxMap） */
  CW.rich = function (s) {
    s = s == null ? '' : String(s);
    var h;
    if (s.indexOf('$') >= 0 && CW.mx) h = CW.mx(s);
    else if (s.indexOf('$') >= 0 && CW.mxMap) h = s.split(/(\$[^$]+\$)/).map(function (seg) { return seg.charAt(0) === '$' && seg.length > 2 && CW.mxMap[seg] !== undefined ? CW.mxMap[seg] : CW.esc(seg).replace(/\n/g, '<br>'); }).join('');
    else h = CW.esc(s).replace(/\n/g, '<br>');
    return h.replace(/\*\*([^*<]+)\*\*/g, '<b>$1</b>');
  };
  /* 一行一条的文字 → 数组 */
  CW.lines = function (v) { if (Array.isArray(v)) return v.map(function (x) { return CW.str(x).trim(); }).filter(Boolean); return CW.str(v).split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean); };

  /* ---------- 清理：一个页面里的定时器、动画、事件都登记到 env.kill，换页时统一收掉 ---------- */
  CW.own = function (env, fn) { env.kill.push(fn); return fn; };
  CW.on = function (env, target, type, fn, opt) { target.addEventListener(type, fn, opt); env.kill.push(function () { target.removeEventListener(type, fn, opt); }); };
  CW.every = function (env, ms, fn) { var t = setInterval(fn, ms); env.kill.push(function () { clearInterval(t); }); return t; };
  CW.after = function (env, ms, fn) { var t = setTimeout(fn, ms); env.kill.push(function () { clearTimeout(t); }); return t; };
  /* 动画循环：fn(dt 秒, t 累计秒)；返回 { run, stop(), start(), toggle() } */
  CW.loop = function (env, fn, auto) {
    var L = { run: false, t: 0 }, last = 0, id = 0;
    function tick(now) { if (!L.run) return; var dt = Math.min(0.05, (now - last) / 1000); last = now; L.t += dt; fn(dt, L.t); id = requestAnimationFrame(tick); }
    L.start = function () { if (L.run) return; L.run = true; last = performance.now(); id = requestAnimationFrame(tick); };
    L.stop = function () { L.run = false; cancelAnimationFrame(id); };
    L.toggle = function () { if (L.run) L.stop(); else L.start(); return L.run; };
    env.kill.push(L.stop);
    if (auto) L.start();
    return L;
  };

  /* ---------- 控件 ---------- */
  CW.panel = function (host, title, cls) {
    var p = CW.el('div', 'cw-panel' + (cls ? ' ' + cls : ''), title ? '<div class="cw-ptitle">' + title + '</div>' : '', host);
    return CW.el('div', 'cw-pbody', '', p);
  };
  /* 滑块：o = { label, min, max, step, val, unit, dec, on(v), fmt(v) } */
  CW.slider = function (host, o) {
    var dec = o.dec !== undefined ? o.dec : (String(o.step || 1).split('.')[1] || '').length;
    var w = CW.el('div', 'cw-slider', '<div class="cw-srow"><span class="cw-slabel">' + o.label + '</span><b class="cw-sval"></b></div><input type="range" min="' + o.min + '" max="' + o.max + '" step="' + (o.step || 1) + '" value="' + o.val + '"><div class="cw-sends"><span>' + CW.trim0(o.min, dec) + '</span><span>' + CW.trim0(o.max, dec) + '</span></div>', host);
    var inp = w.querySelector('input'), out = w.querySelector('.cw-sval');
    function show() { var v = +inp.value; out.innerHTML = (o.fmt ? o.fmt(v) : CW.fx(v, dec)) + (o.unit ? '<small> ' + o.unit + '</small>' : ''); var k = (v - o.min) / ((o.max - o.min) || 1) * 100; inp.style.setProperty('--k', k + '%'); }
    inp.addEventListener('input', function () { show(); if (o.on) o.on(+inp.value); });
    show();
    return { el: w, get: function () { return +inp.value; }, set: function (v, quiet) { inp.value = v; show(); if (!quiet && o.on) o.on(+inp.value); }, range: function (a, b) { inp.min = a; inp.max = b; o.min = a; o.max = b; show(); } };
  };
  /* 分段按钮：opts = [[值, 文字], …] */
  CW.seg = function (host, opts, val, on, cls) {
    var w = CW.el('div', 'cw-seg' + (cls ? ' ' + cls : ''), opts.map(function (x) { return '<button type="button" data-v="' + CW.esc(x[0]) + '"' + (String(x[0]) === String(val) ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join(''), host);
    var cur = val;
    w.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; cur = b.getAttribute('data-v'); Array.prototype.forEach.call(w.children, function (c) { c.classList.toggle('on', c === b); }); if (on) on(cur); });
    return { el: w, get: function () { return cur; }, set: function (v) { cur = v; Array.prototype.forEach.call(w.children, function (c) { c.classList.toggle('on', c.getAttribute('data-v') === String(v)); }); } };
  };
  CW.btn = function (host, label, on, cls) { var b = CW.el('button', 'cw-btn' + (cls ? ' ' + cls : ''), label, host); b.type = 'button'; if (on) b.addEventListener('click', function (e) { on(b, e); }); return b; };
  CW.check = function (host, label, val, on) {
    var w = CW.el('label', 'cw-check', '<input type="checkbox"' + (val ? ' checked' : '') + '><span>' + label + '</span>', host), i = w.querySelector('input');
    i.addEventListener('change', function () { if (on) on(i.checked); });
    return { el: w, get: function () { return i.checked; }, set: function (v) { i.checked = !!v; } };
  };
  /* 读数：items = [{ k, l 名称, u 单位, c 颜色 }]；set({ k: 值或文字 }) */
  CW.read = function (host, items, cols) {
    var w = CW.el('div', 'cw-reads', items.map(function (x) { return '<div class="cw-read"' + (x.w ? ' style="grid-column:span ' + x.w + '"' : '') + ' data-k="' + x.k + '"><span>' + x.l + '</span><b' + (x.c ? ' style="color:' + x.c + '"' : '') + '>—</b>' + (x.u ? '<small>' + x.u + '</small>' : '') + '</div>'; }).join(''), host);
    if (cols) w.style.gridTemplateColumns = 'repeat(' + cols + ', 1fr)';
    var map = {}; Array.prototype.forEach.call(w.children, function (c) { map[c.getAttribute('data-k')] = c.querySelector('b'); });
    return { el: w, set: function (o) { Object.keys(o).forEach(function (k) { if (map[k]) map[k].textContent = o[k]; }); } };
  };
  /* 引导问题：list = [{ q, a }] 或 ['问题', …] */
  CW.qa = function (host, list, title) {
    list = CW.arr(list).map(function (x) { return typeof x === 'string' ? { q: x, a: '' } : { q: CW.str(x && (x.q || x.t || x.question)), a: CW.str(x && (x.a || x.answer || x.ans)) }; }).filter(function (x) { return x.q; });
    if (!list.length) return null;
    var w = CW.el('div', 'cw-qa', (title ? '<div class="cw-qa-t">' + title + '</div>' : '') + list.map(function (x, i) {
      return '<div class="cw-q"><i>' + (i + 1) + '</i><div class="cw-q-b"><div class="cw-q-q">' + CW.rich(x.q) + '</div>' + (x.a ? '<div class="cw-q-a">' + CW.rich(x.a) + '</div><button type="button">看参考答案</button>' : '') + '</div></div>';
    }).join(''), host);
    w.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; var q = b.closest('.cw-q'), on = q.classList.toggle('open'); b.textContent = on ? '收起' : '看参考答案'; });
    return w;
  };
  /* 舞台下面的「想一想」：一次只看一个问题，点序号换题，答案往上展开。要在量画布大小之前调用（它会占掉底部一条） */
  CW.qaBar = function (mid, list) {
    list = CW.arr(list).map(function (x) { return typeof x === 'string' ? { q: x, a: '' } : { q: CW.str(x && (x.q || x.t || x.question)), a: CW.str(x && (x.a || x.answer || x.ans)) }; }).filter(function (x) { return x.q; });
    if (!list.length) return null;
    mid.style.position = 'relative'; mid.style.paddingBottom = '100px';
    var w = CW.el('div', 'cw-qbar', '<div class="cw-qbar-n">' + list.map(function (x, i) { return '<button type="button" data-i="' + i + '">' + (i + 1) + '</button>'; }).join('') + '</div><div class="cw-qbar-b"><div class="cw-qbar-q"></div><div class="cw-qbar-a"></div></div><button type="button" class="cw-qbar-t"></button>', mid), cur = 0;
    function show(i) { cur = i; w.classList.remove('open'); Array.prototype.forEach.call(w.querySelectorAll('.cw-qbar-n button'), function (b, k) { b.classList.toggle('on', k === i); }); w.querySelector('.cw-qbar-q').innerHTML = '<b>想一想</b>' + CW.rich(list[i].q); w.querySelector('.cw-qbar-a').innerHTML = CW.rich(list[i].a); var t = w.querySelector('.cw-qbar-t'); t.textContent = '看参考答案'; t.style.display = list[i].a ? '' : 'none'; }
    w.addEventListener('click', function (e) { var n = e.target.closest('.cw-qbar-n button'); if (n) { show(+n.getAttribute('data-i')); return; } if (e.target.closest('.cw-qbar-t')) { var on = w.classList.toggle('open'); w.querySelector('.cw-qbar-t').textContent = on ? '收起' : '看参考答案'; } });
    show(0);
    return w;
  };
  /* 仿真类页面的版式：左边参数、中间舞台、右边图像和读数、下面引导问题 */
  CW.lab = function (host, o) {
    o = o || {};
    var w = CW.el('div', 'cw-lab', '', host);
    w.style.gridTemplateColumns = (o.left === 0 ? '' : (o.left || 340) + 'px ') + '1fr' + (o.right === 0 ? '' : ' ' + (o.right || 380) + 'px');
    var L = { el: w };
    if (o.left !== 0) L.left = CW.el('div', 'cw-col', '', w);
    L.mid = CW.el('div', 'cw-col cw-mid', '', w);
    if (o.right !== 0) L.right = CW.el('div', 'cw-col', '', w);
    return L;
  };
  CW.tip = function (host, html, cls) { return CW.el('div', 'cw-tip' + (cls ? ' ' + cls : ''), html, host); };

  /* ---------- 画布 ---------- */
  CW.canvas = function (host, w, h, env) {
    var el = CW.el('canvas', 'cw-cv', null, host), g = el.getContext('2d');
    var cv = { el: el, g: g, w: w, h: h, draw: null };
    el.style.width = w + 'px'; el.style.height = h + 'px';
    cv.fit = function () {
      var k = (env && env.scale ? env.scale() : 1) * (window.devicePixelRatio || 1);
      k = CW.clamp(k, 0.5, 4); cv.k = k;
      var W = Math.round(w * k), H = Math.round(h * k);
      if (el.width !== W || el.height !== H) { el.width = W; el.height = H; }
    };
    cv.paint = function () { if (!cv.k) cv.fit(); g.setTransform(cv.k, 0, 0, cv.k, 0, 0); g.clearRect(0, 0, w, h); if (cv.draw) cv.draw(g, w, h); };
    cv.pos = function (e) { var r = el.getBoundingClientRect(), t = e.touches && e.touches[0] ? e.touches[0] : e; return { x: (t.clientX - r.left) / (r.width || 1) * w, y: (t.clientY - r.top) / (r.height || 1) * h }; };
    /* 拖动：o = { down(p) → 返回要拖的东西或 null, move(target, p), up(target, p), hover(p) } */
    cv.drag = function (o) {
      var cur = null;
      function down(e) { var p = cv.pos(e); cur = o.down ? o.down(p, e) : true; if (cur != null && cur !== false) { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (x) { } if (o.move) o.move(cur, p, e); } else cur = null; }
      function move(e) { var p = cv.pos(e); if (cur != null) { e.preventDefault(); if (o.move) o.move(cur, p, e); } else if (o.hover) o.hover(p, e); }
      function up(e) { if (cur != null) { var p = cv.pos(e); if (o.up) o.up(cur, p, e); cur = null; } }
      el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
      el.style.touchAction = 'none';
    };
    cv.fit();
    if (env) { env.cvs.push(cv); }
    return cv;
  };
  CW.G = {
    line: function (g, x1, y1, x2, y2, c, w, dash) { g.save(); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.strokeStyle = c || '#171717'; g.lineWidth = w || 2; if (dash) g.setLineDash(dash); g.lineCap = 'round'; g.stroke(); g.restore(); },
    /* 箭头：o = { c 颜色, w 线宽, label, head 箭头大小, dash, lp 标签位置 0–1, lo 标签偏移 } */
    arrow: function (g, x1, y1, x2, y2, o) {
      o = o || {}; var c = o.c || '#171717', w = o.w || 3, hd = o.head || (8 + w * 2), a = Math.atan2(y2 - y1, x2 - x1), len = Math.hypot(x2 - x1, y2 - y1);
      if (len < 1.5) return;
      g.save(); g.strokeStyle = c; g.fillStyle = c; g.lineWidth = w; g.lineCap = 'round'; if (o.dash) g.setLineDash(o.dash);
      var bx = x2 - Math.cos(a) * Math.min(hd * 0.8, len), by = y2 - Math.sin(a) * Math.min(hd * 0.8, len);
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(bx, by); g.stroke(); g.setLineDash([]);
      g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 - hd * Math.cos(a - 0.42), y2 - hd * Math.sin(a - 0.42)); g.lineTo(x2 - hd * Math.cos(a + 0.42), y2 - hd * Math.sin(a + 0.42)); g.closePath(); g.fill();
      if (o.label) { var lp = o.lp === undefined ? 1 : o.lp, lo = o.lo === undefined ? 16 : o.lo, lx = x1 + (x2 - x1) * lp + Math.cos(a) * (lp === 1 ? lo : 0) - Math.sin(a) * (lp === 1 ? 0 : lo), ly = y1 + (y2 - y1) * lp + Math.sin(a) * (lp === 1 ? lo : 0) + Math.cos(a) * (lp === 1 ? 0 : lo); CW.G.text(g, o.label, lx, ly, { c: c, size: o.size || 18, bold: 1, align: 'center', base: 'middle', halo: 1 }); }
      g.restore();
    },
    /* 文字：o = { c, size, bold, align, base, halo 白色描边, font, bg 底色 } */
    text: function (g, s, x, y, o) {
      o = o || {}; g.save();
      g.font = (o.bold ? '600 ' : '') + (o.size || 18) + 'px ' + (o.font || CW.FONT);
      g.textAlign = o.align || 'left'; g.textBaseline = o.base || 'alphabetic';
      if (o.bg) { var m = g.measureText(s), pw = m.width + 16, ph = (o.size || 18) + 10, px = o.align === 'center' ? x - pw / 2 : o.align === 'right' ? x - pw + 8 : x - 8, py = o.base === 'middle' ? y - ph / 2 : o.base === 'top' ? y - 5 : y - ph + 6; g.fillStyle = o.bg; CW.G.rr(g, px, py, pw, ph, 8); g.fill(); }
      if (o.halo) { g.lineWidth = 5; g.strokeStyle = o.haloC || 'rgba(255,255,255,.92)'; g.lineJoin = 'round'; g.strokeText(s, x, y); }
      g.fillStyle = o.c || '#171717'; g.fillText(s, x, y); g.restore();
    },
    rr: function (g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); },
    dot: function (g, x, y, r, c, ring) { g.save(); g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fillStyle = c || '#171717'; g.fill(); if (ring) { g.lineWidth = 2.5; g.strokeStyle = ring; g.stroke(); } g.restore(); },
    /* 角的弧线和度数 */
    arc: function (g, x, y, r, a0, a1, c, label) { g.save(); g.beginPath(); g.arc(x, y, r, a0, a1, a1 < a0); g.strokeStyle = c || '#e89a0c'; g.lineWidth = 2; g.stroke(); if (label) { var m = (a0 + a1) / 2; CW.G.text(g, label, x + Math.cos(m) * (r + 20), y + Math.sin(m) * (r + 20), { c: c || '#e89a0c', size: 17, bold: 1, align: 'center', base: 'middle', halo: 1 }); } g.restore(); },
    ground: function (g, x1, x2, y, c) { g.save(); g.strokeStyle = c || '#8b8a85'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x1, y); g.lineTo(x2, y); g.stroke(); g.lineWidth = 1.2; g.strokeStyle = '#c4c3bd'; for (var x = x1 + 6; x < x2; x += 16) { g.beginPath(); g.moveTo(x, y + 2); g.lineTo(x - 10, y + 13); g.stroke(); } g.restore(); }
  };
  CW.FONT = '"PingFang SC","HarmonyOS Sans SC","MiSans","Microsoft YaHei UI","Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif';
  CW.KAI = '"KaiTi","STKaiti","Kaiti SC","AR PL UKai CN","楷体","楷体_GB2312",serif';
  CW.ticks = function (a, b, n) {
    if (!(b > a)) b = a + 1;
    var span = b - a, raw = span / (n || 5), p = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), f = raw / p, st = (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p, out = [];
    for (var v = Math.ceil(a / st - 1e-9) * st; v <= b + st * 1e-6; v += st) out.push(Math.abs(v) < st * 1e-6 ? 0 : +v.toPrecision(12));
    out.step = st; return out;
  };
  /* 小图表：P.set({ xr, yr, xl, yl, series: [{ pts: [[x, y]], c, w, dash, name }], dots: [{ x, y, c, r, label }], vl: [{ x, c, label }], hl: [{ y, c, label }] }) */
  CW.plot = function (host, w, h, env, base) {
    var cv = CW.canvas(host, w, h, env), D = base || {};
    cv.draw = function (g) {
      var m = { l: 54, r: 18, t: 26, b: 40 }, pw = w - m.l - m.r, ph = h - m.t - m.b;
      var xs = [], ys = []; (D.series || []).forEach(function (s) { s.pts.forEach(function (p) { if (isFinite(p[0]) && isFinite(p[1])) { xs.push(p[0]); ys.push(p[1]); } }); });
      (D.dots || []).forEach(function (p) { xs.push(p.x); ys.push(p.y); });
      var xr = D.xr || [Math.min.apply(null, xs.concat([0])), Math.max.apply(null, xs.concat([1]))], yr = D.yr || [Math.min.apply(null, ys.concat([0])), Math.max.apply(null, ys.concat([1]))];
      if (!D.yr) { var pad = (yr[1] - yr[0]) * 0.12 || 1; yr = [yr[0] < 0 ? yr[0] - pad : (D.y0 === false ? yr[0] - pad : Math.min(0, yr[0])), yr[1] + pad]; }
      if (xr[1] - xr[0] < 1e-9) xr = [xr[0], xr[0] + 1];
      var X = function (v) { return m.l + (v - xr[0]) / (xr[1] - xr[0]) * pw; }, Y = function (v) { return m.t + ph - (v - yr[0]) / (yr[1] - yr[0]) * ph; };
      g.font = '14px ' + CW.FONT; g.lineWidth = 1;
      CW.ticks(yr[0], yr[1], 5).forEach(function (v) { var y = Y(v); if (y < m.t - 1 || y > m.t + ph + 1) return; g.strokeStyle = '#eeeeeb'; g.beginPath(); g.moveTo(m.l, y); g.lineTo(m.l + pw, y); g.stroke(); g.fillStyle = '#8b8a85'; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText(CW.trim0(v, 3), m.l - 8, y); });
      CW.ticks(xr[0], xr[1], 6).forEach(function (v) { var x = X(v); if (x < m.l - 1 || x > m.l + pw + 1) return; g.strokeStyle = '#f3f3f0'; g.beginPath(); g.moveTo(x, m.t); g.lineTo(x, m.t + ph); g.stroke(); g.fillStyle = '#8b8a85'; g.textAlign = 'center'; g.textBaseline = 'top'; g.fillText(CW.trim0(v, 3), x, m.t + ph + 7); });
      g.strokeStyle = '#b9b8b2'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(m.l, m.t); g.lineTo(m.l, m.t + ph); g.lineTo(m.l + pw, m.t + ph); g.stroke();
      if (yr[0] < 0 && yr[1] > 0) { g.strokeStyle = '#b9b8b2'; g.beginPath(); g.moveTo(m.l, Y(0)); g.lineTo(m.l + pw, Y(0)); g.stroke(); }
      if (D.yl) CW.G.text(g, D.yl, m.l - 44, m.t - 9, { c: '#8b8a85', size: 14 });
      if (D.xl) CW.G.text(g, D.xl, m.l + pw, m.t + ph + 34, { c: '#8b8a85', size: 14, align: 'right' });
      g.save(); g.beginPath(); g.rect(m.l, m.t - 2, pw + 2, ph + 4); g.clip();
      (D.hl || []).forEach(function (l) { CW.G.line(g, m.l, Y(l.y), m.l + pw, Y(l.y), l.c || '#e89a0c', 1.5, [6, 5]); if (l.label) CW.G.text(g, l.label, m.l + pw - 6, Y(l.y) - 6, { c: l.c || '#e89a0c', size: 13, align: 'right', halo: 1 }); });
      (D.vl || []).forEach(function (l) { CW.G.line(g, X(l.x), m.t, X(l.x), m.t + ph, l.c || '#2f7ff0', 1.5, [6, 5]); if (l.label) CW.G.text(g, l.label, X(l.x) + 5, m.t + 14, { c: l.c || '#2f7ff0', size: 13, halo: 1 }); });
      (D.series || []).forEach(function (s) {
        g.beginPath(); var pen = false;
        s.pts.forEach(function (p) { if (!isFinite(p[1])) { pen = false; return; } if (pen) g.lineTo(X(p[0]), Y(p[1])); else g.moveTo(X(p[0]), Y(p[1])); pen = true; });
        g.strokeStyle = s.c || '#2f7ff0'; g.lineWidth = s.w || 2.5; g.lineJoin = 'round'; g.setLineDash(s.dash || []); g.stroke(); g.setLineDash([]);
      });
      g.restore();
      (D.dots || []).forEach(function (p) { CW.G.dot(g, X(p.x), Y(p.y), p.r || 5, p.c || '#2f7ff0', '#fff'); if (p.label) CW.G.text(g, p.label, X(p.x) + 9, Y(p.y) - 9, { c: p.c || '#2f7ff0', size: 13, bold: 1, halo: 1 }); });
      var lg = (D.series || []).filter(function (s) { return s.name; }), lx = m.l + pw;
      g.font = '13px ' + CW.FONT;
      lg.slice().reverse().forEach(function (s) { var tw = g.measureText(s.name).width; CW.G.text(g, s.name, lx - tw, m.t - 9, { c: '#5c5c5a', size: 13 }); g.fillStyle = s.c || '#2f7ff0'; g.fillRect(lx - tw - 22, m.t - 15, 16, 3); lx -= tw + 36; });
    };
    var P = { cv: cv, set: function (d) { D = d; cv.paint(); } };
    cv.paint();
    return P;
  };

  /* ---------- 朗读：有配音素材就放素材，没有就用浏览器自带的语音 ---------- */
  CW.voices = function (lang) { var all = []; try { all = window.speechSynthesis ? speechSynthesis.getVoices() : []; } catch (e) { } var pre = lang === 'en' ? /^en/i : /^(zh|cmn)/i; return all.filter(function (v) { return pre.test(v.lang || ''); }); };
  try { if (window.speechSynthesis) speechSynthesis.getVoices(); } catch (e0) { }
  /* o = { text, lang('zh' | 'en'), audio(素材 id), rate, role(第几个角色，换一个嗓音), vol, end() }；返回 { stop() } */
  CW.speak = function (env, o) {
    CW.hush(env);
    var done = false, fin = function () { if (done) return; done = true; env.speaking = null; if (o.end) o.end(); };
    var url = o.audio ? env.asset(o.audio) : '';
    if (url) {
      var a = new Audio(url); a.volume = o.vol === undefined ? 1 : o.vol; if (o.rate) a.playbackRate = o.rate;
      a.onended = fin; a.onerror = fin;
      var pr = a.play(); if (pr && pr.catch) pr.catch(fin);
      env.speaking = { stop: function () { done = true; try { a.pause(); } catch (e) { } env.speaking = null; }, audio: a };
      return env.speaking;
    }
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) { setTimeout(fin, Math.max(600, CW.str(o.text).length * 260)); env.speaking = { stop: function () { done = true; env.speaking = null; } }; return env.speaking; }
    var u = new SpeechSynthesisUtterance(CW.str(o.text)), vs = CW.voices(o.lang);
    u.lang = o.lang === 'en' ? 'en-US' : 'zh-CN'; u.rate = o.rate || (o.lang === 'en' ? 0.92 : 0.95); u.volume = o.vol === undefined ? 1 : o.vol;
    if (vs.length) { var nice = vs.filter(function (v) { return /Natural|Online|Xiaoxiao|Yunxi|Aria|Jenny|Guy|Tingting|Meijia|Samantha|Google/i.test(v.name); }); var pool = nice.length ? nice : vs; u.voice = pool[(o.role || 0) % pool.length]; if (o.role && pool.length < 2) u.pitch = o.role % 2 ? 0.75 : 1.25; }
    u.onend = fin; u.onerror = fin;
    try { speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { setTimeout(fin, 300); }
    env.speaking = { stop: function () { done = true; try { speechSynthesis.cancel(); } catch (e) { } env.speaking = null; } };
    return env.speaking;
  };
  CW.hush = function (env) { if (env.speaking) env.speaking.stop(); try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { } };
  CW.ICO = {
    play: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M7 4.5v15l13-7.5z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M6 4.5h4.2v15H6zM13.8 4.5H18v15h-4.2z" fill="currentColor"/></svg>',
    reset: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4v5h5"/></svg>',
    sound: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 19V5L7.5 9.5z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12"/></svg>',
    prev: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    next: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
    list: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
    full: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    x: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    mic: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg>',
    step: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M6 4.5v15l10-7.5z" fill="currentColor"/><rect x="17" y="4.5" width="3" height="15" fill="currentColor"/></svg>'
  };
  /* 播放、重置这一排常用按钮 */
  CW.transport = function (host, o) {
    var w = CW.el('div', 'cw-trans', '', host), T = { el: w };
    T.play = CW.btn(w, CW.ICO.play + '<span>' + (o.playText || '播放') + '</span>', function () { o.toggle(); }, 'pri');
    if (o.reset) T.reset = CW.btn(w, CW.ICO.reset + '<span>重置</span>', function () { o.reset(); });
    T.state = function (run) { T.play.innerHTML = (run ? CW.ICO.pause : CW.ICO.play) + '<span>' + (run ? '暂停' : (o.playText || '播放')) + '</span>'; };
    return T;
  };

  /* ---------- 一页 ---------- */
  CW.newEnv = function (base) {
    var env = { kill: [], cvs: [], speaking: null, edit: false };
    env.asset = function () { return ''; }; env.scale = function () { return 1; }; env.hanzi = function () { return Promise.resolve(null); }; env.change = function () { };
    if (base) Object.keys(base).forEach(function (k) { env[k] = base[k]; });
    return env;
  };
  /* 把一页画到 host 里（host 是 1600 × 900 的舞台）。返回 { destroy(), refit() } */
  CW.mountScene = function (host, sc, base, meta) {
    var env = CW.newEnv(base), d = CW.types[sc && sc.type];
    env.title = sc && sc.title || '';
    host.innerHTML = ''; host.className = 'cw-stage' + (d ? ' cw-t-' + sc.type : '') + (d && d.bare ? ' cw-bare' : '');
    var body;
    if (d && d.bare) body = CW.el('div', 'cw-body', '', host);
    else {
      CW.el('div', 'cw-head', '<div class="cw-h-t">' + CW.esc(sc.title || (d ? d.name : '')) + '</div><div class="cw-h-r">' + (meta && meta.right ? meta.right : '') + '</div>', host);
      body = CW.el('div', 'cw-body', '', host);
    }
    var inst = null;
    if (!d) body.innerHTML = '<div class="cw-empty">这一页的类型「' + CW.esc(sc && sc.type) + '」这个版本不认识</div>';
    else { try { var p = d.norm ? d.norm(JSON.parse(JSON.stringify(sc.p || {}))) : (sc.p || {}); inst = d.mount(body, p, env) || null; } catch (e) { body.innerHTML = '<div class="cw-empty">这一页打不开：' + CW.esc(e && e.message || e) + '</div>'; if (window.console) console.error(e); } }
    return {
      env: env,
      destroy: function () { CW.hush(env); env.kill.forEach(function (f) { try { f(); } catch (e) { } }); env.kill = []; if (inst && inst.destroy) try { inst.destroy(); } catch (e2) { } host.innerHTML = ''; },
      refit: function () { env.cvs.forEach(function (cv) { cv.fit(); cv.paint(); }); if (inst && inst.refit) inst.refit(); }
    };
  };
  /* 把舞台缩放到 box 里：返回缩放倍数 */
  CW.fit = function (box, stage) {
    var bw = box.clientWidth, bh = box.clientHeight, k = Math.min(bw / CW.W, bh / CW.H);
    if (!(k > 0)) k = 1;
    stage.style.transform = 'translate(' + Math.round((bw - CW.W * k) / 2) + 'px,' + Math.round((bh - CW.H * k) / 2) + 'px) scale(' + k + ')';
    return k;
  };

  /* ---------- 放映 ---------- */
  var AUTO_ICO = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4.5h-4.5"/><path d="M10 9l5 3-5 3z" fill="currentColor"/></svg>';
  var SB_MEM = {}, SB_ICO = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3"/></svg>';
  CW.play = function (root, cw, o) {
    o = o || {};
    var P = { i: CW.clamp(o.start || 0, 0, Math.max(0, cw.scenes.length - 1)), k: 1, inst: null, t0: Date.now(), auto: +o.auto || 0 }, lean = !!o.lean, autoT = 0, hideT = 0;
    /* lean：班级大屏用的放映——不要计分板和计时，下面的条平时藏起来，动一下鼠标才出来；auto：每页停几秒自动翻，翻到最后回到第一页 */
    root.innerHTML = '<div class="cw-player' + (lean ? ' cw-lean' : '') + '"><div class="cw-fit"><div class="cw-stage"></div></div>' +
      '<div class="cw-bar"><button type="button" class="cw-bb" data-a="list" title="目录">' + CW.ICO.list + '</button><button type="button" class="cw-bb" data-a="prev" title="上一页（←）">' + CW.ICO.prev + '</button><span class="cw-pg"></span><button type="button" class="cw-bb" data-a="next" title="下一页（→）">' + CW.ICO.next + '</button>' +
      '<span class="cw-bt"></span><span class="cw-grow"></span>' + (lean ? '' : '<span class="cw-clock" title="上课用时"></span>') + (o.extra || '') + (lean ? '<button type="button" class="cw-bb txt" data-a="auto" title="自动翻页：点一下换一档">' + AUTO_ICO + '<span class="cw-auto-t"></span></button>' : '<button type="button" class="cw-bb txt" data-a="score" title="小组计分板：哪一页都能用，分数一直留着">' + SB_ICO + '计分</button>') + '<button type="button" class="cw-bb" data-a="full" title="全屏">' + CW.ICO.full + '</button>' + (o.onExit ? '<button type="button" class="cw-bb" data-a="exit" title="退出（Esc）">' + CW.ICO.x + '</button>' : '') + '</div>' +
      '<div class="cw-toc"></div><div class="cw-sb"></div></div>';
    var el = root.firstChild, box = el.querySelector('.cw-fit'), stage = el.querySelector('.cw-stage'), toc = el.querySelector('.cw-toc'), sbEl = el.querySelector('.cw-sb');
    /* 小组计分板：浮在右下角，换页不会丢；同一份课件退出再进来（没刷新页面）分数也还在 */
    var SBK = 'sb:' + (cw.title || ''), sb = SB_MEM[SBK] || (SB_MEM[SBK] = { on: false, n: 4, s: [0, 0, 0, 0, 0, 0], names: ['第一组', '第二组', '第三组', '第四组', '第五组', '第六组'] });
    function sbDraw() {
      var top = Math.max.apply(null, sb.s.slice(0, sb.n)), h = '<div class="cw-sb-g">';
      for (var i = 0; i < sb.n; i++) h += '<div class="cw-sb-t' + (top > 0 && sb.s[i] === top ? ' top' : '') + '" style="--c:' + CW.PAL[i % CW.PAL.length] + '"><input value="' + CW.esc(sb.names[i]) + '" data-n="' + i + '" maxlength="8" aria-label="组名"><b>' + sb.s[i] + '</b><div><button type="button" data-s="' + i + '" data-d="-1" aria-label="减一分">−</button><button type="button" data-s="' + i + '" data-d="1" aria-label="加一分">＋</button></div></div>';
      sbEl.innerHTML = h + '</div><div class="cw-sb-f"><span>分几组</span>' + [2, 3, 4, 5, 6].map(function (n) { return '<button type="button" data-g="' + n + '" class="' + (n === sb.n ? 'on' : '') + '">' + n + '</button>'; }).join('') + '<span style="flex:1"></span><button type="button" data-z="1">清零</button><button type="button" data-x="1">收起</button></div>';
      sbEl.classList.toggle('on', sb.on);
    }
    sbEl.addEventListener('input', function (e) { var n = e.target.getAttribute('data-n'); if (n !== null) sb.names[+n] = e.target.value; });
    sbDraw();
    function env() { var b = {}; if (o.env) Object.keys(o.env).forEach(function (k) { b[k] = o.env[k]; }); b.scale = function () { return P.k; }; b.go = function (d) { P.go(P.i + d); }; return b; }
    function fit() { P.k = CW.fit(box, stage); if (P.inst) P.inst.refit(); }
    P.show = function (i) {
      if (P.inst) P.inst.destroy();
      P.i = i; var sc = cw.scenes[i];
      P.k = CW.fit(box, stage);
      P.inst = sc ? CW.mountScene(stage, sc, env(), { right: CW.esc(cw.title || '') }) : null;
      if (!sc) { stage.className = 'cw-stage'; stage.innerHTML = '<div class="cw-empty" style="padding-top:380px">这份课件还没有页面</div>'; }
      el.querySelector('.cw-pg').textContent = cw.scenes.length ? (i + 1) + ' / ' + cw.scenes.length : '0 / 0';
      el.querySelector('.cw-bt').textContent = sc ? (sc.title || (CW.types[sc.type] || {}).name || '') : '';
      el.querySelector('.cw-bar [data-a=prev]').disabled = i <= 0; el.querySelector('.cw-bar [data-a=next]').disabled = i >= cw.scenes.length - 1;
      toc.classList.remove('on');
      if (o.onShow) o.onShow(i);
      autoArm();
    };
    function autoArm() {
      clearTimeout(autoT); var t = el.querySelector('.cw-auto-t'); if (t) t.textContent = P.auto ? '轮播 ' + P.auto + ' 秒' : '轮播';
      var b = el.querySelector('[data-a=auto]'); if (b) b.classList.toggle('on', !!P.auto);
      if (P.auto > 0 && cw.scenes.length > 1) autoT = setTimeout(function () { P.show(P.i >= cw.scenes.length - 1 ? 0 : P.i + 1); }, P.auto * 1000);
    }
    function wake() { if (!lean) return; el.classList.add('show'); clearTimeout(hideT); hideT = setTimeout(function () { el.classList.remove('show'); }, 2600); }
    P.go = function (i) { i = CW.clamp(i, 0, cw.scenes.length - 1); if (i !== P.i) P.show(i); };
    function tocHTML() { return '<div class="cw-toc-in"><div class="cw-toc-h">' + CW.esc(cw.title || '课件') + '<small>共 ' + cw.scenes.length + ' 页</small></div><div class="cw-toc-g">' + cw.scenes.map(function (s, i) { var d = CW.types[s.type] || {}; return '<button type="button" data-i="' + i + '" class="' + (i === P.i ? 'on' : '') + '"><i>' + (i + 1) + '</i><b>' + CW.esc(s.title || d.name || '') + '</b><span>' + CW.esc(d.name || '') + '</span></button>'; }).join('') + '</div></div>'; }
    function click(e) {
      var sq = e.target.closest('.cw-sb button');
      if (sq) { if (sq.hasAttribute('data-s')) { var si = +sq.getAttribute('data-s'); sb.s[si] = Math.max(0, sb.s[si] + (+sq.getAttribute('data-d'))); } else if (sq.hasAttribute('data-g')) sb.n = +sq.getAttribute('data-g'); else if (sq.hasAttribute('data-z')) sb.s = [0, 0, 0, 0, 0, 0]; else sb.on = false; sbDraw(); return; }
      if (e.target.closest('.cw-sb')) return;
      var t = e.target.closest('.cw-toc button'); if (t) { P.go(+t.getAttribute('data-i')); toc.classList.remove('on'); return; }
      if (e.target === toc) { toc.classList.remove('on'); return; }
      var b = e.target.closest('.cw-bb'); if (!b) return;
      var a = b.getAttribute('data-a');
      if (a === 'prev') P.go(P.i - 1); else if (a === 'next') P.go(P.i + 1);
      else if (a === 'list') { if (toc.classList.toggle('on')) toc.innerHTML = tocHTML(); }
      else if (a === 'full') { var fe = document.fullscreenElement || document.webkitFullscreenElement; try { if (fe) (document.exitFullscreen || document.webkitExitFullscreen).call(document); else (el.requestFullscreen || el.webkitRequestFullscreen).call(el); } catch (x) { } }
      else if (a === 'score') { sb.on = !sb.on; sbDraw(); }
      else if (a === 'auto') { var steps = [0, 8, 12, 20, 30]; P.auto = steps[(steps.indexOf(P.auto) + 1) % steps.length]; autoArm(); }
      else if (a === 'exit') P.exit();
      else if (o.onAct) o.onAct(a, P);
    }
    function key(e) {
      var tg = e.target, typing = tg && (tg.tagName === 'INPUT' && tg.type !== 'range' && tg.type !== 'checkbox' || tg.tagName === 'TEXTAREA' || tg.isContentEditable);
      if (typing) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { if (tg && tg.type === 'range' && e.key === 'ArrowRight') return; P.go(P.i + 1); e.preventDefault(); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { if (tg && tg.type === 'range' && e.key === 'ArrowLeft') return; P.go(P.i - 1); e.preventDefault(); }
      else if (e.key === 'Escape' && o.onExit && !(document.fullscreenElement || document.webkitFullscreenElement)) { if (toc.classList.contains('on')) toc.classList.remove('on'); else P.exit(); e.stopPropagation(); }
    }
    var clock = setInterval(function () { var s = Math.floor((Date.now() - P.t0) / 1000), c = el.querySelector('.cw-clock'); if (c) c.textContent = (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + ('0' + Math.floor(s / 60) % 60).slice(-2) + ':' + ('0' + s % 60).slice(-2); }, 1000);
    el.addEventListener('click', click); document.addEventListener('keydown', key, true); window.addEventListener('resize', fit); document.addEventListener('fullscreenchange', fit);
    if (lean) { el.addEventListener('mousemove', wake); el.addEventListener('touchstart', wake); wake(); }
    P.exit = function () { P.destroy(); if (o.onExit) o.onExit(P.i); };
    P.destroy = function () { clearInterval(clock); clearTimeout(autoT); clearTimeout(hideT); if (P.inst) P.inst.destroy(); P.inst = null; document.removeEventListener('keydown', key, true); window.removeEventListener('resize', fit); document.removeEventListener('fullscreenchange', fit); root.innerHTML = ''; };
    P.el = el;
    P.show(P.i);
    return P;
  };
  /* 导出的课件：页面打开后自己放映 */
  CW.boot = function (id) {
    var root = document.getElementById(id || 'cw'); CW.injectCSS();
    var A = CW.assets || {}, HZ = CW.hz || {}, GM = CW.games || {};
    CW.play(root, CW.data, { lean: CW.data.lean, auto: CW.data.auto, start: CW.data.start || 0, env: { asset: function (k) { return A[k] || ''; }, hanzi: function (c) { return Promise.resolve(HZ[c] || null); }, game: function (k) { return GM[k] || ''; } } });
  };
  CW.injectCSS = function (doc) { doc = doc || document; if (doc.getElementById('cw-css')) return; var st = doc.createElement('style'); st.id = 'cw-css'; st.textContent = CW.css.join('\n'); doc.head.appendChild(st); };

  /* ---------- 样式 ---------- */
  CW.css = [
    '.cw-player{position:absolute;inset:0;display:flex;flex-direction:column;background:#e9e9e7;font-family:' + CW.FONT + ';color:#171717;user-select:none;-webkit-user-select:none}',
    '.cw-fit{flex:1;position:relative;overflow:hidden;min-height:0}',
    '.cw-stage{position:absolute;left:0;top:0;width:1600px;height:900px;transform-origin:0 0;background:#f5f5f4;overflow:hidden;font-family:' + CW.FONT + ';font-size:21px;line-height:1.6;color:#171717;-webkit-font-smoothing:antialiased;box-sizing:border-box}',
    '.cw-stage *{box-sizing:border-box}',
    '.cw-stage button,.cw-stage input,.cw-stage select,.cw-stage textarea{font:inherit;color:inherit}',
    '.cw-stage button{cursor:pointer;border:0;background:none;padding:0}',
    '.cw-head{position:absolute;left:0;right:0;top:0;height:76px;display:flex;align-items:center;padding:0 36px;gap:20px}',
    '.cw-h-t{font-size:32px;font-weight:700;letter-spacing:.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:flex;align-items:center;gap:14px}',
    '.cw-h-t::before{content:"";width:7px;height:30px;border-radius:4px;background:#2f7ff0;flex:none}',
    '.cw-h-r{margin-left:auto;font-size:17px;color:#9a9a97;white-space:nowrap}',
    '.cw-body{position:absolute;left:0;right:0;top:76px;bottom:0;padding:0 36px 30px}',
    '.cw-bare .cw-body{top:0;padding:0}',
    '.cw-empty{text-align:center;color:#9a9a97;padding:120px 40px;font-size:22px}',
    '.cw-bar{height:52px;flex:none;display:flex;align-items:center;gap:6px;padding:0 14px;background:#171717;color:#fff;font-size:14px}',
    '.cw-bb{width:38px;height:38px;border-radius:10px;border:0;background:none;color:#fff;display:grid;place-items:center;cursor:pointer;opacity:.86}',
    '.cw-bb:hover{background:rgba(255,255,255,.14);opacity:1}.cw-bb:disabled{opacity:.28;cursor:default;background:none}',
    '.cw-bb.txt{width:auto;padding:0 12px;font-size:13.5px;gap:6px;display:inline-flex;align-items:center}.cw-bb.on{background:rgba(255,255,255,.18);opacity:1}',
    '.cw-lean{background:#000}.cw-lean .cw-bar{position:absolute;left:0;right:0;bottom:0;z-index:7;transform:translateY(100%);transition:transform .25s;background:rgba(23,23,23,.92)}.cw-lean.show .cw-bar,.cw-lean .cw-bar:hover{transform:none}.cw-lean .cw-toc{inset:0}',
    '.cw-pg{min-width:58px;text-align:center;font-variant-numeric:tabular-nums;color:#d6d6d3}',
    '.cw-bt{margin-left:10px;color:#a9a9a6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:40vw}',
    '.cw-grow{flex:1}.cw-clock{font-variant-numeric:tabular-nums;color:#a9a9a6;margin-right:8px}',
    '.cw-sb{position:absolute;right:14px;bottom:64px;z-index:6;display:none;padding:14px;border-radius:18px;background:rgba(23,23,23,.93);color:#fff;box-shadow:0 14px 40px rgba(0,0,0,.4);font-size:14px}.cw-sb.on{display:block}',
    '.cw-sb-g{display:flex;gap:10px}.cw-sb-t{width:108px;border-radius:14px;padding:10px 8px 9px;text-align:center;background:rgba(255,255,255,.08);border-top:4px solid var(--c)}.cw-sb-t.top{background:rgba(255,210,63,.16)}',
    '.cw-sb-t input{width:100%;background:none;border:0;outline:0;color:#fff;text-align:center;font:inherit;font-size:15px;font-weight:600;padding:2px 0;border-radius:6px}.cw-sb-t input:focus{background:rgba(255,255,255,.14)}',
    '.cw-sb-t b{display:block;font-size:46px;font-weight:800;line-height:1.12;font-variant-numeric:tabular-nums}.cw-sb-t.top b{color:#ffd23f}.cw-sb-t div{display:flex;gap:6px;justify-content:center;margin-top:6px}',
    '.cw-sb button{border:0;cursor:pointer;font:inherit;color:#fff;background:rgba(255,255,255,.14);border-radius:9px}.cw-sb button:hover{background:rgba(255,255,255,.26)}.cw-sb-t button{width:42px;height:36px;font-size:21px;font-weight:700;line-height:1}',
    '.cw-sb-f{display:flex;align-items:center;gap:6px;margin-top:10px;color:rgba(255,255,255,.66)}.cw-sb-f button{height:30px;min-width:30px;padding:0 10px;font-size:13.5px}.cw-sb-f button.on{background:#fff;color:#171717}',
    '.cw-toc{position:absolute;inset:0 0 52px 0;background:rgba(20,20,20,.38);display:none;align-items:flex-end;padding:18px}',
    '.cw-toc.on{display:flex}',
    '.cw-toc-in{background:#fff;border-radius:18px;padding:18px;max-height:70%;overflow:auto;width:min(980px,100%);box-shadow:0 18px 60px rgba(0,0,0,.22)}',
    '.cw-toc-h{font-size:16px;font-weight:700;margin:0 4px 12px;display:flex;align-items:baseline;gap:10px}.cw-toc-h small{font-weight:400;color:#9a9a97;font-size:13px}',
    '.cw-toc-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px}',
    '.cw-toc-g button{display:grid;grid-template-columns:30px 1fr;grid-template-rows:auto auto;column-gap:8px;text-align:left;padding:10px 12px;border-radius:12px;border:0;background:#f3f3f2;cursor:pointer;font:inherit;color:#171717}',
    '.cw-toc-g button:hover{background:#ebebea}.cw-toc-g button.on{background:#171717;color:#fff}',
    '.cw-toc-g i{grid-row:1/3;font-style:normal;font-size:19px;font-weight:700;align-self:center;opacity:.5}.cw-toc-g b{font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.cw-toc-g span{font-size:12px;opacity:.55}',
    /* 面板 */
    '.cw-panel{background:#fff;border-radius:20px;box-shadow:0 0 0 1px #e6e6e3;padding:18px 22px;min-width:0}',
    '.cw-ptitle{font-size:19px;font-weight:700;margin-bottom:10px;display:flex;align-items:center;gap:10px;color:#171717}',
    '.cw-ptitle::before{content:"";width:5px;height:19px;border-radius:3px;background:#2f7ff0}',
    '.cw-ptitle small{font-weight:400;color:#9a9a97;font-size:15px;margin-left:auto}',
    '.cw-pbody{font-size:19px;line-height:1.65;color:#333}',
    '.cw-lab{display:grid;gap:18px;height:100%;align-items:stretch}',
    '.cw-col{display:flex;flex-direction:column;gap:16px;min-width:0;min-height:0}',
    '.cw-mid .cw-panel{flex:1;display:flex;flex-direction:column;min-height:0}.cw-mid .cw-pbody{flex:1;min-height:0;position:relative}',
    '.cw-cv{display:block;border-radius:12px}',
    '.cw-fill{flex:1;min-height:0}',
    /* 滑块 */
    '.cw-slider{margin:4px 0 12px}.cw-slider:last-child{margin-bottom:0}',
    '.cw-srow{display:flex;align-items:baseline;justify-content:space-between;gap:10px}',
    '.cw-slabel{font-size:18px;color:#333}.cw-sval{font-size:22px;font-weight:700;color:#2f7ff0;font-variant-numeric:tabular-nums;white-space:nowrap}.cw-sval small{font-size:15px;font-weight:600}',
    '.cw-slider input{-webkit-appearance:none;appearance:none;width:100%;height:30px;background:none;margin:2px 0 0;cursor:pointer;display:block}',
    '.cw-slider input::-webkit-slider-runnable-track{height:8px;border-radius:8px;background:linear-gradient(to right,#2f7ff0 var(--k,50%),#e4e4e1 var(--k,50%))}',
    '.cw-slider input::-moz-range-track{height:8px;border-radius:8px;background:#e4e4e1}.cw-slider input::-moz-range-progress{height:8px;border-radius:8px;background:#2f7ff0}',
    '.cw-slider input::-webkit-slider-thumb{-webkit-appearance:none;width:24px;height:24px;border-radius:50%;background:#fff;border:6px solid #2f7ff0;margin-top:-8px;box-shadow:0 2px 6px rgba(47,127,240,.35)}',
    '.cw-slider input::-moz-range-thumb{width:12px;height:12px;border-radius:50%;background:#fff;border:6px solid #2f7ff0;box-shadow:0 2px 6px rgba(47,127,240,.35)}',
    '.cw-slider input:focus{outline:none}',
    '.cw-sends{display:flex;justify-content:space-between;font-size:13px;color:#b0b0ad;margin-top:-4px;font-variant-numeric:tabular-nums}',
    /* 按钮 */
    '.cw-stage .cw-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:46px;padding:0 20px;border-radius:999px;background:#fff;box-shadow:0 0 0 1.5px #dcdcd9 inset;font-size:18px;font-weight:600;white-space:nowrap;transition:transform .1s,background .15s}',
    '.cw-stage .cw-btn:hover{background:#f3f3f2}.cw-stage .cw-btn:active{transform:scale(.97)}',
    '.cw-stage .cw-btn.pri{background:#2f7ff0;color:#fff;box-shadow:none}.cw-stage .cw-btn.pri:hover{background:#2470dd}',
    '.cw-stage .cw-btn.dark{background:#171717;color:#fff;box-shadow:none}.cw-stage .cw-btn.dark:hover{background:#333}',
    '.cw-stage .cw-btn.sm{height:38px;padding:0 15px;font-size:16px}',
    '.cw-stage .cw-btn.on{background:#e8f1fe;color:#1f63c7;box-shadow:0 0 0 1.5px #a9c9f6 inset}',
    '.cw-stage .cw-btn[disabled]{opacity:.4;pointer-events:none}',
    '.cw-trans{display:flex;gap:10px;align-items:center;flex-wrap:wrap}',
    '.cw-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}',
    '.cw-seg{display:inline-flex;background:#eeeeec;border-radius:999px;padding:4px;gap:2px;flex-wrap:wrap}',
    '.cw-stage .cw-seg button{height:38px;padding:0 17px;border-radius:999px;font-size:17px;color:#5c5c5a;white-space:nowrap;font-weight:500}',
    '.cw-stage .cw-seg button.on{background:#fff;color:#171717;font-weight:700;box-shadow:0 1px 4px rgba(0,0,0,.12)}',
    '.cw-seg.dark{background:#fff;box-shadow:0 0 0 1px #e6e6e3}.cw-stage .cw-seg.dark button.on{background:#171717;color:#fff;box-shadow:none}',
    '.cw-check{display:inline-flex;align-items:center;gap:9px;font-size:18px;cursor:pointer;color:#333}.cw-check input{width:22px;height:22px;accent-color:#2f7ff0;margin:0}',
    /* 读数 */
    '.cw-reads{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
    '.cw-read{background:#f6f6f5;border-radius:14px;padding:9px 14px 10px;min-width:0}',
    '.cw-read span{display:block;font-size:15px;color:#7a7a77;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.cw-read b{font-size:25px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1.25;letter-spacing:-.2px}',
    '.cw-read small{font-size:14px;color:#7a7a77;margin-left:5px}',
    /* 引导问题 */
    '.cw-qa{display:flex;flex-direction:column;gap:8px}',
    '.cw-qa-t{font-size:16px;color:#9a9a97;margin-bottom:2px}',
    '.cw-q{display:flex;gap:12px;align-items:flex-start;background:#f6f6f5;border-radius:14px;padding:10px 14px}',
    '.cw-q>i{flex:none;width:28px;height:28px;border-radius:50%;background:#171717;color:#fff;font-style:normal;font-size:15px;font-weight:700;display:grid;place-items:center;margin-top:2px}',
    '.cw-q-b{flex:1;min-width:0}.cw-q-q{font-size:19px;line-height:1.55}',
    '.cw-q-a{display:none;margin-top:6px;padding-top:6px;border-top:1px dashed #d9d9d6;color:#1d7a48;font-size:18px;line-height:1.55}',
    '.cw-q.open .cw-q-a{display:block}',
    '.cw-stage .cw-q button{font-size:15px;color:#2f7ff0;font-weight:600;padding:3px 0 0;white-space:nowrap;display:block}',
    '.cw-qbar{position:absolute;left:0;right:0;bottom:0;z-index:3;background:#fff;border-radius:20px;box-shadow:0 0 0 1px #e6e6e3;padding:10px 16px 10px 14px;display:flex;gap:14px;align-items:flex-start;min-height:84px}',
    '.cw-qbar.open{box-shadow:0 0 0 1px #d9d9d6,0 -16px 44px rgba(0,0,0,.13)}',
    '.cw-qbar-n{display:flex;gap:6px;flex:none;padding-top:13px}',
    '.cw-stage .cw-qbar-n button{width:38px;height:38px;border-radius:50%;background:#f0f0ee;font-weight:700;font-size:18px;color:#5c5c5a}.cw-stage .cw-qbar-n button.on{background:#171717;color:#fff}',
    '.cw-qbar-b{flex:1;min-width:0;align-self:center}.cw-qbar-q{font-size:20px;line-height:1.5;font-weight:600}.cw-qbar-q b{font-size:14px;font-weight:700;color:#2f7ff0;background:#e8f1fe;border-radius:6px;padding:3px 8px;margin-right:10px;vertical-align:2px;white-space:nowrap}',
    '.cw-qbar-a{display:none;color:#14633a;margin-top:8px;padding:8px 0 4px;border-top:1px dashed #d9d9d6;font-size:20px;line-height:1.55}.cw-qbar.open .cw-qbar-a{display:block}',
    '.cw-stage .cw-qbar-t{flex:none;align-self:flex-start;margin-top:12px;height:40px;padding:0 16px;border-radius:999px;background:#e8f1fe;color:#1f63c7;font-size:16px;font-weight:700;white-space:nowrap}',
    '.cw-tip{font-size:17px;line-height:1.6;color:#5c5c5a;background:#f6f6f5;border-radius:12px;padding:9px 14px;border-left:4px solid #2f7ff0}',
    '.cw-tip.warn{border-left-color:#e89a0c;background:#fdf6e6;color:#7a5200}.cw-tip.ok{border-left-color:#1d9a57;background:#e9f6ee;color:#14633a}.cw-tip.bad{border-left-color:#e5483b;background:#fdecea;color:#a8322a}',
    '.cw-tag{display:inline-flex;align-items:center;height:30px;padding:0 13px;border-radius:999px;font-size:16px;font-weight:600;background:#e8f1fe;color:#1f63c7;white-space:nowrap}',
    '.cw-tag.green{background:#e6f5ec;color:#167a45}.cw-tag.red{background:#fdecea;color:#c23a2e}.cw-tag.amber{background:#fdf3df;color:#a86c00}.cw-tag.gray{background:#f0f0ee;color:#5c5c5a}',
    '.cw-ai{position:absolute;right:10px;bottom:10px;background:rgba(20,20,20,.62);color:#fff;font-size:13px;padding:3px 10px;border-radius:999px;letter-spacing:.5px;pointer-events:none}',
    '.cw-stage .mx{display:inline-block;vertical-align:middle;max-width:100%;padding:1px;line-height:normal}.cw-stage .mx math{font-family:math,"Cambria Math","STIX Two Math","Latin Modern Math","Times New Roman",serif;font-size:1.08em}.cw-stage .mx-b{display:block;text-align:center;margin:4px 0}.cw-stage .mx mtext{font-family:' + CW.FONT + '}',
    '.cw-scroll{overflow:auto}.cw-scroll::-webkit-scrollbar{width:10px;height:10px}.cw-scroll::-webkit-scrollbar-thumb{background:#d6d6d3;border-radius:10px;border:3px solid transparent;background-clip:padding-box}',
    '@keyframes cwPop{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}',
    '@keyframes cwShake{0%,100%{transform:none}20%{transform:translate(-9px,3px)}40%{transform:translate(8px,-4px)}60%{transform:translate(-6px,2px)}80%{transform:translate(4px,-1px)}}'
  ];
});
CW_PARTS.push(function (CW) {
  var E = CW.esc, el = CW.el;
  /* 图片框：有素材就放图；AI 生成的图右下角标「示意图」 */
  CW.imgBox = function (host, env, id, o) {
    o = o || {}; var url = id ? env.asset(id) : '';
    var b = el('div', 'cw-img' + (o.cls ? ' ' + o.cls : ''), url ? '<img src="' + E(url) + '" alt="" draggable="false">' + (o.ai ? '<span class="cw-ai">示意图 · AI 生成</span>' : '') : '<div class="cw-img-0">' + (o.empty || '这里可以放一张图') + '</div>', host);
    if (o.fit) { var im = b.querySelector('img'); if (im) im.style.objectFit = o.fit; }
    return b;
  };
  /* 正文：「- 」开头的行排成要点 */
  CW.bodyHTML = function (s) {
    var out = [], list = [];
    function flush() { if (list.length) { out.push('<ul>' + list.map(function (x) { return '<li>' + CW.rich(x) + '</li>'; }).join('') + '</ul>'); list = []; } }
    CW.str(s).split('\n').forEach(function (ln) {
      var m = ln.match(/^\s*(?:[-•·*]|\d+[.、)])\s+(.*)$/);
      if (m) list.push(m[1]); else { flush(); if (ln.trim()) out.push('<p>' + CW.rich(ln.trim()) + '</p>'); }
    });
    flush(); return out.join('');
  };

  /* ---------- 封面 ---------- */
  CW.def('cover', {
    name: '封面', sub: ['通用'], ico: '封', bare: true, desc: '课题、学习目标',
    ai: '{"sub":"副标题，如：人教版 八年级上册 · 第十四章","goals":["学习目标 1","学习目标 2","学习目标 3"],"by":"选填，授课人"}（标题写在这一页的 title 里；goals 2–4 条，每条不超过 30 字）',
    fields: [{ k: 'sub', l: '副标题', t: 'text', ph: '如：人教版 八年级上册 · 第十四章' }, { k: 'goals', l: '学习目标（一行一条）', t: 'lines' }, { k: 'by', l: '授课人', t: 'text' }, { k: 'tone', l: '颜色', t: 'sel', opts: [['blue', '蓝'], ['red', '红'], ['green', '绿'], ['amber', '橙'], ['violet', '紫'], ['teal', '青']] }],
    presets: [{ name: '课题封面', desc: '课题 + 学习目标', title: '课题写在这里', p: { sub: '教材版本 · 年级 · 章节', goals: ['知道……', '会用……解决……', '体会……'] } }],
    norm: function (p) { return { sub: CW.str(p.sub, 80), goals: CW.lines(p.goals).slice(0, 5), by: CW.str(p.by, 40), tone: CW.COL[p.tone] ? p.tone : 'blue' }; },
    mount: function (host, p, env) {
      var c = CW.COL[p.tone];
      host.innerHTML = '<div class="cw-cover"><div class="cw-cv-blob" style="background:' + c + '"></div><div class="cw-cv-blob b2" style="background:' + c + '"></div><div class="cw-cv-ring" style="border-color:' + c + '"></div>' +
        '<div class="cw-cv-main">' + (p.sub ? '<div class="cw-cv-sub"><i style="background:' + c + '"></i>' + E(p.sub) + '</div>' : '') + '<h1></h1>' + (p.by ? '<div class="cw-cv-by">' + E(p.by) + '</div>' : '') + '</div>' +
        (p.goals.length ? '<div class="cw-cv-goals"><div class="cw-cv-gt" style="color:' + c + '">学习目标</div>' + p.goals.map(function (g, i) { return '<div class="cw-cv-g"><b style="background:' + c + '">' + (i + 1) + '</b><span>' + CW.rich(g) + '</span></div>'; }).join('') + '</div>' : '') + '</div>';
      var h1 = host.querySelector('h1'), t = env.title || ''; h1.textContent = t; h1.style.fontSize = (t.length > 22 ? 56 : t.length > 14 ? 68 : 84) + 'px';
    }
  });

  /* ---------- 图文 ---------- */
  CW.def('text', {
    name: '图文', sub: ['通用'], ico: '文', desc: '一段讲解配一张图',
    ai: '{"body":"正文。要点用「- 」开头一行一条，可以用 $…$ 写公式，**加粗**","cap":"图片说明（选填）","imgPrompt":"这一页配图的画面描述（选填，不需要图就不写）"}',
    fields: [{ k: 'body', l: '正文', t: 'area', ph: '「- 」开头的行排成要点；可以用 $…$ 写公式', rows: 8 }, { k: 'img', l: '配图', t: 'img' }, { k: 'cap', l: '图片说明', t: 'text' }, { k: 'side', l: '图片位置', t: 'sel', opts: [['right', '右边'], ['left', '左边'], ['big', '大图在上']] }, { k: 'imgPrompt', l: '画面描述（给图像模型）', t: 'area', rows: 2 }],
    presets: [{ name: '图文讲解', desc: '左边要点，右边配图', title: '这一页的小标题', p: { body: '用一两句话把这一页要讲的事说清楚。\n- 第一个要点\n- 第二个要点\n- 第三个要点' } }],
    norm: function (p) { return { body: CW.str(p.body, 3000), img: CW.str(p.img), cap: CW.str(p.cap, 120), side: /^(left|big)$/.test(p.side) ? p.side : 'right', ai: !!p.ai, imgPrompt: CW.str(p.imgPrompt, 600) }; },
    mount: function (host, p, env) {
      var has = !!(p.img && env.asset(p.img)) || env.edit && !!p.imgPrompt;
      var w = el('div', 'cw-text ' + (has ? 's-' + p.side : 's-none'), '', host);
      var t = el('div', 'cw-panel cw-text-b cw-scroll', '<div class="cw-prose">' + CW.bodyHTML(p.body) + '</div>', w);
      if (has) { var f = el('div', 'cw-panel cw-text-i', '', w); CW.imgBox(f, env, p.img, { ai: p.ai, empty: '还没有配图：在右边点「AI 生成」或「上传」' }); if (p.cap) el('div', 'cw-cap', CW.rich(p.cap), f); }
      var len = p.body.length; t.style.fontSize = (has ? (len > 420 ? 21 : len > 220 ? 24 : 27) : (len > 600 ? 22 : len > 300 ? 26 : 30)) + 'px';
    }
  });

  /* ---------- 随堂练习 ---------- */
  var ABC = 'ABCDEFGH';
  function normQ(q) {
    q = q || {}; var opts = CW.arr(q.opts || q.options).map(function (o) { return CW.str(o).replace(/^\s*[A-Ha-h][.、．:：)）]\s*/, ''); }).filter(Boolean).slice(0, 8), ans = q.ans !== undefined ? q.ans : q.answer, a = [];
    if (!opts.length) opts = ['正确', '错误'];
    if (typeof ans === 'number') a = [ans];
    else if (Array.isArray(ans)) a = ans.map(function (x) { return typeof x === 'number' ? x : ABC.indexOf(CW.str(x).trim().toUpperCase().charAt(0)); });
    else { var s = CW.str(ans).trim(); if (/^(对|正确|√|true|T|是)$/i.test(s)) a = [0]; else if (/^(错|错误|×|false|F|否)$/i.test(s)) a = [1]; else a = s.toUpperCase().replace(/[^A-H]/g, '').split('').map(function (c) { return ABC.indexOf(c); }); }
    a = a.filter(function (x, i, l) { return x >= 0 && x < opts.length && l.indexOf(x) === i; }).sort();
    return { stem: CW.str(q.stem || q.q || q.question, 1200), opts: opts, a: a, ana: CW.str(q.ana || q.analysis || q.explain, 1200) };
  }
  CW.def('quiz', {
    name: '随堂练习', sub: ['通用'], ico: '练', desc: '选择、判断，当堂看答案和解析',
    ai: '{"qs":[{"stem":"题干，可以用 $…$ 写公式","opts":["选项 1","选项 2","选项 3","选项 4"],"ans":"B","ana":"解析"}]}（3–5 题；判断题不写 opts，ans 写「对」或「错」；多选题 ans 写成 "AC"；答案必须验算过）',
    fields: [{ k: 'qs', l: '题目', t: 'list', row: 'stem', add: '加一题', of: [{ k: 'stem', l: '题干', t: 'area', rows: 3 }, { k: 'opts', l: '选项（一行一个；判断题留空）', t: 'lines' }, { k: 'ans', l: '答案', t: 'text', ph: '如 B；多选 AC；判断题写 对 / 错' }, { k: 'ana', l: '解析', t: 'area', rows: 2 }] }],
    tools: [{ id: 'bank', label: '从题库选题' }],
    presets: [{ name: '随堂练习', sub: ['数学'], desc: '整式的运算：选择题、判断题，当堂出结果', title: '随堂练习', p: { qs: [{ stem: '下列各式中，计算正确的是（　　）', opts: ['$a^2 \\cdot a^3 = a^6$', '$(a^2)^3 = a^6$', '$a^6 \\div a^2 = a^3$', '$(ab)^2 = ab^2$'], ans: 'B', ana: '同底数幂相乘，底数不变指数相加；幂的乘方，底数不变指数相乘。' }, { stem: '平方差公式 $(a+b)(a-b)=a^2-b^2$ 中的 a、b 只能表示数，不能表示式子。', ans: '错', ana: 'a、b 可以是数，也可以是单项式、多项式。' }] } },
      { name: '随堂练习', sub: ['通用'], desc: '单选、多选、判断，当堂出结果（安全常识的例子）', title: '随堂练习 · 安全常识', p: { qs: [
        { stem: '发现有同学在河边不慎落水，下面做法最恰当的是（　　）', opts: ['马上跳下水去救', '几个同学手拉手下水去拉', '大声呼救，找大人帮忙，并拨打 110 或 120', '怕被批评，悄悄离开'], ans: 'C', ana: '未成年人不要下水施救，也不要手拉手去救。应该立刻大声呼救、找成年人帮忙，就近把竹竿、救生圈递给落水的人，同时拨打 110、120。' },
        { stem: '火灾逃生时，正确的做法有（　　）', opts: ['用湿毛巾捂住口鼻，弯腰低姿前进', '乘坐电梯尽快下楼', '身上着了火，就地打滚把火压灭', '回头去拿贵重的东西'], ans: 'AC', ana: '浓烟往上聚集，要低姿、捂住口鼻；火灾时电梯可能断电，不能乘坐；逃生第一，不要贪恋财物。' },
        { stem: '过马路时只要没有车，红灯也可以通过。', ans: '错', ana: '红灯停、绿灯行；过马路要走人行横道、过街天桥或者地下通道，遵守交通信号。' }] } },
      { name: 'Grammar Quiz', sub: ['英语'], desc: '一般现在时：4 道选择题，当堂出结果', title: 'Quiz · 一般现在时', p: { qs: [
        { stem: 'My sister ______ to school by bike every day.', opts: ['go', 'goes', 'going', 'went'], ans: 'B', ana: '主语 my sister 是第三人称单数，every day 说的是经常做的事，用一般现在时，动词加 -es：goes。' },
        { stem: '— ______ your father like sports?　— Yes, he does.', opts: ['Do', 'Is', 'Does', 'Are'], ans: 'C', ana: '主语 your father 是第三人称单数，实义动词 like 的一般疑问句用助动词 Does，答语也用 does。' },
        { stem: 'Tom ______ breakfast at home. He eats at school.', opts: ["don't have", "doesn't have", "doesn't has", "isn't have"], ans: 'B', ana: "第三人称单数的否定句用 doesn't，后面的动词用原形 have。" },
        { stem: 'We ______ in Class 2, Grade 7.', opts: ['am', 'is', 'are', 'be'], ans: 'C', ana: '主语 we 是复数，be 动词用 are。' }] } },
      { name: '随堂练习', sub: ['物理'], desc: '力和运动：选择题、判断题，当堂出结果', title: '随堂练习 · 力和运动', p: { qs: [
        { stem: '下列关于惯性的说法，正确的是（　　）', opts: ['物体只有运动时才有惯性', '物体的速度越大，惯性越大', '一切物体在任何情况下都有惯性', '物体受到力的作用时就没有惯性'], ans: 'C', ana: '惯性是物体本身的属性，一切物体在任何情况下都有惯性；惯性的大小只和质量有关，和速度、受不受力都没有关系。' },
        { stem: '一本书静止在水平桌面上，下面属于一对平衡力的是（　　）', opts: ['书受到的重力和书对桌面的压力', '书受到的重力和桌面对书的支持力', '书对桌面的压力和桌面对书的支持力', '桌子受到的重力和地面对桌子的支持力'], ans: 'B', ana: '平衡力作用在同一个物体上，大小相等、方向相反、在同一条直线上。重力和支持力都作用在书上，是一对平衡力；压力和支持力分别作用在桌面和书上，是一对相互作用力；地面对桌子的支持力等于桌子和书的总重，比桌子的重力大。' },
        { stem: '物体不受力时，一定保持静止状态。', ans: '错', ana: '牛顿第一定律：一切物体在没有受到力的作用时，总保持静止状态或匀速直线运动状态。原来在运动的物体，会一直做匀速直线运动。' }] } },
      { name: '随堂练习', sub: ['生物'], desc: '细胞的结构：单选、多选、判断', title: '随堂练习 · 细胞的结构', p: { qs: [
        { stem: '植物细胞有、动物细胞没有的结构是（　　）', opts: ['细胞膜', '细胞核', '细胞壁', '线粒体'], ans: 'C', ana: '植物细胞有细胞壁和液泡，绿色部分的细胞还有叶绿体；动物细胞没有这些结构。' },
        { stem: '控制物质进出细胞的结构是（　　）', opts: ['细胞壁', '细胞膜', '细胞质', '细胞核'], ans: 'B', ana: '细胞膜能控制物质的进出；细胞壁起保护和支持作用；细胞核里有遗传物质，是细胞的控制中心。' },
        { stem: '细胞里的能量转换器有（　　）', opts: ['叶绿体', '线粒体', '液泡', '细胞核'], ans: 'AB', ana: '叶绿体把光能转变成化学能，储存在有机物里；线粒体把有机物里的化学能释放出来，供细胞利用。' },
        { stem: '所有的植物细胞都有叶绿体。', ans: '错', ana: '只有植物体绿色部分的细胞才有叶绿体，比如根尖的细胞、洋葱鳞片叶内表皮的细胞就没有。' }] } },
      { name: '随堂练习', sub: ['历史'], desc: '中国近代史：选择题、判断题', title: '随堂练习 · 中国近代史', p: { qs: [
        { stem: '中国近代史的开端是（　　）', opts: ['鸦片战争', '第二次鸦片战争', '甲午中日战争', '辛亥革命'], ans: 'A', ana: '1840 年鸦片战争爆发，中国开始从封建社会逐步沦为半殖民地半封建社会，这是中国近代史的开端。' },
        { stem: '中国近代史上第一个不平等条约是（　　）', opts: ['《北京条约》', '《南京条约》', '《马关条约》', '《辛丑条约》'], ans: 'B', ana: '1842 年签订的中英《南京条约》，是中国近代史上第一个不平等条约。' },
        { stem: '新文化运动中，创办《青年杂志》（后来改名《新青年》）的是（　　）', opts: ['李大钊', '胡适', '鲁迅', '陈独秀'], ans: 'D', ana: '1915 年，陈独秀在上海创办《青年杂志》，后来改名《新青年》，新文化运动由此兴起。' },
        { stem: '辛亥革命结束了中国两千多年的君主专制制度。', ans: '对', ana: '辛亥革命推翻了清朝的统治，结束了中国两千多年的君主专制制度，使民主共和的观念深入人心。' }] } },
      { name: '随堂练习', sub: ['道法'], desc: '法律伴我们成长：多选、单选、判断', title: '随堂练习 · 法律伴我们成长', p: { qs: [
        { stem: '我国专门保护未成年人的法律有（　　）', opts: ['《中华人民共和国未成年人保护法》', '《中华人民共和国预防未成年人犯罪法》', '《中华人民共和国消费者权益保护法》', '《中华人民共和国道路交通安全法》'], ans: 'AB', ana: '《未成年人保护法》和《预防未成年人犯罪法》是专门保护未成年人的两部法律。' },
        { stem: '《未成年人保护法》规定的保护，有家庭保护、学校保护、社会保护、网络保护、政府保护和（　　）', opts: ['自我保护', '司法保护', '同伴保护', '媒体保护'], ans: 'B', ana: '现行《未成年人保护法》规定了家庭保护、学校保护、社会保护、网络保护、政府保护、司法保护六个方面。' },
        { stem: '法律只约束成年人，未成年人违法不用承担责任。', ans: '错', ana: '法律对全体社会成员具有普遍约束力。未成年人违法，同样要依法承担相应的责任。' }] } }
    ],
    norm: function (p) { var qs = CW.arr(p.qs || p.questions).map(normQ).filter(function (q) { return q.stem; }).slice(0, 30); return { qs: qs }; },
    /* 编辑器里存的是 ans（字母），norm 以后是 a（下标） */
    mount: function (host, p, env) {
      if (!p.qs.length) { host.innerHTML = '<div class="cw-empty">还没有题目</div>'; return; }
      var st = { i: 0, pick: {}, done: {} };
      var w = el('div', 'cw-quiz', '<div class="cw-panel cw-quiz-q cw-scroll"></div><div class="cw-quiz-side"><div class="cw-quiz-opts"></div><div class="cw-quiz-ana"></div><div class="cw-quiz-foot"></div></div>', host);
      var qEl = w.querySelector('.cw-quiz-q'), oEl = w.querySelector('.cw-quiz-opts'), aEl = w.querySelector('.cw-quiz-ana'), fEl = w.querySelector('.cw-quiz-foot');
      function draw() {
        var q = p.qs[st.i], multi = q.a.length > 1, done = st.done[st.i], pk = st.pick[st.i] || [];
        qEl.innerHTML = '<div class="cw-quiz-no"><b>' + (st.i + 1) + '</b> / ' + p.qs.length + '<span class="cw-tag gray">' + (q.opts.length === 2 && q.opts[0] === '正确' ? '判断' : multi ? '多选' : '单选') + '</span></div><div class="cw-quiz-stem">' + CW.rich(q.stem) + '</div>';
        qEl.querySelector('.cw-quiz-stem').style.fontSize = (q.stem.length > 160 ? 24 : q.stem.length > 80 ? 28 : 32) + 'px';
        oEl.innerHTML = q.opts.map(function (o, k) {
          var cls = pk.indexOf(k) >= 0 ? ' on' : '';
          if (done) cls = (q.a.indexOf(k) >= 0 ? ' ok' : pk.indexOf(k) >= 0 ? ' bad' : ' dim');
          return '<button type="button" class="cw-opt' + cls + '" data-k="' + k + '"><i>' + ABC.charAt(k) + '</i><span>' + CW.rich(o) + '</span></button>';
        }).join('');
        var right = done && q.a.length === pk.length && q.a.every(function (x) { return pk.indexOf(x) >= 0; });
        aEl.innerHTML = done ? '<div class="cw-tip ' + (pk.length ? (right ? 'ok' : 'bad') : '') + '"><b>' + (pk.length ? (right ? '答对了 · ' : '再想想 · ') : '') + '答案 ' + q.a.map(function (x) { return ABC.charAt(x); }).join('') + '</b>' + (q.ana ? '<br>' + CW.rich(q.ana) : '') + '</div>' : '';
        var n = Object.keys(st.done).length;
        fEl.innerHTML = '<div class="cw-row">' + (done ? '' : (multi ? '<button type="button" class="cw-btn pri" data-a="sub"' + (pk.length ? '' : ' disabled') + '>提交</button>' : '') + '<button type="button" class="cw-btn" data-a="show">看答案</button>') +
          '<span style="flex:1"></span><button type="button" class="cw-btn sm" data-a="prev"' + (st.i ? '' : ' disabled') + '>上一题</button><button type="button" class="cw-btn sm' + (done ? ' dark' : '') + '" data-a="next"' + (st.i < p.qs.length - 1 ? '' : ' disabled') + '>下一题</button></div>' +
          '<div class="cw-quiz-dots">' + p.qs.map(function (x, k) { return '<i class="' + (k === st.i ? 'on' : st.done[k] ? 'done' : '') + '" data-j="' + k + '"></i>'; }).join('') + '<span>已做 ' + n + ' / ' + p.qs.length + '</span></div>';
      }
      CW.on(env, w, 'click', function (e) {
        var o = e.target.closest('.cw-opt'), q = p.qs[st.i];
        if (o && !st.done[st.i]) {
          var k = +o.getAttribute('data-k'), pk = st.pick[st.i] || (st.pick[st.i] = []);
          if (q.a.length > 1) { var at = pk.indexOf(k); if (at >= 0) pk.splice(at, 1); else pk.push(k); }
          else { st.pick[st.i] = [k]; st.done[st.i] = 1; }
          draw(); return;
        }
        var d = e.target.closest('[data-j]'); if (d) { st.i = +d.getAttribute('data-j'); draw(); return; }
        var b = e.target.closest('[data-a]'); if (!b) return;
        var a = b.getAttribute('data-a');
        if (a === 'sub' || a === 'show') { if (a === 'show') st.pick[st.i] = st.pick[st.i] || []; st.done[st.i] = 1; }
        else if (a === 'prev') st.i = Math.max(0, st.i - 1);
        else if (a === 'next') st.i = Math.min(p.qs.length - 1, st.i + 1);
        draw();
      });
      draw();
    }
  });

  /* ---------- 分步讲解 ---------- */
  CW.def('steps', {
    name: '分步讲解', sub: ['通用', '数学', '物理', '化学'], ico: '步', desc: '题目在左，解题过程一步一步出来',
    ai: '{"problem":"题目或要讲的问题，可以用 $…$ 写公式","steps":[{"t":"这一步的式子或做法","note":"为什么这样做（选填）"}],"end":"结论或方法小结（选填）"}（3–7 步，一步只做一件事）',
    fields: [{ k: 'problem', l: '题目', t: 'area', rows: 4 }, { k: 'steps', l: '步骤', t: 'list', row: 't', add: '加一步', of: [{ k: 't', l: '这一步', t: 'area', rows: 2 }, { k: 'note', l: '说明', t: 'text' }] }, { k: 'end', l: '小结', t: 'area', rows: 2 }],
    presets: [{ name: '分步解题', sub: ['数学', '通用'], desc: '解题过程一步一步出来，公式照常显示', title: '例题', p: { problem: '运用完全平方公式计算：$(2x - 3y)^2$', steps: [{ t: '对照公式 $(a-b)^2 = a^2 - 2ab + b^2$', note: '这里 $a = 2x$，$b = 3y$' }, { t: '$(2x-3y)^2 = (2x)^2 - 2 \\cdot 2x \\cdot 3y + (3y)^2$', note: '首平方，尾平方，积的 2 倍放中央' }, { t: '$= 4x^2 - 12xy + 9y^2$', note: '注意系数也要平方' }], end: '用公式前先看清谁是 a、谁是 b；中间项的符号和括号里的符号一致。' } },
      { name: '分步解题', sub: ['物理'], desc: '计算题：已知、公式、代入、结果，一步一步出来', title: '例题 · 压强的计算', p: { problem: '一位质量为 60 kg 的同学双脚站在水平地面上，两只脚和地面的总接触面积是 0.04 m²。他对地面的压强是多大？（g 取 10 N/kg）', steps: [{ t: '已知：$m = 60\\ \\text{kg}$，$S = 0.04\\ \\text{m}^2$，$g = 10\\ \\text{N/kg}$', note: '先把已知量和单位写清楚' }, { t: '$F = G = mg = 60\\ \\text{kg} \\times 10\\ \\text{N/kg} = 600\\ \\text{N}$', note: '站在水平地面上，压力的大小等于重力' }, { t: '$p = \\dfrac{F}{S} = \\dfrac{600\\ \\text{N}}{0.04\\ \\text{m}^2}$', note: '代入公式的时候带上单位' }, { t: '$= 1.5 \\times 10^4\\ \\text{Pa}$', note: '600 ÷ 0.04 = 15000' }], end: '答：他对地面的压强是 $1.5 \\times 10^4\\ \\text{Pa}$。压力不一定等于重力：只有物体放在水平面上、竖直方向不受别的力时，两者才相等。' } },
      { name: '分步解题', sub: ['化学'], desc: '根据化学方程式的计算：设、写、找、列、答', title: '例题 · 根据化学方程式的计算', p: { problem: '加热分解 6.3 g 高锰酸钾，可以得到氧气的质量是多少？（计算结果保留一位小数）', steps: [{ t: '设：可以得到氧气的质量为 x', note: '设未知量，不带单位' }, { t: '写：2KMnO₄ =△= K₂MnO₄ + MnO₂ + O₂↑', note: '化学方程式必须配平，写清条件' }, { t: '找：2KMnO₄ ～ O₂，2 × 158 = 316 ～ 32；6.3 g ～ x', note: '相对分子质量乘上化学计量数，写在对应物质的下面；已知量要带单位' }, { t: '列：$\\dfrac{316}{32} = \\dfrac{6.3\\ \\text{g}}{x}$，解得 $x \\approx 0.6\\ \\text{g}$', note: '列出比例式，求解' }], end: '答：加热分解 6.3 g 高锰酸钾，可以得到约 0.6 g 氧气。解题的格式：设、写、找、列、答，一步都不能少。' } }
    ],
    norm: function (p) { return { problem: CW.str(p.problem, 1500), steps: CW.arr(p.steps).map(function (s) { return typeof s === 'string' ? { t: s, note: '' } : { t: CW.str(s && (s.t || s.text), 800), note: CW.str(s && s.note, 400) }; }).filter(function (s) { return s.t; }).slice(0, 14), end: CW.str(p.end, 600) }; },
    mount: function (host, p, env) {
      var n = 0, total = p.steps.length + (p.end ? 1 : 0);
      var w = el('div', 'cw-steps', '<div class="cw-panel cw-steps-p cw-scroll"><div class="cw-ptitle">题目</div><div class="cw-steps-prob">' + CW.rich(p.problem) + '</div></div><div class="cw-panel cw-steps-s"><div class="cw-ptitle">过程<small></small></div><div class="cw-steps-list cw-scroll"></div><div class="cw-row cw-steps-ctl"></div></div>', host);
      var list = w.querySelector('.cw-steps-list'), ctl = w.querySelector('.cw-steps-ctl'), cnt = w.querySelector('.cw-steps-s small');
      w.querySelector('.cw-steps-prob').style.fontSize = (p.problem.length > 200 ? 23 : p.problem.length > 90 ? 27 : 31) + 'px';
      var nextB = CW.btn(ctl, CW.ICO.step + '<span>下一步</span>', function () { if (n < total) { n++; draw(true); } }, 'pri');
      CW.btn(ctl, '全部显示', function () { n = total; draw(); });
      CW.btn(ctl, CW.ICO.reset + '<span>重来</span>', function () { n = 0; draw(); });
      function draw(anim) {
        list.innerHTML = p.steps.slice(0, n).map(function (s, i) { return '<div class="cw-step' + (i === n - 1 && anim ? ' new' : '') + (i === n - 1 ? ' cur' : '') + '"><i>' + (i + 1) + '</i><div><div class="cw-step-t">' + CW.rich(s.t) + '</div>' + (s.note ? '<div class="cw-step-n">' + CW.rich(s.note) + '</div>' : '') + '</div></div>'; }).join('') +
          (p.end && n > p.steps.length ? '<div class="cw-tip ok' + (anim ? ' cw-pop' : '') + '"><b>小结</b>　' + CW.rich(p.end) + '</div>' : '') + (n ? '' : '<div class="cw-steps-0">点「下一步」，过程一步一步出来</div>');
        cnt.textContent = n + ' / ' + total; nextB.disabled = n >= total; list.scrollTop = list.scrollHeight;
      }
      draw();
    }
  });

  /* ---------- 讨论计时 ---------- */
  CW.beep = function (f, d) { try { var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; var a = CW._ac || (CW._ac = new AC()), o = a.createOscillator(), g = a.createGain(); o.frequency.value = f || 880; o.type = 'sine'; g.gain.setValueAtTime(0.0001, a.currentTime); g.gain.exponentialRampToValueAtTime(0.25, a.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + (d || 0.5)); o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + (d || 0.5) + 0.05); } catch (e) { } };
  CW.def('timer', {
    name: '讨论计时', sub: ['通用'], ico: '时', desc: '小组讨论、限时练习的倒计时',
    ai: '{"topic":"讨论的问题或任务","mins":3,"tips":["要求 1","要求 2"]}',
    fields: [{ k: 'topic', l: '讨论的问题 / 任务', t: 'area', rows: 3 }, { k: 'mins', l: '时间（分钟）', t: 'num', min: 0.5, max: 60, step: 0.5 }, { k: 'tips', l: '要求（一行一条）', t: 'lines' }],
    presets: [{ name: '小组讨论计时', desc: '大号倒计时，到点有提示音', title: '小组讨论', p: { topic: '把讨论的问题写在这里。', mins: 3, tips: ['四人一组，先独立想 30 秒', '组长记录，一会儿请代表发言'] } }],
    norm: function (p) { return { topic: CW.str(p.topic, 600), mins: CW.num(p.mins, 3, 0.5, 60), tips: CW.lines(p.tips).slice(0, 6) }; },
    mount: function (host, p, env) {
      var total = Math.round(p.mins * 60), left = total, run = false;
      var w = el('div', 'cw-timer', '<div class="cw-panel cw-timer-l"><div class="cw-ptitle">任务</div><div class="cw-timer-topic">' + CW.rich(p.topic) + '</div>' + (p.tips.length ? '<div class="cw-timer-tips">' + p.tips.map(function (t, i) { return '<div><i>' + (i + 1) + '</i>' + CW.rich(t) + '</div>'; }).join('') + '</div>' : '') + '</div>' +
        '<div class="cw-panel cw-timer-r"><svg viewBox="0 0 400 400" width="400" height="400"><circle cx="200" cy="200" r="172" fill="none" stroke="#eeeeec" stroke-width="22"/><circle class="arc" cx="200" cy="200" r="172" fill="none" stroke="#2f7ff0" stroke-width="22" stroke-linecap="round" transform="rotate(-90 200 200)"/></svg><div class="cw-timer-n"></div><div class="cw-row cw-timer-ctl"></div></div>', host);
      var arc = w.querySelector('.arc'), nEl = w.querySelector('.cw-timer-n'), ctl = w.querySelector('.cw-timer-ctl'), C = 2 * Math.PI * 172;
      arc.setAttribute('stroke-dasharray', C);
      w.querySelector('.cw-timer-topic').style.fontSize = (p.topic.length > 120 ? 26 : p.topic.length > 50 ? 32 : 40) + 'px';
      var pb = CW.btn(ctl, '', function () { if (left <= 0) left = total; run = !run; draw(); }, 'pri');
      CW.btn(ctl, '+1 分钟', function () { left += 60; total = Math.max(total, left); draw(); });
      CW.btn(ctl, CW.ICO.reset + '<span>重置</span>', function () { run = false; total = Math.round(p.mins * 60); left = total; draw(); });
      function draw() {
        var m = Math.floor(left / 60), s = left % 60;
        nEl.textContent = m + ':' + ('0' + s).slice(-2); nEl.classList.toggle('low', left <= 10 && left > 0); nEl.classList.toggle('end', left <= 0);
        arc.setAttribute('stroke-dashoffset', C * (1 - left / (total || 1))); arc.setAttribute('stroke', left <= 10 ? '#e5483b' : '#2f7ff0');
        pb.innerHTML = (run ? CW.ICO.pause + '<span>暂停</span>' : CW.ICO.play + '<span>' + (left <= 0 ? '再来一次' : left < total ? '继续' : '开始') + '</span>');
      }
      CW.every(env, 1000, function () { if (!run) return; left--; if (left <= 3 && left > 0) CW.beep(660, 0.18); if (left <= 0) { left = 0; run = false; CW.beep(880, 0.9); } draw(); });
      draw();
    }
  });

  /* ---------- 视频 ---------- */
  CW.def('media', {
    name: '视频', sub: ['通用'], ico: '影', desc: '放一段视频（上传的，或者视频模型生成的）',
    ai: '{"cap":"视频下面的说明","videoPrompt":"这段视频的画面描述（给视频模型用）"}',
    fields: [{ k: 'video', l: '视频', t: 'video' }, { k: 'poster', l: '封面图 / 首帧', t: 'img' }, { k: 'cap', l: '说明', t: 'text' }, { k: 'videoPrompt', l: '画面描述（给视频模型）', t: 'area', rows: 2 }],
    presets: [{ name: '视频', desc: '放一段自己的视频或 AI 生成的视频', title: '看一段视频', p: { cap: '' } }],
    norm: function (p) { return { video: CW.str(p.video), poster: CW.str(p.poster), cap: CW.str(p.cap, 200), videoPrompt: CW.str(p.videoPrompt, 600), ai: !!p.ai }; },
    mount: function (host, p, env) {
      var v = p.video ? env.asset(p.video) : '', ps = p.poster ? env.asset(p.poster) : '';
      var w = el('div', 'cw-media', '<div class="cw-panel cw-media-b">' + (v ? '<video controls playsinline preload="metadata"' + (ps ? ' poster="' + E(ps) + '"' : '') + ' src="' + E(v) + '"></video>' + (p.ai ? '<span class="cw-ai">AI 生成</span>' : '') : (ps ? '<img src="' + E(ps) + '" alt="">' : '') + '<div class="cw-img-0"' + (ps ? ' style="position:absolute;inset:auto 0 30px 0;height:auto;background:none;color:#fff;text-shadow:0 1px 6px rgba(0,0,0,.6)"' : '') + '>还没有视频：在编辑器里上传，或者让视频模型生成</div>') + '</div>' + (p.cap ? '<div class="cw-cap big">' + CW.rich(p.cap) + '</div>' : ''), host);
      CW.own(env, function () { var vd = w.querySelector('video'); if (vd) try { vd.pause(); } catch (e) { } });
    }
  });

  /* ---------- AI 写的互动页：放在沙盒里，碰不到工作台的任何数据 ---------- */
  CW.def('custom', {
    name: 'AI 写的互动页', sub: ['通用'], ico: '创', desc: '模板里没有的，让 AI 写一个专门的互动页',
    fields: [{ k: 'kind', l: '做成什么', t: 'sel', opts: [['', '互动页：能拖、能点，当堂能玩'], ['anim', '动画演示：分步播放，讲清一个过程']] }, { k: 'ask', l: '想要什么（写得越具体越好）', t: 'area', rows: 4, ph: '如：传送带模型——可以调传送带速度、物块初速度、动摩擦因数，有运动动画和 v–t 图像' }, { k: 'html', l: '页面代码（AI 写的，一般不用改）', t: 'code' }],
    tools: [{ id: 'gen', label: '让 AI 写这一页', pri: 1 }, { id: 'fix', label: '提修改意见' }],
    presets: [{ name: 'AI 写的互动页', desc: '说清楚要什么，让 AI 写一个专门的页面', title: '互动探究', p: { ask: '' } }],
    norm: function (p) { return { kind: p.kind === 'anim' ? 'anim' : '', ask: CW.str(p.ask, 2000), html: CW.str(p.html) }; },
    mount: function (host, p, env) {
      if (!p.html.trim()) { host.innerHTML = '<div class="cw-empty">这一页还没有内容。<br>在编辑器右边写清楚想要什么，点「让 AI 写这一页」。' + (p.ask ? '<br><small style="display:block;margin-top:18px;font-size:20px;color:#a3a3a0">要做的是：' + CW.esc(p.ask.slice(0, 90)) + '</small>' : '') + '</div>'; return; }
      var f = el('iframe', 'cw-custom', null, host); f.setAttribute('sandbox', 'allow-scripts'); f.setAttribute('referrerpolicy', 'no-referrer'); f.srcdoc = p.html;
    }
  });

  CW.css = CW.css.concat([
    '.cw-img{position:relative;width:100%;height:100%;border-radius:14px;overflow:hidden;background:#f1f1ef}',
    '.cw-img img{width:100%;height:100%;object-fit:cover;display:block}',
    '.cw-img-0{width:100%;height:100%;display:grid;place-items:center;text-align:center;color:#a3a3a0;font-size:19px;padding:20px;background:repeating-linear-gradient(135deg,#f3f3f1,#f3f3f1 14px,#eeeeec 14px,#eeeeec 28px)}',
    '.cw-cap{font-size:17px;color:#7a7a77;text-align:center;margin-top:10px}.cw-cap.big{font-size:21px;color:#333;margin-top:14px}',
    '.cw-prose p{margin:0 0 .6em}.cw-prose ul{margin:0 0 .6em;padding:0;list-style:none}.cw-prose li{position:relative;padding-left:1.35em;margin:.38em 0}.cw-prose li::before{content:"";position:absolute;left:.25em;top:.62em;width:.42em;height:.42em;border-radius:50%;background:#2f7ff0}',
    /* 封面 */
    '.cw-cover{position:absolute;inset:0;background:#fbfbfa;overflow:hidden}',
    '.cw-cv-blob{position:absolute;right:-180px;top:-220px;width:760px;height:760px;border-radius:50%;opacity:.13;filter:blur(8px)}.cw-cv-blob.b2{left:-240px;right:auto;top:auto;bottom:-360px;width:680px;height:680px;opacity:.08}',
    '.cw-cv-ring{position:absolute;right:120px;top:90px;width:300px;height:300px;border-radius:50%;border:44px solid;opacity:.14}',
    '.cw-cv-main{position:absolute;left:110px;top:150px;right:640px}',
    '.cw-cv-sub{font-size:25px;color:#5c5c5a;display:flex;align-items:center;gap:14px;margin-bottom:24px}.cw-cv-sub i{width:44px;height:6px;border-radius:4px}',
    '.cw-cover h1{margin:0;font-weight:800;letter-spacing:1px;line-height:1.22}',
    '.cw-cv-by{margin-top:34px;font-size:23px;color:#7a7a77}',
    '.cw-cv-goals{position:absolute;right:100px;bottom:96px;width:520px;background:#fff;border-radius:26px;box-shadow:0 20px 60px rgba(0,0,0,.08),0 0 0 1px #ececea;padding:28px 32px}',
    '.cw-cv-gt{font-size:19px;font-weight:700;letter-spacing:3px;margin-bottom:12px}',
    '.cw-cv-g{display:flex;gap:14px;align-items:flex-start;font-size:23px;line-height:1.5;margin:11px 0}.cw-cv-g b{flex:none;width:32px;height:32px;border-radius:50%;color:#fff;font-size:17px;display:grid;place-items:center;margin-top:2px}',
    /* 图文 */
    '.cw-text{display:grid;gap:18px;height:100%}.cw-text.s-right{grid-template-columns:1fr 1fr}.cw-text.s-left{grid-template-columns:1fr 1fr}.cw-text.s-left .cw-text-i{order:-1}.cw-text.s-big{grid-template-rows:1fr auto}.cw-text.s-big .cw-text-i{order:-1}',
    '.cw-text-b{padding:30px 38px;line-height:1.75}.cw-text.s-none .cw-text-b{padding:44px 64px}',
    '.cw-text-i{display:flex;flex-direction:column;padding:14px;min-height:0}.cw-text-i .cw-img{flex:1;min-height:0}',
    /* 练习 */
    '.cw-quiz{display:grid;grid-template-columns:1.05fr 1fr;gap:18px;height:100%}',
    '.cw-quiz-q{padding:30px 36px}.cw-quiz-no{font-size:19px;color:#9a9a97;display:flex;align-items:center;gap:12px;margin-bottom:16px}.cw-quiz-no b{font-size:36px;color:#2f7ff0;font-weight:800;margin-right:-4px}',
    '.cw-quiz-stem{line-height:1.6;font-weight:600}',
    '.cw-quiz-side{display:flex;flex-direction:column;gap:12px;min-height:0}.cw-quiz-opts{display:flex;flex-direction:column;gap:10px}',
    '.cw-stage .cw-opt{display:flex;align-items:center;gap:16px;text-align:left;background:#fff;border-radius:16px;box-shadow:0 0 0 1.5px #e2e2df inset;padding:13px 18px;font-size:23px;line-height:1.45;min-height:66px;transition:background .15s,box-shadow .15s}',
    '.cw-stage .cw-opt:hover{box-shadow:0 0 0 2px #2f7ff0 inset}.cw-opt i{flex:none;width:40px;height:40px;border-radius:50%;background:#f0f0ee;font-style:normal;font-weight:700;display:grid;place-items:center;font-size:20px}',
    '.cw-stage .cw-opt.on{background:#e8f1fe;box-shadow:0 0 0 2px #2f7ff0 inset}.cw-opt.on i{background:#2f7ff0;color:#fff}',
    '.cw-stage .cw-opt.ok{background:#e6f5ec;box-shadow:0 0 0 2px #1d9a57 inset}.cw-opt.ok i{background:#1d9a57;color:#fff}',
    '.cw-stage .cw-opt.bad{background:#fdecea;box-shadow:0 0 0 2px #e5483b inset}.cw-opt.bad i{background:#e5483b;color:#fff}.cw-stage .cw-opt.dim{opacity:.5}',
    '.cw-quiz-ana{flex:1;min-height:0;overflow:auto}.cw-quiz-ana .cw-tip{font-size:20px}',
    '.cw-quiz-dots{display:flex;gap:7px;align-items:center;margin-top:12px;flex-wrap:wrap}.cw-quiz-dots i{width:13px;height:13px;border-radius:50%;background:#dcdcd9;cursor:pointer}.cw-quiz-dots i.done{background:#1d9a57}.cw-quiz-dots i.on{box-shadow:0 0 0 3px #f5f5f4,0 0 0 5px #171717;background:#171717}.cw-quiz-dots span{margin-left:auto;font-size:16px;color:#9a9a97}',
    /* 分步 */
    '.cw-steps{display:grid;grid-template-columns:.82fr 1.18fr;gap:18px;height:100%}',
    '.cw-steps-p{padding:26px 30px}.cw-steps-prob{line-height:1.7;font-weight:600}',
    '.cw-steps-s{display:flex;flex-direction:column;padding:26px 30px;min-height:0}.cw-steps-list{flex:1;min-height:0;display:flex;flex-direction:column;gap:12px;padding:2px 4px 8px 2px}',
    '.cw-step{display:flex;gap:16px;align-items:flex-start;padding:12px 16px;border-radius:16px;background:#f6f6f5}.cw-step.cur{background:#e8f1fe;box-shadow:0 0 0 1.5px #a9c9f6 inset}.cw-step.new,.cw-pop{animation:cwPop .35s ease-out}',
    '.cw-step>i{flex:none;width:36px;height:36px;border-radius:50%;background:#171717;color:#fff;font-style:normal;font-weight:700;display:grid;place-items:center;font-size:18px}.cw-step.cur>i{background:#2f7ff0}',
    '.cw-step-t{font-size:25px;line-height:1.55;font-weight:600}.cw-step-n{font-size:19px;color:#5c5c5a;margin-top:2px}',
    '.cw-steps-0{color:#b0b0ad;font-size:21px;text-align:center;padding:90px 0}.cw-steps-ctl{padding-top:14px;border-top:1px solid #ececea}',
    /* 计时 */
    '.cw-timer{display:grid;grid-template-columns:1fr 560px;gap:18px;height:100%}',
    '.cw-timer-l{padding:30px 38px}.cw-timer-topic{font-weight:700;line-height:1.55;margin:10px 0 26px}',
    '.cw-timer-tips div{display:flex;gap:14px;font-size:24px;margin:12px 0;align-items:flex-start}.cw-timer-tips i{flex:none;width:34px;height:34px;border-radius:50%;background:#eeeeec;font-style:normal;font-weight:700;font-size:18px;display:grid;place-items:center;margin-top:3px}',
    '.cw-timer-r{display:flex;flex-direction:column;align-items:center;justify-content:center;position:relative}.cw-timer-r>svg{margin-top:-30px}.cw-timer-r .arc{transition:stroke-dashoffset 1s linear}',
    '.cw-timer-n{position:absolute;top:calc(50% - 126px);left:0;right:0;text-align:center;font-size:112px;font-weight:800;font-variant-numeric:tabular-nums;letter-spacing:-2px}.cw-timer-n.low{color:#e5483b}.cw-timer-n.end{color:#e5483b;animation:cwShake .5s}',
    '.cw-timer-ctl{margin-top:24px;justify-content:center}',
    /* 视频、自定义 */
    '.cw-media{height:100%;display:flex;flex-direction:column}.cw-media-b{flex:1;min-height:0;padding:14px;position:relative;display:grid;place-items:center;background:#111}.cw-media-b video,.cw-media-b img{max-width:100%;max-height:100%;width:100%;height:100%;object-fit:contain;border-radius:10px;background:#000}',
    '.cw-custom{position:absolute;left:0;top:0;width:1600px;height:824px;border:0;background:#fff}'
  ]);
});
CW_PARTS.push(function (CW) {
  var E = CW.esc, el = CW.el, G = CW.G;

  /* ---------- 表达式：自己写的解析器，不用 eval。支持 + - * / ^、括号、|x|、省略乘号（2x、ax、3sin x） ---------- */
  var FUNCS = { sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan, sqrt: Math.sqrt, cbrt: function (x) { return x < 0 ? -Math.pow(-x, 1 / 3) : Math.pow(x, 1 / 3); }, abs: Math.abs, exp: Math.exp, ln: Math.log, lg: function (x) { return Math.log(x) / Math.LN10; }, log: function (a, b) { return b === undefined ? Math.log(a) / Math.LN10 : Math.log(b) / Math.log(a); } };
  var FNAMES = Object.keys(FUNCS).sort(function (a, b) { return b.length - a.length; });
  function tokenize(src) {
    var s = String(src || '').replace(/^\s*(?:y|f\s*\(\s*x\s*\))\s*=\s*/i, '').replace(/[×·•]/g, '*').replace(/÷/g, '/').replace(/[−–—]/g, '-').replace(/²/g, '^2').replace(/³/g, '^3').replace(/π/g, 'pi').replace(/√/g, 'sqrt').replace(/（/g, '(').replace(/）/g, ')').replace(/，/g, ',').replace(/\s+/g, ' ').trim();
    var out = [], i = 0, m;
    while (i < s.length) {
      var c = s.charAt(i);
      if (c === ' ') { i++; continue; }
      if ((m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i)))) { out.push({ t: 'n', v: parseFloat(m[1]) }); i += m[1].length; continue; }
      if (/[A-Za-zͰ-Ͽ]/.test(c)) {
        var rest = s.slice(i).toLowerCase(), f = null;
        for (var k = 0; k < FNAMES.length; k++) if (rest.indexOf(FNAMES[k]) === 0) { f = FNAMES[k]; break; }
        if (f) { out.push({ t: 'f', v: f }); i += f.length; continue; }
        if (rest.indexOf('pi') === 0) { out.push({ t: 'c', v: 'pi' }); i += 2; continue; }
        out.push(c === 'e' ? { t: 'c', v: 'e' } : { t: 'v', v: c }); i++; continue;
      }
      if ('+-*/^(),|'.indexOf(c) >= 0) { out.push({ t: c }); i++; continue; }
      throw new Error('认不出「' + c + '」');
    }
    return out;
  }
  function parse(src) {
    var tk = tokenize(src), i = 0, absD = 0;
    if (!tk.length) throw new Error('表达式是空的');
    function peek() { return tk[i]; }
    function eat(t) { if (tk[i] && tk[i].t === t) { i++; return true; } return false; }
    function starts() { var k = tk[i]; return k && (k.t === 'n' || k.t === 'v' || k.t === 'c' || k.t === 'f' || k.t === '(' || (k.t === '|' && absD === 0)); }
    function expr() { var a = term(); while (peek() && (peek().t === '+' || peek().t === '-')) { var op = tk[i++].t; a = { t: 'b', op: op, a: a, b: term() }; } return a; }
    function term() {
      var a = unary();
      for (;;) {
        if (eat('*')) a = { t: 'b', op: '*', a: a, b: unary() };
        else if (eat('/')) a = { t: 'b', op: '/', a: a, b: unary() };
        else if (starts()) a = { t: 'b', op: '*', a: a, b: power(), im: 1 };
        else break;
      }
      return a;
    }
    function implicit() { var a = power(); while (starts()) a = { t: 'b', op: '*', a: a, b: power(), im: 1 }; return a; }
    function unary() { if (eat('-')) return { t: 'u', a: unary() }; if (eat('+')) return unary(); return power(); }
    function power() { var a = primary(); if (eat('^')) a = { t: 'b', op: '^', a: a, b: unary() }; return a; }
    function primary() {
      var k = tk[i];
      if (!k) throw new Error('表达式没写完');
      if (k.t === 'n') { i++; return { t: 'n', v: k.v }; }
      if (k.t === 'v' || k.t === 'c') { i++; return { t: k.t, n: k.v }; }
      if (k.t === 'f') {
        i++; var args = [];
        if (eat('(')) { args.push(expr()); while (eat(',')) args.push(expr()); if (!eat(')')) throw new Error('少了一个右括号'); }
        else args.push(implicit());
        return { t: 'f', n: k.v, args: args };
      }
      if (k.t === '(') { i++; var e = expr(); if (!eat(')')) throw new Error('少了一个右括号'); return e; }
      if (k.t === '|') { i++; absD++; var x = expr(); absD--; if (!eat('|')) throw new Error('绝对值符号没有成对'); return { t: 'f', n: 'abs', args: [x] }; }
      throw new Error('这里不该出现「' + k.t + '」');
    }
    var ast = expr();
    if (i < tk.length) throw new Error('「' + (tk[i].v !== undefined ? tk[i].v : tk[i].t) + '」前面少了运算符');
    return ast;
  }
  function vars(a, set) {
    set = set || {};
    if (a.t === 'v') set[a.n] = 1; else if (a.t === 'u') vars(a.a, set); else if (a.t === 'b') { vars(a.a, set); vars(a.b, set); } else if (a.t === 'f') a.args.forEach(function (x) { vars(x, set); });
    return set;
  }
  function pw(a, b) { if (a < 0 && b !== Math.round(b)) { var q = 1 / b; if (Math.abs(q - Math.round(q)) < 1e-9 && Math.abs(Math.round(q)) % 2 === 1) return -Math.pow(-a, b); } return Math.pow(a, b); }
  function ev(a, sc) {
    switch (a.t) {
      case 'n': return a.v;
      case 'c': return a.n === 'pi' ? Math.PI : Math.E;
      case 'v': var v = sc[a.n]; return v === undefined ? NaN : v;
      case 'u': return -ev(a.a, sc);
      case 'f': return FUNCS[a.n].apply(null, a.args.map(function (x) { return ev(x, sc); }));
      default: var x = ev(a.a, sc), y = ev(a.b, sc); return a.op === '+' ? x + y : a.op === '-' ? x - y : a.op === '*' ? x * y : a.op === '/' ? x / y : pw(x, y);
    }
  }
  /* 把除了 x 以外的字母换成数，能算的先算掉 */
  function fold(a, sc) {
    if (a.t === 'v') return sc && sc[a.n] !== undefined && a.n !== 'x' ? { t: 'n', v: sc[a.n] } : a;
    if (a.t === 'n' || a.t === 'c') return a;
    if (a.t === 'u') { var x = fold(a.a, sc); return x.t === 'n' ? { t: 'n', v: -x.v } : { t: 'u', a: x }; }
    if (a.t === 'f') { var as = a.args.map(function (q) { return fold(q, sc); }); return as.every(function (q) { return q.t === 'n'; }) ? { t: 'n', v: FUNCS[a.n].apply(null, as.map(function (q) { return q.v; })) } : { t: 'f', n: a.n, args: as }; }
    var l = fold(a.a, sc), r = fold(a.b, sc);
    if (l.t === 'n' && r.t === 'n') return { t: 'n', v: ev({ t: 'b', op: a.op, a: l, b: r }, {}) };
    return { t: 'b', op: a.op, a: l, b: r };
  }
  var SUP = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };
  function nstr(v) { var s = CW.trim0(Math.abs(v), 2); return (v < 0 ? '−' : '') + s; }
  function isZero(a) { return a.t === 'n' && Math.abs(a.v) < 1e-9; }
  /* 拆成带符号的项、带系数的因子，写成课本上的样子：2x² − 3x + 1 */
  function terms(a, sign, out) {
    if (a.t === 'b' && a.op === '+') { terms(a.a, sign, out); terms(a.b, sign, out); }
    else if (a.t === 'b' && a.op === '-') { terms(a.a, sign, out); terms(a.b, -sign, out); }
    else if (a.t === 'u') terms(a.a, -sign, out);
    else out.push({ s: sign, a: a });
    return out;
  }
  function factors(a, out) { if (a.t === 'b' && a.op === '*') { factors(a.a, out); factors(a.b, out); } else if (a.t === 'u') { out.k *= -1; factors(a.a, out); } else if (a.t === 'n') out.k *= a.v; else out.list.push(a); return out; }
  function atom(a) { return a.t === 'n' && a.v >= 0 || a.t === 'v' || a.t === 'c' || a.t === 'f'; }
  function show(a) {
    if (a.t === 'n') return nstr(a.v);
    if (a.t === 'v') return a.n;
    if (a.t === 'c') return a.n === 'pi' ? 'π' : 'e';
    if (a.t === 'f') { var as = a.args.map(show); return a.n === 'abs' ? '|' + as[0] + '|' : a.n === 'sqrt' ? '√(' + as[0] + ')' : a.n + '(' + as.join(', ') + ')'; }
    if (a.t === 'u' || a.t === 'b' && (a.op === '+' || a.op === '-')) {
      var ts = terms(a, 1, []).map(function (t) { var f = factors(t.a, { k: 1, list: [] }); return { k: f.k * t.s, list: f.list }; }).filter(function (t) { return Math.abs(t.k) > 1e-9; });
      if (!ts.length) return '0';
      return ts.map(function (t, i) { var body = prod(Math.abs(t.k), t.list); return (i ? (t.k < 0 ? ' − ' : ' + ') : (t.k < 0 ? '−' : '')) + body; }).join('');
    }
    if (a.op === '*') { var f = factors(a, { k: 1, list: [] }); if (Math.abs(f.k) < 1e-9) return '0'; return (f.k < 0 ? '−' : '') + prod(Math.abs(f.k), f.list); }
    if (a.op === '/') { var l = show(a.a), r = show(a.b); return (atom(a.a) || a.a.t === 'b' && a.a.op === '^' ? l : '(' + l + ')') + '/' + (atom(a.b) ? r : '(' + r + ')'); }
    var b = show(a.a), base = atom(a.a) && !(a.a.t === 'f') ? b : '(' + b + ')';
    if (a.b.t === 'n' && a.b.v === Math.round(a.b.v) && Math.abs(a.b.v) < 100) return base + String(a.b.v).split('').map(function (c) { return SUP[c] || c; }).join('');
    var ex = show(a.b); return base + '^' + (atom(a.b) ? ex : '(' + ex + ')');
  }
  function prod(k, list) {
    if (!list.length) return nstr(k);
    var s = list.map(function (x, i) { var t = show(x), sum = x.t === 'u' || x.t === 'b' && (x.op === '+' || x.op === '-' || x.op === '/'); if (sum) return '(' + t + ')'; if (x.t === 'n') return (i ? '·' : '') + t; return t; }).join('');
    if (Math.abs(k - 1) < 1e-9) return s;
    return nstr(k) + (/^[\d.]/.test(s) ? '·' : '') + s;
  }
  CW.expr = {
    parse: parse, ev: ev,
    params: function (ast) { var v = vars(ast); delete v.x; return Object.keys(v).sort(); },
    text: function (ast, sc) { try { return show(sc ? fold(ast, sc) : ast); } catch (e) { return ''; } },
    fn: function (ast, sc) { var o = {}; Object.keys(sc || {}).forEach(function (k) { o[k] = sc[k]; }); return function (x) { o.x = x; return ev(ast, o); }; }
  };

  /* ---------- 函数图像 ---------- */
  var DEF_RANGE = { a: [-5, 5, 0.1, 1], b: [-8, 8, 0.1, 0], c: [-8, 8, 0.1, 0], k: [-5, 5, 0.1, 1], h: [-6, 6, 0.1, 0], m: [-5, 5, 0.1, 1], n: [-5, 5, 0.1, 1] };
  function normParam(q, name) { var d = DEF_RANGE[name] || [-5, 5, 0.1, 1]; q = q || {}; var min = CW.num(q.min, d[0]), max = CW.num(q.max, d[1]); if (!(max > min)) { min = d[0]; max = d[1]; } var step = CW.num(q.step, d[2], 0.001); return { n: name, min: min, max: max, step: step, v: CW.clamp(CW.num(q.v !== undefined ? q.v : q.val !== undefined ? q.val : q.value, d[3]), min, max) }; }
  CW.def('func', {
    name: '函数图像', sub: ['数学'], ico: 'ƒ', desc: '拖动参数，看图像怎么跟着变',
    ai: '{"fns":[{"expr":"a*x^2+b*x+c"}],"params":[{"n":"a","min":-3,"max":3,"step":0.1,"v":1},{"n":"b","min":-6,"max":6,"step":0.5,"v":0},{"n":"c","min":-6,"max":6,"step":0.5,"v":0}],"x0":-8,"x1":8,"qs":[{"q":"引导学生观察的问题","a":"参考答案"}]}（expr 用 x 作自变量，其余单个字母都是可拖动的参数；可用 + - * / ^、括号、sin cos tan sqrt abs ln lg exp、pi；fns 最多 3 个，用来对比；x0、x1 是横轴范围；想固定纵轴范围再加 "y0"、"y1"；三角函数加 "pi":true 让横轴按 π 标注；qs 2–3 个）',
    fields: [{ k: 'fns', l: '函数', t: 'list', row: 'expr', add: '加一个函数（对比用）', max: 3, of: [{ k: 'expr', l: '表达式', t: 'text', ph: '如 a*x^2+b*x+c；x 是自变量，其他字母是参数' }] },
      { k: 'params', l: '参数的范围', t: 'list', row: 'n', add: '加一个参数', of: [{ k: 'n', l: '字母', t: 'text' }, { k: 'min', l: '最小', t: 'num' }, { k: 'max', l: '最大', t: 'num' }, { k: 'step', l: '步长', t: 'num' }, { k: 'v', l: '初始值', t: 'num' }] },
      { k: 'x0', l: '横轴从', t: 'num' }, { k: 'x1', l: '到', t: 'num' }, { k: 'y0', l: '纵轴从（不填就和横轴同一个单位长度）', t: 'num' }, { k: 'y1', l: '到', t: 'num' }, { k: 'pi', l: '横轴按 π 标注', t: 'bool' },
      { k: 'qs', l: '引导问题', t: 'list', row: 'q', add: '加一个问题', of: [{ k: 'q', l: '问题', t: 'area', rows: 2 }, { k: 'a', l: '参考答案', t: 'area', rows: 2 }] }],
    presets: [
      { name: '一次函数 y = kx + b', desc: 'k 管倾斜，b 管上下', title: '一次函数的图像', p: { fns: [{ expr: 'k*x+b' }], params: [{ n: 'k', min: -4, max: 4, step: 0.1, v: 1 }, { n: 'b', min: -6, max: 6, step: 0.5, v: 2 }], qs: [{ q: 'k 从正数变成负数，直线怎么变？', a: 'k > 0 时直线从左到右上升，y 随 x 增大而增大；k < 0 时下降。|k| 越大直线越陡。' }, { q: '只改 b，直线怎么动？和 y 轴的交点在哪儿？', a: '直线上下平移，和 y 轴交于 (0, b)。' }] } },
      { name: '二次函数 y = ax² + bx + c', desc: '开口、对称轴、顶点、和 x 轴的交点', title: '二次函数的图像', p: { fns: [{ expr: 'a*x^2+b*x+c' }], params: [{ n: 'a', min: -3, max: 3, step: 0.1, v: 1 }, { n: 'b', min: -6, max: 6, step: 0.5, v: -2 }, { n: 'c', min: -6, max: 6, step: 0.5, v: -3 }], qs: [{ q: 'a 的正负和大小，分别决定了抛物线的什么？', a: 'a > 0 开口向上，a < 0 开口向下；|a| 越大开口越小。' }, { q: '拖动 c，抛物线怎么动？和 y 轴的交点是多少？', a: '上下平移，和 y 轴交于 (0, c)。' }, { q: '什么时候抛物线和 x 轴只有一个交点？', a: '顶点正好落在 x 轴上，也就是 $b^2 - 4ac = 0$ 的时候。' }] } },
      { name: '顶点式 y = a(x − h)² + k', desc: '看平移：左加右减，上加下减', title: '抛物线的平移', p: { fns: [{ expr: 'a(x-h)^2+k' }], params: [{ n: 'a', min: -3, max: 3, step: 0.1, v: 1 }, { n: 'h', min: -6, max: 6, step: 0.5, v: 2 }, { n: 'k', min: -6, max: 6, step: 0.5, v: -1 }], qs: [{ q: '把 h 从 0 拖到 3，抛物线往哪边移了几个单位？', a: '向右平移 3 个单位。顶点是 (h, k)，对称轴是直线 x = h。' }, { q: '灰色虚线是 y = ax²。怎样平移它能得到现在的抛物线？', a: '先左右平移 |h| 个单位（h > 0 向右），再上下平移 |k| 个单位（k > 0 向上）。' }] } },
      { name: '反比例函数 y = k / x', desc: '两支曲线在哪两个象限', title: '反比例函数的图像', p: { fns: [{ expr: 'k/x' }], params: [{ n: 'k', min: -8, max: 8, step: 0.5, v: 4 }], qs: [{ q: 'k > 0 和 k < 0 时，两支曲线分别在哪些象限？', a: 'k > 0 在第一、三象限，每个象限内 y 随 x 增大而减小；k < 0 在第二、四象限，每个象限内 y 随 x 增大而增大。' }, { q: '曲线会和坐标轴相交吗？为什么？', a: '不会。x ≠ 0，y 也不可能等于 0，曲线只是无限接近坐标轴。' }] } },
      { name: '正弦型函数 y = A sin(ωx + φ)', desc: '振幅、周期、相位各管什么', title: '正弦型函数的图像', p: { fns: [{ expr: 'A*sin(ω*x+φ)' }], params: [{ n: 'A', min: 0.5, max: 4, step: 0.1, v: 1 }, { n: 'ω', min: 0.5, max: 4, step: 0.1, v: 1 }, { n: 'φ', min: -3.14, max: 3.14, step: 0.01, v: 0 }], x0: -7, x1: 7, pi: true, qs: [{ q: 'A、ω、φ 分别改变了图像的什么？', a: 'A 决定振幅（最高、最低点），ω 决定周期 $T = \\dfrac{2\\pi}{\\omega}$，φ 让图像左右平移。' }, { q: 'φ 增大时图像往哪边移？移了多少？', a: '向左平移 $\\dfrac{\\varphi}{\\omega}$ 个单位（φ > 0）。' }] } },
      { name: '指数函数和对数函数', desc: '底数大于 1 和小于 1 的区别；两条曲线关于 y = x 对称', title: '指数函数与对数函数', p: { fns: [{ expr: 'a^x' }, { expr: 'ln(x)/ln(a)' }, { expr: 'x' }], params: [{ n: 'a', min: 0.2, max: 4, step: 0.05, v: 2 }], x0: -6, x1: 6, qs: [{ q: 'a > 1 和 0 < a < 1 时，指数函数的增减性有什么不同？', a: 'a > 1 时是增函数，0 < a < 1 时是减函数。图像都过定点 (0, 1)。' }, { q: '蓝线和红线有什么位置关系？', a: '关于直线 y = x 对称：它们互为反函数。' }] } }
    ],
    norm: function (p) {
      var fns = CW.arr(p.fns).map(function (f) { return { expr: CW.str(typeof f === 'string' ? f : f && f.expr, 120) }; }).filter(function (f) { return f.expr.trim(); }).slice(0, 3);
      if (!fns.length && p.expr) fns = [{ expr: CW.str(p.expr, 120) }];
      if (!fns.length) fns = [{ expr: 'x^2' }];
      var x0 = CW.num(p.x0, -8), x1 = CW.num(p.x1, 8); if (!(x1 > x0)) { x0 = -8; x1 = 8; }
      var o = { fns: fns, params: CW.arr(p.params).filter(function (q) { return q && (q.n || q.name); }).map(function (q) { return normParam(q, CW.str(q.n || q.name).trim().charAt(0)); }), x0: x0, x1: x1, pi: !!p.pi, qs: CW.arr(p.qs) };
      if (p.y0 !== undefined && p.y0 !== '' && p.y1 !== undefined && p.y1 !== '' && CW.num(p.y1, 0) > CW.num(p.y0, 0)) { o.y0 = CW.num(p.y0, -6); o.y1 = CW.num(p.y1, 6); }
      return o;
    },
    mount: function (host, p, env) {
      var L = CW.lab(host, { left: 352, right: 352 }), sc = {}, st = { ghost: true, feat: true, trace: null }, F = [], err = '';
      var pF = CW.panel(L.left, '函数'), pP = CW.panel(L.left, '参数'), pS = CW.panel(L.left, '显示');
      var pM = CW.panel(L.mid, ''), pI = CW.panel(L.right, '读图');
      pM.parentNode.style.padding = '12px'; CW.qaBar(L.mid, p.qs);
      var bw = pM.clientWidth || 760, bh = pM.clientHeight || 740, cv = CW.canvas(pM, bw, bh, env);
      var view = { x0: p.x0, x1: p.x1 };
      function setY() { if (p.y0 !== undefined && !view.free) { view.y0 = p.y0; view.y1 = p.y1; } else { var hy = (view.x1 - view.x0) * bh / bw / 2, cy = view.cy || 0; view.y0 = cy - hy; view.y1 = cy + hy; } }
      setY();
      function build() {
        F = []; err = '';
        p.fns.forEach(function (f, i) { try { var ast = parse(f.expr); F.push({ ast: ast, c: CW.PAL[i], src: f.expr }); } catch (e) { err = '「' + f.expr + '」' + e.message; } });
        var need = {}; F.forEach(function (f) { CW.expr.params(f.ast).forEach(function (n) { need[n] = 1; }); });
        var ps = p.params.filter(function (q) { return need[q.n]; }); Object.keys(need).forEach(function (n) { if (!ps.some(function (q) { return q.n === n; })) ps.push(normParam({}, n)); });
        pP.innerHTML = ''; ps.forEach(function (q) { if (sc[q.n] === undefined) sc[q.n] = q.v; CW.slider(pP, { label: q.n, min: q.min, max: q.max, step: q.step, val: sc[q.n], on: function (v) { sc[q.n] = v; info(); cv.paint(); } }); });
        if (!ps.length) pP.innerHTML = '<div class="cw-muted">这个函数没有可调的参数</div>';
        F.forEach(function (f) { f.ghost = CW.expr.fn(f.ast, ps.reduce(function (o, q) { o[q.n] = q.v; return o; }, {})); });
        st.ps = ps;
      }
      var X = function (x) { return (x - view.x0) / (view.x1 - view.x0) * bw; }, Y = function (y) { return bh - (y - view.y0) / (view.y1 - view.y0) * bh; };
      function curve(g, fn, c, w, dash) {
        g.save(); g.beginPath(); var pen = false, py = 0, n = Math.round(bw * 1.5);
        for (var i = 0; i <= n; i++) { var x = view.x0 + (view.x1 - view.x0) * i / n, y = fn(x), sy = Y(y); if (!isFinite(y) || Math.abs(sy) > 1e5) { pen = false; continue; } if (pen && Math.abs(sy - py) > bh * 1.2) pen = false; if (pen) g.lineTo(X(x), sy); else g.moveTo(X(x), sy); pen = true; py = sy; }
        g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'round'; g.lineCap = 'round'; if (dash) g.setLineDash(dash); g.stroke(); g.restore();
      }
      /* 找零点、最高最低点：先采样，再二分 / 三分逼近 */
      function feats(fn) {
        var n = 800, xs = [], ys = [], zeros = [], ext = [], i;
        for (i = 0; i <= n; i++) { var x = view.x0 + (view.x1 - view.x0) * i / n; xs.push(x); ys.push(fn(x)); }
        var span = Math.abs(view.y1 - view.y0);
        for (i = 0; i < n; i++) {
          var a = ys[i], b = ys[i + 1]; if (!isFinite(a) || !isFinite(b)) continue;
          if (a === 0) zeros.push(xs[i]);
          else if (a * b < 0 && Math.abs(a - b) < span * 3) { var lo = xs[i], hi = xs[i + 1], fl = a; for (var k = 0; k < 40; k++) { var mid = (lo + hi) / 2, fm = fn(mid); if (fl * fm <= 0) hi = mid; else { lo = mid; fl = fm; } } zeros.push((lo + hi) / 2); }
        }
        for (i = 1; i < n; i++) {
          var u = ys[i - 1], v = ys[i], w = ys[i + 1]; if (!isFinite(u) || !isFinite(v) || !isFinite(w)) continue;
          var mx = v > u && v >= w, mn = v < u && v <= w; if (!mx && !mn) continue;
          var l = xs[i - 1], r = xs[i + 1]; for (var q = 0; q < 50; q++) { var m1 = l + (r - l) / 3, m2 = r - (r - l) / 3; if ((fn(m1) < fn(m2)) === mx) l = m1; else r = m2; }
          var ex = (l + r) / 2, ey = fn(ex); if (Math.abs(ey) < 1e-6 * Math.max(1, span) && !zeros.some(function (z) { return Math.abs(z - ex) < (view.x1 - view.x0) / 300; })) zeros.push(ex);
          ext.push({ x: ex, y: ey, max: mx });
        }
        zeros = zeros.filter(function (z, k) { return !zeros.slice(0, k).some(function (o) { return Math.abs(o - z) < (view.x1 - view.x0) / 400; }); }).sort(function (a2, b2) { return a2 - b2; });
        /* 是不是二次函数、一次函数：看差分 */
        var hh = 1, d0 = fn(-hh), d1 = fn(0), d2 = fn(hh), d3 = fn(2 * hh), d4 = fn(3 * hh), s2 = d0 - 2 * d1 + d2, s2b = d2 - 2 * d3 + d4, s3 = -d0 + 3 * d1 - 3 * d2 + d3, kind = '';
        if ([d0, d1, d2, d3, d4].every(isFinite) && Math.abs(s3) < 1e-7 && Math.abs(s2 - s2b) < 1e-7) kind = Math.abs(s2) > 1e-9 ? 'quad' : Math.abs(d2 - d1) > 1e-9 ? 'line' : 'const';
        var o = { zeros: zeros, ext: ext, kind: kind, y0: fn(0) };
        if (kind === 'quad') { var qa = s2 / 2, qb = (d2 - d0) / 2; o.a = qa; o.vx = -qb / (2 * qa); o.vy = fn(o.vx); }
        if (kind === 'line') { o.k = d2 - d1; }
        return o;
      }
      function tk(v) { return CW.trim0(v, Math.abs(v) < 10 ? 2 : 1); }
      cv.draw = function (g) {
        g.fillStyle = '#fff'; g.fillRect(0, 0, bw, bh);
        var tx = p.pi ? null : CW.ticks(view.x0, view.x1, 12), ty = CW.ticks(view.y0, view.y1, Math.max(4, Math.round(12 * bh / bw)));
        if (p.pi) { tx = []; var stp = Math.PI / 2, span = view.x1 - view.x0; while (span / stp > 14) stp *= 2; for (var v0 = Math.ceil(view.x0 / stp) * stp; v0 <= view.x1; v0 += stp) tx.push(v0); tx.step = stp; }
        g.lineWidth = 1; g.strokeStyle = '#eeeeeb';
        tx.forEach(function (v) { g.beginPath(); g.moveTo(X(v), 0); g.lineTo(X(v), bh); g.stroke(); });
        ty.forEach(function (v) { g.beginPath(); g.moveTo(0, Y(v)); g.lineTo(bw, Y(v)); g.stroke(); });
        var ax = CW.clamp(Y(0), 14, bh - 26), ay = CW.clamp(X(0), 40, bw - 14);
        G.arrow(g, 0, ax, bw - 4, ax, { c: '#8b8a85', w: 1.8, head: 10 }); G.arrow(g, ay, bh, ay, 4, { c: '#8b8a85', w: 1.8, head: 10 });
        G.text(g, 'x', bw - 18, ax - 10, { c: '#8b8a85', size: 18, font: 'Georgia,serif' }); G.text(g, 'y', ay + 10, 22, { c: '#8b8a85', size: 18, font: 'Georgia,serif' });
        tx.forEach(function (v) { if (Math.abs(v) < 1e-9) return; var s; if (p.pi) { var r = Math.round(v / (Math.PI / 2)); s = r % 2 === 0 ? (r / 2 === 1 ? 'π' : r / 2 === -1 ? '−π' : (r / 2) + 'π') : (r === 1 ? 'π/2' : r === -1 ? '−π/2' : r + 'π/2'); } else s = tk(v); G.text(g, s.replace('-', '−'), X(v), ax + 19, { c: '#8b8a85', size: 14, align: 'center', halo: 1 }); });
        ty.forEach(function (v) { if (Math.abs(v) < 1e-9) return; G.text(g, tk(v).replace('-', '−'), ay - 8, Y(v) + 5, { c: '#8b8a85', size: 14, align: 'right', halo: 1 }); });
        G.text(g, 'O', ay - 9, ax + 19, { c: '#8b8a85', size: 15, align: 'right', font: 'Georgia,serif' });
        if (err) { G.text(g, err, 24, 44, { c: '#e5483b', size: 20, bold: 1 }); return; }
        if (st.ghost) F.forEach(function (f) { curve(g, f.ghost, '#bdbcb6', 2, [7, 6]); });
        F.forEach(function (f, i) {
          var fn = CW.expr.fn(f.ast, sc); curve(g, fn, f.c, 3.5);
          if (!st.feat) return;
          var ft = f.ft = feats(fn);
          if (ft.kind === 'quad' && ft.vx > view.x0 && ft.vx < view.x1) G.line(g, X(ft.vx), 0, X(ft.vx), bh, f.c, 1.5, [5, 6]);
          ft.zeros.slice(0, 6).forEach(function (z) { G.dot(g, X(z), Y(0), 6, '#fff', f.c); });
          ft.ext.slice(0, 6).forEach(function (e) { G.dot(g, X(e.x), Y(e.y), 6, f.c, '#fff'); if (i === 0 && ft.ext.length <= 3) G.text(g, '(' + tk(e.x) + ', ' + tk(e.y) + ')', X(e.x) + 10, Y(e.y) + (e.max ? -12 : 24), { c: f.c, size: 15, bold: 1, halo: 1 }); });
          if (isFinite(ft.y0) && Math.abs(ft.y0) > 1e-9 && ft.y0 > view.y0 && ft.y0 < view.y1) G.dot(g, X(0), Y(ft.y0), 5, '#fff', f.c);
        });
        if (st.trace && F.length) { var f0 = F[st.trace.i || 0], fx = CW.expr.fn(f0.ast, sc), yy = fx(st.trace.x); if (isFinite(yy)) { G.line(g, X(st.trace.x), Y(yy), X(st.trace.x), Y(0), f0.c, 1.2, [4, 4]); G.line(g, X(st.trace.x), Y(yy), X(0), Y(yy), f0.c, 1.2, [4, 4]); G.dot(g, X(st.trace.x), Y(yy), 7, f0.c, '#fff'); var lbl = '(' + tk(st.trace.x) + ', ' + tk(yy) + ')', lx = X(st.trace.x) + 12, right = lx > bw - 150; G.text(g, lbl, right ? lx - 24 : lx, Y(yy) - 14, { c: '#171717', size: 17, bold: 1, align: right ? 'right' : 'left', bg: 'rgba(255,255,255,.94)' }); } }
      };
      function info() {
        pF.innerHTML = F.map(function (f, i) { return '<div class="cw-fn"><i style="background:' + f.c + '"></i><div><div class="cw-fn-g">y = ' + E(CW.expr.text(f.ast)) + '</div>' + (CW.expr.params(f.ast).length ? '<div class="cw-fn-v" style="color:' + f.c + '">y = ' + E(CW.expr.text(f.ast, sc)) + '</div>' : '') + '</div></div>'; }).join('') + (err ? '<div class="cw-tip bad">' + E(err) + '</div>' : '') + '<div class="cw-fn-in"><span>y =</span><input type="text" spellcheck="false" placeholder="换一个函数试试，回车"></div>';
        var f = F[0]; if (!f) { pI.innerHTML = ''; return; }
        var ft = feats(CW.expr.fn(f.ast, sc)), rows = [];
        if (ft.kind === 'quad') { rows.push(['开口', ft.a > 0 ? '向上' : '向下']); rows.push(['对称轴', '直线 x = ' + tk(ft.vx)]); rows.push(['顶点', '(' + tk(ft.vx) + ', ' + tk(ft.vy) + ')']); }
        else if (ft.kind === 'line') rows.push(['增减', ft.k > 0 ? 'y 随 x 增大而增大' : 'y 随 x 增大而减小']);
        else ft.ext.slice(0, 3).forEach(function (e) { rows.push([e.max ? '最高点' : '最低点', '(' + tk(e.x) + ', ' + tk(e.y) + ')']); });
        rows.push(['和 x 轴的交点', ft.zeros.length ? ft.zeros.slice(0, 4).map(function (z) { return '(' + tk(z) + ', 0)'; }).join('　') + (ft.zeros.length > 4 ? ' …' : '') : '画面里没有']);
        if (isFinite(ft.y0)) rows.push(['和 y 轴的交点', '(0, ' + tk(ft.y0) + ')']);
        pI.innerHTML = '<div class="cw-kv">' + rows.map(function (r) { return '<div><span>' + r[0] + '</span><b>' + E(r[1]) + '</b></div>'; }).join('') + '</div>' + (F.length > 1 ? '<div class="cw-muted" style="margin-top:6px">读的是第一条（蓝色）</div>' : '');
      }
      build(); info();
      CW.check(pS, '对照线（参数的初始值）', st.ghost, function (v) { st.ghost = v; cv.paint(); });
      CW.check(pS, '标出交点、顶点', st.feat, function (v) { st.feat = v; cv.paint(); });
      var zr = el('div', 'cw-row', '', pS); zr.style.marginTop = '10px';
      function zoom(k) { var cx = (view.x0 + view.x1) / 2, hw = (view.x1 - view.x0) / 2 * k; if (hw < 0.2 || hw > 500) return; view.x0 = cx - hw; view.x1 = cx + hw; if (p.y0 !== undefined && !view.free) { var cy = (view.y0 + view.y1) / 2, hy = (view.y1 - view.y0) / 2 * k; view.y0 = cy - hy; view.y1 = cy + hy; view.free = 2; } else if (view.free === 2) { var c2 = (view.y0 + view.y1) / 2, h2 = (view.y1 - view.y0) / 2 * k; view.y0 = c2 - h2; view.y1 = c2 + h2; } else setY(); info(); cv.paint(); }
      CW.btn(zr, '放大', function () { zoom(0.8); }, 'sm'); CW.btn(zr, '缩小', function () { zoom(1.25); }, 'sm'); CW.btn(zr, '复位', function () { view = { x0: p.x0, x1: p.x1 }; setY(); info(); cv.paint(); }, 'sm');
      CW.on(env, pF, 'keydown', function (e) { if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return; var v = e.target.value.trim(); if (!v) return; try { parse(v); p.fns = [{ expr: v }].concat(p.fns.slice(1)); build(); info(); cv.paint(); } catch (x) { err = x.message; info(); err = ''; } });
      var pan = null;
      cv.drag({
        down: function (q) { pan = { x: q.x, y: q.y, v: { x0: view.x0, x1: view.x1, y0: view.y0, y1: view.y1 }, moved: false }; return pan; },
        move: function (t, q) { var dx = (q.x - t.x) / bw * (t.v.x1 - t.v.x0), dy = (q.y - t.y) / bh * (t.v.y1 - t.v.y0); if (Math.abs(q.x - t.x) + Math.abs(q.y - t.y) > 6) t.moved = true; if (!t.moved) return; view.x0 = t.v.x0 - dx; view.x1 = t.v.x1 - dx; view.y0 = t.v.y0 + dy; view.y1 = t.v.y1 + dy; view.cy = (view.y0 + view.y1) / 2; if (p.y0 !== undefined) view.free = 2; cv.paint(); },
        up: function (t, q) { if (!t.moved) { st.trace = { x: view.x0 + q.x / bw * (view.x1 - view.x0), i: 0 }; cv.paint(); } else info(); },
        hover: function (q) { if (!F.length) return; st.trace = { x: view.x0 + q.x / bw * (view.x1 - view.x0), i: 0 }; cv.paint(); }
      });
      CW.on(env, cv.el, 'wheel', function (e) { e.preventDefault(); zoom(e.deltaY > 0 ? 1.12 : 0.89); }, { passive: false });
      CW.on(env, cv.el, 'pointerleave', function () { st.trace = null; cv.paint(); });
      cv.paint();
    }
  });

  /* ---------- 几何动态 ---------- */
  function ang(a, b, c) { var v1 = [a[0] - b[0], a[1] - b[1]], v2 = [c[0] - b[0], c[1] - b[1]], d = (v1[0] * v2[0] + v1[1] * v2[1]) / ((Math.hypot(v1[0], v1[1]) * Math.hypot(v2[0], v2[1])) || 1); return Math.acos(CW.clamp(d, -1, 1)); }
  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  function mid(a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
  function foot(p, a, b) { var dx = b[0] - a[0], dy = b[1] - a[1], t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / ((dx * dx + dy * dy) || 1); return [a[0] + dx * t, a[1] + dy * t]; }
  function circum(a, b, c) { var d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])); if (Math.abs(d) < 1e-6) return null; var a2 = a[0] * a[0] + a[1] * a[1], b2 = b[0] * b[0] + b[1] * b[1], c2 = c[0] * c[0] + c[1] * c[1]; return [(a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d, (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d]; }
  function incenter(a, b, c) { var la = dist(b, c), lb = dist(a, c), lc = dist(a, b), s = la + lb + lc; return [(la * a[0] + lb * b[0] + lc * c[0]) / s, (la * a[1] + lb * b[1] + lc * c[1]) / s]; }
  function seg(g, a, b, c, w, dash) { G.line(g, a[0], a[1], b[0], b[1], c || '#171717', w || 3, dash); }
  function lineThru(g, a, b, c, w, dash, W, H) { var dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, k = (W + H) * 2 / l; G.line(g, a[0] - dx * k, a[1] - dy * k, a[0] + dx * k, a[1] + dy * k, c, w, dash); }
  function pt(g, p, name, c, o) { G.dot(g, p[0], p[1], 8, c || '#171717', '#fff'); if (name) G.text(g, name, p[0] + (o ? o[0] : 12), p[1] + (o ? o[1] : -12), { size: 24, bold: 1, font: 'Georgia,"Times New Roman",serif', c: c || '#171717', halo: 1 }); }
  /* 在顶点 b 处画角：直角画小方块，其余画弧和度数 */
  function angMark(g, a, b, c, col, r, label) {
    var a0 = Math.atan2(a[1] - b[1], a[0] - b[0]), a1 = Math.atan2(c[1] - b[1], c[0] - b[0]), d = a1 - a0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    var th = Math.abs(d), deg = CW.deg(th); r = r || 38;
    g.save(); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 2.5;
    if (Math.abs(deg - 90) < 0.35) { var u = [Math.cos(a0) * 18, Math.sin(a0) * 18], v = [Math.cos(a1) * 18, Math.sin(a1) * 18]; g.beginPath(); g.moveTo(b[0] + u[0], b[1] + u[1]); g.lineTo(b[0] + u[0] + v[0], b[1] + u[1] + v[1]); g.lineTo(b[0] + v[0], b[1] + v[1]); g.stroke(); }
    else { g.globalAlpha = 0.16; g.beginPath(); g.moveTo(b[0], b[1]); g.arc(b[0], b[1], r, a0, a0 + d, d < 0); g.closePath(); g.fill(); g.globalAlpha = 1; g.beginPath(); g.arc(b[0], b[1], r, a0, a0 + d, d < 0); g.stroke(); }
    g.restore();
    if (label !== false) { var m = a0 + d / 2, rr = r + (deg < 30 ? 34 : 24); G.text(g, label || CW.trim0(deg, 1) + '°', b[0] + Math.cos(m) * rr, b[1] + Math.sin(m) * rr, { c: col, size: 19, bold: 1, align: 'center', base: 'middle', halo: 1 }); }
    return deg;
  }
  var GEO = {};
  /* 每一种：init(W, H) → 点；draw(g, S)；info(S) → [[名称, 值]]；opts → 开关；note */
  GEO.anglesum = {
    name: '三角形的内角和', opts: [['ext', '外角'], ['aux', '辅助线（过 C 作 AB 的平行线）']], note: '拖动三个顶点：三角形怎么变，三个内角的和都是 180°。',
    init: function (W, H) { return { A: [W * 0.3, H * 0.2], B: [W * 0.16, H * 0.78], C: [W * 0.76, H * 0.78] }; },
    draw: function (g, S, W, H) {
      var P = S.P, A = P.A, B = P.B, C = P.C;
      g.save(); g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.lineTo(C[0], C[1]); g.closePath(); g.fillStyle = 'rgba(47,127,240,.06)'; g.fill(); g.restore();
      if (S.on.aux) { var d = [A[0] - B[0], A[1] - B[1]], D1 = [C[0] + d[0], C[1] + d[1]]; lineThru(g, C, D1, '#7a5af5', 2, [8, 6], W, H); var Ex = [C[0] - d[0] * 0.6, C[1] - d[1] * 0.6], Fx = [C[0] + d[0] * 0.6, C[1] + d[1] * 0.6]; angMark(g, A, C, Fx, '#e5483b', 58, '∠A'); angMark(g, Ex, C, [C[0] + (C[0] - B[0]), C[1] + (C[1] - B[1])], '#1d9a57', 58, '∠B'); }
      if (S.on.ext) { var X2 = [C[0] + (C[0] - B[0]) * 0.5, C[1] + (C[1] - B[1]) * 0.5]; seg(g, C, X2, '#8b8a85', 3, [8, 6]); S.ext = angMark(g, A, C, X2, '#e89a0c', 86); pt(g, X2, 'D', '#8b8a85'); }
      seg(g, A, B); seg(g, B, C); seg(g, C, A);
      S.a = angMark(g, B, A, C, '#e5483b'); S.b = angMark(g, A, B, C, '#1d9a57'); S.c = angMark(g, A, C, B, '#2f7ff0');
      pt(g, A, 'A', '#e5483b', [-8, -18]); pt(g, B, 'B', '#1d9a57', [-30, 24]); pt(g, C, 'C', '#2f7ff0', [12, 26]);
    },
    info: function (S) { var r = [['∠A', CW.fx(S.a, 1) + '°'], ['∠B', CW.fx(S.b, 1) + '°'], ['∠C', CW.fx(S.c, 1) + '°'], ['∠A + ∠B + ∠C', CW.fx(S.a + S.b + S.c, 1) + '°']]; if (S.on.ext) { r.push(['外角 ∠ACD', CW.fx(S.ext, 1) + '°']); r.push(['∠A + ∠B', CW.fx(S.a + S.b, 1) + '°']); } return r; }
  };
  GEO.trilines = {
    name: '三角形的重要线段', opts: [['med', '中线 → 重心'], ['alt', '高 → 垂心'], ['bis', '角平分线 → 内心、内切圆'], ['perp', '垂直平分线 → 外心、外接圆'], ['midl', '中位线']], on: { med: 1 }, note: '打开一种线，拖动顶点：三条线总是交于一点。钝角三角形的垂心、外心在三角形外面。',
    init: function (W, H) { return { A: [W * 0.42, H * 0.16], B: [W * 0.18, H * 0.76], C: [W * 0.8, H * 0.76] }; },
    draw: function (g, S, W, H) {
      var P = S.P, A = P.A, B = P.B, C = P.C, on = S.on;
      g.save(); g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.lineTo(C[0], C[1]); g.closePath(); g.fillStyle = 'rgba(47,127,240,.05)'; g.fill(); g.restore();
      if (on.perp) { var O = circum(A, B, C); if (O) { g.save(); g.beginPath(); g.arc(O[0], O[1], dist(O, A), 0, 6.2832); g.strokeStyle = '#14b0a6'; g.lineWidth = 2; g.stroke(); g.restore(); [[A, B], [B, C], [C, A]].forEach(function (s) { var m = mid(s[0], s[1]); seg(g, m, O, '#14b0a6', 2, [7, 5]); angMark(g, s[0], m, O, '#14b0a6', 0, false); G.dot(g, m[0], m[1], 4, '#14b0a6'); }); pt(g, O, 'O', '#14b0a6'); } }
      if (on.bis) { var I = incenter(A, B, C), r = dist(I, foot(I, B, C)); g.save(); g.beginPath(); g.arc(I[0], I[1], r, 0, 6.2832); g.strokeStyle = '#e89a0c'; g.lineWidth = 2; g.stroke(); g.restore(); [A, B, C].forEach(function (v) { seg(g, v, I, '#e89a0c', 2, [7, 5]); }); pt(g, I, 'I', '#e89a0c'); }
      if (on.alt) { var fa = foot(A, B, C), fb = foot(B, A, C), fc = foot(C, A, B); [[A, fa, B, C], [B, fb, A, C], [C, fc, A, B]].forEach(function (s) { lineThru(g, s[2], s[3], '#d9d8d3', 1.5, [4, 5], W, H); seg(g, s[0], s[1], '#e5483b', 2.2); angMark(g, s[0], s[1], dist(s[1], s[2]) > 2 ? s[2] : s[3], '#e5483b', 0, false); });
        var dA = [fa[0] - A[0], fa[1] - A[1]], dB = [fb[0] - B[0], fb[1] - B[1]], den = dA[0] * dB[1] - dA[1] * dB[0]; if (Math.abs(den) > 1e-6) { var t = ((B[0] - A[0]) * dB[1] - (B[1] - A[1]) * dB[0]) / den, Hh = [A[0] + dA[0] * t, A[1] + dA[1] * t]; seg(g, fa, Hh, '#e5483b', 1.5, [5, 5]); seg(g, fb, Hh, '#e5483b', 1.5, [5, 5]); seg(g, fc, Hh, '#e5483b', 1.5, [5, 5]); pt(g, Hh, 'H', '#e5483b'); } }
      if (on.med) { var Gc = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3]; [[A, mid(B, C)], [B, mid(A, C)], [C, mid(A, B)]].forEach(function (s) { seg(g, s[0], s[1], '#7a5af5', 2.2); G.dot(g, s[1][0], s[1][1], 5, '#7a5af5', '#fff'); }); pt(g, Gc, 'G', '#7a5af5'); }
      if (on.midl) { var D = mid(A, B), Em = mid(A, C); seg(g, D, Em, '#1d9a57', 4); pt(g, D, 'D', '#1d9a57', [-30, 0]); pt(g, Em, 'E', '#1d9a57'); S.de = dist(D, Em); }
      seg(g, A, B); seg(g, B, C); seg(g, C, A);
      pt(g, A, 'A', null, [-8, -18]); pt(g, B, 'B', null, [-30, 24]); pt(g, C, 'C', null, [12, 26]);
      S.bc = dist(B, C);
    },
    info: function (S) { var r = [], on = S.on; if (on.med) r.push(['重心 G', '三条中线的交点，把每条中线分成 2 : 1']); if (on.alt) r.push(['垂心 H', '三条高所在直线的交点']); if (on.bis) r.push(['内心 I', '到三边的距离相等']); if (on.perp) r.push(['外心 O', '到三个顶点的距离相等']); if (on.midl) r.push(['中位线 DE', 'DE ∥ BC，DE = ½ BC（' + CW.fx(S.de / 40, 2) + ' = ½ × ' + CW.fx(S.bc / 40, 2) + '）']); return r; }
  };
  GEO.pyth = {
    name: '勾股定理', opts: [['sq', '三个正方形']], on: { sq: 1 }, note: '拖动 A 或 B 改变两条直角边：两个小正方形的面积之和，总等于大正方形的面积。',
    init: function (W, H) { var c = [W * 0.4, H * 0.6]; return { C: c, A: [c[0], c[1] - 160], B: [c[0] + 120, c[1]] }; },
    fix: function (S, k, W, H) { var P = S.P, c = P.C; if (k === 'A') { P.A[0] = c[0]; P.A[1] = CW.clamp(P.A[1], c[1] - 200, c[1] - 40); } else if (k === 'B') { P.B[1] = c[1]; P.B[0] = CW.clamp(P.B[0], c[0] + 40, c[0] + 220); } else { P.C = c; } },
    lock: { C: 1 },
    draw: function (g, S) {
      var P = S.P, A = P.A, B = P.B, C = P.C, a = dist(B, C), b = dist(A, C), c = dist(A, B), u = 40;
      function sq(p, q, col, txt) { var dx = q[0] - p[0], dy = q[1] - p[1], r = [q[0] + dy, q[1] - dx], s = [p[0] + dy, p[1] - dx]; g.save(); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.lineTo(r[0], r[1]); g.lineTo(s[0], s[1]); g.closePath(); g.fillStyle = col + '22'; g.fill(); g.strokeStyle = col; g.lineWidth = 2; g.stroke(); g.restore(); G.text(g, txt, (p[0] + r[0]) / 2, (p[1] + r[1]) / 2, { c: col, size: 22, bold: 1, align: 'center', base: 'middle', halo: 1 }); }
      if (S.on.sq) { sq(B, C, '#2f7ff0', 'a² = ' + CW.fx(a * a / u / u, 2)); sq(C, A, '#1d9a57', 'b² = ' + CW.fx(b * b / u / u, 2)); sq(A, B, '#e5483b', 'c² = ' + CW.fx(c * c / u / u, 2)); }
      g.save(); g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.lineTo(C[0], C[1]); g.closePath(); g.fillStyle = '#fff'; g.fill(); g.restore();
      seg(g, C, B, '#2f7ff0', 4); seg(g, A, C, '#1d9a57', 4); seg(g, A, B, '#e5483b', 4); angMark(g, A, C, B, '#171717', 0, false);
      G.text(g, 'a', (B[0] + C[0]) / 2, C[1] - 12, { c: '#2f7ff0', size: 22, bold: 1, font: 'Georgia,serif', align: 'center', halo: 1 }); G.text(g, 'b', C[0] + 12, (A[1] + C[1]) / 2, { c: '#1d9a57', size: 22, bold: 1, font: 'Georgia,serif', halo: 1 }); G.text(g, 'c', (A[0] + B[0]) / 2 + 12, (A[1] + B[1]) / 2 - 10, { c: '#e5483b', size: 22, bold: 1, font: 'Georgia,serif', halo: 1 });
      pt(g, A, 'A', '#171717', [-28, -8]); pt(g, B, 'B', '#171717', [10, 26]); pt(g, C, 'C', '#8b8a85', [-28, 26]);
      S.a = a / u; S.b = b / u; S.c = c / u;
    },
    info: function (S) { return [['a', CW.fx(S.a, 2)], ['b', CW.fx(S.b, 2)], ['c', CW.fx(S.c, 2)], ['a² + b²', CW.fx(S.a * S.a + S.b * S.b, 2)], ['c²', CW.fx(S.c * S.c, 2)]]; }
  };
  GEO.circle = {
    name: '圆周角和圆心角', opts: [['more', '再取一个点 Q（同弧所对的圆周角）']], note: '拖动 P 在圆上走：同一条弧所对的圆周角不变，等于圆心角的一半。把 AB 拖成直径，圆周角就是直角。',
    init: function (W, H) { var o = [W * 0.5, H * 0.5], r = Math.min(W, H) * 0.36; function on(t) { return [o[0] + r * Math.cos(t), o[1] + r * Math.sin(t)]; } return { O: o, A: on(2.5), B: on(0.64), P: on(-1.9), Q: on(-1.0), _r: r }; },
    lock: { O: 1 },
    fix: function (S, k) { var P = S.P, o = P.O, r = P._r; if (!k || k === 'O' || !Array.isArray(P[k])) return; var t = Math.atan2(P[k][1] - o[1], P[k][0] - o[0]); P[k] = [o[0] + r * Math.cos(t), o[1] + r * Math.sin(t)]; },
    draw: function (g, S) {
      var P = S.P, O = P.O, r = P._r, A = P.A, B = P.B, Pp = P.P;
      g.save(); g.beginPath(); g.arc(O[0], O[1], r, 0, 6.2832); g.strokeStyle = '#171717'; g.lineWidth = 3; g.stroke(); g.restore();
      seg(g, O, A, '#e5483b', 2.5); seg(g, O, B, '#e5483b', 2.5); seg(g, Pp, A, '#2f7ff0', 2.5); seg(g, Pp, B, '#2f7ff0', 2.5);
      if (S.on.more) { seg(g, P.Q, A, '#1d9a57', 2.2); seg(g, P.Q, B, '#1d9a57', 2.2); S.q = angMark(g, A, P.Q, B, '#1d9a57', 44); pt(g, P.Q, 'Q', '#1d9a57'); }
      S.p = angMark(g, A, Pp, B, '#2f7ff0', 44);
      /* 圆心角：取和 P 不同侧的那条弧 */
      var a0 = Math.atan2(A[1] - O[1], A[0] - O[0]), a1 = Math.atan2(B[1] - O[1], B[0] - O[0]), ap = Math.atan2(Pp[1] - O[1], Pp[0] - O[0]), d = a1 - a0; while (d < 0) d += 2 * Math.PI; var dp = ap - a0; while (dp < 0) dp += 2 * Math.PI;
      var ccw = dp < d; /* P 在 a0→a1 的弧上，圆心角取另一边 */
      var sweep = ccw ? d - 2 * Math.PI : d; S.o = Math.abs(CW.deg(sweep));
      g.save(); g.strokeStyle = '#e5483b'; g.fillStyle = '#e5483b'; g.lineWidth = 2.5; g.globalAlpha = 0.14; g.beginPath(); g.moveTo(O[0], O[1]); g.arc(O[0], O[1], 34, a0, a0 + sweep, sweep < 0); g.closePath(); g.fill(); g.globalAlpha = 1; g.beginPath(); g.arc(O[0], O[1], 34, a0, a0 + sweep, sweep < 0); g.stroke(); g.restore();
      var mm = a0 + sweep / 2; G.text(g, CW.trim0(S.o, 1) + '°', O[0] + Math.cos(mm) * 62, O[1] + Math.sin(mm) * 62, { c: '#e5483b', size: 19, bold: 1, align: 'center', base: 'middle', halo: 1 });
      pt(g, O, 'O', '#8b8a85', [-28, 24]); pt(g, A, 'A', '#171717', [-30, 10]); pt(g, B, 'B', '#171717', [14, 10]); pt(g, Pp, 'P', '#2f7ff0', [-6, -18]);
    },
    info: function (S) { var r = [['圆周角 ∠APB', CW.fx(S.p, 1) + '°'], ['圆心角 ∠AOB', CW.fx(S.o, 1) + '°'], ['圆心角 ÷ 圆周角', S.p > 0.5 ? CW.fx(S.o / S.p, 2) : '—']]; if (S.on.more) r.push(['圆周角 ∠AQB', CW.fx(S.q, 1) + '°']); return r; }
  };
  GEO.parallel = {
    name: '平行线被第三条直线所截', opts: [['para', '保持 a ∥ b']], on: { para: 1 }, seg: [['tw', '同位角'], ['nc', '内错角'], ['tp', '同旁内角']], note: '拖动 M、N 改变截线；去掉「保持平行」再拖动 D，看看这几对角还相等吗。',
    init: function (W, H) { return { A: [W * 0.12, H * 0.32], B: [W * 0.88, H * 0.32], C: [W * 0.12, H * 0.68], D: [W * 0.88, H * 0.68], M: [W * 0.56, H * 0.32], N: [W * 0.4, H * 0.68] }; },
    lock: { A: 1, B: 1, C: 1 },
    fix: function (S, k) { var P = S.P; if (S.on.para) { P.D[1] = P.C[1] + (P.B[1] - P.A[1]); P.D[0] = P.B[0]; } if (k === 'M' || true) P.M = foot(P.M, P.A, P.B); P.N = foot(P.N, P.C, P.D); },
    draw: function (g, S, W, H) {
      var P = S.P, M = P.M, N = P.N, k = S.pick || 'tw';
      lineThru(g, P.A, P.B, '#171717', 3, null, W, H); lineThru(g, P.C, P.D, '#171717', 3, null, W, H); lineThru(g, M, N, '#8b8a85', 3, null, W, H);
      var up = [M[0] + (M[0] - N[0]), M[1] + (M[1] - N[1])], dn = [N[0] + (N[0] - M[0]), N[1] + (N[1] - M[1])];
      var aR = [M[0] + (P.B[0] - P.A[0]), M[1] + (P.B[1] - P.A[1])], aL = [M[0] - (P.B[0] - P.A[0]), M[1] - (P.B[1] - P.A[1])], bR = [N[0] + (P.D[0] - P.C[0]), N[1] + (P.D[1] - P.C[1])], bL = [N[0] - (P.D[0] - P.C[0]), N[1] - (P.D[1] - P.C[1])];
      if (k === 'tw') { S.x = angMark(g, up, M, aR, '#e5483b', 40); S.y = angMark(g, M, N, bR, '#2f7ff0', 40); }
      else if (k === 'nc') { S.x = angMark(g, aL, M, N, '#e5483b', 40); S.y = angMark(g, M, N, bR, '#2f7ff0', 40); }
      else { S.x = angMark(g, aR, M, N, '#e5483b', 40); S.y = angMark(g, M, N, bR, '#2f7ff0', 40); }
      G.text(g, 'a', P.B[0] - 6, P.B[1] - 14, { size: 24, bold: 1, font: 'Georgia,serif', halo: 1 }); G.text(g, 'b', P.D[0] - 6, P.D[1] - 14, { size: 24, bold: 1, font: 'Georgia,serif', halo: 1 });
      pt(g, M, 'M', '#8b8a85', [-32, -12]); pt(g, N, 'N', '#8b8a85', [-32, -12]); if (!S.on.para) pt(g, P.D, 'D', '#e89a0c', [8, 28]);
      S.par = Math.abs((P.B[1] - P.A[1]) * (P.D[0] - P.C[0]) - (P.D[1] - P.C[1]) * (P.B[0] - P.A[0])) < 30;
    },
    info: function (S) { var k = S.pick || 'tw', n = k === 'tw' ? '同位角' : k === 'nc' ? '内错角' : '同旁内角'; return [['红色的角', CW.fx(S.x, 1) + '°'], ['蓝色的角', CW.fx(S.y, 1) + '°'], [k === 'tp' ? '两角的和' : '两角相等吗', k === 'tp' ? CW.fx(S.x + S.y, 1) + '°' : (Math.abs(S.x - S.y) < 0.06 ? '相等' : '不相等')], ['a 和 b', S.par ? '平行 → ' + (k === 'tp' ? n + '互补' : n + '相等') : '不平行']]; }
  };
  GEO.transform = {
    name: '图形的变换', seg: [['move', '平移'], ['rot', '旋转'], ['mir', '轴对称'], ['cen', '中心对称']], note: '蓝色是原来的三角形，红色是变换后的。拖动顶点、旋转中心、对称轴上的点试试：对应点的连线有什么规律？',
    slider: function (S) { return S.pick === 'rot' ? { label: '旋转角', min: -180, max: 180, step: 1, val: 90, unit: '°' } : null; },
    init: function (W, H) { return { A: [W * 0.26, H * 0.3], B: [W * 0.16, H * 0.62], C: [W * 0.4, H * 0.56], O: [W * 0.52, H * 0.56], U: [W * 0.5, H * 0.1], V: [W * 0.56, H * 0.9], T: [W * 0.62, H * 0.42] }; },
    draw: function (g, S, W, H) {
      var P = S.P, k = S.pick || 'move', f, tri = [P.A, P.B, P.C], th = CW.rad(S.val === undefined ? 90 : S.val);
      g.save(); g.strokeStyle = '#eeeeeb'; g.lineWidth = 1; for (var x = 0; x < W; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (var y = 0; y < H; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } g.restore();
      if (k === 'move') { var d = [P.T[0] - P.A[0], P.T[1] - P.A[1]]; f = function (q) { return [q[0] + d[0], q[1] + d[1]]; }; }
      else if (k === 'rot' || k === 'cen') { if (k === 'cen') th = Math.PI; f = function (q) { var dx = q[0] - P.O[0], dy = q[1] - P.O[1]; return [P.O[0] + dx * Math.cos(th) + dy * Math.sin(th), P.O[1] - dx * Math.sin(th) + dy * Math.cos(th)]; }; }
      else { f = function (q) { var m = foot(q, P.U, P.V); return [2 * m[0] - q[0], 2 * m[1] - q[1]]; }; lineThru(g, P.U, P.V, '#7a5af5', 2.5, [10, 6], W, H); }
      var img = tri.map(f);
      tri.forEach(function (q, i) { seg(g, q, img[i], '#b0b0ad', 1.5, [5, 5]); if (k === 'mir') { var m = mid(q, img[i]); angMark(g, q, m, P.U, '#7a5af5', 0, false); } });
      function poly(ps, col) { g.save(); g.beginPath(); g.moveTo(ps[0][0], ps[0][1]); g.lineTo(ps[1][0], ps[1][1]); g.lineTo(ps[2][0], ps[2][1]); g.closePath(); g.fillStyle = col + '22'; g.fill(); g.strokeStyle = col; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke(); g.restore(); }
      poly(tri, '#2f7ff0'); poly(img, '#e5483b');
      if (k === 'rot' || k === 'cen') { seg(g, P.O, P.A, '#b0b0ad', 1.5); seg(g, P.O, img[0], '#b0b0ad', 1.5); if (k === 'rot' && Math.abs(th) > 0.05) angMark(g, P.A, P.O, img[0], '#e89a0c', 46); pt(g, P.O, 'O', '#e89a0c'); }
      if (k === 'mir') { pt(g, P.U, '', '#7a5af5'); pt(g, P.V, 'l', '#7a5af5'); }
      pt(g, P.A, 'A', '#2f7ff0', [-28, -10]); pt(g, P.B, 'B', '#2f7ff0', [-28, 22]); pt(g, P.C, 'C', '#2f7ff0', [8, 26]);
      ['A′', 'B′', 'C′'].forEach(function (n, i) { G.dot(g, img[i][0], img[i][1], 6, '#e5483b', '#fff'); G.text(g, n, img[i][0] + 10, img[i][1] - 10, { size: 22, bold: 1, font: 'Georgia,serif', c: '#e5483b', halo: 1 }); });
      S.d = [0, 1, 2].map(function (i) { return dist(tri[i], img[i]) / 40; }); S.oa = dist(P.O, P.A) / 40; S.oa2 = dist(P.O, img[0]) / 40;
      if (k === 'move') { G.dot(g, P.T[0], P.T[1], 9, '#e5483b', '#fff'); }
    },
    hit: function (S) { var k = S.pick || 'move'; return k === 'move' ? ['A', 'B', 'C', 'T'] : k === 'mir' ? ['A', 'B', 'C', 'U', 'V'] : ['A', 'B', 'C', 'O']; },
    info: function (S) { var k = S.pick || 'move'; if (k === 'move') return [['AA′', CW.fx(S.d[0], 2)], ['BB′', CW.fx(S.d[1], 2)], ['CC′', CW.fx(S.d[2], 2)], ['规律', '对应点的连线平行且相等']]; if (k === 'mir') return [['规律', '对称轴垂直平分每一组对应点的连线']]; return [['OA', CW.fx(S.oa, 2)], ['OA′', CW.fx(S.oa2, 2)], ['规律', k === 'cen' ? '对应点的连线都经过对称中心，并且被它平分' : '对应点到旋转中心的距离相等，每组对应点和旋转中心连线的夹角都等于旋转角']]; }
  };
  CW.GEO = GEO;
  CW.def('geo', {
    name: '几何动态', sub: ['数学'], ico: '△', desc: '拖动顶点，看哪些关系一直不变',
    ai: '{"kind":"anglesum","qs":[{"q":"引导学生观察的问题","a":"参考答案"}]}（kind 只能选：anglesum 三角形的内角和与外角 / trilines 中线、高、角平分线、垂直平分线、中位线和四心 / pyth 勾股定理 / circle 圆周角和圆心角 / parallel 平行线被截的同位角、内错角、同旁内角 / transform 平移、旋转、轴对称、中心对称；qs 2–3 个）',
    fields: [{ k: 'kind', l: '哪一种', t: 'sel', opts: Object.keys(GEO).map(function (k) { return [k, GEO[k].name]; }) }, { k: 'qs', l: '引导问题', t: 'list', row: 'q', add: '加一个问题', of: [{ k: 'q', l: '问题', t: 'area', rows: 2 }, { k: 'a', l: '参考答案', t: 'area', rows: 2 }] }],
    presets: [
      { name: '三角形的内角和', desc: '拖顶点，三个角加起来总是 180°', title: '三角形的内角和', p: { kind: 'anglesum', qs: [{ q: '把三角形拖成很扁、很尖的样子，三个内角的和变了吗？', a: '没变，始终是 180°。' }, { q: '打开「辅助线」：为什么这样就能说明内角和是 180°？', a: '过 C 作 AB 的平行线，∠A、∠B 分别和平行线上的角相等（内错角、同位角），三个角正好拼成一个平角。' }] } },
      { name: '三角形的四心', desc: '中线、高、角平分线、垂直平分线各交于一点', title: '三角形的重要线段', p: { kind: 'trilines', qs: [{ q: '把三角形拖成钝角三角形，垂心和外心跑到哪里去了？', a: '都在三角形的外面；直角三角形的垂心是直角顶点，外心是斜边的中点。' }, { q: '重心把中线分成的两段有什么关系？', a: '顶点到重心的距离是重心到对边中点距离的 2 倍。' }] } },
      { name: '勾股定理', desc: '直角边上两个正方形的面积和 = 斜边上的', title: '勾股定理', p: { kind: 'pyth', qs: [{ q: '改变两条直角边的长，a² + b² 和 c² 始终有什么关系？', a: '相等：直角三角形两条直角边的平方和等于斜边的平方。' }] } },
      { name: '圆周角定理', desc: '同弧所对的圆周角等于圆心角的一半', title: '圆周角和圆心角', p: { kind: 'circle', qs: [{ q: 'P 在优弧上移动时，∠APB 变了吗？', a: '不变：同弧所对的圆周角相等，都等于这条弧所对圆心角的一半。' }, { q: '把 A、B 拖成一条直径的两端，∠APB 是多少度？', a: '90°：直径所对的圆周角是直角。' }] } },
      { name: '平行线的性质', desc: '同位角、内错角、同旁内角', title: '平行线被第三条直线所截', p: { kind: 'parallel', qs: [{ q: '两直线平行时，同位角、内错角、同旁内角各有什么关系？', a: '同位角相等，内错角相等，同旁内角互补。' }, { q: '去掉「保持平行」，拖动 D 让两条直线不平行，这些关系还成立吗？', a: '不成立了。反过来，同位角相等（或内错角相等、同旁内角互补）时，两直线平行。' }] } },
      { name: '平移、旋转、轴对称', desc: '对应点的连线有什么规律', title: '图形的变换', p: { kind: 'transform', qs: [{ q: '平移时，三组对应点的连线有什么关系？', a: '平行（或在同一条直线上）且相等。' }, { q: '轴对称时，对称轴和对应点的连线有什么关系？', a: '对称轴垂直平分每一组对应点的连线。' }] } }
    ],
    norm: function (p) { return { kind: GEO[p.kind] ? p.kind : 'anglesum', qs: CW.arr(p.qs) }; },
    mount: function (host, p, env) {
      var K = GEO[p.kind], L = CW.lab(host, { left: 0, right: 430 });
      var pM = CW.panel(L.mid, ''); pM.parentNode.style.padding = '12px'; CW.qaBar(L.mid, p.qs);
      var W = pM.clientWidth || 1080, H = pM.clientHeight || 640, cv = CW.canvas(pM, W, H, env);
      var S = { P: K.init(W, H), on: {}, pick: K.seg ? K.seg[0][0] : '' };
      Object.keys(K.on || {}).forEach(function (k) { S.on[k] = K.on[k]; });
      var pC = CW.panel(L.right, K.name);
      if (K.seg) { var sg = CW.seg(pC, K.seg, S.pick, function (v) { S.pick = v; slider(); upd(); }); sg.el.style.marginBottom = '10px'; }
      var sBox = el('div', '', '', pC);
      function slider() { sBox.innerHTML = ''; var o = K.slider && K.slider(S); if (!o) return; S.val = o.val; o.on = function (v) { S.val = v; upd(); }; CW.slider(sBox, o); }
      slider();
      (K.opts || []).forEach(function (o) { var c = CW.check(pC, o[1], S.on[o[0]], function (v) { S.on[o[0]] = v; if (K.fix) K.fix(S, '', W, H); upd(); }); c.el.style.display = 'flex'; c.el.style.margin = '7px 0'; });
      if (K.note) { var t = CW.tip(pC, K.note); t.style.marginTop = '12px'; }
      var pI = CW.panel(L.right, '量一量', 'cw-fill');
      cv.draw = function (g) { g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); K.draw(g, S, W, H); };
      function upd() { cv.paint(); var rows = K.info ? K.info(S) : []; pI.innerHTML = '<div class="cw-kv">' + rows.map(function (r) { return '<div><span>' + r[0] + '</span><b>' + E(r[1]) + '</b></div>'; }).join('') + '</div>'; }
      if (K.fix) K.fix(S, '', W, H);
      cv.drag({
        down: function (q) { var names = (K.hit ? K.hit(S) : Object.keys(S.P)).filter(function (k) { return k.charAt(0) !== '_' && !(K.lock && K.lock[k]) && Array.isArray(S.P[k]); }), best = null, bd = 44; names.forEach(function (k) { var d = dist(S.P[k], [q.x, q.y]); if (d < bd) { bd = d; best = k; } }); if (p.kind === 'parallel' && best === 'D' && S.on.para) best = null; return best; },
        move: function (k, q) { S.P[k] = [CW.clamp(q.x, 20, W - 20), CW.clamp(q.y, 20, H - 20)]; if (K.fix) K.fix(S, k, W, H); upd(); },
        hover: function (q) { var near = Object.keys(S.P).some(function (k) { return Array.isArray(S.P[k]) && !(K.lock && K.lock[k]) && dist(S.P[k], [q.x, q.y]) < 30; }); cv.el.style.cursor = near ? 'grab' : 'default'; }
      });
      upd();
    }
  });

  CW.css = CW.css.concat([
    '.cw-muted{color:#9a9a97;font-size:16px}',
    '.cw-fn{display:flex;gap:12px;align-items:flex-start;margin-bottom:10px}.cw-fn>i{flex:none;width:16px;height:16px;border-radius:50%;margin-top:10px}',
    '.cw-fn-g{font-size:23px;font-family:Georgia,"Times New Roman",serif;font-style:italic;color:#5c5c5a}.cw-fn-v{font-size:25px;font-family:Georgia,"Times New Roman",serif;font-weight:700;line-height:1.35}',
    '.cw-fn-in{display:flex;align-items:center;gap:8px;margin-top:6px;background:#f3f3f2;border-radius:12px;padding:0 12px;height:44px}.cw-fn-in span{font-family:Georgia,serif;font-style:italic;color:#7a7a77;font-size:20px;white-space:nowrap}',
    '.cw-stage .cw-fn-in input{flex:1;min-width:0;border:0;background:none;outline:none;font-size:18px;font-family:Georgia,"Times New Roman",serif}',
    '.cw-kv{display:flex;flex-direction:column;gap:2px}.cw-kv>div{display:flex;justify-content:space-between;gap:14px;align-items:baseline;padding:6px 0;border-bottom:1px solid #f0f0ee}.cw-kv>div:last-child{border-bottom:0}',
    '.cw-kv span{font-size:17px;color:#7a7a77;white-space:nowrap}.cw-kv b{font-size:19px;font-weight:700;text-align:right;font-variant-numeric:tabular-nums;line-height:1.4}'
  ]);
});
CW_PARTS.push(function (CW) {
  var E = CW.esc, el = CW.el, G = CW.G, C = CW.COL, sin = Math.sin, cos = Math.cos, PI = Math.PI;
  var g0 = 10;
  function f1(v) { return CW.fx(v, 1); }
  function f2(v) { return CW.fx(v, 2); }
  function vec(g, x, y, dx, dy, c, label, o) { o = o || {}; G.arrow(g, x, y, x + dx, y + dy, { c: c, w: o.w || 4, label: label, size: 20, dash: o.dash, lo: o.lo || 18 }); }
  function box(g, x, y, w, h, c, r) { g.save(); G.rr(g, x, y, w, h, r === undefined ? 8 : r); g.fillStyle = c; g.fill(); g.restore(); }
  var SIM = {};

  /* ---------- 斜面 ---------- */
  function inclineAt(v, t) {
    var th = CW.rad(v.theta), s = sin(th), c = cos(th), mu = v.mu, L = 5, slide = Math.tan(th) > mu + 1e-9, o = { N: v.m * g0 * c, gx: v.m * g0 * s };
    var fk = mu * v.m * g0 * c;
    function rest(pos) { o.s = pos; o.v = 0; o.a = 0; o.f = o.gx; o.ft = '静摩擦力'; o.ph = '静止（下滑分力 ≤ 最大静摩擦力）'; }
    if (v.v0 > 0) {
      var a1 = g0 * (s + mu * c), t1 = v.v0 / a1, s1 = v.v0 * v.v0 / (2 * a1);
      if (s1 >= L) { var tt = (v.v0 - Math.sqrt(v.v0 * v.v0 - 2 * a1 * L)) / a1; o.end = tt; t = Math.min(t, tt); o.s = v.v0 * t - a1 * t * t / 2; o.v = v.v0 - a1 * t; o.a = -a1; o.f = -fk; o.ft = '滑动摩擦力'; o.ph = t >= tt ? '冲到顶端了' : '沿斜面向上减速'; return o; }
      if (!slide) { o.end = t1 + 0.6; if (t < t1) { o.s = v.v0 * t - a1 * t * t / 2; o.v = v.v0 - a1 * t; o.a = -a1; o.f = -fk; o.ft = '滑动摩擦力'; o.ph = '沿斜面向上减速'; } else rest(s1); return o; }
      var a2 = g0 * (s - mu * c), t2 = Math.sqrt(2 * s1 / a2); o.end = t1 + t2; t = Math.min(t, o.end);
      if (t < t1) { o.s = v.v0 * t - a1 * t * t / 2; o.v = v.v0 - a1 * t; o.a = -a1; o.f = -fk; o.ph = '沿斜面向上减速'; }
      else { var q = t - t1; o.s = s1 - a2 * q * q / 2; o.v = -a2 * q; o.a = -a2; o.f = fk; o.ph = t >= o.end ? '回到底端' : '沿斜面向下加速'; }
      o.ft = '滑动摩擦力'; return o;
    }
    if (!slide) { o.end = 0; rest(L); return o; }
    var a = g0 * (s - mu * c); o.end = Math.sqrt(2 * L / a); t = Math.min(t, o.end);
    o.s = L - a * t * t / 2; o.v = -a * t; o.a = -a; o.f = fk; o.ft = '滑动摩擦力'; o.ph = t >= o.end ? '滑到底端' : '沿斜面向下加速'; return o;
  }
  SIM.incline = {
    name: '斜面上的物体', anim: 'play', task: '质量为 m 的物块放在倾角为 θ 的斜面上，物块和斜面间的动摩擦因数为 μ（最大静摩擦力按滑动摩擦力算），斜面长 5 m，g 取 10 m/s²。改变倾角和 μ，看物块会不会滑、滑得多快。',
    params: [{ k: 'theta', l: '倾角 θ', min: 5, max: 60, step: 1, val: 30, unit: '°' }, { k: 'mu', l: '动摩擦因数 μ', min: 0, max: 1, step: 0.01, val: 0.2 }, { k: 'm', l: '质量 m', min: 0.5, max: 5, step: 0.5, val: 1, unit: 'kg' }, { k: 'v0', l: '沿斜面向上的初速度 v₀', min: 0, max: 8, step: 0.5, val: 0, unit: 'm/s' }],
    opts: [['dec', '把重力分解', 0], ['F', '画出受力', 1]],
    at: function (S) { S.st = inclineAt(S.v, S.t); }, end: function (S) { return inclineAt(S.v, 0).end; },
    draw: function (g, S, W, H) {
      var v = S.v, th = CW.rad(v.theta), st = S.st, Lp = Math.min(W - 150, (H - 190) / sin(CW.rad(60))), x0 = 66, y0 = H - 64, bx = x0 + Lp * cos(th), by = y0 - Lp * sin(th);
      g.save(); g.beginPath(); g.moveTo(x0, y0); g.lineTo(bx, y0); g.lineTo(bx, by); g.closePath(); g.fillStyle = '#eef1f5'; g.fill(); g.strokeStyle = '#8b96a8'; g.lineWidth = 2.5; g.lineJoin = 'round'; g.stroke(); g.restore();
      G.ground(g, 20, W - 20, y0);
      G.arc(g, x0, y0, 62, 0, -th, C.amber, 'θ = ' + v.theta + '°');
      var bw = 70, bh = 46, k = (bw / 2 + st.s / 5 * (Lp - bw)) / Lp, px = x0 + k * Lp * cos(th), py = y0 - k * Lp * sin(th);
      g.save(); g.translate(px, py); g.rotate(-th); box(g, -bw / 2, -bh, bw, bh, C.blue, 7); G.text(g, 'm', 0, -bh / 2, { c: '#fff', size: 22, bold: 1, align: 'center', base: 'middle', font: 'Georgia,serif' }); g.restore();
      var cx = px - sin(th) * bh / 2, cy = py - cos(th) * bh / 2, sc = 120 / (v.m * g0), ux = cos(th), uy = -sin(th), nx = -sin(th), ny = -cos(th);
      if (S.on.F) {
        if (S.on.dec) { vec(g, cx, cy, -ux * st.gx * sc, -uy * st.gx * sc, '#b08900', 'mg sinθ', { dash: [7, 5], w: 3 }); vec(g, cx, cy, -nx * st.N * sc, -ny * st.N * sc, '#b08900', 'mg cosθ', { dash: [7, 5], w: 3, lo: 34 }); }
        vec(g, cx, cy, 0, v.m * g0 * sc, C.ink, 'G'); vec(g, cx, cy, nx * st.N * sc, ny * st.N * sc, C.violet, 'N');
        if (Math.abs(st.f) > 0.01) vec(g, cx, cy, ux * st.f * sc, uy * st.f * sc, C.red, 'f');
      }
      if (Math.abs(st.v) > 0.02) G.arrow(g, cx + nx * 46, cy + ny * 46, cx + nx * 46 + ux * st.v * 14, cy + ny * 46 + uy * st.v * 14, { c: C.green, w: 3.5, label: 'v', size: 20 });
      G.text(g, st.ph, 24, 36, { size: 20, bold: 1, c: st.v === 0 && st.a === 0 ? C.amber : C.ink2 });
    },
    reads: [{ k: 'a', l: '加速度大小', u: 'm/s²' }, { k: 'v', l: '速度大小', u: 'm/s' }, { k: 'N', l: '支持力 N', u: 'N' }, { k: 'f', l: '摩擦力 f', u: 'N' }, { k: 'gx', l: '下滑分力 mg sinθ', u: 'N' }, { k: 'fm', l: '最大静摩擦 μN', u: 'N' }],
    read: function (S) { var s = S.st; return { a: f2(Math.abs(s.a)), v: f2(Math.abs(s.v)), N: f2(s.N), f: f2(Math.abs(s.f)), gx: f2(s.gx), fm: f2(S.v.mu * s.N) }; },
    plotT: 'v – t 图像（沿斜面向上为正）',
    plot: function (S) { var end = Math.max(inclineAt(S.v, 0).end, 0.5), pts = [], n = 80; for (var i = 0; i <= n; i++) { var t = end * i / n; pts.push([t, inclineAt(S.v, t).v]); } return { xl: 't / s', yl: 'v / m·s⁻¹', series: [{ pts: pts, c: C.blue }], dots: [{ x: Math.min(S.t, end), y: S.st.v, c: C.red }], xr: [0, end] }; }
  };

  /* ---------- 抛体 ---------- */
  function projInfo(v) { var th = CW.rad(v.theta), vx = v.v0 * cos(th), vy = v.v0 * sin(th), T = (vy + Math.sqrt(vy * vy + 2 * v.g * v.h)) / v.g; return { vx: vx, vy: vy, T: T, R: vx * T, H: v.h + (vy > 0 ? vy * vy / (2 * v.g) : 0) }; }
  SIM.projectile = {
    name: '抛体运动', anim: 'play', task: '小球从高 h 处以初速度 v₀ 抛出，v₀ 与水平方向的夹角为 θ（θ = 0 就是平抛），不计空气阻力。水平方向和竖直方向分别做什么运动？',
    params: [{ k: 'v0', l: '初速度 v₀', min: 2, max: 20, step: 0.5, val: 10, unit: 'm/s' }, { k: 'theta', l: '抛射角 θ', min: 0, max: 80, step: 1, val: 45, unit: '°' }, { k: 'h', l: '抛出点高度 h', min: 0, max: 10, step: 0.5, val: 0, unit: 'm' }, { k: 'g', l: '重力加速度 g', min: 1.6, max: 20, step: 0.1, val: 10, unit: 'm/s²' }],
    opts: [['comp', '速度的分解', 1], ['strobe', '频闪（每 0.2 s 一个）', 1], ['keep', '保留上一次的轨迹', 0]],
    init: function (S) { S.trails = S.trails || []; },
    onParam: function (S, old) { if (S.on.keep && old) { var I = projInfo(old), pts = []; for (var i = 0; i <= 60; i++) { var t = I.T * i / 60; pts.push([I.vx * t, old.h + I.vy * t - old.g * t * t / 2]); } S.trails.push(pts); if (S.trails.length > 5) S.trails.shift(); } },
    at: function (S) { var I = projInfo(S.v), t = Math.min(S.t, I.T); S.I = I; S.st = { x: I.vx * t, y: S.v.h + I.vy * t - S.v.g * t * t / 2, vx: I.vx, vy: I.vy - S.v.g * t, t: t }; },
    end: function (S) { return projInfo(S.v).T; },
    draw: function (g, S, W, H) {
      var v = S.v, I = S.I, st = S.st, ww = Math.max(I.R * 1.12, 8), wh = Math.max(I.H * 1.22, 4);
      (S.on.keep ? S.trails : []).forEach(function (tr) { tr.forEach(function (q) { ww = Math.max(ww, q[0] * 1.1); wh = Math.max(wh, q[1] * 1.2); }); });
      var k = Math.min((W - 130) / ww, (H - 120) / wh), x0 = 80, y0 = Math.min(H - 56, (H + wh * k) / 2 + 24), X = function (x) { return x0 + x * k; }, Y = function (y) { return y0 - y * k; };
      G.ground(g, 20, W - 20, y0);
      if (v.h > 0) { box(g, X(0) - 50, Y(v.h), 50, v.h * k, '#e3e7ee', 4); G.text(g, 'h = ' + CW.trim0(v.h, 1) + ' m', X(0) - 56, Y(v.h / 2), { c: C.ink2, size: 16, align: 'right', base: 'middle' }); }
      var st2 = CW.ticks(0, ww, 8); st2.forEach(function (m) { if (m <= 0) return; G.line(g, X(m), y0, X(m), y0 + 7, '#8b8a85', 1.5); G.text(g, CW.trim0(m, 1), X(m), y0 + 26, { c: '#8b8a85', size: 15, align: 'center' }); }); G.text(g, 'x / m', W - 30, y0 + 26, { c: '#8b8a85', size: 15, align: 'right' });
      if (S.on.keep) S.trails.forEach(function (tr) { g.save(); g.beginPath(); tr.forEach(function (q, i) { if (i) g.lineTo(X(q[0]), Y(q[1])); else g.moveTo(X(q[0]), Y(q[1])); }); g.strokeStyle = '#c9c8c2'; g.lineWidth = 2.5; g.stroke(); g.restore(); });
      g.save(); g.beginPath(); for (var i = 0; i <= 80; i++) { var t = I.T * i / 80, x = I.vx * t, y = v.h + I.vy * t - v.g * t * t / 2; if (i) g.lineTo(X(x), Y(y)); else g.moveTo(X(x), Y(y)); } g.strokeStyle = '#c3d8fb'; g.lineWidth = 3; g.setLineDash([8, 7]); g.stroke(); g.restore();
      g.save(); g.beginPath(); var n = Math.max(2, Math.round(st.t / I.T * 80)); for (i = 0; i <= n; i++) { var t3 = st.t * i / n; if (i) g.lineTo(X(I.vx * t3), Y(v.h + I.vy * t3 - v.g * t3 * t3 / 2)); else g.moveTo(X(0), Y(v.h)); } g.strokeStyle = C.blue; g.lineWidth = 4; g.lineCap = 'round'; g.stroke(); g.restore();
      if (S.on.strobe) for (var ts = 0; ts <= st.t + 1e-6; ts += 0.2) { var sx = I.vx * ts, sy = v.h + I.vy * ts - v.g * ts * ts / 2; G.dot(g, X(sx), Y(sy), 6, '#fff', C.blue); G.line(g, X(sx), Y(sy) + 8, X(sx), y0, '#d7e5fb', 1.2, [3, 5]); }
      if (I.vy > 0) { var tm = I.vy / v.g, hx = I.vx * tm; G.line(g, X(hx), Y(I.H), X(hx), y0, C.amber, 1.5, [6, 5]); G.text(g, '最高点 ' + f2(I.H) + ' m', X(hx), Y(I.H) - 14, { c: C.amber, size: 17, bold: 1, align: 'center', halo: 1 }); }
      G.text(g, '射程 ' + f2(I.R) + ' m', X(I.R), y0 - 14, { c: C.red, size: 17, bold: 1, align: 'center', halo: 1 }); G.dot(g, X(I.R), y0, 5, C.red);
      var bx = X(st.x), by = Y(st.y), vs = 6;
      if (S.on.comp) { vec(g, bx, by, st.vx * vs, 0, C.teal, 'vₓ', { w: 3 }); if (Math.abs(st.vy) > 0.05) vec(g, bx, by, 0, -st.vy * vs, C.red, 'vᵧ', { w: 3 }); }
      vec(g, bx, by, st.vx * vs, -st.vy * vs, C.ink, 'v', { w: 3.5 });
      G.dot(g, bx, by, 13, C.blue, '#fff');
    },
    reads: [{ k: 'T', l: '飞行时间', u: 's' }, { k: 'R', l: '射程', u: 'm' }, { k: 'H', l: '最大高度', u: 'm' }, { k: 't', l: '当前时刻', u: 's' }, { k: 'vx', l: '水平分速度 vₓ', u: 'm/s' }, { k: 'vy', l: '竖直分速度 vᵧ', u: 'm/s' }],
    read: function (S) { var s = S.st, I = S.I; return { T: f2(I.T), R: f2(I.R), H: f2(I.H), t: f2(s.t), vx: f2(s.vx), vy: f2(s.vy) }; },
    plotT: '分速度 – 时间图像',
    plot: function (S) { var I = S.I; return { xl: 't / s', yl: 'v / m·s⁻¹', xr: [0, I.T], series: [{ pts: [[0, I.vx], [I.T, I.vx]], c: C.teal, name: 'vₓ' }, { pts: [[0, I.vy], [I.T, I.vy - S.v.g * I.T]], c: C.red, name: 'vᵧ（向上为正）' }], dots: [{ x: S.st.t, y: S.st.vx, c: C.teal }, { x: S.st.t, y: S.st.vy, c: C.red }] }; }
  };

  /* ---------- 单摆 ---------- */
  SIM.pendulum = {
    name: '单摆', anim: 'run', task: '一根不可伸长的细线下面挂一个小球，拉开一个小角度后放手。改变摆长、摆角、小球质量和重力加速度，看哪些量会改变周期。',
    params: [{ k: 'L', l: '摆长 L', min: 0.2, max: 2, step: 0.05, val: 1, unit: 'm' }, { k: 'th', l: '释放时的摆角 θ₀', min: 2, max: 60, step: 1, val: 8, unit: '°' }, { k: 'm', l: '小球质量 m', min: 0.1, max: 2, step: 0.1, val: 0.5, unit: 'kg' }, { k: 'g', l: '重力加速度 g', min: 1.6, max: 25, step: 0.1, val: 9.8, unit: 'm/s²' }],
    opts: [['E', '能量条', 1]],
    init: function (S) { S.th = CW.rad(S.v.th); S.w = 0; S.hist = []; S.cross = []; S.n = 0; S.T = 0; },
    tick: function (S, dt) {
      var v = S.v, k = v.g / v.L, n = Math.max(1, Math.round(dt / 0.002)), h = dt / n;
      for (var i = 0; i < n; i++) {
        var th = S.th, w = S.w, k1w = -k * sin(th), k2t = w + h / 2 * k1w, k2w = -k * sin(th + h / 2 * w), k3t = w + h / 2 * k2w, k3w = -k * sin(th + h / 2 * k2t), k4t = w + h * k3w, k4w = -k * sin(th + h * k3t);
        var nth = th + h / 6 * (w + 2 * k2t + 2 * k3t + k4t), nw = w + h / 6 * (k1w + 2 * k2w + 2 * k3w + k4w);
        var tt = S.t - dt + (i + 1) * h;
        if (th < 0 && nth >= 0) { S.cross.push(tt); if (S.cross.length > 1) { S.T = S.cross[S.cross.length - 1] - S.cross[S.cross.length - 2]; S.n = S.cross.length - 1; } }
        S.th = nth; S.w = nw;
      }
      S.hist.push([S.t, CW.deg(S.th)]); if (S.hist.length > 900) S.hist.shift();
    },
    draw: function (g, S, W, H) {
      var v = S.v, px = W / 2, py = 62, k = (H - 210) / 2, bx = px + v.L * k * sin(S.th), by = py + v.L * k * cos(S.th), r = 14 + 14 * Math.pow(v.m, 1 / 3), t0 = CW.rad(v.th);
      box(g, px - 120, py - 16, 240, 14, '#8b96a8', 4); for (var i = -110; i < 120; i += 20) G.line(g, px + i, py - 16, px + i + 12, py - 30, '#b8c0cc', 1.5);
      G.line(g, px, py, px, py + v.L * k + 40, '#c9c8c2', 1.5, [6, 6]);
      g.save(); g.beginPath(); g.arc(px, py, v.L * k, PI / 2 - t0, PI / 2 + t0); g.strokeStyle = '#d7e5fb'; g.lineWidth = 3; g.setLineDash([4, 7]); g.stroke(); g.restore();
      G.line(g, px, py, bx, by, C.ink, 2.5);
      if (Math.abs(S.th) > 0.02) G.arc(g, px, py, 70, PI / 2, PI / 2 - S.th, C.amber, f1(Math.abs(CW.deg(S.th))) + '°');
      var gr = g.createRadialGradient(bx - r * 0.35, by - r * 0.35, r * 0.1, bx, by, r); gr.addColorStop(0, '#7fb0f7'); gr.addColorStop(1, '#1f5fc4'); g.fillStyle = gr; g.beginPath(); g.arc(bx, by, r, 0, 6.2832); g.fill();
      G.dot(g, px, py, 5, C.ink);
      G.text(g, 'L = ' + f2(v.L) + ' m', px + 14, py + v.L * k / 2, { c: C.ink2, size: 17, halo: 1 });
      if (S.on.E) { var Em = v.m * v.g * v.L * (1 - cos(t0)) || 1e-9, Ep = v.m * v.g * v.L * (1 - cos(S.th)), Ek = v.m * Math.pow(v.L * S.w, 2) / 2, x0 = 30, y0 = H - 96, bw = 230;
        [['动能 Eₖ', Ek, C.red], ['重力势能 Eₚ', Ep, C.blue], ['机械能', Ek + Ep, C.green]].forEach(function (b, j) { var y = y0 + j * 30; G.text(g, b[0], x0, y + 15, { size: 16, c: C.ink2 }); box(g, x0 + 112, y, bw, 18, '#eeeeec', 9); box(g, x0 + 112, y, Math.max(2, bw * CW.clamp(b[1] / Em, 0, 1.05)), 18, b[2], 9); G.text(g, CW.fx(b[1], 3) + ' J', x0 + 112 + bw + 10, y + 15, { size: 16, c: C.ink2 }); }); }
      G.text(g, '已经完成 ' + S.n + ' 次全振动', W - 26, 36, { size: 19, bold: 1, c: C.ink2, align: 'right' });
    },
    reads: [{ k: 'T0', l: '公式周期 2π√(L/g)', u: 's' }, { k: 'T', l: '实测周期', u: 's' }, { k: 'th', l: '摆角', u: '°' }, { k: 'v', l: '小球速度', u: 'm/s' }],
    read: function (S) { return { T0: CW.fx(2 * PI * Math.sqrt(S.v.L / S.v.g), 3), T: S.T ? CW.fx(S.T, 3) : '—', th: f1(CW.deg(S.th)), v: f2(Math.abs(S.v.L * S.w)) }; },
    plotT: '摆角 – 时间图像',
    plot: function (S) { var t1 = Math.max(S.t, 6), a = S.v.th * 1.15; return { xl: 't / s', yl: 'θ / °', xr: [t1 - 6, t1], yr: [-a, a], series: [{ pts: S.hist.filter(function (q) { return q[0] >= t1 - 6; }), c: C.blue }] }; },
    note: '摆角大于 10° 以后，实测周期会比公式算的略长：公式只在小角度时成立。'
  };

  /* ---------- 浮力 ---------- */
  SIM.buoyancy = {
    name: '浮力', modes: [['sink', '浮沉条件'], ['weigh', '称重法测浮力']], anim: 'live', task: '把物体放进液体里：它是上浮、悬浮还是下沉，由什么决定？用弹簧测力计吊着物体慢慢浸入液体，示数怎么变？',
    params: function (S) {
      var a = [{ k: 'ro', l: '物体的密度 ρ物', min: 0.2, max: 8, step: 0.1, val: S.mode === 'weigh' ? 2.7 : 0.6, unit: 'g/cm³' }, { k: 'rl', l: '液体的密度 ρ液', min: 0.8, max: 1.4, step: 0.01, val: 1, unit: 'g/cm³' }, { k: 'V', l: '物体的体积 V', min: 100, max: 1000, step: 50, val: 500, unit: 'cm³' }];
      if (S.mode === 'weigh') a.push({ k: 'dep', l: '下表面浸入的深度', min: 0, max: 20, step: 0.2, val: 0, unit: 'cm' });
      return a;
    },
    opts: [['F', '画出受力', 1]],
    init: function (S) { var a = Math.pow(S.v.V, 1 / 3); S.a = a; S.yb = a + 7; S.vy = 0; S.go = false; S.w = 0; },
    actions: function (S, api) { return S.mode === 'sink' ? [['松手', function () { S.go = true; }, 'pri'], ['放回水中', function () { api.reset(); }]] : []; },
    tick: function (S, dt) {
      S.w += dt; var v = S.v, a = S.a = Math.pow(v.V, 1 / 3), D = S.mode === 'weigh' ? 22 : 34;
      if (S.mode === 'weigh') { S.yb = v.dep; S.hs = CW.clamp(S.yb, 0, a); }
      else {
        S.hs = CW.clamp(S.yb, 0, a);
        if (S.go) { var m = v.ro * v.V, Fn = v.ro * v.V - v.rl * a * a * S.hs, acc = Fn / m * 260 - 3.2 * S.vy; S.vy += acc * dt; S.yb += S.vy * dt; if (S.yb >= D) { S.yb = D; if (S.vy > 0) S.vy = 0; } if (S.yb < 0.02) { S.yb = 0.02; S.vy = 0; } S.hs = CW.clamp(S.yb, 0, a); }
      }
      S.G = v.ro * v.V / 100; S.Fb = v.rl * a * a * S.hs / 100; S.bot = S.mode === 'sink' && S.yb >= D - 0.01;
    },
    draw: function (g, S, W, H) {
      var v = S.v, a = S.a, th = Math.min(500, H - 110), sc = th / 38.5, tw = Math.round(sc * 34), tx = (W - tw) / 2 + (S.mode === 'weigh' ? 40 : 0), ty = H - 60 - th, D = S.mode === 'weigh' ? 22 : 34, rise = S.hs * a * a / ((tw / sc) * (tw / sc)), wy = ty + th - (D + rise) * sc;
      var liq = v.rl >= 1.08 ? '#bfe0d6' : v.rl <= 0.9 ? '#f3e3c2' : '#cfe4fb';
      box(g, tx, wy, tw, ty + th - wy, liq, 0);
      g.save(); g.strokeStyle = '#fff'; g.globalAlpha = 0.7; g.lineWidth = 2; g.beginPath(); for (var x = 0; x <= tw; x += 8) { var yy = wy + Math.sin(x / 26 + S.w * 2.2) * 2; if (x) g.lineTo(tx + x, yy); else g.moveTo(tx, yy); } g.stroke(); g.restore();
      g.save(); g.strokeStyle = '#6d7a8c'; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx, ty + th); g.lineTo(tx + tw, ty + th); g.lineTo(tx + tw, ty); g.stroke(); g.restore();
      G.ground(g, 20, W - 20, ty + th + 3);
      G.text(g, v.rl >= 1.08 ? '盐水' : v.rl <= 0.9 ? '酒精' : '水', tx + tw - 14, ty + th - 16, { c: '#5c7896', size: 18, align: 'right' });
      var bw = a * sc, bx = tx + tw / 2 - bw / 2, bBot = wy + S.yb * sc, bTop = bBot - bw;
      var col = v.ro < 1 ? '#d7a55a' : v.ro < 3 ? '#9aa5b4' : '#6b7684';
      if (S.mode === 'weigh') {
        var sx = tx + tw / 2, sy = 12, max = Math.max(5, Math.ceil(v.ro * 1000 / 100 / 5) * 5), read = S.G - S.Fb;
        box(g, sx - 34, sy, 68, 110, '#fff', 12); g.save(); G.rr(g, sx - 34, sy, 68, 110, 12); g.strokeStyle = '#8b96a8'; g.lineWidth = 2.5; g.stroke(); g.restore();
        for (var i = 0; i <= 10; i++) { var yy2 = sy + 14 + i * 8.2; G.line(g, sx - 16, yy2, sx - (i % 5 ? 6 : 0), yy2, '#8b8a85', 1.5); if (i % 5 === 0) G.text(g, CW.trim0(max * i / 10, 1), sx + 6, yy2 + 5, { size: 13, c: '#8b8a85' }); }
        var pyy = sy + 14 + CW.clamp(read / max, 0, 1) * 82; g.save(); g.fillStyle = C.red; g.beginPath(); g.moveTo(sx - 28, pyy); g.lineTo(sx - 16, pyy - 6); g.lineTo(sx - 16, pyy + 6); g.closePath(); g.fill(); g.restore();
        G.line(g, sx, sy + 110, sx, bTop, C.ink, 2);
        G.text(g, '示数 ' + f2(read) + ' N', sx + 48, sy + 62, { size: 22, bold: 1, c: C.red });
      }
      box(g, bx, bTop, bw, bw, col, 6); G.text(g, 'ρ物 = ' + CW.trim0(v.ro, 1), bx + bw / 2, bTop + bw / 2, { c: '#fff', size: bw > 90 ? 18 : 14, bold: 1, align: 'center', base: 'middle' });
      if (S.on.F) { var fs = 70 / Math.max(S.G, 0.5), cx = bx + bw / 2, cy = bTop + bw / 2;
        vec(g, cx + 14, cy, 0, Math.min(S.G * fs, 150), C.ink, 'G = ' + f2(S.G) + ' N', { lo: 22 });
        if (S.Fb > 0.005) vec(g, cx - 14, cy, 0, -Math.min(S.Fb * fs, 150), C.blue, 'F浮 = ' + f2(S.Fb) + ' N', { lo: 22 });
        if (S.bot && S.G > S.Fb) vec(g, cx - 44, bBot, 0, -Math.min((S.G - S.Fb) * fs, 120), C.violet, 'N支', { lo: 20 });
      }
      if (S.hs > 0 && S.hs < a) G.text(g, '浸入 ' + f1(S.hs) + ' cm', bx + bw + 12, wy + 22, { c: '#5c7896', size: 16 });
      if (S.mode === 'sink') { var stt = Math.abs(v.ro - v.rl) < 0.005 ? '悬浮：ρ物 = ρ液，F浮 = G' : v.ro < v.rl ? (S.go && Math.abs(S.vy) < 0.3 && S.yb < a ? '漂浮：F浮 = G，露出 ' + Math.round((1 - v.ro / v.rl) * 100) + '% 的体积' : '上浮：ρ物 < ρ液，F浮 > G') : (S.bot ? '沉底：F浮 + N支 = G' : '下沉：ρ物 > ρ液，F浮 < G'); G.text(g, S.go ? stt : '松手以后会怎样？先猜一猜', 26, 38, { size: 20, bold: 1, c: S.go ? C.ink : C.ink2 }); }
    },
    reads: [{ k: 'G', l: '重力 G', u: 'N' }, { k: 'Fb', l: '浮力 F浮', u: 'N' }, { k: 'Vp', l: '排开液体的体积', u: 'cm³' }, { k: 'x', l: 'ρ液 g V排', u: 'N' }],
    read: function (S) { return { G: f2(S.G), Fb: f2(S.Fb), Vp: Math.round(S.hs * S.a * S.a), x: f2(S.v.rl * S.a * S.a * S.hs / 100) }; },
    plotT: '测力计示数 – 浸入深度',
    plot: function (S) { if (S.mode !== 'weigh') return null; var v = S.v, a = S.a, G0 = S.G, f = function (d) { return G0 - v.rl * a * a * CW.clamp(d, 0, a) / 100; }; return { xl: '深度 / cm', yl: 'F / N', xr: [0, 20], series: [{ pts: [[0, f(0)], [a, f(a)], [20, f(20)]], c: C.blue }], dots: [{ x: v.dep, y: f(v.dep), c: C.red }], vl: [{ x: a, c: C.amber, label: '刚好浸没' }] }; }
  };

  /* ---------- 电路 ---------- */
  function resistor(g, x, y, label, val, w) { w = w || 112; box(g, x - w / 2, y - 20, w, 40, '#fff', 6); g.save(); G.rr(g, x - w / 2, y - 20, w, 40, 6); g.strokeStyle = C.ink; g.lineWidth = 3; g.stroke(); g.restore(); G.text(g, label, x, y - 30, { size: 19, bold: 1, align: 'center', font: 'Georgia,serif' }); G.text(g, val, x, y + 7, { size: 17, align: 'center', c: C.ink2 }); }
  function meter(g, x, y, ch, val, c) { G.dot(g, x, y, 25, '#fff', c || C.ink); G.text(g, ch, x, y + 8, { size: 23, bold: 1, align: 'center', c: c || C.ink, font: 'Georgia,serif' }); if (val) G.text(g, val, x, y - 34, { size: 18, bold: 1, align: 'center', c: c || C.ink, bg: 'rgba(255,255,255,.96)' }); }
  function wire(g, pts, c) { g.save(); g.beginPath(); pts.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.strokeStyle = c || C.ink; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke(); g.restore(); }
  function flow(g, pts, off, on) { if (!on) return; var segs = [], tot = 0; for (var i = 1; i < pts.length; i++) { var l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(l); tot += l; } for (var d = ((off % 44) + 44) % 44; d < tot; d += 44) { var r = d, j = 0; while (j < segs.length - 1 && r > segs[j]) { r -= segs[j]; j++; } var t = r / (segs[j] || 1); G.dot(g, pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t, 4.5, C.amber); } }
  function battery(g, x, y, U) { box(g, x - 16, y - 26, 32, 52, '#fff', 0); G.line(g, x - 9, y - 24, x - 9, y + 24, C.ink, 3); G.line(g, x + 9, y - 12, x + 9, y + 12, C.ink, 6); G.text(g, '+', x - 26, y - 16, { size: 20, bold: 1, c: C.red }); G.text(g, '−', x + 20, y - 16, { size: 20, bold: 1, c: C.blue }); G.text(g, 'U = ' + CW.trim0(U, 1) + ' V', x, y + 50, { size: 19, bold: 1, align: 'center' }); }
  function swt(g, x, y, on) { box(g, x - 32, y - 8, 64, 16, '#fff', 0); G.dot(g, x - 30, y, 5, C.ink); G.dot(g, x + 30, y, 5, C.ink); if (on) G.line(g, x - 30, y, x + 30, y, C.ink, 3); else G.line(g, x - 30, y, x + 22, y - 26, C.ink, 3); G.text(g, 'S', x, y + 32, { size: 19, bold: 1, align: 'center', font: 'Georgia,serif' }); }
  SIM.circuit = {
    name: '电路', modes: [['series', '串联'], ['parallel', '并联'], ['rheo', '滑动变阻器']], anim: 'live', task: '闭合开关，改变电源电压和电阻的阻值，看电流表、电压表的示数怎么变。串联和并联电路里，电流、电压各有什么规律？',
    params: function (S) { var a = [{ k: 'U', l: '电源电压 U', min: 1, max: 12, step: 0.5, val: 6, unit: 'V' }]; if (S.mode === 'rheo') a.push({ k: 'R1', l: '定值电阻 R', min: 2, max: 30, step: 1, val: 10, unit: 'Ω' }, { k: 'Rp', l: '变阻器接入的阻值 R滑', min: 0, max: 20, step: 0.5, val: 10, unit: 'Ω' }); else a.push({ k: 'R1', l: '电阻 R₁', min: 1, max: 30, step: 1, val: 10, unit: 'Ω' }, { k: 'R2', l: '电阻 R₂', min: 1, max: 30, step: 1, val: 20, unit: 'Ω' }); return a; },
    init: function (S) { S.sw = true; S.off = [0, 0, 0]; S.pts = S.pts || []; },
    actions: function (S, api) { var a = [[S.sw ? '断开开关' : '闭合开关', function () { S.sw = !S.sw; api.rebuild(); }, S.sw ? '' : 'pri']]; if (S.mode === 'rheo') { a.push(['记下这组数据', function () { if (!S.sw) return; S.pts.push([S.c.I, S.c.U1]); if (S.pts.length > 8) S.pts.shift(); api.update(); }]); a.push(['清空数据', function () { S.pts = []; api.update(); }]); } return a; },
    tick: function (S, dt) {
      var v = S.v, c = {}, on = S.sw ? 1 : 0;
      if (S.mode === 'series') { c.I = on * v.U / (v.R1 + v.R2); c.I1 = c.I2 = c.I; c.U1 = c.I * v.R1; c.U2 = c.I * v.R2; c.R = v.R1 + v.R2; }
      else if (S.mode === 'parallel') { c.I1 = on * v.U / v.R1; c.I2 = on * v.U / v.R2; c.I = c.I1 + c.I2; c.U1 = c.U2 = on * v.U; c.R = v.R1 * v.R2 / (v.R1 + v.R2); }
      else { c.I = on * v.U / (v.R1 + v.Rp); c.I1 = c.I2 = c.I; c.U1 = c.I * v.R1; c.U2 = c.I * v.Rp; c.R = v.R1 + v.Rp; }
      c.P = v.U * c.I; S.c = c;
      var sp = function (i) { return Math.min(520, 240 * i); };
      S.off[0] += sp(c.I) * dt; S.off[1] += sp(c.I1) * dt; S.off[2] += sp(c.I2) * dt;
    },
    draw: function (g, S, W, H) {
      var v = S.v, c = S.c, l = 90, r = W - 90, t = 170, b = H - 150, on = S.sw && c.I > 1e-6, A = function (x) { return f2(x) + ' A'; }, V = function (x) { return f2(x) + ' V'; };
      if (S.mode === 'parallel') {
        var n1 = W * 0.36, n2 = W * 0.86, y1 = 130, y2 = 300, ym = (y1 + y2) / 2;
        var main = [[n2, ym], [r, ym], [r, b], [l, b], [l, ym], [n1, ym]], b1 = [[n1, ym], [n1, y1], [n2, y1], [n2, ym]], b2 = [[n1, ym], [n1, y2], [n2, y2], [n2, ym]];
        wire(g, main); wire(g, b1); wire(g, b2); flow(g, main, S.off[0], on); flow(g, b1, S.off[1], on); flow(g, b2, S.off[2], on);
        resistor(g, W * 0.68, y1, 'R₁', CW.trim0(v.R1, 1) + ' Ω'); resistor(g, W * 0.68, y2, 'R₂', CW.trim0(v.R2, 1) + ' Ω');
        meter(g, W * 0.48, y1, 'A', 'I₁ = ' + A(c.I1), C.red); meter(g, W * 0.48, y2, 'A', 'I₂ = ' + A(c.I2), C.blue); meter(g, W * 0.22, ym, 'A', 'I = ' + A(c.I), C.ink);
        G.dot(g, n1, ym, 6, C.ink); G.dot(g, n2, ym, 6, C.ink);
        battery(g, W * 0.56, b, v.U); swt(g, W * 0.3, b, S.sw);
        G.text(g, '各支路两端的电压 U₁ = U₂ = ' + V(c.U1), W / 2, H - 28, { size: 19, c: C.ink2, align: 'center' });
        return;
      }
      var loop = [[W * 0.56 - 16, b], [l, b], [l, t], [r, t], [r, b], [W * 0.56 + 16, b]];
      wire(g, loop); flow(g, loop, S.off[0], on);
      var x1 = W * 0.44, x2 = W * 0.76, rp = S.mode === 'rheo';
      resistor(g, x1, t, rp ? 'R' : 'R₁', CW.trim0(v.R1, 1) + ' Ω'); resistor(g, x2, t, rp ? 'R滑' : 'R₂', CW.trim0(rp ? v.Rp : v.R2, 1) + ' Ω', rp ? 150 : 112);
      if (rp) { var sx = x2 - 75 + 150 * (v.Rp / 20); G.arrow(g, sx, t - 62, sx, t - 22, { c: C.red, w: 3.5 }); G.text(g, '滑片 P', sx, t - 70, { size: 16, c: C.red, align: 'center' }); }
      meter(g, W * 0.22, t, 'A', 'I = ' + A(c.I), C.ink);
      function vm(x, w, val, lab) { wire(g, [[x - w / 2 - 12, t], [x - w / 2 - 12, t + 84], [x - 25, t + 84]], C.violet); wire(g, [[x + 25, t + 84], [x + w / 2 + 12, t + 84], [x + w / 2 + 12, t]], C.violet); G.dot(g, x - w / 2 - 12, t, 5, C.violet); G.dot(g, x + w / 2 + 12, t, 5, C.violet); G.dot(g, x, t + 84, 25, '#fff', C.violet); G.text(g, 'V', x, t + 92, { size: 23, bold: 1, align: 'center', c: C.violet, font: 'Georgia,serif' }); G.text(g, lab + ' = ' + val, x, t + 132, { size: 18, bold: 1, align: 'center', c: C.violet }); }
      vm(x1, 112, V(c.U1), rp ? 'U' : 'U₁'); if (!rp) vm(x2, 112, V(c.U2), 'U₂');
      battery(g, W * 0.56, b, v.U); swt(g, W * 0.3, b, S.sw);
      G.text(g, on ? '黄点表示电流的方向和大小：电流越大，跑得越快' : '开关断开，电路里没有电流', W / 2, H - 28, { size: 18, c: C.ink3, align: 'center' });
    },
    reads: function (S) { return S.mode === 'rheo' ? [{ k: 'I', l: '电流 I', u: 'A' }, { k: 'U1', l: 'R 两端电压 U', u: 'V' }, { k: 'UI', l: 'U ÷ I', u: 'Ω' }, { k: 'U2', l: '变阻器两端电压', u: 'V' }] : [{ k: 'I', l: S.mode === 'parallel' ? '干路电流 I' : '电流 I', u: 'A' }, { k: 'R', l: '总电阻', u: 'Ω' }, { k: 'x1', l: S.mode === 'parallel' ? 'I₁ : I₂' : 'U₁ : U₂' }, { k: 'x2', l: S.mode === 'parallel' ? 'R₂ : R₁' : 'R₁ : R₂' }, { k: 'P', l: '总功率', u: 'W' }, { k: 'sum', l: S.mode === 'parallel' ? 'I₁ + I₂' : 'U₁ + U₂', u: S.mode === 'parallel' ? 'A' : 'V' }]; },
    read: function (S) { var c = S.c, v = S.v, rat = function (a, b) { return b > 1e-9 ? CW.fx(a / b, 2) + ' : 1' : '—'; }; if (S.mode === 'rheo') return { I: f2(c.I), U1: f2(c.U1), UI: c.I > 1e-9 ? f2(c.U1 / c.I) : '—', U2: f2(c.U2) }; return S.mode === 'parallel' ? { I: f2(c.I), R: f2(c.R), x1: rat(c.I1, c.I2), x2: rat(v.R2, v.R1), P: f2(c.P), sum: f2(c.I1 + c.I2) } : { I: f2(c.I), R: f2(c.R), x1: rat(c.U1, c.U2), x2: rat(v.R1, v.R2), P: f2(c.P), sum: f2(c.U1 + c.U2) }; },
    plotT: 'U – I 图像（定值电阻 R）',
    plot: function (S) { if (S.mode !== 'rheo') return null; var v = S.v, Im = v.U / v.R1; return { xl: 'I / A', yl: 'U / V', xr: [0, Math.max(0.5, Im * 1.1)], yr: [0, Math.max(2, v.U * 1.1)], series: [{ pts: [[0, 0], [Im * 1.1, Im * 1.1 * v.R1]], c: '#c3d8fb', dash: [6, 5] }], dots: S.pts.map(function (q) { return { x: q[0], y: q[1], c: C.ink, r: 4 }; }).concat([{ x: S.c.I, y: S.c.U1, c: C.red }]) }; },
    note: function (S) { return S.mode === 'series' ? '串联：电流处处相等；U = U₁ + U₂；电压按电阻的比例分配。' : S.mode === 'parallel' ? '并联：各支路电压相等；I = I₁ + I₂；电流和电阻成反比。' : '移动滑片，多记几组数据：电阻一定时，电流和电压成正比，U ÷ I 不变。'; }
  };

  /* ---------- 凸透镜成像 ---------- */
  SIM.lens = {
    name: '凸透镜成像', task: '蜡烛放在凸透镜的主光轴上。改变物距 u（可以直接拖蜡烛），看像的大小、正倒、虚实怎么变，像距 v 又怎么变。',
    params: [{ k: 'f', l: '焦距 f', min: 5, max: 20, step: 1, val: 10, unit: 'cm' }, { k: 'u', l: '物距 u', min: 2, max: 48, step: 0.5, val: 30, unit: 'cm' }, { k: 'h', l: '蜡烛的高度', min: 1, max: 6, step: 0.5, val: 3, unit: 'cm' }],
    opts: [['rays', '三条特殊光线', 1]],
    actions: function (S, api) { var f = S.v.f; return [['照相机', function () { api.set('u', Math.min(48, f * 3)); }], ['投影仪', function () { api.set('u', f * 1.5); }], ['放大镜', function () { api.set('u', f * 0.6); }]]; },
    tick: function (S) { var v = S.v, c = {}; c.none = Math.abs(v.u - v.f) < 0.26; c.v = c.none ? Infinity : v.u * v.f / (v.u - v.f); c.m = c.none ? Infinity : -c.v / v.u; S.c = c; },
    draw: function (g, S, W, H) {
      var v = S.v, c = S.c, cx = W / 2, cy = H * 0.5, k = (W / 2 - 34) / 50, f = v.f * k, ox = cx - v.u * k, oy = cy - v.h * k * 4;
      G.line(g, 10, cy, W - 10, cy, '#8b8a85', 1.5, [10, 6]);
      [[-2, '2F'], [-1, 'F'], [1, 'F′'], [2, '2F′']].forEach(function (q) { var x = cx + q[0] * f; if (x < 20 || x > W - 20) return; G.dot(g, x, cy, 5, C.ink2); G.text(g, q[1], x, cy + 30, { size: 19, bold: 1, align: 'center', font: 'Georgia,serif', c: C.ink2 }); });
      g.save(); g.beginPath(); g.ellipse(cx, cy, 16, H * 0.36, 0, 0, 6.2832); g.fillStyle = 'rgba(47,127,240,.14)'; g.fill(); g.strokeStyle = C.blue; g.lineWidth = 2.5; g.stroke(); g.restore();
      G.text(g, 'O', cx + 8, cy + 26, { size: 18, font: 'Georgia,serif', c: C.ink2 });
      /* 蜡烛 */
      box(g, ox - 7, oy + 14, 14, cy - oy - 14, '#f2c94c', 3); g.save(); g.fillStyle = C.red; g.beginPath(); g.ellipse(ox, oy + 4, 7, 14, 0, 0, 6.2832); g.fill(); g.restore();
      G.text(g, '物', ox, cy + 30, { size: 17, align: 'center', c: C.ink2 });
      var ix = c.none ? 0 : cx + c.v * k, iy = c.none ? 0 : cy - c.m * (cy - oy), far = !c.none && (ix > W + 400 || ix < -400);
      if (S.on.rays) {
        g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip();
        function ray(p1, p2, col) { G.line(g, p1[0], p1[1], p2[0], p2[1], col, 2.5); }
        function out(from, slope, col) { var x2 = W + 10; ray(from, [x2, from[1] + slope * (x2 - from[0])], col); if (!c.none && c.v < 0) G.line(g, from[0], from[1], ix, iy, col, 1.8, [6, 6]); }
        ray([ox, oy], [cx, oy], C.red); out([cx, oy], (cy - oy) / f, C.red);                                   /* 平行于主光轴 → 过焦点 */
        ray([ox, oy], [cx, cy], C.green); out([cx, cy], (cy - oy) / (cx - ox), C.green);                           /* 过光心 → 方向不变 */
        if (Math.abs(v.u - v.f) > 0.6) { var yl = oy + (cy - oy) * (cx - ox) / ((cx - f) - ox); if (Math.abs(yl - cy) < H * 0.36) { ray([ox, oy], [cx, yl], C.violet); out([cx, yl], 0, C.violet); } }   /* 过焦点 → 平行于主光轴 */
        g.restore();
      }
      if (!c.none && !far) { var real = c.v > 0; g.save(); g.globalAlpha = real ? 1 : 0.55; box(g, ix - 7, Math.min(iy + (real ? -14 : 14), cy), 14, Math.max(0, Math.abs(cy - iy) - 14), '#f2c94c', 3); g.fillStyle = C.red; g.beginPath(); g.ellipse(ix, iy + (real ? -4 : 4), 7, 14, 0, 0, 6.2832); g.fill(); g.restore(); G.text(g, real ? '实像' : '虚像', ix, real ? cy - 16 : cy + 30, { size: 17, bold: 1, align: 'center', c: real ? C.red : C.ink3, halo: 1 }); }
      else G.text(g, c.none ? 'u = f：折射光线互相平行，不成像' : '像在很远的地方，画不下了', W / 2, 40, { size: 20, bold: 1, align: 'center', c: C.amber });
    },
    drag: { down: function (S, q, W, H) { var k = (W / 2 - 34) / 50, ox = W / 2 - S.v.u * k; return Math.abs(q.x - ox) < 50 ? 1 : null; }, move: function (S, q, W, H, api) { var k = (W / 2 - 34) / 50; api.set('u', Math.round(CW.clamp((W / 2 - q.x) / k, 2, 48) * 2) / 2); } },
    reads: [{ k: 'u', l: '物距 u', u: 'cm' }, { k: 'v', l: '像距 v', u: 'cm' }, { k: 'kind', l: '像的性质', w: 2 }, { k: 'm', l: '像的大小是物的', u: '倍', w: 2 }],
    read: function (S) { var c = S.c; return { u: f1(S.v.u), v: c.none ? '—' : f1(Math.abs(c.v)), m: c.none ? '—' : f2(Math.abs(c.m)), kind: c.none ? '不成像' : c.v > 0 ? '倒立、' + (Math.abs(c.m) > 1.02 ? '放大' : Math.abs(c.m) < 0.98 ? '缩小' : '等大') + '的实像' : '正立、放大的虚像' }; },
    extra: function (host, S) { var u = S.v.u, f = S.v.f, i = S.c.none ? 3 : u > 2 * f + 0.3 ? 0 : Math.abs(u - 2 * f) <= 0.3 ? 1 : u > f ? 2 : 4; host.innerHTML = '<table class="cw-rule"><tr><th>物距</th><th>像</th><th>像距</th><th>应用</th></tr>' + [['u > 2f', '倒立、缩小、实像', 'f < v < 2f', '照相机'], ['u = 2f', '倒立、等大、实像', 'v = 2f', '测焦距'], ['f < u < 2f', '倒立、放大、实像', 'v > 2f', '投影仪'], ['u = f', '不成像', '—', '平行光'], ['u < f', '正立、放大、虚像', '同侧', '放大镜']].map(function (r, j) { return '<tr' + (j === i ? ' class="on"' : '') + '><td>' + r.join('</td><td>') + '</td></tr>'; }).join('') + '</table>'; },
    extraT: '成像规律'
  };

  /* ---------- 晾衣绳（动态平衡） ---------- */
  function ropeCalc(v) { var d = Math.min(v.d, v.L - 0.12), sa = d / v.L, ca = Math.sqrt(1 - sa * sa), l1 = (v.L + v.dl / ca) / 2; l1 = CW.clamp(l1, 0.02, v.L - 0.02); return { d: d, sa: sa, ca: ca, al: Math.asin(sa), l1: l1, T: v.m * g0 / (2 * ca) }; }
  SIM.clothesline = {
    name: '晾衣绳模型', task: '一根不可伸长的轻绳，两端固定在两根竖直杆上，绳上有一个光滑的轻挂钩，下面挂着质量为 m 的重物。把绳的一端上下移动、把两根杆拉开或靠近，绳中的张力 T 怎么变？',
    params: [{ k: 'L', l: '绳长 L', min: 1.5, max: 3, step: 0.05, val: 2, unit: 'm' }, { k: 'd', l: '两杆的水平距离 d', min: 0.4, max: 2.6, step: 0.02, val: 1.2, unit: 'm' }, { k: 'dl', l: '左端比右端高 δ', min: -0.6, max: 0.6, step: 0.01, val: 0, unit: 'm' }, { k: 'm', l: '重物质量 m', min: 0.5, max: 5, step: 0.5, val: 1, unit: 'kg' }],
    opts: [['F', '画出受力', 1], ['ghost', '对照（两端等高时）', 1]],
    tick: function (S) { S.c = ropeCalc(S.v); },
    geo: function (S, W, H) { var v = S.v, c = S.c, k = Math.min((W - 200) / 2.8, (H - 150) / 2.75), cx = W / 2, gy = H - 54, yr = 2.05, xl = cx - c.d * k / 2, xr = cx + c.d * k / 2, yL = gy - (yr + v.dl) * k, yR = gy - yr * k, hx = xl + c.l1 * c.sa * k, hy = yL + c.l1 * c.ca * k; return { k: k, cx: cx, gy: gy, xl: xl, xr: xr, yL: yL, yR: yR, hx: hx, hy: hy }; },
    draw: function (g, S, W, H) {
      var v = S.v, c = S.c, q = SIM.clothesline.geo(S, W, H), top = q.gy - 2.75 * q.k;
      G.ground(g, 20, W - 20, q.gy);
      [q.xl, q.xr].forEach(function (x) { box(g, x - 5, top, 10, q.gy - top, '#9aa5b4', 3); });
      if (S.on.ghost && Math.abs(v.dl) > 0.005) { var c0 = ropeCalc({ L: v.L, d: v.d, dl: 0, m: v.m }), hx0 = q.xl + c0.l1 * c0.sa * q.k, hy0 = q.yR + c0.l1 * c0.ca * q.k; G.line(g, q.xl, q.yR, hx0, hy0, '#c9c8c2', 2, [7, 6]); G.line(g, hx0, hy0, q.xr, q.yR, '#c9c8c2', 2, [7, 6]); G.dot(g, hx0, hy0, 5, '#c9c8c2'); }
      G.line(g, q.xl, q.yL, q.hx, q.hy, C.ink, 3); G.line(g, q.hx, q.hy, q.xr, q.yR, C.ink, 3);
      G.dot(g, q.xl, q.yL, 9, C.blue, '#fff'); G.dot(g, q.xr, q.yR, 9, C.ink2, '#fff');
      G.text(g, '左端（可上下拖）', q.xl - 16, q.yL + 6, { size: 16, c: C.blue, align: 'right' }); G.text(g, '右杆（可左右拖）', q.xr + 16, q.yR + 6, { size: 16, c: C.ink2 });
      G.line(g, q.hx, q.hy - 110, q.hx, q.hy, '#b0b0ad', 1.5, [5, 5]);
      G.arc(g, q.hx, q.hy, 56, -PI / 2, -PI / 2 - c.al, C.amber, 'α'); G.arc(g, q.hx, q.hy, 56, -PI / 2, -PI / 2 + c.al, C.amber, 'α');
      var wy = q.hy + 46; G.line(g, q.hx, q.hy, q.hx, wy, C.ink, 2.5); box(g, q.hx - 30, wy, 60, 46, C.red, 8); G.text(g, 'm', q.hx, wy + 23, { c: '#fff', size: 21, bold: 1, align: 'center', base: 'middle', font: 'Georgia,serif' });
      if (S.on.F) { var fs = 140 / (v.m * g0), tl = Math.min(c.T * fs, 300); vec(g, q.hx, q.hy, -c.sa * tl, -c.ca * tl, C.blue, 'T', { w: 4 }); vec(g, q.hx, q.hy, c.sa * tl, -c.ca * tl, C.blue, 'T', { w: 4 }); G.line(g, q.hx - c.sa * tl, q.hy - c.ca * tl, q.hx, q.hy - 2 * c.ca * tl, '#a9c9f6', 1.5, [5, 5]); G.line(g, q.hx + c.sa * tl, q.hy - c.ca * tl, q.hx, q.hy - 2 * c.ca * tl, '#a9c9f6', 1.5, [5, 5]); vec(g, q.hx + 44, wy + 23, 0, v.m * g0 * fs, C.ink, 'G', { w: 4 }); }
      G.dot(g, q.hx, q.hy, 7, '#fff', C.ink);
      G.line(g, q.xl, q.gy + 26, q.xr, q.gy + 26, C.ink3, 1.5); G.text(g, 'd = ' + f2(c.d) + ' m', q.cx, q.gy + 46, { size: 17, c: C.ink2, align: 'center' });
      G.text(g, 'sin α = d / L = ' + f2(c.sa) + '　　2T cos α = mg', 24, 36, { size: 20, bold: 1, c: C.ink2 });
    },
    drag: {
      down: function (S, p, W, H) { var q = SIM.clothesline.geo(S, W, H); if (Math.hypot(p.x - q.xl, p.y - q.yL) < 46) return 'L'; if (Math.abs(p.x - q.xr) < 40 && p.y > q.gy - 2.8 * q.k) return 'R'; return null; },
      move: function (S, p, W, H, api, t) { var q = SIM.clothesline.geo(S, W, H); if (t === 'L') api.set('dl', Math.round(CW.clamp((q.gy - p.y) / q.k - 2.05, -0.6, 0.6) * 100) / 100); else api.set('d', Math.round(CW.clamp((p.x - q.cx) * 2 / q.k, 0.4, Math.min(2.6, S.v.L - 0.12)) * 50) / 50); }
    },
    reads: [{ k: 'T', l: '绳中张力 T', u: 'N', c: C.blue }, { k: 'al', l: '绳和竖直方向夹角 α', u: '°' }, { k: 'G', l: '重力 G', u: 'N' }, { k: 'dy', l: '挂钩离地高度', u: 'm' }],
    read: function (S) { var c = S.c, v = S.v; return { T: f2(c.T), al: f1(CW.deg(c.al)), G: f1(v.m * g0), dy: f2(2.05 + v.dl - c.l1 * c.ca) }; },
    plotT: '张力 T 随两杆距离 d 的变化',
    plot: function (S) { var v = S.v, pts = []; for (var d = 0.3; d <= v.L - 0.1; d += 0.02) pts.push([d, v.m * g0 / (2 * Math.sqrt(1 - d * d / v.L / v.L))]); return { xl: 'd / m', yl: 'T / N', xr: [0, v.L], yr: [0, v.m * g0 * 2.2], series: [{ pts: pts, c: C.blue }], dots: [{ x: S.c.d, y: Math.min(S.c.T, v.m * g0 * 2.2), c: C.red }], hl: [{ y: v.m * g0 / 2, c: C.amber, label: 'mg / 2' }] }; },
    note: '只上下移动绳端，α 不变，张力不变；把两根杆拉开，α 变大，张力变大。'
  };
  CW.SIM = SIM;

  var KIND_AI = 'incline 斜面上的物体（参数 theta 倾角°、mu 动摩擦因数、m 质量 kg、v0 沿斜面向上的初速度 m/s）/ projectile 抛体运动（v0、theta 抛射角°、h 抛出点高度 m、g）/ pendulum 单摆（L 摆长 m、th 摆角°、m、g）/ buoyancy 浮力（ro 物体密度 g/cm³、rl 液体密度、V 体积 cm³；mode 可选 sink 浮沉条件、weigh 称重法）/ circuit 电路（U 电压 V、R1、R2 电阻 Ω；mode 可选 series 串联、parallel 并联、rheo 滑动变阻器）/ lens 凸透镜成像（f 焦距 cm、u 物距 cm、h 物高 cm）/ clothesline 晾衣绳模型（L 绳长 m、d 两杆距离 m、dl 两端高度差 m、m 质量 kg）';
  var QF = { k: 'qs', l: '引导问题', t: 'list', row: 'q', add: '加一个问题', of: [{ k: 'q', l: '问题', t: 'area', rows: 2 }, { k: 'a', l: '参考答案', t: 'area', rows: 2 }] };
  CW.def('sim', {
    name: '仿真实验', sub: ['物理'], ico: '仿', desc: '拖动参数，动画、图像、读数一起变',
    ai: '{"kind":"incline","mode":"","set":{"theta":30,"mu":0.2},"task":"这一页的题面或探究任务","qs":[{"q":"引导问题","a":"参考答案"}]}（kind 只能选：' + KIND_AI + '；set 里写参数的初始值，不写就用默认值；qs 2–3 个，要能通过拖参数找到答案）',
    fields: [{ k: 'kind', l: '哪一个实验', t: 'sel', opts: Object.keys(SIM).map(function (k) { return [k, SIM[k].name]; }) }, { k: 'mode', l: '模式（浮力：sink / weigh；电路：series / parallel / rheo）', t: 'text' }, { k: 'task', l: '题面 / 探究任务（不填用默认的）', t: 'area', rows: 4 }, { k: 'set', l: '参数的初始值', t: 'kv', hint: '一行一个，如 theta=30' }, QF],
    presets: [
      { name: '斜面', desc: '受力分析、会不会滑、v–t 图像', title: '斜面上的物体', p: { kind: 'incline', qs: [{ q: '保持 μ = 0.2，把倾角从 5° 慢慢加大，物块从多少度开始下滑？这时 tanθ 和 μ 有什么关系？', a: '大约 11.3°，这时 tanθ = μ。tanθ > μ 物块下滑，tanθ ≤ μ 物块静止。' }, { q: '只改变质量 m，加速度变了吗？为什么？', a: '不变。a = g(sinθ − μcosθ)，和质量无关。' }, { q: '给物块一个沿斜面向上的初速度，上滑和下滑的加速度一样大吗？', a: '不一样。上滑时摩擦力沿斜面向下，a₁ = g(sinθ + μcosθ)；下滑时摩擦力向上，a₂ = g(sinθ − μcosθ)。' }] } },
      { name: '抛体运动', desc: '平抛、斜抛：轨迹、射程、分速度', title: '抛体运动', p: { kind: 'projectile', qs: [{ q: '初速度不变，抛射角是多少度时射程最大（h = 0）？', a: '45°。而且 30° 和 60° 这样互余的两个角，射程相等。' }, { q: '看频闪的小球：相邻两个小球之间，水平距离有什么特点？说明了什么？', a: '水平距离相等，说明水平方向是匀速直线运动；竖直方向的间隔越来越不一样，是匀变速运动。' }] } },
      { name: '平抛运动', desc: '从高处水平抛出', title: '平抛运动', p: { kind: 'projectile', set: { theta: 0, h: 5, v0: 6 }, qs: [{ q: '只增大初速度 v₀，飞行时间变了吗？射程呢？', a: '飞行时间不变（只由高度决定，$t = \\sqrt{2h/g}$），射程变大。' }] } },
      { name: '单摆', desc: '周期和什么有关', title: '单摆的周期', p: { kind: 'pendulum', qs: [{ q: '分别只改变小球质量、摆角（小于 10°）、摆长，哪个会改变周期？', a: '只有摆长（和 g）。质量和小摆角都不影响周期：$T = 2\\pi\\sqrt{L/g}$。' }, { q: '把 g 调到 1.6 m/s²（月球表面），周期变成了原来的多少倍？', a: '约 2.5 倍，因为周期和 $\\sqrt{g}$ 成反比。' }] } },
      { name: '浮力 · 浮沉条件', desc: '比较物体和液体的密度', title: '物体的浮沉条件', p: { kind: 'buoyancy', mode: 'sink', qs: [{ q: '把物体的密度从 0.6 慢慢调到 1.5，分别松手，物体的状态怎么变？', a: 'ρ物 < ρ液 上浮，最后漂浮；ρ物 = ρ液 悬浮；ρ物 > ρ液 下沉。' }, { q: '漂浮时，浮力和重力什么关系？露出水面的体积由什么决定？', a: '漂浮时 F浮 = G。浸入的体积占 ρ物 / ρ液，其余露出水面。' }] } },
      { name: '浮力 · 称重法', desc: '测力计示数随浸入深度的变化', title: '用称重法测浮力', p: { kind: 'buoyancy', mode: 'weigh', qs: [{ q: '物体浸没以后继续往下放，测力计的示数还变吗？说明了什么？', a: '不变。浮力只和排开液体的体积、液体的密度有关，和浸没的深度无关。' }, { q: '把水换成盐水（增大 ρ液），浸没时的示数怎么变？', a: '示数变小：排开液体的体积相同，液体密度越大，浮力越大。' }] } },
      { name: '串联电路', desc: '电流、电压的规律', title: '串联电路', p: { kind: 'circuit', mode: 'series', qs: [{ q: '改变 R₁、R₂，U₁ : U₂ 和 R₁ : R₂ 有什么关系？', a: '相等：串联电路中，电压的分配和电阻成正比。' }] } },
      { name: '并联电路', desc: '干路和支路的电流', title: '并联电路', p: { kind: 'circuit', mode: 'parallel', qs: [{ q: '把 R₂ 调小，干路电流怎么变？R₁ 所在支路的电流变了吗？', a: '干路电流变大；R₁ 支路的电流不变，各支路互不影响。' }] } },
      { name: '滑动变阻器', desc: '电阻一定时，电流和电压的关系', title: '探究电流和电压的关系', p: { kind: 'circuit', mode: 'rheo', qs: [{ q: '移动滑片记下几组数据，图像上的点有什么规律？', a: '都落在一条过原点的直线上：电阻一定时，通过导体的电流和它两端的电压成正比。' }] } },
      { name: '凸透镜成像', desc: '拖动蜡烛，看像怎么变', title: '凸透镜成像的规律', p: { kind: 'lens', qs: [{ q: '把蜡烛从远处一直拖到焦点以内，像的大小和位置怎么变？', a: '物近像远像变大；过了焦点以后成正立、放大的虚像，和蜡烛在同一侧。' }, { q: '一倍焦距和二倍焦距分别是什么的分界点？', a: '一倍焦距分虚实，二倍焦距分大小。' }] } },
      { name: '晾衣绳模型', desc: '动态平衡：绳端移动时张力怎么变', title: '晾衣绳模型', p: { kind: 'clothesline', qs: [{ q: '只把左端上下拖动，绳中的张力变了吗？为什么？', a: '不变。挂钩光滑，两段绳的拉力相等、与竖直方向的夹角 α 相等，sin α = d / L，d 和 L 都没变，所以 α 不变，$T = \\dfrac{mg}{2\\cos\\alpha}$ 也不变。' }, { q: '把右杆往外拉，张力怎么变？', a: 'd 增大，α 增大，cos α 减小，张力变大。' }] } }
    ],
    norm: function (p) { var K = SIM[p.kind] ? p.kind : 'incline', set = {}, src = p.set || {}; if (typeof src === 'string') { var o = {}; src.split(/[\n,;，；]+/).forEach(function (ln) { var m = ln.split(/[=:：]/); if (m.length === 2) o[m[0].trim()] = m[1].trim(); }); src = o; } Object.keys(src).forEach(function (k) { var x = parseFloat(src[k]); if (!isNaN(x)) set[k] = x; }); return { kind: K, mode: CW.str(p.mode), set: set, task: CW.str(p.task, 600), qs: CW.arr(p.qs) }; },
    mount: function (host, p, env) {
      var K = SIM[p.kind], L = CW.lab(host, { left: 344, right: 384 });
      var S = { v: {}, t: 0, on: {}, mode: K.modes ? (K.modes.some(function (m) { return m[0] === p.mode; }) ? p.mode : K.modes[0][0]) : '' }, sl = {}, running = false, speed = 1;
      (K.opts || []).forEach(function (o) { S.on[o[0]] = !!o[2]; });
      var pT = CW.panel(L.left, '题面'); pT.innerHTML = CW.rich(p.task || K.task); pT.style.fontSize = '17px';
      var pP = CW.panel(L.left, '参数', 'cw-fill cw-scroll'), pM = CW.panel(L.mid, '');
      pM.parentNode.style.padding = '12px'; CW.qaBar(L.mid, p.qs);
      var bar = el('div', 'cw-row cw-simbar', '', pM.parentNode);
      if (!(K.anim === 'play' || K.anim === 'run' || K.actions)) bar.style.display = 'none';
      var W = pM.clientWidth || 760, H = (pM.clientHeight || 700), cv = CW.canvas(pM, W, H, env);
      var pG = K.plot ? CW.panel(L.right, K.plotT || '图像') : null, plot = pG ? CW.plot(pG, 340, 236, env) : null;
      var pX = K.extra ? CW.panel(L.right, K.extraT || '') : null;
      var pR = CW.panel(L.right, '读数', 'cw-fill'), reads = null, noteEl = null;
      function plist() { return typeof K.params === 'function' ? K.params(S) : K.params; }
      var api = {
        update: function () { if (K.at) K.at(S); else if (K.tick && !K.anim) K.tick(S, 0); cv.paint(); if (reads) reads.set(K.read(S)); if (plot) { var d = K.plot(S); pG.parentNode.style.display = d ? '' : 'none'; if (d) plot.set(d); } if (pX) K.extra(pX, S); if (noteEl) noteEl.innerHTML = typeof K.note === 'function' ? K.note(S) : K.note; },
        set: function (k, val) { if (sl[k]) sl[k].set(val, true); S.v[k] = val; if (K.anim === 'play') { S.t = 0; stop(); } api.update(); },
        reset: function () { S.t = 0; if (K.init) K.init(S); if (K.tick && K.anim !== 'run') K.tick(S, 0); stop(); api.update(); },
        rebuild: function () { build(true); }
      };
      function stop() { running = false; if (tr) tr.state(false); }
      var tr = null, loop = null;
      function build(keep) {
        pP.innerHTML = ''; sl = {};
        if (K.modes) { var sg = CW.seg(pP, K.modes, S.mode, function (m) { S.mode = m; S.v = {}; build(); }); sg.el.style.marginBottom = '12px'; }
        plist().forEach(function (q) {
          if (S.v[q.k] === undefined) S.v[q.k] = p.set[q.k] !== undefined && !keep ? CW.clamp(p.set[q.k], q.min, q.max) : q.val;
          sl[q.k] = CW.slider(pP, { label: q.l, min: q.min, max: q.max, step: q.step, val: S.v[q.k], unit: q.unit, on: function (x) { var old = K.onParam ? JSON.parse(JSON.stringify(S.v)) : null; S.v[q.k] = x; if (K.onParam) K.onParam(S, old); if (K.anim === 'play') { S.t = 0; stop(); } if (K.anim === 'run' && K.init) { S.t = 0; K.init(S); } api.update(); } });
        });
        (K.opts || []).forEach(function (o) { var c = CW.check(pP, o[1], S.on[o[0]], function (x) { S.on[o[0]] = x; api.update(); }); c.el.style.display = 'flex'; c.el.style.margin = '8px 0 0'; });
        pR.innerHTML = ''; reads = CW.read(pR, typeof K.reads === 'function' ? K.reads(S) : K.reads);
        if (K.note) { noteEl = CW.tip(pR, ''); noteEl.style.marginTop = '10px'; } else noteEl = null;
        if (!keep) { S.t = 0; if (K.init) K.init(S); }
        bar.innerHTML = ''; tr = null;
        if (K.anim === 'play' || K.anim === 'run') {
          tr = CW.transport(bar, { toggle: function () { if (K.anim === 'play' && S.t >= K.end(S) - 1e-6) S.t = 0; running = !running; tr.state(running); }, reset: function () { api.reset(); }, playText: K.anim === 'run' ? '继续' : '播放' });
          CW.seg(bar, [['0.25', '慢放'], ['1', '正常'], ['2', '2 倍']], String(speed), function (x) { speed = +x; }).el.style.marginLeft = 'auto';
        }
        if (K.actions) K.actions(S, api).forEach(function (a) { CW.btn(bar, a[0], a[1], a[2] || ''); });
        bar.style.display = bar.children.length ? '' : 'none';
        if (K.tick && K.anim !== 'run') K.tick(S, 0);
        if (K.anim === 'run') { running = true; if (tr) tr.state(true); }
        api.update();
      }
      cv.draw = function (g) { g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); K.draw(g, S, W, H); };
      if (K.drag) cv.drag({ down: function (q) { return K.drag.down(S, q, W, H); }, move: function (t, q) { K.drag.move(S, q, W, H, api, t); }, hover: function (q) { cv.el.style.cursor = K.drag.down(S, q, W, H) ? 'grab' : 'default'; } });
      build();
      if (K.anim) loop = CW.loop(env, function (dt) {
        if (K.anim === 'live') { K.tick(S, dt); api.update(); return; }
        if (!running) return;
        var d = dt * speed; S.t += d;
        if (K.anim === 'play') { var end = K.end(S); if (S.t >= end) { S.t = end; stop(); } }
        if (K.tick) K.tick(S, d);
        api.update();
      }, true);
    }
  });

  CW.css = CW.css.concat([
    '.cw-simbar{padding:10px 4px 0;flex:none;min-height:56px}',
    '.cw-rule{width:100%;border-collapse:collapse;font-size:15.5px}.cw-rule th{font-weight:500;color:#9a9a97;text-align:left;padding:3px 6px;font-size:14px}.cw-rule td{padding:5px 6px;border-top:1px solid #f0f0ee;white-space:nowrap}.cw-rule tr.on td{background:#e8f1fe;color:#1f63c7;font-weight:700}.cw-rule tr.on td:first-child{border-radius:8px 0 0 8px}.cw-rule tr.on td:last-child{border-radius:0 8px 8px 0}'
  ]);
});
CW_PARTS.push(function (CW) {
  var E = CW.esc, el = CW.el, G = CW.G, C = CW.COL;
  /* 元素：颜色、球棍模型里的半径、比例模型里的半径（埃） */
  var EL = { H: ['#f2f2f0', 0.31, 1.1], C: ['#3d3d3d', 0.76, 1.7], N: ['#3567e6', 0.71, 1.55], O: ['#e5483b', 0.66, 1.52], F: ['#8fd14f', 0.57, 1.47], Na: ['#a070e8', 1.02, 1.9], Mg: ['#58b85c', 0.9, 1.73], Al: ['#b9a8a0', 0.9, 1.84], Si: ['#d8b98a', 1.11, 2.1], P: ['#f08a24', 1.07, 1.8], S: ['#e6c519', 1.05, 1.8], Cl: ['#2fb344', 1.02, 1.75], K: ['#8a5ad6', 1.2, 2.2], Ca: ['#6fbf3a', 1.1, 2.0], Fe: ['#d2691e', 1.0, 1.9], Cu: ['#c8803a', 1.0, 1.9], Br: ['#a4372c', 1.2, 1.85], I: ['#7a3fa0', 1.39, 1.98], Mn: ['#9c7ac7', 1.0, 1.9], Zn: ['#7d80b0', 1.0, 1.9], Ag: ['#c0c0c0', 1.1, 1.9], Ba: ['#58a05c', 1.3, 2.1] };
  function elem(s) { return EL[s] || ['#b0b0ad', 0.9, 1.8]; }
  function sub2(f) { return CW.esc(f).replace(/(\d+)/g, '<sub>$1</sub>').replace(/·<sub>(\d+)<\/sub>/g, '·$1'); }
  CW.chemHTML = function (f) { return CW.esc(f).replace(/([A-Za-z\)])(\d+)/g, '$1<sub>$2</sub>'); };

  /* ---------- 常见分子和晶体（坐标单位：埃） ---------- */
  var T = (function () { var k = 1 / Math.sqrt(3); return [[k, k, k], [k, -k, -k], [-k, k, -k], [-k, -k, k]]; })();
  function at(e, p, s) { return [e, p[0] * (s || 1), p[1] * (s || 1), p[2] * (s || 1)]; }
  function add(a, b, k) { return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]; }
  function nearBonds(atoms, d, tol) { var b = []; for (var i = 0; i < atoms.length; i++) for (var j = i + 1; j < atoms.length; j++) { var x = atoms[i][1] - atoms[j][1], y = atoms[i][2] - atoms[j][2], z = atoms[i][3] - atoms[j][3], r = Math.sqrt(x * x + y * y + z * z); if (Math.abs(r - d) < (tol || 0.08)) b.push([i, j, 1]); } return b; }
  var MOL = {
    H2: { name: '氢气', f: 'H2', shape: '直线形', atoms: [['H', -0.37, 0, 0], ['H', 0.37, 0, 0]], bonds: [[0, 1, 1]], note: '两个氢原子共用一对电子（单键）。' },
    O2: { name: '氧气', f: 'O2', shape: '直线形', atoms: [['O', -0.6, 0, 0], ['O', 0.6, 0, 0]], bonds: [[0, 1, 2]], note: '两个氧原子之间是双键。' },
    N2: { name: '氮气', f: 'N2', shape: '直线形', atoms: [['N', -0.55, 0, 0], ['N', 0.55, 0, 0]], bonds: [[0, 1, 3]], note: '氮氮三键很牢固，所以氮气的化学性质不活泼。' },
    Cl2: { name: '氯气', f: 'Cl2', shape: '直线形', atoms: [['Cl', -1, 0, 0], ['Cl', 1, 0, 0]], bonds: [[0, 1, 1]] },
    HCl: { name: '氯化氢', f: 'HCl', shape: '直线形', atoms: [['H', -0.95, 0, 0], ['Cl', 0.32, 0, 0]], bonds: [[0, 1, 1]], note: '共用电子对偏向氯原子，是极性分子。' },
    CO: { name: '一氧化碳', f: 'CO', shape: '直线形', atoms: [['C', -0.56, 0, 0], ['O', 0.57, 0, 0]], bonds: [[0, 1, 3]] },
    H2O: { name: '水', f: 'H2O', shape: 'V 形（角形）', angle: '104.5°', atoms: [['O', 0, 0.12, 0], ['H', -0.76, -0.47, 0], ['H', 0.76, -0.47, 0]], bonds: [[0, 1, 1], [0, 2, 1]], note: '氧原子上还有两对孤电子对，把两个 O—H 键「挤」成了 104.5°。' },
    CO2: { name: '二氧化碳', f: 'CO2', shape: '直线形', angle: '180°', atoms: [['C', 0, 0, 0], ['O', -1.16, 0, 0], ['O', 1.16, 0, 0]], bonds: [[0, 1, 2], [0, 2, 2]], note: '两个碳氧双键在一条直线上，是非极性分子。' },
    NH3: { name: '氨', f: 'NH3', shape: '三角锥形', angle: '107°', atoms: [['N', 0, 0.28, 0], ['H', 0.94, -0.1, 0], ['H', -0.47, -0.1, 0.81], ['H', -0.47, -0.1, -0.81]], bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1]], note: '氮原子上有一对孤电子对，分子不是平面的。' },
    CH4: { name: '甲烷', f: 'CH4', shape: '正四面体', angle: '109°28′', atoms: [['C', 0, 0, 0]].concat(T.map(function (d) { return at('H', d, 1.09); })), bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1]], note: '碳原子在正四面体的中心，四个氢原子在四个顶点，四个 C—H 键完全相同。' },
    C2H6: (function () { var c1 = [-0.77, 0, 0], c2 = [0.77, 0, 0], a = [['C'].concat(c1), ['C'].concat(c2)], b = [[0, 1, 1]], k = 1.09; [0, 120, 240].forEach(function (d, i) { var r = CW.rad(d), r2 = CW.rad(d + 60); a.push(['H', c1[0] - 0.36, Math.cos(r) * 1.03, Math.sin(r) * 1.03]); b.push([0, 2 + i * 2, 1]); a.push(['H', c2[0] + 0.36, Math.cos(r2) * 1.03, Math.sin(r2) * 1.03]); b.push([1, 3 + i * 2, 1]); }); return { name: '乙烷', f: 'C2H6', shape: '两个四面体相连', angle: '约 109.5°', atoms: a, bonds: b, note: '碳碳单键可以旋转。' }; })(),
    C2H4: { name: '乙烯', f: 'C2H4', shape: '平面形', angle: '约 120°', atoms: [['C', -0.67, 0, 0], ['C', 0.67, 0, 0], ['H', -1.24, 0.93, 0], ['H', -1.24, -0.93, 0], ['H', 1.24, 0.93, 0], ['H', 1.24, -0.93, 0]], bonds: [[0, 1, 2], [0, 2, 1], [0, 3, 1], [1, 4, 1], [1, 5, 1]], note: '六个原子在同一个平面上；碳碳双键不能旋转，其中一个键容易断开，所以能发生加成反应。' },
    C2H2: { name: '乙炔', f: 'C2H2', shape: '直线形', angle: '180°', atoms: [['C', -0.6, 0, 0], ['C', 0.6, 0, 0], ['H', -1.66, 0, 0], ['H', 1.66, 0, 0]], bonds: [[0, 1, 3], [0, 2, 1], [1, 3, 1]], note: '四个原子在一条直线上。' },
    C6H6: (function () { var a = [], b = []; for (var i = 0; i < 6; i++) { var r = CW.rad(i * 60 + 30); a.push(['C', Math.cos(r) * 1.4, Math.sin(r) * 1.4, 0]); } for (i = 0; i < 6; i++) { var r2 = CW.rad(i * 60 + 30); a.push(['H', Math.cos(r2) * 2.49, Math.sin(r2) * 2.49, 0]); b.push([i, (i + 1) % 6, i % 2 ? 1 : 2]); b.push([i, i + 6, 1]); } return { name: '苯', f: 'C6H6', shape: '平面正六边形', angle: '120°', atoms: a, bonds: b, note: '图上画成单双键交替，实际上六个碳碳键完全相同，是介于单键和双键之间的特殊的键。' }; })(),
    C2H5OH: { name: '乙醇', f: 'C2H5OH', shape: '—', atoms: [['C', -1.27, -0.25, 0], ['C', 0, 0.55, 0], ['O', 1.15, -0.3, 0], ['H', 1.95, 0.2, 0], ['H', -2.15, 0.39, 0], ['H', -1.3, -0.89, 0.89], ['H', -1.3, -0.89, -0.89], ['H', 0.03, 1.19, 0.89], ['H', 0.03, 1.19, -0.89]], bonds: [[0, 1, 1], [1, 2, 1], [2, 3, 1], [0, 4, 1], [0, 5, 1], [0, 6, 1], [1, 7, 1], [1, 8, 1]], note: '官能团是羟基 —OH。和钠反应时断的是 O—H 键。' },
    CH3COOH: { name: '乙酸', f: 'CH3COOH', shape: '—', atoms: [['C', -1.36, -0.2, 0], ['C', 0, 0.42, 0], ['O', 0.2, 1.61, 0], ['O', 1.03, -0.44, 0], ['H', 1.86, 0.06, 0], ['H', -2.16, 0.54, 0], ['H', -1.47, -0.84, 0.88], ['H', -1.47, -0.84, -0.88]], bonds: [[0, 1, 1], [1, 2, 2], [1, 3, 1], [3, 4, 1], [0, 5, 1], [0, 6, 1], [0, 7, 1]], note: '官能团是羧基 —COOH，其中有一个碳氧双键。' },
    NaCl: (function () { var a = [], d = 2.82; for (var x = -1; x <= 1; x++) for (var y = -1; y <= 1; y++) for (var z = -1; z <= 1; z++) a.push([(x + y + z) % 2 === 0 ? 'Cl' : 'Na', x * d, y * d, z * d]); return { name: '氯化钠晶体', f: 'NaCl', shape: '立方体晶胞', atoms: a, bonds: nearBonds(a, d), thin: 1, ball: 0.62, note: '钠离子（紫）和氯离子（绿）交替排列，每个离子周围有 6 个带相反电荷的离子。晶体里没有单个的「NaCl 分子」。' }; })(),
    diamond: (function () { var s = 3.567, base = [[0, 0, 0], [0, .5, .5], [.5, 0, .5], [.5, .5, 0]], a = [], seen = {}; for (var i = -1; i <= 1; i++) for (var j = -1; j <= 1; j++) for (var k = -1; k <= 1; k++) base.forEach(function (b) { [[0, 0, 0], [.25, .25, .25]].forEach(function (o) { var p = [b[0] + o[0] + i, b[1] + o[1] + j, b[2] + o[2] + k]; if (p.every(function (v) { return v >= -0.01 && v <= 1.01; })) { var key = p.map(function (v) { return v.toFixed(2); }).join(','); if (!seen[key]) { seen[key] = 1; a.push(['C', (p[0] - .5) * s, (p[1] - .5) * s, (p[2] - .5) * s]); } } }); }); return { name: '金刚石', f: 'C', shape: '正四面体空间网状结构', angle: '109°28′', atoms: a, bonds: nearBonds(a, 1.545), ball: 0.7, note: '每个碳原子都和周围 4 个碳原子以共价键相连，向空间伸展成网状，所以金刚石硬度很大、熔点很高。' }; })(),
    graphite: (function () { var a = [], L = 1.42; for (var ly = 0; ly < 2; ly++) for (var i = -1; i <= 1; i++) for (var j = -1; j <= 1; j++) { var ox = (i + j * 0.5) * L * Math.sqrt(3) + (ly ? L * Math.sqrt(3) / 2 : 0), oz = j * L * 1.5 + (ly ? L / 2 : 0), y = ly ? -1.67 : 1.67; a.push(['C', ox, y, oz]); a.push(['C', ox, y, oz + L]); } return { name: '石墨', f: 'C', shape: '层状结构', angle: '120°', atoms: a, bonds: nearBonds(a, L), ball: 0.7, note: '同一层里每个碳原子和 3 个碳原子相连，排成正六边形；层与层之间靠较弱的作用力结合，容易滑动，所以石墨质软、能导电。' }; })()
  };
  CW.MOL = MOL;
  function normMol(m) {
    if (typeof m === 'string') { var k = m.replace(/\s/g, ''); if (MOL[k]) return k; var hit = Object.keys(MOL).filter(function (x) { return MOL[x].name === k || MOL[x].f === k; })[0]; return hit || null; }
    if (!m || typeof m !== 'object') return null;
    if (m.key && MOL[m.key]) return m.key;
    var atoms = CW.arr(m.atoms).map(function (a) { return Array.isArray(a) ? [CW.str(a[0], 2), CW.num(a[1], 0), CW.num(a[2], 0), CW.num(a[3], 0)] : [CW.str(a && (a.e || a.el), 2), CW.num(a && a.x, 0), CW.num(a && a.y, 0), CW.num(a && a.z, 0)]; }).filter(function (a) { return a[0]; }).slice(0, 80);
    if (!atoms.length) return null;
    var bonds = CW.arr(m.bonds).map(function (b) { return [Math.round(CW.num(b[0], -1)), Math.round(CW.num(b[1], -1)), CW.clamp(Math.round(CW.num(b[2], 1)), 1, 3)]; }).filter(function (b) { return b[0] >= 0 && b[1] >= 0 && b[0] < atoms.length && b[1] < atoms.length && b[0] !== b[1]; });
    return { name: CW.str(m.name, 30) || '分子', f: CW.str(m.f || m.formula, 30), shape: CW.str(m.shape, 30), angle: CW.str(m.angle, 30), atoms: atoms, bonds: bonds, note: CW.str(m.note, 300) };
  }
  CW.def('mol', {
    name: '分子模型', sub: ['化学'], ico: '分', desc: '立体的分子、晶体结构，拖着转着看',
    ai: '{"mols":["H2O","CO2","CH4"],"qs":[{"q":"问题","a":"参考答案"}]}（mols 从这里选：' + Object.keys(MOL).map(function (k) { return k + ' ' + MOL[k].name; }).join('、') + '；这里没有的分子可以写成 {"name":"名称","f":"化学式","shape":"空间构型","angle":"键角","atoms":[["C",0,0,0],["H",0.63,0.63,0.63]],"bonds":[[0,1,1]],"note":"一句说明"}，坐标单位是埃，bonds 是 [原子序号, 原子序号, 键数]，拿不准就不要写；qs 1–3 个）',
    fields: [{ k: 'mols', l: '放哪些分子（一行一个，写化学式或名称）', t: 'lines', hint: '内置：' + Object.keys(MOL).map(function (k) { return MOL[k].f + ' ' + MOL[k].name; }).join('、') }, { k: 'qs', l: '引导问题', t: 'list', row: 'q', add: '加一个问题', of: [{ k: 'q', l: '问题', t: 'area', rows: 2 }, { k: 'a', l: '参考答案', t: 'area', rows: 2 }] }],
    presets: [
      { name: '常见分子的空间结构', desc: '水、二氧化碳、氨、甲烷', title: '分子的空间结构', p: { mols: ['H2O', 'CO2', 'NH3', 'CH4'], qs: [{ q: '水分子和二氧化碳分子都是三个原子，为什么一个是 V 形、一个是直线形？', a: '水分子的氧原子上有两对孤电子对，把两个 O—H 键挤成了 104.5°；二氧化碳的碳原子上没有孤电子对，两个 C=O 键尽量远离，成 180°。' }, { q: '甲烷的四个 C—H 键之间的夹角是多少？为什么不是 90°？', a: '109°28′。四个键指向正四面体的四个顶点时彼此离得最远，不在同一个平面上。' }] } },
      { name: '乙烷、乙烯、乙炔、苯', desc: '单键、双键、三键和苯环', title: '有机物分子的结构', p: { mols: ['C2H6', 'C2H4', 'C2H2', 'C6H6'], qs: [{ q: '这四种分子里，哪些分子的所有原子在同一个平面上？', a: '乙烯（6 个原子共面）、乙炔（4 个原子共线）、苯（12 个原子共面）。乙烷是立体的。' }] } },
      { name: '乙醇和乙酸', desc: '找一找官能团', title: '乙醇和乙酸', p: { mols: ['C2H5OH', 'CH3COOH'], qs: [{ q: '在模型上找一找：乙醇、乙酸的官能团分别是什么？', a: '乙醇是羟基 —OH，乙酸是羧基 —COOH。' }] } },
      { name: '金刚石、石墨、氯化钠', desc: '晶体的结构决定性质', title: '晶体的结构', p: { mols: ['diamond', 'graphite', 'NaCl'], qs: [{ q: '金刚石和石墨都由碳原子构成，为什么一个最硬、一个很软？', a: '碳原子的排列方式不同：金刚石是空间网状结构，石墨是层状结构，层与层之间容易滑动。' }] } }
    ],
    norm: function (p) { var m = CW.arr(typeof p.mols === 'string' ? p.mols.split(/[\n,，、]+/) : p.mols).map(normMol).filter(Boolean).slice(0, 8); if (!m.length) m = ['H2O']; return { mols: m, qs: CW.arr(p.qs) }; },
    mount: function (host, p, env) {
      var L = CW.lab(host, { left: 0, right: 420 }), pM = CW.panel(L.mid, '');
      pM.parentNode.style.padding = '12px'; CW.qaBar(L.mid, p.qs);
      var tabs = el('div', 'cw-row', '', pM); tabs.style.cssText = 'position:absolute;left:8px;top:6px;z-index:2';
      var W = pM.clientWidth || 1000, H = pM.clientHeight || 640, cv = CW.canvas(pM, W, H, env);
      var st = { i: 0, mode: 'stick', spin: true, lab: true, R: [1, 0, 0, 0, 1, 0, 0, 0, 1] }, M = null;
      var pI = CW.panel(L.right, '这个分子'), pC = CW.panel(L.right, '怎么看', 'cw-fill');
      function mol(i) { var m = p.mols[i]; return typeof m === 'string' ? MOL[m] : m; }
      function rot(ax, a) { var c = Math.cos(a), s = Math.sin(a), R = st.R, o = []; var m = ax === 'y' ? [c, 0, s, 0, 1, 0, -s, 0, c] : [1, 0, 0, 0, c, -s, 0, s, c]; for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) o[i * 3 + j] = m[i * 3] * R[j] + m[i * 3 + 1] * R[3 + j] + m[i * 3 + 2] * R[6 + j]; st.R = o; }
      function pick(i) {
        st.i = i; M = mol(i); st.R = [1, 0, 0, 0, 1, 0, 0, 0, 1]; rot('y', -0.5); rot('x', 0.32);
        var cx = 0, cy = 0, cz = 0; M.atoms.forEach(function (a) { cx += a[1]; cy += a[2]; cz += a[3]; }); st.c = [cx / M.atoms.length, cy / M.atoms.length, cz / M.atoms.length];
        st.rad = 0; M.atoms.forEach(function (a) { st.rad = Math.max(st.rad, Math.hypot(a[1] - st.c[0], a[2] - st.c[1], a[3] - st.c[2]) + 1.25); });
        Array.prototype.forEach.call(tabs.children, function (b, k) { b.classList.toggle('on', k === i); });
        var cnt = {}; M.atoms.forEach(function (a) { cnt[a[0]] = (cnt[a[0]] || 0) + 1; });
        pI.innerHTML = '<div class="cw-mol-n">' + E(M.name) + '<span>' + CW.chemHTML(M.f || '') + '</span></div><div class="cw-kv">' + (M.shape && M.shape !== '—' ? '<div><span>空间构型</span><b>' + E(M.shape) + '</b></div>' : '') + (M.angle ? '<div><span>键角</span><b>' + E(M.angle) + '</b></div>' : '') + '</div><div class="cw-mol-leg">' + Object.keys(cnt).map(function (e) { return '<span><i style="background:' + elem(e)[0] + '"></i>' + e + (M.thin || M.atoms.length > 14 ? '' : ' × ' + cnt[e]) + '</span>'; }).join('') + '</div>' + (M.note ? '<div class="cw-tip" style="margin-top:12px">' + E(M.note) + '</div>' : '');
      }
      p.mols.forEach(function (m, i) { var x = mol(i); CW.btn(tabs, '<span>' + (x.f === 'C' || !x.f ? E(x.name) : CW.chemHTML(x.f)) + '</span>', function () { pick(i); cv.paint(); }, 'sm'); });
      CW.seg(pC, [['stick', '球棍模型'], ['fill', '比例模型']], st.mode, function (v) { st.mode = v; cv.paint(); }).el.style.marginBottom = '12px';
      var c1 = CW.check(pC, '自动旋转', st.spin, function (v) { st.spin = v; }); c1.el.style.cssText = 'display:flex;margin:8px 0';
      var c2 = CW.check(pC, '标出元素符号', st.lab, function (v) { st.lab = v; cv.paint(); }); c2.el.style.cssText = 'display:flex;margin:8px 0';
      CW.tip(pC, '按住拖动可以把分子转到任意角度。').style.marginTop = '12px';
      cv.draw = function (g) {
        g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
        var R = st.R, sc = Math.min(W, H - 50) * 0.46 / st.rad, cx = W / 2, cy = H / 2 + 22, fill = st.mode === 'fill', bs = (M.ball || 1);
        var P = M.atoms.map(function (a) { var x = a[1] - st.c[0], y = a[2] - st.c[1], z = a[3] - st.c[2], X = R[0] * x + R[1] * y + R[2] * z, Y = R[3] * x + R[4] * y + R[5] * z, Z = R[6] * x + R[7] * y + R[8] * z, k = 1 + Z / (st.rad * 6); return { x: cx + X * sc * k, y: cy - Y * sc * k, z: Z, k: k, e: a[0], r: (fill ? elem(a[0])[2] * 0.92 : (0.2 + elem(a[0])[1] * 0.34) * bs) * sc * k }; });
        var items = P.map(function (q, i) { return { z: q.z, a: i }; });
        if (!fill) M.bonds.forEach(function (b) { items.push({ z: (P[b[0]].z + P[b[1]].z) / 2 - 0.01, b: b }); });
        items.sort(function (u, v) { return u.z - v.z; });
        items.forEach(function (it) {
          if (it.b) {
            var a = P[it.b[0]], b = P[it.b[1]], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, n = it.b[2], w = (M.thin ? 3 : n > 1 ? 6 : 9) * (a.k + b.k) / 2 * Math.min(1.3, sc / 60), gap = w * 1.45, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
            for (var k = 0; k < n; k++) { var o = (k - (n - 1) / 2) * gap; g.lineCap = 'round'; g.lineWidth = w + 2; g.strokeStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.moveTo(a.x + nx * o, a.y + ny * o); g.lineTo(b.x + nx * o, b.y + ny * o); g.stroke(); g.lineWidth = w; g.strokeStyle = M.thin ? '#c9c8c2' : shade(elem(a.e)[0]); g.beginPath(); g.moveTo(a.x + nx * o, a.y + ny * o); g.lineTo(mx + nx * o, my + ny * o); g.stroke(); g.strokeStyle = M.thin ? '#c9c8c2' : shade(elem(b.e)[0]); g.beginPath(); g.moveTo(mx + nx * o, my + ny * o); g.lineTo(b.x + nx * o, b.y + ny * o); g.stroke(); }
            return;
          }
          var q = P[it.a], col = elem(q.e)[0], gr = g.createRadialGradient(q.x - q.r * 0.35, q.y - q.r * 0.38, q.r * 0.08, q.x, q.y, q.r);
          gr.addColorStop(0, lite(col)); gr.addColorStop(0.55, col); gr.addColorStop(1, shade(col));
          g.beginPath(); g.arc(q.x, q.y, q.r, 0, 6.2832); g.fillStyle = gr; g.fill(); g.lineWidth = 1.2; g.strokeStyle = 'rgba(0,0,0,.32)'; g.stroke();
          if (st.lab && q.r > 13 && !M.thin && M.atoms.length <= 14) G.text(g, q.e, q.x, q.y + 1, { size: Math.min(26, q.r * 0.82), bold: 1, align: 'center', base: 'middle', c: /^(H|F|Si|S|Ag|Al)$/.test(q.e) ? '#333' : '#fff', font: 'Georgia,serif' });
        });
      };
      function lite(c) { return mix(c, '#ffffff', 0.62); } function shade(c) { return mix(c, '#000000', 0.34); }
      function mix(a, b, t) { var x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16), r = Math.round((x >> 16) + ((y >> 16) - (x >> 16)) * t), gg = Math.round((x >> 8 & 255) + ((y >> 8 & 255) - (x >> 8 & 255)) * t), bl = Math.round((x & 255) + ((y & 255) - (x & 255)) * t); return 'rgb(' + r + ',' + gg + ',' + bl + ')'; }
      var last = null, hold = false;
      cv.drag({ down: function (q) { last = q; hold = true; return 1; }, move: function (t, q) { rot('y', (q.x - last.x) * 0.012); rot('x', (q.y - last.y) * 0.012); last = q; cv.paint(); }, up: function () { hold = false; } });
      cv.el.style.cursor = 'grab';
      pick(0);
      CW.loop(env, function (dt) { if (st.spin && !hold) { rot('y', dt * 0.5); cv.paint(); } }, true);
      cv.paint();
    }
  });

  /* ---------- 方程式配平 ---------- */
  function parseFormula(f) {
    var s = CW.str(f).replace(/\s/g, '').replace(/[↑↓]/g, '').replace(/\^?\d*[+\-]$/, ''), parts = s.split(/[·.•]/), out = {};
    function grp(str, mult) {
      var i = 0, stack = [{}];
      while (i < str.length) {
        var c = str.charAt(i), m;
        if (c === '(' || c === '[' || c === '（') { stack.push({}); i++; }
        else if (c === ')' || c === ']' || c === '）') { i++; m = /^\d+/.exec(str.slice(i)); var n = m ? +m[0] : 1; if (m) i += m[0].length; var top = stack.pop(), base = stack[stack.length - 1]; if (!base) return null; Object.keys(top).forEach(function (k) { base[k] = (base[k] || 0) + top[k] * n; }); }
        else if ((m = /^([A-Z][a-z]?)(\d*)/.exec(str.slice(i)))) { var cur = stack[stack.length - 1]; cur[m[1]] = (cur[m[1]] || 0) + (m[2] ? +m[2] : 1); i += m[0].length; }
        else return null;
      }
      if (stack.length !== 1) return null;
      Object.keys(stack[0]).forEach(function (k) { out[k] = (out[k] || 0) + stack[0][k] * mult; });
      return true;
    }
    for (var j = 0; j < parts.length; j++) { var m2 = /^(\d+)(.*)$/.exec(parts[j]), ok = j && m2 ? grp(m2[2], +m2[1]) : grp(parts[j], 1); if (!ok) return null; }
    return Object.keys(out).length ? out : null;
  }
  CW.parseFormula = parseFormula;
  function normEq(e) {
    if (typeof e === 'string') { var sides = e.split(/={1,2}|→|->|—→|＝/); if (sides.length < 2) return null; e = { l: sides[0].split('+'), r: sides[sides.length - 1].split('+') }; }
    if (!e) return null;
    var cl = function (a) { return CW.arr(a).map(function (x) { return CW.str(x).trim().replace(/^\d+(?=[A-Z(])/, ''); }).filter(function (x) { return parseFormula(x); }).slice(0, 5); }, l = cl(e.l || e.left), r = cl(e.r || e.right);
    if (!l.length || !r.length) return null;
    return { l: l, r: r, cond: CW.str(e.cond, 12), note: CW.str(e.note, 300), name: CW.str(e.name, 40) };
  }
  function solveEq(q) {
    var sp = q.l.concat(q.r), n = sp.length, cnt = sp.map(parseFormula), els = {}; cnt.forEach(function (c) { Object.keys(c).forEach(function (k) { els[k] = 1; }); }); els = Object.keys(els);
    var co = [], best = null;
    function ok() { return els.every(function (e) { var s = 0; for (var i = 0; i < n; i++) s += (i < q.l.length ? 1 : -1) * co[i] * (cnt[i][e] || 0); return s === 0; }); }
    function rec(i, max) { if (best) return; if (i === n) { if (ok()) best = co.slice(); return; } for (var v = 1; v <= max; v++) { co[i] = v; rec(i + 1, max); if (best) return; } }
    for (var max = 1; max <= (n > 5 ? 8 : n > 4 ? 10 : 16) && !best; max++) rec(0, max);
    return best;
  }
  CW.def('balance', {
    name: '方程式配平', sub: ['化学'], ico: '配', desc: '调系数，两边的原子个数实时对比',
    ai: '{"eqs":[{"name":"铁丝在氧气中燃烧","l":["Fe","O2"],"r":["Fe3O4"],"cond":"点燃","note":"配平的提示（选填）"}]}（l、r 是反应物和生成物的化学式，不带系数；3–6 个方程式，由易到难；化学式必须正确）',
    fields: [{ k: 'eqs', l: '方程式', t: 'list', row: 'name', add: '加一个方程式', of: [{ k: 'name', l: '名称', t: 'text' }, { k: 'l', l: '反应物（一行一个化学式，不带系数）', t: 'lines' }, { k: 'r', l: '生成物', t: 'lines' }, { k: 'cond', l: '条件', t: 'text', ph: '点燃 / △ / 通电 / 高温 / MnO2' }, { k: 'note', l: '提示', t: 'text' }] }],
    presets: [
      { name: '配平练习（初中）', desc: '铁丝燃烧、电解水、磷燃烧、高锰酸钾制氧气……', title: '化学方程式的配平', p: { eqs: [{ name: '铁丝在氧气中燃烧', l: ['Fe', 'O2'], r: ['Fe3O4'], cond: '点燃', note: '先看氧：右边 4 个氧原子，左边 O₂ 前面配 2；再配铁。' }, { name: '电解水', l: ['H2O'], r: ['H2', 'O2'], cond: '通电', note: '氧原子左边 1 个、右边 2 个，用最小公倍数 2。' }, { name: '红磷燃烧', l: ['P', 'O2'], r: ['P2O5'], cond: '点燃', note: '氧原子 2 和 5 的最小公倍数是 10。' }, { name: '加热高锰酸钾制氧气', l: ['KMnO4'], r: ['K2MnO4', 'MnO2', 'O2'], cond: '△', note: '右边 K₂MnO₄ 里有 2 个钾原子。' }, { name: '实验室制二氧化碳', l: ['CaCO3', 'HCl'], r: ['CaCl2', 'H2O', 'CO2'], cond: '', note: '看氯和氢：右边 2 个氯原子、2 个氢原子。' }, { name: '甲烷燃烧', l: ['CH4', 'O2'], r: ['CO2', 'H2O'], cond: '点燃', note: '先配碳、氢，最后配氧。' }, { name: '一氧化碳还原氧化铁', l: ['Fe2O3', 'CO'], r: ['Fe', 'CO2'], cond: '高温', note: '一个 CO 夺走一个氧原子，Fe₂O₃ 里有 3 个氧原子。' }] } }
    ],
    norm: function (p) { var eqs = CW.arr(p.eqs).map(normEq).filter(Boolean).slice(0, 20); return { eqs: eqs }; },
    mount: function (host, p, env) {
      if (!p.eqs.length) { host.innerHTML = '<div class="cw-empty">还没有方程式</div>'; return; }
      var st = { i: 0, co: [], hint: false };
      var w = el('div', 'cw-bal', '<div class="cw-panel cw-bal-top"></div><div class="cw-bal-mid"><div class="cw-panel cw-bal-vis"><div class="cw-ptitle">微观示意<small>一个圆代表一个原子</small></div><div class="cw-bal-cv"></div></div><div class="cw-panel cw-bal-tbl"></div></div><div class="cw-bal-foot cw-row"></div>', host);
      var top = w.querySelector('.cw-bal-top'), tbl = w.querySelector('.cw-bal-tbl'), cvBox = w.querySelector('.cw-bal-cv'), foot = w.querySelector('.cw-bal-foot');
      var W = 0, H = 0, cv = null;
      function load(i) { st.i = i; var q = p.eqs[i]; st.co = q.l.concat(q.r).map(function () { return 1; }); st.hint = false; draw(); }
      function count() { var q = p.eqs[st.i], sp = q.l.concat(q.r), L = {}, R = {}; sp.forEach(function (f, k) { var c = parseFormula(f), t = k < q.l.length ? L : R; Object.keys(c).forEach(function (e) { t[e] = (t[e] || 0) + c[e] * st.co[k]; }); }); var els = Object.keys(L).concat(Object.keys(R)).filter(function (e, k, a) { return a.indexOf(e) === k; }); return { L: L, R: R, els: els, ok: els.every(function (e) { return (L[e] || 0) === (R[e] || 0); }) }; }
      function gcd(a, b) { return b ? gcd(b, a % b) : a; }
      function draw() {
        var q = p.eqs[st.i], n = count(), g0 = st.co.reduce(gcd), done = n.ok && g0 === 1;
        function sp(f, k) { return '<div class="cw-bal-sp"><div class="cw-bal-co"><button type="button" data-d="-1" data-k="' + k + '">−</button><b class="' + (st.co[k] > 1 ? 'on' : '') + '">' + st.co[k] + '</b><button type="button" data-d="1" data-k="' + k + '">+</button></div><div class="cw-bal-f">' + CW.chemHTML(f) + '</div></div>'; }
        top.innerHTML = '<div class="cw-bal-name">' + (st.i + 1) + ' / ' + p.eqs.length + (q.name ? '　' + E(q.name) : '') + '<span class="cw-tag ' + (done ? 'green' : n.ok ? 'amber' : 'gray') + '">' + (done ? '配平了' : n.ok ? '原子守恒了，但系数还能约分' : '还没配平') + '</span></div><div class="cw-bal-eq">' +
          q.l.map(function (f, k) { return sp(f, k); }).join('<span class="cw-bal-plus">+</span>') + '<div class="cw-bal-arrow' + (done ? ' ok' : '') + '"><small>' + E(q.cond) + '</small><i></i></div>' + q.r.map(function (f, k) { return sp(f, k + q.l.length); }).join('<span class="cw-bal-plus">+</span>') + '</div>' +
          (st.hint && q.note ? '<div class="cw-tip" style="margin-top:14px">' + E(q.note) + '</div>' : '');
        tbl.innerHTML = '<div class="cw-ptitle">原子个数</div><table class="cw-bal-t"><tr><th>元素</th><th>反应前</th><th>反应后</th><th></th></tr>' + n.els.map(function (e) { var a = n.L[e] || 0, b = n.R[e] || 0; return '<tr class="' + (a === b ? 'ok' : 'bad') + '"><td><i style="background:' + elem(e)[0] + '"></i>' + e + '</td><td>' + a + '</td><td>' + b + '</td><td>' + (a === b ? '相等' : a > b ? '左边多 ' + (a - b) : '右边多 ' + (b - a)) + '</td></tr>'; }).join('') + '</table>';
        foot.innerHTML = '';
        CW.btn(foot, '提示', function () { st.hint = !st.hint; draw(); }, st.hint ? 'on' : '');
        CW.btn(foot, '看答案', function () { var a = solveEq(q); if (a) { st.co = a; draw(); } });
        CW.btn(foot, CW.ICO.reset + '<span>重来</span>', function () { load(st.i); });
        el('span', '', '', foot).style.flex = '1';
        CW.btn(foot, '上一个', function () { load(st.i - 1); }, 'sm').disabled = st.i === 0;
        CW.btn(foot, '下一个', function () { load(st.i + 1); }, 'sm' + (done ? ' dark' : '')).disabled = st.i >= p.eqs.length - 1;
        if (cv) cv.paint();
      }
      load(0);
      W = cvBox.clientWidth || 1000; H = cvBox.clientHeight || 300; cv = CW.canvas(cvBox, W, H, env);
      cv.draw = function (g) {
        var q = p.eqs[st.i], sp = q.l.concat(q.r), mols = [], gapX = 0;
        sp.forEach(function (f, k) { var c = parseFormula(f), atoms = []; Object.keys(c).forEach(function (e) { for (var j = 0; j < c[e]; j++) atoms.push(e); }); mols.push({ atoms: atoms, n: st.co[k], side: k < q.l.length ? 0 : 1 }); });
        var half = (W - 110) / 2;
        [0, 1].forEach(function (side) {
          var list = mols.filter(function (m) { return m.side === side; }), x0 = side ? W / 2 + 55 : 0, cells = 0; list.forEach(function (m) { cells += Math.min(m.n, 12) * (Math.ceil(Math.sqrt(m.atoms.length)) + 1.2); });
          var r = CW.clamp(half / Math.max(6, cells) / 1.5, 9, 26), rowH = r * 5.4, dots = [], x = 14, y = 0;
          list.forEach(function (m) {
            var cols = Math.ceil(Math.sqrt(m.atoms.length)), rows = Math.ceil(m.atoms.length / cols), mw = cols * r * 1.6 + r * 1.5;
            for (var k = 0; k < Math.min(m.n, 12); k++) {
              if (x + mw > half) { x = 14; y += rowH; }
              m.atoms.forEach(function (e, j) { dots.push([x + r + (j % cols) * r * 1.6, y + Math.floor(j / cols) * r * 1.5 - (rows - 1) * r * 0.75, e]); });
              x += mw;
            }
            if (m.n > 12) { dots.push([x + 6, y, '…']); x += 30; }
            x += r * 1.8;
          });
          var top = (H - y) / 2, used = dots.reduce(function (mx, d) { return d[1] === dots[dots.length - 1][1] ? mx : mx; }, 0);
          dots.forEach(function (d) { if (d[2] === '…') G.text(g, '…', x0 + d[0], top + d[1] + 6, { size: 24, c: C.ink3 }); else G.dot(g, x0 + d[0], top + d[1], r * (d[2] === 'H' ? 0.72 : 1), elem(d[2])[0], 'rgba(0,0,0,.35)'); });
        });
        G.arrow(g, W / 2 - 30, H / 2, W / 2 + 30, H / 2, { c: '#b0b0ad', w: 3 });
      };
      CW.on(env, top, 'click', function (e) { var b = e.target.closest('button[data-k]'); if (!b) return; var k = +b.getAttribute('data-k'); st.co[k] = CW.clamp(st.co[k] + (+b.getAttribute('data-d')), 1, 20); draw(); });
      cv.paint();
    }
  });

  /* ---------- 虚拟实验：步骤卡 + 操作反馈，做错了有后果 ---------- */
  function beaker(g, x, y, w, h, level, col, t) {
    var ly = y + h - h * level;
    if (level > 0) { g.save(); g.fillStyle = col || '#cfe4fb'; g.beginPath(); g.moveTo(x + 3, ly); for (var i = 0; i <= w - 6; i += 8) g.lineTo(x + 3 + i, ly + Math.sin(i / 20 + (t || 0) * 2) * 1.6); g.lineTo(x + w - 3, y + h - 8); g.quadraticCurveTo(x + w - 3, y + h - 3, x + w - 10, y + h - 3); g.lineTo(x + 10, y + h - 3); g.quadraticCurveTo(x + 3, y + h - 3, x + 3, y + h - 8); g.closePath(); g.fill(); g.restore(); }
    g.save(); g.strokeStyle = '#6d7a8c'; g.lineWidth = 4; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x - 6, y); g.lineTo(x, y + 6); g.lineTo(x, y + h - 10); g.quadraticCurveTo(x, y + h, x + 10, y + h); g.lineTo(x + w - 10, y + h); g.quadraticCurveTo(x + w, y + h, x + w, y + h - 10); g.lineTo(x + w, y); g.stroke(); g.lineWidth = 1.5; g.strokeStyle = '#a9b4c4'; for (var k = 1; k < 5; k++) { g.beginPath(); g.moveTo(x + w - 22, y + h * k / 5); g.lineTo(x + w - 6, y + h * k / 5); g.stroke(); } g.restore();
    return ly;
  }
  function flame(g, x, y, s, t) { var f = 1 + Math.sin(t * 13) * 0.08; g.save(); g.translate(x, y); g.scale(s, s * f); g.fillStyle = '#f2994a'; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-18, -14, -12, -40, 0, -62); g.bezierCurveTo(12, -40, 18, -14, 0, 0); g.fill(); g.fillStyle = '#f9d65c'; g.beginPath(); g.moveTo(0, -2); g.bezierCurveTo(-9, -12, -6, -26, 0, -40); g.bezierCurveTo(6, -26, 9, -12, 0, -2); g.fill(); g.restore(); }
  function bubbles(g, x, y, w, h, t, n, c) { g.save(); g.strokeStyle = c || 'rgba(255,255,255,.95)'; g.lineWidth = 2; for (var i = 0; i < n; i++) { var ph = (t * (0.6 + (i * 37 % 10) / 14) + i * 0.37) % 1, bx = x + ((i * 53) % 100) / 100 * w + Math.sin(t * 3 + i) * 4, by = y + h - ph * h, r = 3 + (i * 17 % 5); g.globalAlpha = 1 - ph * 0.6; g.beginPath(); g.arc(bx, by, r, 0, 6.2832); g.stroke(); } g.restore(); }
  function smoke(g, x, y, t, c) { g.save(); for (var i = 0; i < 9; i++) { var ph = (t * 0.5 + i / 9) % 1; g.globalAlpha = (1 - ph) * 0.5; g.fillStyle = c || '#9a9a97'; g.beginPath(); g.arc(x + Math.sin(i * 2.1 + t) * 26 * ph, y - ph * 150, 14 + ph * 34, 0, 6.2832); g.fill(); } g.restore(); }
  function boom(g, x, y, t) { var k = CW.clamp(t / 0.9, 0, 1); g.save(); g.globalAlpha = 1 - k; for (var i = 0; i < 14; i++) { var a = i / 14 * 6.2832, r1 = 20 + k * 60, r2 = 60 + k * 230 * (i % 2 ? 1 : 0.7); g.strokeStyle = i % 2 ? '#f2994a' : '#e5483b'; g.lineWidth = 9 * (1 - k) + 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); g.lineTo(x + Math.cos(a) * r2, y + Math.sin(a) * r2); g.stroke(); } g.fillStyle = '#f9d65c'; g.beginPath(); g.arc(x, y, 30 + k * 90, 0, 6.2832); g.fill(); g.restore(); }
  function splash(g, x, y, t, c) { g.save(); g.fillStyle = c || '#9cc7f5'; for (var i = 0; i < 16; i++) { var a = -Math.PI * (0.12 + 0.76 * i / 15), v = 190 + (i * 53 % 90), tt = (t + i * 0.07) % 1.1, px = x + Math.cos(a) * v * tt, py = y + Math.sin(a) * v * tt + 300 * tt * tt; g.globalAlpha = CW.clamp(1.1 - tt, 0, 1); g.beginPath(); g.arc(px, py, 6 + (i % 3) * 2, 0, 6.2832); g.fill(); } g.restore(); }
  function tag(g, s, x, y, c) { G.text(g, s, x, y, { size: 18, bold: 1, c: c || C.ink2, align: 'center', bg: 'rgba(255,255,255,.92)' }); }
  function stand(g, x, y, h) { g.save(); g.fillStyle = '#8b96a8'; g.fillRect(x - 60, y, 120, 10); g.fillRect(x - 5, y - h, 10, h); g.restore(); }
  function lamp(g, x, y, on, t) { g.save(); g.fillStyle = '#d9e6f7'; g.strokeStyle = '#6d7a8c'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 46, y); g.quadraticCurveTo(x - 54, y - 40, x - 14, y - 50); g.lineTo(x + 14, y - 50); g.quadraticCurveTo(x + 54, y - 40, x + 46, y); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#b08968'; g.fillRect(x - 12, y - 64, 24, 14); g.fillStyle = '#eee'; g.fillRect(x - 3, y - 76, 6, 12); g.restore(); if (on) flame(g, x, y - 74, 0.9, t); }
  var EXP = {};
  EXP.na = {
    name: '钠与水的反应', goal: '观察钠与水反应的现象，认识钠的性质', eq: '2Na + 2H₂O = 2NaOH + H₂↑',
    phen: [['浮', '钠浮在水面上：密度比水小'], ['熔', '熔成一个闪亮的小球：反应放热，钠的熔点低'], ['游', '小球在水面上四处游动：有气体生成'], ['响', '发出「嘶嘶」的响声：反应剧烈'], ['红', '滴有酚酞的溶液变红：生成了碱（NaOH）']],
    steps: [
      { ask: '钠保存在煤油里。怎么把它取出来？', opts: [{ t: '用镊子夹出一小块，用滤纸吸干表面的煤油', ok: 1, say: '对。钠很活泼，不能用手碰；表面的煤油要吸干，不然会影响观察。', set: { got: 1 } }, { t: '直接用手拿，快一点就行', fx: 'burn', say: '手上有汗（水）。钠遇水放热并生成有强腐蚀性的氢氧化钠，会灼伤皮肤。' }, { t: '用药匙舀一勺', fx: 'no', say: '块状固体用镊子取。钠是一整块，还要拿出来切，药匙不合适。' }] },
      { ask: '取多大一块？剩下的钠怎么办？', opts: [{ t: '在玻璃片上切下绿豆大小的一块，剩下的放回原试剂瓶', ok: 1, say: '对。钠是少数「用剩了要放回原瓶」的药品：随便丢弃很危险。', set: { cut: 1 } }, { t: '切蚕豆那么大的一块，现象更明显', fx: 'boom', say: '钠块太大，反应放出的热来不及散开，生成的氢气可能被点燃甚至爆炸。' }, { t: '切绿豆大小的一块，剩下的扔进废液缸', fx: 'fire', say: '废液缸里有水。剩下的钠遇水剧烈反应，可能起火。要放回原试剂瓶。' }] },
      { ask: '烧杯里怎么准备？', opts: [{ t: '加半杯水，滴入几滴酚酞溶液', ok: 1, say: '对。水不要太满；酚酞用来检验有没有碱生成。', set: { water: 1 } }, { t: '把水加满，反应更充分', fx: 'splash', say: '水太满，反应时液体容易溅出来，溅出的是碱液。' }, { t: '改用试管装水，省药品', fx: 'boom', say: '试管口小，热量和氢气都聚在里面，容易发生爆炸或液体喷出。要用烧杯。' }] },
      { ask: '把钠投进水里，怎么观察？', opts: [{ t: '投入后立即盖上玻璃片（或隔开一段距离）观察', ok: 1, say: '对。现在看看发生了什么。', set: { react: 1 } }, { t: '把脸凑到烧杯口上方，看得清楚', fx: 'splash', say: '反应剧烈，可能有碱液溅出来伤到眼睛。任何实验都不要把脸凑到容器口上方。' }] }
    ],
    draw: function (g, st, W, H, t) {
      var bx = W / 2 - 150, by = H - 330, bw = 300, bh = 250, k = st.react ? CW.clamp((t - st.t0) / 6, 0, 1) : 0, red = Math.round(k * 255);
      var col = st.water ? (st.react ? 'rgb(' + (207 + (255 - 207) * k) + ',' + (228 - 110 * k) + ',' + (251 - 70 * k) + ')' : '#cfe4fb') : null;
      G.ground(g, 30, W - 30, by + bh + 4);
      var ly = beaker(g, bx, by, bw, bh, st.water ? 0.5 : 0, col, t);
      if (st.water && !st.react) tag(g, '水 + 酚酞', W / 2, by + bh - 40, '#5c7896');
      if (!st.react) {
        var nx = W / 2 - 230, ny = by + 60; g.save(); g.fillStyle = '#e6d7b8'; g.strokeStyle = '#6d7a8c'; g.lineWidth = 3; G.rr(g, nx - 50, ny, 100, 130, 10); g.fill(); g.stroke(); g.fillStyle = '#d6c08a'; g.fillRect(nx - 44, ny + 50, 88, 74); g.fillStyle = '#b8bcc4'; G.rr(g, nx - 30, ny + 70, 60, 36, 6); g.fill(); g.restore(); tag(g, '钠（保存在煤油中）', nx, ny + 160);
        if (st.got) { var px = W / 2 + 220, py = by + 120; g.save(); g.fillStyle = '#eef1f5'; g.strokeStyle = '#8b96a8'; g.lineWidth = 2; G.rr(g, px - 70, py, 140, 14, 4); g.fill(); g.stroke(); g.fillStyle = '#c9ccd3'; if (st.cut) { G.rr(g, px - 10, py - 14, 20, 14, 4); g.fill(); } else { G.rr(g, px - 34, py - 30, 68, 30, 6); g.fill(); } g.restore(); tag(g, st.cut ? '绿豆大小的钠' : '吸干煤油的钠', px, py + 44); }
      } else {
        var tt = t - st.t0, sx = W / 2 + Math.sin(tt * 2.3) * 90 + Math.sin(tt * 5.1) * 26, sy = ly - 4 + Math.sin(tt * 9) * 1.5, r = Math.max(0, 13 * (1 - tt / 9));
        if (r > 0.5) { bubbles(g, sx - 20, ly - 30, 40, 30, t * 2.4, 5, 'rgba(120,150,190,.8)'); var gr = g.createRadialGradient(sx - 4, sy - 4, 1, sx, sy, r); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#a9adb6'); g.fillStyle = gr; g.beginPath(); g.arc(sx, sy, r, 0, 6.2832); g.fill(); g.save(); g.strokeStyle = '#8b96a8'; g.lineWidth = 2; for (var i = 0; i < 3; i++) { g.beginPath(); g.arc(sx + 26 + i * 9, sy - 26 - i * 5, 5, 0.3, 2.2); g.stroke(); } g.restore(); }
        else tag(g, '钠反应完了，溶液变成红色', W / 2, by - 24, C.red);
        g.save(); g.fillStyle = '#eef1f5'; g.strokeStyle = '#8b96a8'; g.lineWidth = 2; G.rr(g, bx - 20, by - 16, bw + 40, 12, 4); g.fill(); g.stroke(); g.restore();
      }
    }
  };
  EXP.h2so4 = {
    name: '浓硫酸的稀释', goal: '学会正确稀释浓硫酸，知道操作错了会有什么后果', eq: '浓硫酸溶于水放出大量的热',
    phen: [['热', '烧杯壁发烫：浓硫酸溶于水放出大量的热'], ['序', '顺序不能反：酸入水，沿器壁，慢慢倒，不断搅']],
    steps: [
      { ask: '在什么容器里稀释？', opts: [{ t: '烧杯，再拿一根玻璃棒', ok: 1, say: '对。烧杯口大、散热快，适合稀释和溶解。', set: { cup: 1 } }, { t: '量筒，稀释完正好读体积', fx: 'crack', say: '量筒只能量体积，不能在里面稀释或反应：稀释放出的热会让量筒炸裂，刻度也会不准。' }] },
      { ask: '浓硫酸和水，谁倒进谁里面？', opts: [{ t: '把浓硫酸沿烧杯壁慢慢倒进水里', ok: 1, say: '对：酸入水。浓硫酸密度大，会沉到水下，热量被大量的水吸收。', set: { pour: 1 } }, { t: '把水倒进浓硫酸里', fx: 'splash', fxc: '#e9d27a', say: '水的密度小，会浮在浓硫酸上面；溶解放出的热让水立刻沸腾，带着酸液向四周飞溅，非常危险。' }] },
      { ask: '一边倒，一边还要做什么？', opts: [{ t: '用玻璃棒不断搅拌', ok: 1, say: '对。搅拌让热量及时散开，防止局部过热。', set: { stir: 1 } }, { t: '什么都不用做，等它自己混匀', fx: 'smoke', say: '不搅拌，热量集中在局部，液体可能暴沸飞溅。' }, { t: '用温度计搅拌，顺便量温度', fx: 'crack', say: '温度计的玻璃泡很薄，不能当搅拌棒用，容易碰破。' }] },
      { ask: '万一有浓硫酸沾到皮肤上，怎么处理？', opts: [{ t: '立即用大量水冲洗，再涂上 3%～5% 的碳酸氢钠溶液', ok: 1, say: '对。先用大量的水冲走并稀释，再用弱碱性的碳酸氢钠溶液中和残留的酸。', set: { done: 1 } }, { t: '涂氢氧化钠溶液中和', fx: 'burn', say: '氢氧化钠也有强腐蚀性，会造成二次伤害。' }, { t: '用干布擦掉就行', fx: 'burn', say: '擦不干净，残留的浓硫酸会继续腐蚀皮肤。要用大量的水冲。' }] }
    ],
    draw: function (g, st, W, H, t) {
      var bx = W / 2 - 140, by = H - 310, bw = 280, bh = 230, k = st.pour ? CW.clamp((t - st.t0) / 5, 0, 1) : 0;
      G.ground(g, 30, W - 30, by + bh + 4);
      if (st.cup) { var ly = beaker(g, bx, by, bw, bh, 0.42 + 0.2 * k, st.pour ? 'rgb(' + Math.round(207 + 20 * k) + ',' + Math.round(228 - 6 * k) + ',' + Math.round(251 - 50 * k) + ')' : '#cfe4fb', t); tag(g, st.pour ? '稀硫酸' : '水', W / 2, by + bh - 36, '#5c7896');
        if (st.stir) { var rx = W / 2 + 40 + Math.sin(t * 5) * 36; g.save(); g.strokeStyle = '#9fb3c8'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(rx + 70, by - 80); g.lineTo(rx - 10, by + bh - 30); g.stroke(); g.restore(); }
        if (st.pour && k < 1) { g.save(); g.strokeStyle = '#d9c36a'; g.lineWidth = 6; g.beginPath(); g.moveTo(bx + 30, by - 70); g.quadraticCurveTo(bx + 12, by - 10, bx + 10, ly); g.stroke(); g.restore(); }
        if (st.pour) { var th = 20 + 55 * k; g.save(); g.fillStyle = '#fff'; g.strokeStyle = '#8b96a8'; g.lineWidth = 2; G.rr(g, bx + bw + 40, by + 10, 22, 190, 11); g.fill(); g.stroke(); g.fillStyle = C.red; G.rr(g, bx + bw + 46, by + 194 - th * 2.2, 10, th * 2.2, 5); g.fill(); g.restore(); tag(g, Math.round(th) + ' ℃', bx + bw + 51, by - 6, C.red); }
      }
      var ox = W / 2 - 250, oy = by + 40; g.save(); g.fillStyle = '#efe2a8'; g.strokeStyle = '#6d7a8c'; g.lineWidth = 3; G.rr(g, ox - 44, oy + 30, 88, 150, 12); g.fill(); g.stroke(); g.fillStyle = '#6d7a8c'; g.fillRect(ox - 16, oy, 32, 34); g.restore(); tag(g, '浓硫酸', ox, oy + 212, '#8a6d1b');
    }
  };
  EXP.o2 = {
    name: '加热高锰酸钾制取氧气', goal: '掌握实验室制取氧气的操作顺序，知道每一步为什么这样做', eq: '2KMnO₄ =△= K₂MnO₄ + MnO₂ + O₂↑',
    phen: [['查', '先检查装置的气密性'], ['装', '装药品，试管口放一团棉花'], ['定', '固定试管，试管口略向下倾斜'], ['点', '先预热，再对准药品加热'], ['收', '气泡连续、均匀冒出时再收集'], ['离、熄', '先把导管移出水面，再熄灭酒精灯']],
    steps: [
      { ask: '装置连好了。第一步做什么？', opts: [{ t: '检查装置的气密性', ok: 1, say: '对。漏气的话收集不到气体，药品也白费了。', set: { tight: 1 } }, { t: '先把高锰酸钾装进试管', fx: 'no', say: '如果装好药品才发现漏气，就得全部拆掉重来。先查气密性，再装药品。' }] },
      { ask: '往试管里装高锰酸钾，还要注意什么？', opts: [{ t: '在试管口放一团棉花', ok: 1, say: '对。棉花挡住高锰酸钾粉末，不让它进入导管。', set: { cotton: 1 } }, { t: '不用放东西，直接塞上塞子', fx: 'purple', say: '加热时高锰酸钾粉末会被气流带进导管，堵住导管，水槽里的水也会变成紫红色。' }] },
      { ask: '把试管固定在铁架台上，试管口朝哪边？', opts: [{ t: '试管口略向下倾斜', ok: 1, say: '对。药品受热会放出水蒸气，在管口冷凝成水；管口向下，水就流不回热的试管底。', set: { tilt: 1 } }, { t: '试管口向上倾斜，药品不容易掉出来', fx: 'crack', say: '冷凝水会倒流回灼热的试管底部，试管骤冷炸裂。' }] },
      { ask: '点燃酒精灯以后，怎么加热？', opts: [{ t: '先让火焰在试管下方来回移动预热，再对准药品加热', ok: 1, say: '对。先预热，让试管均匀受热。', set: { heat: 1 } }, { t: '直接对准放药品的地方加热', fx: 'crack', say: '试管受热不均匀，容易炸裂。' }] },
      { ask: '导管口开始冒气泡了，什么时候开始收集？', opts: [{ t: '等气泡连续、均匀地冒出时再收集', ok: 1, say: '对。刚开始冒出的是装置里原有的空气。', set: { collect: 1 } }, { t: '一有气泡就马上收集', fx: 'no', say: '刚开始排出的是试管里的空气，这样收集到的氧气不纯。' }] },
      { ask: '氧气收集满了，实验结束。先做什么？', opts: [{ t: '先把导管移出水面，再熄灭酒精灯', ok: 1, say: '对：先撤导管，后熄灯。', set: { end: 1 } }, { t: '先熄灭酒精灯，再把导管拿出来', fx: 'crack', say: '试管里温度降低、气压减小，水槽里的水被倒吸进热的试管，试管炸裂。' }] }
    ],
    draw: function (g, st, W, H, t) {
      var gy = H - 70, tx = 250, ty = gy - 250, ang = st.tilt ? 0.12 : -0.02;
      G.ground(g, 30, W - 30, gy + 4);
      stand(g, tx - 150, gy - 6, 330); g.save(); g.fillStyle = '#8b96a8'; g.fillRect(tx - 150, ty - 6, 120, 10); g.restore();
      lamp(g, tx - 20, gy, !!st.heat && !st.end, t);
      /* 试管 */
      g.save(); g.translate(tx - 90, ty); g.rotate(ang);
      g.fillStyle = 'rgba(207,228,251,.35)'; g.strokeStyle = '#6d7a8c'; g.lineWidth = 3.5; g.beginPath(); g.moveTo(230, -22); g.lineTo(20, -22); g.quadraticCurveTo(-6, -22, -6, 0); g.quadraticCurveTo(-6, 22, 20, 22); g.lineTo(230, 22); g.stroke(); g.fill();
      g.fillStyle = '#5b2a6e'; g.beginPath(); g.ellipse(46, 12, 44, 9, 0, 0, 6.2832); g.fill();
      if (st.cotton) { g.fillStyle = '#f4f4f1'; g.strokeStyle = '#c9c8c2'; g.lineWidth = 1.5; g.beginPath(); g.arc(196, 0, 17, 0, 6.2832); g.fill(); g.stroke(); }
      g.fillStyle = '#b08968'; G.rr(g, 226, -27, 22, 54, 6); g.fill();
      g.restore();
      var ex = tx - 90 + Math.cos(ang) * 248, ey = ty + Math.sin(ang) * 248;
      var ww = 270, wx = W - ww - 16, wy = gy - 150, wh = 150, inW = st.end ? false : true;
      /* 水槽、集气瓶 */
      g.save(); g.fillStyle = '#cfe4fb'; g.fillRect(wx + 3, wy + 40, ww - 6, wh - 43); g.strokeStyle = '#6d7a8c'; g.lineWidth = 4; g.beginPath(); g.moveTo(wx, wy); g.lineTo(wx, wy + wh); g.lineTo(wx + ww, wy + wh); g.lineTo(wx + ww, wy); g.stroke(); g.restore();
      var jx = wx + 160, jy = wy - 96, fill = st.collect ? CW.clamp((t - st.t0) / 7, 0, 1) : 0;
      g.save(); g.fillStyle = '#cfe4fb'; g.fillRect(jx + 2, jy + 4 + 186 * fill, 76, 186 * (1 - fill) + 40); g.strokeStyle = '#6d7a8c'; g.lineWidth = 3.5; g.beginPath(); g.moveTo(jx, jy + 232); g.lineTo(jx, jy + 10); g.quadraticCurveTo(jx, jy, jx + 10, jy); g.lineTo(jx + 70, jy); g.quadraticCurveTo(jx + 80, jy, jx + 80, jy + 10); g.lineTo(jx + 80, jy + 232); g.stroke(); g.restore();
      if (fill > 0.02) tag(g, 'O₂', jx + 40, jy + 50, C.blue);
      /* 导管 */
      var dx = inW ? jx + 40 : wx - 40, dy = inW ? wy + wh - 30 : wy - 30;
      g.save(); g.strokeStyle = '#8fa3b8'; g.lineWidth = 7; g.lineJoin = 'round'; g.lineCap = 'round'; g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex + 34, ey); g.lineTo(ex + 34, ey - 46); if (inW) { g.lineTo(wx + 50, ey - 46); g.lineTo(wx + 50, wy + wh - 30); g.lineTo(dx, dy); g.lineTo(dx, dy - 16); } else { g.lineTo(wx - 30, ey - 46); g.lineTo(wx - 30, wy + 30); } g.stroke(); g.restore();
      if (st.heat && inW) bubbles(g, dx - 16, wy + 44, 32, wh - 90, t * (st.collect ? 1.6 : 0.7), st.collect ? 7 : 3);
      if (st.tight && !st.cotton) tag(g, '气密性良好', tx + 30, ty - 60, C.green);
      if (st.end) tag(g, '导管已移出水面，酒精灯已熄灭', W / 2, 44, C.green);
    }
  };
  CW.EXP = EXP;
  function normExp(p) {
    if (EXP[p.exp]) return { exp: p.exp };
    var steps = CW.arr(p.steps).map(function (s) { var opts = CW.arr(s && s.opts).map(function (o) { return { t: CW.str(o && o.t, 200), ok: !!(o && (o.ok === true || o.ok === 1 || o.ok === 'true')), say: CW.str(o && o.say, 400), fx: /^(boom|fire|splash|smoke|crack|burn|purple|no)$/.test(o && o.fx) ? o.fx : 'no' }; }).filter(function (o) { return o.t; }).slice(0, 4); return { ask: CW.str(s && s.ask, 300), opts: opts }; }).filter(function (s) { return s.ask && s.opts.some(function (o) { return o.ok; }) && s.opts.length > 1; }).slice(0, 10);
    if (!steps.length) return { exp: 'na' };
    return { exp: 'custom', name: CW.str(p.name, 40) || '实验', goal: CW.str(p.goal, 200), eq: CW.str(p.eq, 120), phen: CW.arr(p.phen).map(function (x) { return Array.isArray(x) ? [CW.str(x[0], 6), CW.str(x[1], 120)] : ['', CW.str(x, 120)]; }).filter(function (x) { return x[1]; }).slice(0, 8), steps: steps, scene: /^(beaker|tube|flask)$/.test(p.scene) ? p.scene : 'beaker', liquid: /^#[0-9a-f]{6}$/i.test(p.liquid) ? p.liquid : '#cfe4fb' };
  }
  CW.def('lab', {
    name: '虚拟实验', sub: ['化学'], ico: '验', desc: '一步一步选操作，做错了看后果：危险的实验也能「做」',
    ai: '{"exp":"custom","name":"实验名称","goal":"实验目的","scene":"beaker","liquid":"#cfe4fb","steps":[{"ask":"这一步该怎么做？","opts":[{"t":"正确的操作","ok":true,"say":"为什么对"},{"t":"常见的错误操作","ok":false,"say":"会有什么后果、为什么","fx":"splash"}]}],"phen":[["现象关键字","现象和解释"]],"eq":"化学方程式"}（内置的实验直接写 {"exp":"na"} 钠与水的反应、{"exp":"h2so4"} 浓硫酸的稀释、{"exp":"o2"} 加热高锰酸钾制氧气；自己编的写 exp:"custom"：scene 选 beaker 烧杯 / tube 试管 / flask 锥形瓶；每一步 2–3 个选项，只有一个 ok:true；错误选项的 fx 从 boom 爆炸 / fire 起火 / splash 液体飞溅 / smoke 冒烟 / crack 仪器炸裂 / burn 灼伤 / no 没有明显现象 里选；4–6 步；操作和后果必须符合教材和实验室安全规范）',
    fields: [{ k: 'exp', l: '哪个实验', t: 'sel', opts: [['na', '钠与水的反应'], ['h2so4', '浓硫酸的稀释'], ['o2', '加热高锰酸钾制氧气'], ['custom', '自己编的实验']] }, { k: 'name', l: '实验名称（自己编的才用填，下同）', t: 'text' }, { k: 'goal', l: '实验目的', t: 'text' }, { k: 'scene', l: '画面上的仪器', t: 'sel', opts: [['beaker', '烧杯'], ['tube', '试管'], ['flask', '锥形瓶']] },
      { k: 'steps', l: '步骤', t: 'list', row: 'ask', add: '加一步', of: [{ k: 'ask', l: '这一步的问题', t: 'text' }, { k: 'opts', l: '选项', t: 'list', row: 't', add: '加一个选项', of: [{ k: 't', l: '操作', t: 'text' }, { k: 'ok', l: '这是正确的操作', t: 'bool' }, { k: 'say', l: '反馈（为什么对 / 会有什么后果）', t: 'area', rows: 2 }, { k: 'fx', l: '做错的后果', t: 'sel', opts: [['no', '没有明显现象'], ['boom', '爆炸'], ['fire', '起火'], ['splash', '液体飞溅'], ['smoke', '冒烟'], ['crack', '仪器炸裂'], ['burn', '灼伤']] }] }] },
      { k: 'eq', l: '化学方程式', t: 'text' }],
    presets: [
      { name: '钠与水的反应', desc: '浮、熔、游、响、红；钠取多了会怎样', title: '钠与水的反应', p: { exp: 'na' } },
      { name: '浓硫酸的稀释', desc: '酸入水还是水入酸', title: '浓硫酸的稀释', p: { exp: 'h2so4' } },
      { name: '加热高锰酸钾制氧气', desc: '查、装、定、点、收、离、熄', title: '实验室制取氧气', p: { exp: 'o2' } }
    ],
    norm: normExp,
    mount: function (host, p, env) {
      var X = p.exp === 'custom' ? p : EXP[p.exp], L = CW.lab(host, { left: 330, right: 410 });
      var pS = CW.panel(L.left, X.name, 'cw-fill cw-scroll'), pM = CW.panel(L.mid, ''), pA = CW.panel(L.right, '这一步', 'cw-fill cw-scroll');
      pM.parentNode.style.padding = '12px';
      var W = pM.clientWidth || 640, H = pM.clientHeight || 760, cv = CW.canvas(pM, W, H, env);
      var st = { t0: 0 }, S = { i: 0, fx: null, fxT: 0, fb: null, t: 0, order: [], wrong: 0 };
      function shuffle(n) { var a = []; for (var i = 0; i < n; i++) a.push(i); for (i = n - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
      function reset() { st = { t0: 0 }; S.i = 0; S.fx = null; S.fb = null; S.wrong = 0; S.order = X.steps.map(function (s) { return shuffle(s.opts.length); }); draw(); }
      function draw() {
        pS.innerHTML = (X.goal ? '<div class="cw-lab-goal">' + E(X.goal) + '</div>' : '') + X.steps.map(function (s, i) { var done = i < S.i, cur = i === S.i, ok = s.opts.filter(function (o) { return o.ok; })[0]; return '<div class="cw-lab-step' + (done ? ' done' : cur ? ' cur' : '') + '"><i>' + (done ? CW.ICO.check : i + 1) + '</i><div>' + (done ? E(ok.t) : cur ? E(s.ask) : '第 ' + (i + 1) + ' 步') + '</div></div>'; }).join('');
        var s = X.steps[S.i];
        if (!s) {
          pA.parentNode.querySelector('.cw-ptitle').textContent = '实验完成';
          pA.innerHTML = '<div class="cw-tip ok" style="font-size:19px"><b>全部做对了' + (S.wrong ? '，中间错了 ' + S.wrong + ' 次' : '，一次都没错') + '</b></div>' + (X.phen && X.phen.length ? '<div class="cw-lab-phen">' + X.phen.map(function (x) { return '<div>' + (x[0] ? '<b>' + E(x[0]) + '</b>' : '') + '<span>' + E(x[1]) + '</span></div>'; }).join('') + '</div>' : '') + (X.eq ? '<div class="cw-lab-eq">' + E(X.eq) + '</div>' : '') + '<div class="cw-row" style="margin-top:14px"></div>';
          CW.btn(pA.lastChild, CW.ICO.reset + '<span>再做一遍</span>', reset);
          return;
        }
        pA.parentNode.querySelector('.cw-ptitle').textContent = '第 ' + (S.i + 1) + ' 步 / 共 ' + X.steps.length + ' 步';
        pA.innerHTML = '<div class="cw-lab-ask">' + E(s.ask) + '</div><div class="cw-lab-opts">' + S.order[S.i].map(function (k) { var o = s.opts[k], cls = S.fb && S.fb.k === k ? (o.ok ? ' ok' : ' bad') : ''; return '<button type="button" class="cw-lab-opt' + cls + '" data-k="' + k + '"' + (S.fb && S.fb.ok ? ' disabled' : '') + '>' + E(o.t) + '</button>'; }).join('') + '</div>' +
          (S.fb ? '<div class="cw-tip ' + (S.fb.ok ? 'ok' : 'bad') + '" style="margin-top:12px;font-size:18px"><b>' + (S.fb.ok ? '做对了' : '这样做有危险') + '</b><br>' + E(S.fb.say) + '</div>' + (S.fb.ok ? '<div class="cw-row" style="margin-top:12px"><button type="button" class="cw-btn pri" data-a="next">' + (S.i < X.steps.length - 1 ? '下一步' : '看实验现象') + '</button></div>' : '') : '');
      }
      CW.on(env, pA, 'click', function (e) {
        var b = e.target.closest('.cw-lab-opt'), s = X.steps[S.i];
        if (b && s && !(S.fb && S.fb.ok)) { var k = +b.getAttribute('data-k'), o = s.opts[k]; S.fb = { k: k, ok: o.ok, say: o.say || (o.ok ? '对。' : '这样做不对。') }; if (o.ok) { if (o.set) Object.keys(o.set).forEach(function (q) { st[q] = o.set[q]; }); st.t0 = S.t; S.fx = null; } else { S.wrong++; S.fx = o.fx || 'no'; S.fxc = o.fxc; S.fxT = S.t; if (S.fx !== 'no') { cv.el.style.animation = 'none'; void cv.el.offsetWidth; cv.el.style.animation = 'cwShake .5s'; } } draw(); return; }
        if (e.target.closest('[data-a=next]')) { S.i++; S.fb = null; S.fx = null; draw(); }
      });
      cv.draw = function (g) {
        g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
        var H0 = H; H = Math.round(Math.min(H0, 620 + (H0 - 620) * 0.45));
        if (X.draw) X.draw(g, st, W, H, S.t);
        else { var bx = W / 2 - 130, by = H - 320, lv = 0.3 + 0.3 * S.i / X.steps.length; G.ground(g, 30, W - 30, by + 244); if (X.scene === 'tube') { g.save(); g.fillStyle = X.liquid; G.rr(g, W / 2 - 26, by + 240 - 200 * lv, 52, 200 * lv, 20); g.fill(); g.strokeStyle = '#6d7a8c'; g.lineWidth = 4; g.beginPath(); g.moveTo(W / 2 - 30, by - 40); g.lineTo(W / 2 - 30, by + 214); g.quadraticCurveTo(W / 2 - 30, by + 244, W / 2, by + 244); g.quadraticCurveTo(W / 2 + 30, by + 244, W / 2 + 30, by + 214); g.lineTo(W / 2 + 30, by - 40); g.stroke(); g.restore(); } else if (X.scene === 'flask') { g.save(); g.fillStyle = X.liquid; g.beginPath(); g.moveTo(W / 2 - 110 * (0.4 + lv * 0.6), by + 240 - 150 * lv); g.lineTo(W / 2 + 110 * (0.4 + lv * 0.6), by + 240 - 150 * lv); g.lineTo(W / 2 + 126, by + 238); g.lineTo(W / 2 - 126, by + 238); g.closePath(); g.fill(); g.strokeStyle = '#6d7a8c'; g.lineWidth = 4; g.lineJoin = 'round'; g.beginPath(); g.moveTo(W / 2 - 28, by - 30); g.lineTo(W / 2 - 28, by + 50); g.lineTo(W / 2 - 130, by + 240); g.lineTo(W / 2 + 130, by + 240); g.lineTo(W / 2 + 28, by + 50); g.lineTo(W / 2 + 28, by - 30); g.stroke(); g.restore(); } else beaker(g, bx, by, 260, 240, lv, X.liquid, S.t); if (S.fb && S.fb.ok) bubbles(g, W / 2 - 60, by + 100, 120, 130, S.t, 6); }
        if (S.fx && S.fx !== 'no') { var ft = S.t - S.fxT, fx = W / 2, fy = H - 240;
          if (S.fx === 'boom') { if (ft < 0.9) boom(g, fx, fy, ft); smoke(g, fx, fy, S.t, '#7a7a77'); }
          else if (S.fx === 'fire') { flame(g, fx, fy + 40, 2.4, S.t); flame(g, fx - 50, fy + 50, 1.6, S.t + 0.3); flame(g, fx + 54, fy + 50, 1.7, S.t + 0.6); smoke(g, fx, fy - 80, S.t); }
          else if (S.fx === 'splash') splash(g, fx, fy, ft, S.fxc);
          else if (S.fx === 'smoke') smoke(g, fx, fy, S.t);
          else if (S.fx === 'purple') { g.save(); g.globalAlpha = CW.clamp(ft / 1.5, 0, 0.55); g.fillStyle = '#b05ac8'; g.fillRect(W - 283, H - 180, 264, 107); g.restore(); }
          else if (S.fx === 'crack') { g.save(); g.strokeStyle = C.red; g.lineWidth = 4; g.lineJoin = 'bevel'; var k = CW.clamp(ft / 0.4, 0, 1); g.beginPath(); [[0, -90], [-26, -40], [8, -18], [-20, 30], [14, 54], [-6, 100]].forEach(function (q, i) { if (i / 5 > k) return; if (i) g.lineTo(fx + q[0], fy + q[1]); else g.moveTo(fx + q[0], fy + q[1]); }); g.stroke(); g.restore(); }
          else if (S.fx === 'burn') { g.save(); g.globalAlpha = 0.5 + Math.sin(S.t * 8) * 0.2; g.fillStyle = C.red; g.beginPath(); g.arc(fx, fy, 60, 0, 6.2832); g.fill(); g.restore(); smoke(g, fx, fy - 40, S.t, '#c98a8a'); }
          G.text(g, { boom: '爆炸！', fire: '起火了！', splash: '液体飞溅！', smoke: '冒烟了', crack: '仪器炸裂！', burn: '被灼伤！', purple: '水槽里的水变成了紫红色' }[S.fx] || '', W / 2, 52, { size: 30, bold: 1, c: C.red, align: 'center', halo: 1 });
        }
        if (X.phen && st.react && X === EXP.na) { var tt = S.t - st.t0; X.phen.forEach(function (x, i) { if (tt > 0.6 + i * 1.1) G.text(g, x[0], 40 + i * 56, 60, { size: 34, bold: 1, c: i === 4 ? C.red : C.blue, font: CW.KAI }); }); }
      };
      reset();
      CW.loop(env, function (dt) { S.t += dt; cv.paint(); }, true);
    }
  });

  CW.css = CW.css.concat([
    '.cw-mol-n{font-size:28px;font-weight:800;display:flex;align-items:baseline;gap:14px;margin-bottom:8px}.cw-mol-n span{font-size:24px;font-weight:600;color:#2f7ff0;font-family:Georgia,serif}',
    '.cw-mol-leg{display:flex;flex-wrap:wrap;gap:8px 16px;margin-top:12px;font-size:17px;color:#5c5c5a}.cw-mol-leg span{display:inline-flex;align-items:center;gap:7px;font-family:Georgia,serif}.cw-mol-leg i{width:18px;height:18px;border-radius:50%;box-shadow:0 0 0 1px rgba(0,0,0,.3) inset}',
    '.cw-bal{display:flex;flex-direction:column;gap:16px;height:100%}.cw-bal-top{padding:20px 28px 22px}',
    '.cw-bal-name{font-size:20px;color:#5c5c5a;display:flex;align-items:center;gap:14px;margin-bottom:14px}.cw-bal-name .cw-tag{margin-left:auto}',
    '.cw-bal-eq{display:flex;align-items:flex-end;justify-content:center;gap:14px;flex-wrap:wrap}',
    '.cw-bal-sp{display:flex;align-items:flex-end;gap:10px}.cw-bal-co{display:flex;flex-direction:column;align-items:center;gap:2px}',
    '.cw-stage .cw-bal-co button{width:44px;height:30px;border-radius:9px;background:#f0f0ee;font-size:22px;font-weight:700;line-height:1;color:#5c5c5a}.cw-stage .cw-bal-co button:hover{background:#e4e4e1}',
    '.cw-bal-co b{font-size:50px;line-height:1.1;font-family:Georgia,"Times New Roman",serif;color:#c9c8c2;min-width:44px;text-align:center}.cw-bal-co b.on{color:#2f7ff0}',
    '.cw-bal-f{font-size:54px;font-family:Georgia,"Times New Roman",serif;line-height:1.15;padding-bottom:30px;white-space:nowrap}.cw-bal-f sub{font-size:.58em}',
    '.cw-bal-plus{font-size:42px;color:#9a9a97;padding-bottom:36px}',
    '.cw-bal-arrow{display:flex;flex-direction:column;align-items:center;padding:0 6px 50px;min-width:110px}.cw-bal-arrow small{font-size:19px;color:#e89a0c;height:26px;font-weight:600}.cw-bal-arrow i{display:block;width:100%;height:10px;border-top:3px solid #171717;border-bottom:3px solid #171717}.cw-bal-arrow.ok i{border-color:#1d9a57}',
    '.cw-bal-mid{flex:1;min-height:0;display:grid;grid-template-columns:1fr 460px;gap:16px}.cw-bal-vis{display:flex;flex-direction:column;min-height:0}.cw-bal-cv{flex:1;min-height:0;position:relative;overflow:hidden}.cw-bal-tbl{overflow:auto}',
    '.cw-bal-t{width:100%;border-collapse:collapse;font-size:21px}.cw-bal-t th{font-size:15px;font-weight:500;color:#9a9a97;text-align:left;padding:4px 8px}.cw-bal-t td{padding:9px 8px;border-top:1px solid #f0f0ee;font-variant-numeric:tabular-nums}.cw-bal-t td:first-child{font-family:Georgia,serif;font-weight:700}.cw-bal-t td i{display:inline-block;width:16px;height:16px;border-radius:50%;margin-right:9px;vertical-align:-2px;box-shadow:0 0 0 1px rgba(0,0,0,.3) inset}',
    '.cw-bal-t tr.ok td:last-child{color:#1d9a57;font-size:17px}.cw-bal-t tr.bad td:last-child{color:#e5483b;font-size:17px;font-weight:600}.cw-bal-t tr.bad td:nth-child(2),.cw-bal-t tr.bad td:nth-child(3){color:#e5483b;font-weight:700}',
    '.cw-lab-goal{font-size:17px;color:#5c5c5a;margin-bottom:12px;line-height:1.55}',
    '.cw-lab-step{display:flex;gap:12px;align-items:flex-start;padding:10px 12px;border-radius:14px;margin-bottom:7px;font-size:18px;line-height:1.5;color:#b0b0ad}.cw-lab-step>i{flex:none;width:30px;height:30px;border-radius:50%;background:#eeeeec;font-style:normal;font-weight:700;font-size:15px;display:grid;place-items:center;color:#9a9a97}',
    '.cw-lab-step.cur{background:#e8f1fe;color:#171717;font-weight:600}.cw-lab-step.cur>i{background:#2f7ff0;color:#fff}.cw-lab-step.done{color:#333;background:#f6f6f5}.cw-lab-step.done>i{background:#1d9a57;color:#fff}.cw-lab-step.done svg{width:17px;height:17px}',
    '.cw-lab-ask{font-size:24px;font-weight:700;line-height:1.5;margin-bottom:14px}.cw-lab-opts{display:flex;flex-direction:column;gap:10px}',
    '.cw-stage .cw-lab-opt{text-align:left;padding:13px 16px;border-radius:14px;background:#fff;box-shadow:0 0 0 1.5px #dcdcd9 inset;font-size:20px;line-height:1.5}.cw-stage .cw-lab-opt:hover{box-shadow:0 0 0 2px #2f7ff0 inset}.cw-stage .cw-lab-opt.ok{background:#e6f5ec;box-shadow:0 0 0 2px #1d9a57 inset}.cw-stage .cw-lab-opt.bad{background:#fdecea;box-shadow:0 0 0 2px #e5483b inset}',
    '.cw-lab-phen{margin-top:12px;display:flex;flex-direction:column;gap:8px}.cw-lab-phen div{display:flex;gap:12px;align-items:baseline;font-size:18px;line-height:1.5}.cw-lab-phen b{flex:none;min-width:34px;font-size:24px;color:#2f7ff0;font-family:' + CW.KAI + '}',
    '.cw-lab-eq{margin-top:14px;font-size:24px;font-family:Georgia,"Times New Roman",serif;text-align:center;background:#f6f6f5;border-radius:12px;padding:10px}'
  ]);
});
CW_PARTS.push(function (CW) {
  var E = CW.esc, el = CW.el, each = function (l, f) { Array.prototype.forEach.call(l, f); };
  function rng(seed) { var s = (seed | 0) % 2147483647; if (s <= 0) s += 2147483646; return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; }; }
  function rgba(hex, a) { var n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; }
  function QS(p) { return CW.arr(p.qs).slice(0, 8); }
  var QF = { k: 'qs', l: '引导问题', t: 'list', row: 'q', add: '加一个问题', of: [{ k: 'q', l: '问题', t: 'area', rows: 2 }, { k: 'a', l: '参考答案', t: 'area', rows: 2 }] };
  /* 说一句话，说完（或者一直等不到结束信号）就往下走 */
  CW.sayThen = function (env, o, next) {
    var done = false, fin = function () { if (done) return; done = true; next(); };
    o.end = fin; CW.speak(env, o);
    if (!(o.audio && env.asset(o.audio))) CW.after(env, 2600 + CW.str(o.text).length * (o.lang === 'en' ? 150 : 620), fin);
  };

  /* ---------- 水墨背景：没有配图的时候，按季节色调现画一张远山 ---------- */
  var TONE = {
    spring: { n: '春', sky: ['#f6f3e6', '#e3ecd4'], ink: [86, 122, 84], sun: '#f4b9a2', dot: '#e58aa0' },
    summer: { n: '夏', sky: ['#eef5ee', '#cfe5dc'], ink: [46, 110, 98], sun: '#f7dc9a', dot: '#58b08a' },
    autumn: { n: '秋', sky: ['#f8f0df', '#efd6b2'], ink: [146, 98, 58], sun: '#ee8a5c', dot: '#d2622f' },
    winter: { n: '冬', sky: ['#f3f4f5', '#dde3e8'], ink: [92, 104, 120], sun: '#f4f1e8', dot: '#ffffff' },
    night: { n: '夜', sky: ['#18213a', '#3a4a70'], ink: [14, 20, 40], sun: '#f7f0cf', dot: '#f7f0cf' },
    dusk: { n: '暮', sky: ['#f6dcb6', '#eaa27c'], ink: [96, 58, 62], sun: '#e9573a', dot: '#7c3f3f' }
  };
  CW.ink = function (g, W, H, tone, seed) {
    var T = TONE[tone] || TONE.spring, R = rng(seed || 1), i, x, c = T.ink.join(','), nt = tone === 'night';
    var sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, T.sky[0]); sky.addColorStop(1, T.sky[1]); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    var sx = W * (0.13 + R() * 0.34), sy = H * (tone === 'dusk' ? 0.34 + R() * 0.1 : 0.16 + R() * 0.13), sr = H * 0.068;
    var gl = g.createRadialGradient(sx, sy, sr * 0.5, sx, sy, sr * 4.6); gl.addColorStop(0, rgba(T.sun, 0.55)); gl.addColorStop(1, rgba(T.sun, 0)); g.fillStyle = gl; g.fillRect(0, 0, W, H);
    g.fillStyle = T.sun; g.beginPath(); g.arc(sx, sy, sr, 0, 6.2832); g.fill();
    if (nt) { g.fillStyle = '#fff'; for (i = 0; i < 80; i++) { g.globalAlpha = 0.2 + R() * 0.7; g.beginPath(); g.arc(R() * W, R() * H * 0.5, 0.7 + R() * 1.5, 0, 6.2832); g.fill(); } g.globalAlpha = 1; }
    if (!nt && tone !== 'winter') {
      var bx = W * (0.3 + R() * 0.25), by = H * (0.17 + R() * 0.12), nb = 3 + Math.floor(R() * 4);
      g.strokeStyle = 'rgba(' + c + ',.75)'; g.lineWidth = 2.4; g.lineCap = 'round';
      for (i = 0; i < nb; i++) { var qx = bx + (R() - 0.5) * 230, qy = by + (R() - 0.5) * 90, s = 9 + R() * 8; g.beginPath(); g.moveTo(qx - s, qy - s * 0.3); g.quadraticCurveTo(qx - s * 0.4, qy - s * 0.75, qx, qy); g.quadraticCurveTo(qx + s * 0.4, qy - s * 0.75, qx + s, qy - s * 0.3); g.stroke(); }
    }
    for (i = 0; i < 4; i++) {
      var base = H * (0.47 + i * 0.12), amp = H * (0.2 - i * 0.03), p1 = R() * 6.28, p2 = R() * 6.28, p3 = R() * 6.28, f1 = 0.8 + R() * 0.8, f2 = 2 + R() * 1.6, f3 = 5 + R() * 5, al = nt ? 0.5 + i * 0.16 : 0.13 + i * 0.16;
      g.beginPath(); g.moveTo(0, H);
      for (x = 0; x <= W; x += 6) { var u = x / W; g.lineTo(x, base - amp * (0.6 * Math.sin(u * f1 * 6.28 + p1) + 0.28 * Math.sin(u * f2 * 6.28 + p2) + 0.09 * Math.sin(u * f3 * 6.28 + p3) + 0.3)); }
      g.lineTo(W, H); g.closePath();
      var mg = g.createLinearGradient(0, base - amp * 1.2, 0, base + H * 0.16); mg.addColorStop(0, 'rgba(' + c + ',' + al + ')'); mg.addColorStop(1, 'rgba(' + c + ',' + al * 0.1 + ')');
      g.fillStyle = mg; g.fill();
    }
    for (i = 0; i < 16; i++) { g.fillStyle = 'rgba(' + (nt ? '200,210,235' : c) + ',' + (0.05 + R() * 0.09) + ')'; g.fillRect(R() * W, H * (0.86 + R() * 0.13), 60 + R() * 300, 2 + R() * 2); }
    if (tone === 'winter' || tone === 'dusk' || R() < 0.5) {
      var ox = W * (0.2 + R() * 0.3), oy = H * 0.9, k = 1.15;
      g.fillStyle = 'rgba(' + (nt ? '10,14,28' : c) + ',.86)';
      g.beginPath(); g.moveTo(ox - 60 * k, oy - 6 * k); g.quadraticCurveTo(ox, oy + 16 * k, ox + 62 * k, oy - 8 * k); g.lineTo(ox + 44 * k, oy + 5 * k); g.lineTo(ox - 44 * k, oy + 5 * k); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(ox - 14 * k, oy - 2 * k); g.lineTo(ox - 6 * k, oy - 26 * k); g.lineTo(ox + 4 * k, oy - 2 * k); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(ox - 20 * k, oy - 25 * k); g.lineTo(ox - 6 * k, oy - 35 * k); g.lineTo(ox + 9 * k, oy - 25 * k); g.closePath(); g.fill();
      g.strokeStyle = g.fillStyle; g.lineWidth = 1.6; g.beginPath(); g.moveTo(ox - 2 * k, oy - 18 * k); g.lineTo(ox + 56 * k, oy - 42 * k); g.stroke();
      g.lineWidth = 0.9; g.beginPath(); g.moveTo(ox + 56 * k, oy - 42 * k); g.lineTo(ox + 60 * k, oy + 8 * k); g.stroke();
    }
    var np = tone === 'winter' ? 190 : tone === 'spring' ? 46 : tone === 'autumn' ? 34 : 0;
    for (i = 0; i < np; i++) {
      var px = R() * W, py = R() * H, pr = tone === 'winter' ? 1.4 + R() * 3 : 3 + R() * 4;
      g.save(); g.translate(px, py); g.rotate(R() * 3.14); g.globalAlpha = 0.45 + R() * 0.5; g.fillStyle = T.dot; g.beginPath();
      if (tone === 'winter') g.arc(0, 0, pr, 0, 6.2832); else g.ellipse(0, 0, pr * 1.5, pr * 0.8, 0, 0, 6.2832);
      g.fill(); g.restore();
    }
    var vg = g.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 1.05); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,' + (nt ? 0.35 : 0.1) + ')'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  };
  /* 内置的配乐：五声音阶的拨弦，随机走，轻轻的。deep：底下再垫一层低低的长音，听起来开阔一些（诗词短片用）。
     CW._tap 有值的时候（正在把短片录成视频），声音同时送一份过去 */
  CW.bgm = function (env, deep) {
    var AC = window.AudioContext || window.webkitAudioContext, B = { on: false }, timer = 0, master = null, k = 5, pad = [];
    var SC = [196, 220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25];
    function pluck(f, t, v) { var a = CW._ac, o = a.createOscillator(), o2 = a.createOscillator(), g = a.createGain(); o.type = 'triangle'; o2.type = 'sine'; o.frequency.value = f; o2.frequency.value = f * 2.003; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8); o.connect(g); o2.connect(g); g.connect(master); o.start(t); o2.start(t); o.stop(t + 2.9); o2.stop(t + 2.9); }
    function drone() {
      var a = CW._ac, t = a.currentTime, g = a.createGain(), f = a.createBiquadFilter(), lfo = a.createOscillator(), lg = a.createGain();
      f.type = 'lowpass'; f.frequency.value = 520; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 5);
      [[55, 'sine', 0.3], [110, 'sine', 0.5], [164.81, 'sine', 0.3], [220.6, 'triangle', 0.14]].forEach(function (x) { var o = a.createOscillator(), og = a.createGain(); o.type = x[1]; o.frequency.value = x[0]; og.gain.value = x[2]; o.connect(og); og.connect(f); o.start(t); pad.push(o); });
      lfo.frequency.value = 0.06; lg.gain.value = 0.06; lfo.connect(lg); lg.connect(g.gain); lfo.start(t); pad.push(lfo); f.connect(g); g.connect(master);
    }
    function tick() { if (!B.on) return; var a = CW._ac, t = a.currentTime + 0.05; k = CW.clamp(k + Math.round((Math.random() - 0.5) * 4.4), 0, SC.length - 1); pluck(SC[k], t, 0.5); if (Math.random() < 0.3) pluck(SC[Math.max(0, k - 2)] / 2, t + 0.02, 0.36); if (Math.random() < 0.28) pluck(SC[Math.min(SC.length - 1, k + 1)], t + 0.34, 0.3); timer = setTimeout(tick, 950 + Math.random() * 1100); }
    B.start = function () { if (B.on || !AC) return; try { var a = CW._ac || (CW._ac = new AC()); if (a.state === 'suspended') a.resume(); master = a.createGain(); master.gain.value = 0.1; master.connect(a.destination); if (CW._tap) { var up = a.createGain(); up.gain.value = 3; master.connect(up); up.connect(CW._tap); } B.on = true; if (deep) drone(); tick(); } catch (e) { B.on = false; } };
    B.stop = function () { B.on = false; clearTimeout(timer); var old = pad; pad = []; if (master) { var m = master; master = null; try { m.gain.setTargetAtTime(0.0001, CW._ac.currentTime, 0.3); } catch (e) { } setTimeout(function () { old.forEach(function (o) { try { o.stop(); } catch (e3) { } }); try { m.disconnect(); } catch (e2) { } }, 1600); } };
    env.kill.push(B.stop); return B;
  };

  /* ---------- 语文：古诗词意境 ---------- */
  function normLine(l) { l = typeof l === 'string' ? { t: l } : (l || {}); return { t: CW.str(l.t || l.text, 60).trim(), note: CW.str(l.note || l.cn, 400), img: CW.str(l.img), audio: CW.str(l.audio), video: CW.str(l.video), imgPrompt: CW.str(l.imgPrompt, 600), videoPrompt: CW.str(l.videoPrompt, 600), ai: !!l.ai }; }
  CW.def('poem', {
    name: '古诗词意境', sub: ['语文'], ico: '诗', bare: true, desc: '意境图缓缓推拉，配乐朗诵；逐句讲解，当堂背诵',
    imgStyle: '中国水墨淡彩画，意境悠远，大面积留白，画面里不要出现任何文字和印章', imgSize: '16:9',
    ai: '{"author":"作者","dynasty":"朝代","tone":"spring / summer / autumn / winter / night / dusk 选一个最贴近意境的","lines":[{"t":"一句诗（一联拆成两句写）","note":"这一句的意思","imgPrompt":"这一句的画面描述"}],"about":"背景或主旨，一两句话","qs":[{"q":"赏析问题","a":"参考答案"}]}（诗题写在这一页的 title 里；原文必须和教材一致，一个字都不能错；拿不准的诗不要写）',
    fields: [{ k: 'author', l: '作者', t: 'text' }, { k: 'dynasty', l: '朝代', t: 'text' },
      { k: 'tone', l: '意境色调（没有配图时，按这个画水墨背景）', t: 'sel', opts: Object.keys(TONE).map(function (k) { return [k, TONE[k].n]; }) },
      { k: 'lines', l: '诗句', t: 'list', row: 't', add: '加一句', max: 24, of: [{ k: 't', l: '诗句', t: 'text' }, { k: 'note', l: '这一句的意思', t: 'area', rows: 2 }, { k: 'img', l: '意境图（不放就沿用上一句的）', t: 'img', alt: function (o) { return '古诗「' + o.t + '」描绘的画面'; } }, { k: 'imgPrompt', l: '画面描述（给图像模型）', t: 'area', rows: 2 }, { k: 'audio', l: '朗诵（不放就用浏览器朗读）', t: 'audio', say: 't', lang: 'zh', slow: 1 }, { k: 'video', l: '这一句的短视频（选填，关键句才需要）', t: 'video', frame: 'img' }] },
      { k: 'bgm', l: '配乐（不放就用内置的拨弦音色）', t: 'audio' }, { k: 'about', l: '背景 / 主旨', t: 'area', rows: 3 }, { k: 'qs', l: '赏析问题', t: 'list', row: 'q', add: '加一个问题', of: QF.of }],
    presets: [{ name: '《春晓》', desc: '水墨意境 + 配乐朗诵 + 背诵', title: '春晓', p: { author: '孟浩然', dynasty: '唐', tone: 'spring', lines: [{ t: '春眠不觉晓，', note: '春夜睡得香甜，不知不觉天就亮了。' }, { t: '处处闻啼鸟。', note: '醒来到处都能听见鸟儿的鸣叫。' }, { t: '夜来风雨声，', note: '想起昨天夜里的风声雨声。' }, { t: '花落知多少。', note: '不知道花儿被吹落了多少。' }], about: '全诗没有一句直接写春天的景色，却让人处处感到春意。语言平易自然，回味无穷。', qs: [{ q: '诗里没有直接描写春天的景色，诗人是从哪个角度写春的？', a: '从听觉写：鸟鸣声、风雨声，再由听到的声音想到看不见的落花——以声写春。' }, { q: '「花落知多少」流露出诗人怎样的感情？', a: '对春天的喜爱，以及对花落春去的惋惜。' }] } }],
    norm: function (p) {
      var lines = CW.arr(typeof p.lines === 'string' ? p.lines.split(/\n+/) : p.lines).map(normLine).filter(function (l) { return l.t; }).slice(0, 24);
      return { author: CW.str(p.author, 20), dynasty: CW.str(p.dynasty, 10).replace(/[〔〕\[\]【】（）()代朝]/g, ''), tone: TONE[p.tone] ? p.tone : 'spring', lines: lines, bgm: CW.str(p.bgm), taudio: CW.str(p.taudio), music: p.music !== false, about: CW.str(p.about, 800), qs: QS(p) };
    },
    mount: function (host, p, env) {
      var n = p.lines.length, st = { mode: 'view', i: -1, play: false, music: p.music, note: true, tok: 0 }, long = 5;
      if (!n) { host.innerHTML = '<div class="cw-empty" style="padding-top:340px">还没有诗句</div>'; return; }
      p.lines.forEach(function (l) { long = Math.max(long, l.t.length); });
      var fs = Math.min(n <= 4 ? 70 : n <= 8 ? 56 : n <= 12 ? 46 : n <= 16 ? 40 : 34, Math.floor(632 / (long * 1.19)));
      var w = el('div', 'cw-poem m-view', '<div class="cw-poem-l"></div><div class="cw-poem-l"></div><div class="cw-poem-paper"><div class="cw-poem-txt" style="font-size:' + fs + 'px"></div></div><div class="cw-poem-note"></div><div class="cw-poem-bar"></div><div class="cw-poem-side cw-scroll"></div>', host);
      var layers = w.querySelectorAll('.cw-poem-l'), txt = w.querySelector('.cw-poem-txt'), noteEl = w.querySelector('.cw-poem-note'), bar = w.querySelector('.cw-poem-bar'), side = w.querySelector('.cw-poem-side'), top = 0;
      txt.innerHTML = '<div class="cw-poem-h"><b>' + E(env.title || '') + '</b>' + (p.author ? '<span>' + (p.dynasty ? '〔' + E(p.dynasty) + '〕' : '') + E(p.author) + '</span><em>' + E(p.author.charAt(0)) + '</em>' : '') + '</div>' +
        p.lines.map(function (l, i) { var k = 0; return '<div class="cw-poem-ln" data-i="' + i + '">' + l.t.split('').map(function (c) { var pu = /[，。、；：？！,.;:?!「」『』《》·—…\s]/.test(c); return '<i' + (pu ? ' class="pu"' : '') + ' style="transition-delay:' + ((pu ? k : k++) * 0.17).toFixed(2) + 's">' + E(c) + '</i>'; }).join('') + '</div>'; }).join('');
      var lns = txt.querySelectorAll('.cw-poem-ln');
      noteEl.style.maxWidth = Math.max(430, 1600 - w.querySelector('.cw-poem-paper').offsetWidth - 170) + 'px';
      side.innerHTML = '<div class="cw-ptitle">赏析</div>' + (p.about ? '<div class="cw-poem-about">' + CW.rich(p.about) + '</div>' : ''); CW.qa(side, p.qs);
      function media(i) { var j, ln, v, im; for (j = i; j >= 0; j--) { ln = p.lines[j]; v = j === i && ln.video ? env.asset(ln.video) : ''; im = ln.img ? env.asset(ln.img) : ''; if (v || im) return { v: v, im: im, ai: ln.ai }; } for (j = 0; j < n; j++) { ln = p.lines[j]; im = ln.img ? env.asset(ln.img) : ''; if (im) return { im: im, ai: ln.ai }; } return null; }
      function bg(i) {
        var L = layers[top = 1 - top], m = media(i), inner;
        if (L._cv) { var k = env.cvs.indexOf(L._cv); if (k >= 0) env.cvs.splice(k, 1); L._cv = null; }
        L.innerHTML = '';
        if (m && m.v) { inner = el('video', 'kb', null, L); inner.muted = true; inner.loop = true; inner.setAttribute('playsinline', ''); inner.src = m.v; var pr = inner.play(); if (pr && pr.catch) pr.catch(function () { }); }
        else if (m) { inner = el('img', 'kb', null, L); inner.draggable = false; inner.src = m.im; }
        else { var cv = CW.canvas(L, 1600, 900, env); cv.el.className = 'cw-cv kb'; cv.draw = function (g, W, H) { CW.ink(g, W, H, p.tone, (i + 2) * 7919 + n); }; cv.paint(); L._cv = cv; inner = cv.el; }
        if (m && m.ai) el('span', 'cw-ai', (m.v ? '' : '示意图 · ') + 'AI 生成', L);
        if (!(m && m.v)) inner.style.animation = 'cwKb' + ((i + 4) % 3 + 1) + ' ' + (st.play ? 15 : 24) + 's ease-out forwards';
        layers[0].classList.toggle('on', top === 0); layers[1].classList.toggle('on', top === 1);
      }
      function cur(i) {
        st.i = i; each(lns, function (e, k) { e.classList.toggle('cur', k === i); });
        var ln = p.lines[i]; noteEl.innerHTML = ln && ln.note && st.note && st.mode !== 'rec' ? '<b>' + E(ln.t) + '</b>' + CW.rich(ln.note) : ''; noteEl.style.display = noteEl.innerHTML ? '' : 'none';
        bg(i);
      }
      var synth = CW.bgm(env), bgmA = null;
      function music(on) {
        var u = p.bgm ? env.asset(p.bgm) : '';
        if (u) { if (on) { if (!bgmA) { bgmA = new Audio(u); bgmA.loop = true; bgmA.volume = 0.32; } var pr = bgmA.play(); if (pr && pr.catch) pr.catch(function () { }); } else if (bgmA) bgmA.pause(); }
        else if (on) synth.start(); else synth.stop();
      }
      CW.own(env, function () { if (bgmA) try { bgmA.pause(); } catch (e) { } });
      function stop() { st.tok++; st.play = false; CW.hush(env); w.classList.remove('playing'); music(false); ui(); }
      function play() {
        if (st.play) { stop(); return; }
        var tok = ++st.tok; st.play = true; w.classList.add('playing'); each(lns, function (e) { e.classList.remove('in'); });
        music(st.music); ui(); cur(-1);
        function line(i) {
          if (tok !== st.tok) return;
          if (i >= n) { CW.after(env, 1800, function () { if (tok !== st.tok) return; st.play = false; w.classList.remove('playing'); each(lns, function (e) { e.classList.remove('cur'); }); st.i = -1; noteEl.style.display = 'none'; ui(); CW.after(env, 2600, function () { if (!st.play && tok === st.tok) music(false); }); }); return; }
          cur(i); lns[i].classList.add('in');
          var ln = p.lines[i], t0 = Date.now();
          CW.sayThen(env, { text: ln.t, lang: 'zh', audio: ln.audio, rate: 0.78 }, function () { if (tok !== st.tok) return; CW.after(env, Math.max(900, 1500 + ln.t.length * 300 - (Date.now() - t0)), function () { line(i + 1); }); });
        }
        CW.after(env, 800, function () { if (tok !== st.tok) return; CW.sayThen(env, { text: (env.title || '') + '。' + (p.dynasty ? p.dynasty + '，' : '') + p.author, lang: 'zh', audio: p.taudio, rate: 0.8 }, function () { if (tok !== st.tok) return; CW.after(env, 700, function () { line(0); }); }); });
      }
      function pick(i) { cur(i); CW.speak(env, { text: p.lines[i].t, lang: 'zh', audio: p.lines[i].audio, rate: 0.8 }); }
      function setMode(v) { if (st.play) { st.tok++; st.play = false; CW.hush(env); music(false); } st.mode = v; w.className = 'cw-poem m-' + v; each(lns, function (e) { e.classList.remove('show'); e.classList.remove('in'); }); if (v === 'line') cur(0); else cur(-1); ui(); }
      function ui() {
        bar.innerHTML = '';
        CW.seg(bar, [['view', '欣赏'], ['line', '逐句'], ['rec', '背诵']], st.mode, setMode);
        if (st.mode === 'view') CW.btn(bar, (st.play ? CW.ICO.pause : CW.ICO.play) + '<span>' + (st.play ? '停下' : '配乐朗诵') + '</span>', play, 'pri');
        if (st.mode === 'line') { CW.btn(bar, CW.ICO.prev, function () { pick(Math.max(0, st.i - 1)); }, 'sm'); CW.btn(bar, CW.ICO.next, function () { pick(Math.min(n - 1, st.i + 1)); }, 'sm'); CW.btn(bar, CW.ICO.sound + '<span>读这一句</span>', function () { pick(Math.max(0, st.i)); }); }
        if (st.mode === 'rec') { CW.btn(bar, '全部显示', function () { each(lns, function (e) { e.classList.add('show'); }); }); CW.btn(bar, CW.ICO.reset + '<span>再来一次</span>', function () { each(lns, function (e) { e.classList.remove('show'); }); }); }
        CW.btn(bar, '配乐', function (b) { st.music = !st.music; b.classList.toggle('on', st.music); music(st.music); }, 'sm' + (st.music ? ' on' : ''));
        if (p.lines.some(function (l) { return l.note; }) && st.mode !== 'rec') CW.btn(bar, '译文', function (b) { st.note = !st.note; b.classList.toggle('on', st.note); var ln = p.lines[st.i]; noteEl.innerHTML = ln && ln.note && st.note ? '<b>' + E(ln.t) + '</b>' + CW.rich(ln.note) : ''; noteEl.style.display = noteEl.innerHTML ? '' : 'none'; }, 'sm' + (st.note ? ' on' : ''));
        if (p.about || p.qs.length) CW.btn(bar, '赏析', function (b) { b.classList.toggle('on', side.classList.toggle('on')); }, 'sm' + (side.classList.contains('on') ? ' on' : ''));
      }
      CW.on(env, txt, 'click', function (e) {
        var ln = e.target.closest('.cw-poem-ln'); if (!ln) return; var i = +ln.getAttribute('data-i');
        if (st.mode === 'rec') ln.classList.toggle('show'); else { if (st.mode !== 'line') setMode('line'); pick(i); }
      });
      cur(-1); ui();
    }
  });

  /* ---------- 语文：生字笔顺 ---------- */
  /* D = { strokes: [SVG 路径], medians: [[x, y]…] }，1024 的格子、y 轴朝上。o = { n 已写完几笔, t 第 n+1 笔写到哪（0–1）, ghost 底色, hi 标红第几笔, c 墨色 } */
  function hzPaths(D) { if (!D._p) Object.defineProperty(D, '_p', { value: D.strokes.map(function (s) { return new Path2D(s); }), enumerable: false }); return D._p; }
  function plen(m) { var s = 0; for (var i = 1; i < m.length; i++) s += Math.hypot(m[i][0] - m[i - 1][0], m[i][1] - m[i - 1][1]); return s; }
  CW.hzDraw = function (g, D, x, y, size, o) {
    var k = size / 1024, P = hzPaths(D); o = o || {};
    g.save(); g.translate(x, y + 900 * k); g.scale(k, -k);
    P.forEach(function (path, i) {
      if (o.ghost) { g.fillStyle = o.ghost; g.fill(path); }
      if (i < o.n) { g.fillStyle = o.hi === i ? '#e5483b' : (o.c || '#1c1c1c'); g.fill(path); }
      else if (i === o.n && o.t > 0) {
        var m = D.medians[i], L = plen(m) * Math.min(1, o.t), acc = 0;
        g.save(); g.clip(path); g.beginPath(); g.moveTo(m[0][0], m[0][1]);
        for (var j = 1; j < m.length; j++) { var seg = Math.hypot(m[j][0] - m[j - 1][0], m[j][1] - m[j - 1][1]); if (acc + seg >= L) { var r = (L - acc) / (seg || 1); g.lineTo(m[j - 1][0] + (m[j][0] - m[j - 1][0]) * r, m[j - 1][1] + (m[j][1] - m[j - 1][1]) * r); break; } g.lineTo(m[j][0], m[j][1]); acc += seg; }
        g.lineWidth = 210; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#e5483b'; g.stroke(); g.restore();
      }
    });
    g.restore();
  };
  function tian(g, s, r) {
    g.save(); g.fillStyle = '#fffdfa'; CW.G.rr(g, 2, 2, s - 4, s - 4, r || 18); g.fill(); g.strokeStyle = '#e0574a'; g.lineWidth = 3.5; g.stroke();
    g.setLineDash([9, 8]); g.lineWidth = 1.6; g.strokeStyle = '#f0a79f'; g.beginPath(); g.moveTo(s / 2, 6); g.lineTo(s / 2, s - 6); g.moveTo(6, s / 2); g.lineTo(s - 6, s / 2); g.stroke(); g.restore();
  }
  function normChar(x) { x = typeof x === 'string' ? { c: x } : (x || {}); var c = Array.from(CW.str(x.c || x.char).trim())[0] || ''; return { c: c, py: CW.str(x.py || x.pinyin, 20), rad: CW.str(x.rad || x.radical, 6), struct: CW.str(x.struct, 12), words: CW.lines(typeof x.words === 'string' ? x.words.replace(/[、,，;；]/g, '\n') : x.words).slice(0, 6), tip: CW.str(x.tip, 160) }; }
  CW.def('hanzi', {
    name: '生字笔顺', sub: ['语文'], ico: '字', desc: '田字格里一笔一笔写，学生还能上来描红',
    ai: '{"chars":[{"c":"晓","py":"xiǎo","rad":"日","struct":"左右结构","words":["春晓","知晓","家喻户晓"],"tip":"书写要点，一句话"}]}（3–8 个本课要求会写的字；拼音带声调；笔顺由程序取标准数据，不用写）',
    fields: [{ k: 'chars', l: '生字', t: 'list', row: 'c', add: '加一个字', max: 16, of: [{ k: 'c', l: '字', t: 'text' }, { k: 'py', l: '拼音', t: 'text' }, { k: 'rad', l: '部首', t: 'text' }, { k: 'struct', l: '结构', t: 'text', ph: '如：左右结构' }, { k: 'words', l: '组词（一行一个）', t: 'lines' }, { k: 'tip', l: '书写提示', t: 'text' }] }],
    presets: [{ name: '《春晓》的生字', desc: '笔顺动画、分解、描红', title: '《春晓》生字', p: { chars: [{ c: '眠', py: 'mián', rad: '目', struct: '左右结构', words: ['睡眠', '冬眠', '失眠'], tip: '左边是「目」不是「日」，右边「民」的最后一笔是斜钩。' }, { c: '晓', py: 'xiǎo', rad: '日', struct: '左右结构', words: ['春晓', '知晓', '家喻户晓'], tip: '左窄右宽，右上角不要多加一点。' }, { c: '闻', py: 'wén', rad: '门', struct: '半包围结构', words: ['新闻', '见闻', '闻名'], tip: '先写「门」再写里面的「耳」。' }, { c: '啼', py: 'tí', rad: '口', struct: '左右结构', words: ['啼叫', '啼哭'], tip: '「口」字旁写得小一些，靠上。' }] } }],
    norm: function (p) { var cs = (typeof p.chars === 'string' ? Array.from(p.chars.replace(/[\s,，、]/g, '')) : CW.arr(p.chars)).map(normChar).filter(function (x) { return x.c; }).slice(0, 16); return { chars: cs }; },
    mount: function (host, p, env) {
      if (!p.chars.length) { host.innerHTML = '<div class="cw-empty">还没有生字</div>'; return; }
      var S0 = 596, PAD = 40, K = (S0 - PAD * 2) / 1024, st = { i: 0, D: null, n: 0, t: 0, mode: 'idle', spd: 1, wait: 0, ink: [], cur: null, fails: 0, miss: 0, load: 0 };
      var w = el('div', 'cw-hz', '<div class="cw-hz-list cw-scroll"></div><div class="cw-panel cw-hz-main"><div class="cw-hz-cv"></div><div class="cw-hz-msg"></div><div class="cw-row cw-hz-ctl"></div></div><div class="cw-col cw-hz-side"></div>', host);
      var list = w.querySelector('.cw-hz-list'), msg = w.querySelector('.cw-hz-msg'), ctl = w.querySelector('.cw-hz-ctl'), sideEl = w.querySelector('.cw-hz-side');
      var cv = CW.canvas(w.querySelector('.cw-hz-cv'), S0, S0, env), pI = CW.panel(sideEl, '这个字'), pS = CW.panel(sideEl, '笔顺分解', 'cw-fill'), strip = null;
      list.innerHTML = p.chars.map(function (x, i) { return '<button type="button" data-i="' + i + '"><b>' + E(x.c) + '</b><span>' + E(x.py) + '</span></button>'; }).join('');
      function total() { return st.D ? st.D.strokes.length : 0; }
      cv.draw = function (g) {
        tian(g, S0, 26);
        var x = p.chars[st.i];
        if (st.D) CW.hzDraw(g, st.D, PAD, PAD, S0 - PAD * 2, { n: st.n, t: st.t, ghost: st.mode === 'idle' ? null : '#e7e4de', hi: st.mode === 'one' || st.mode === 'pause' ? st.n - 1 : -1 });
        else if (st.load !== 1) CW.G.text(g, x.c, S0 / 2, S0 / 2 + 16, { size: 400, font: CW.KAI, align: 'center', base: 'middle', c: st.mode === 'trace' ? '#e3e0da' : '#1c1c1c' });
        g.save(); g.strokeStyle = '#1c1c1c'; g.lineWidth = 15; g.lineCap = 'round'; g.lineJoin = 'round';
        st.ink.concat(st.cur ? [st.cur] : []).forEach(function (s) { if (s.length < 2) return; g.beginPath(); g.moveTo(s[0].x, s[0].y); for (var j = 1; j < s.length; j++) g.lineTo(s[j].x, s[j].y); g.stroke(); });
        g.restore();
      };
      function say(t, c) { msg.className = 'cw-hz-msg' + (c ? ' ' + c : ''); msg.innerHTML = t || '&nbsp;'; }
      function stripDraw() {
        pS.innerHTML = ''; strip = null; var D = st.D;
        if (!D) { pS.innerHTML = '<div class="cw-hz-no">' + (st.load === 1 ? '正在取笔顺数据…' : '没有取到「' + E(p.chars[st.i].c) + '」的笔顺数据。<br>联网以后在编辑器里点「取笔顺数据」，取到一次就存下来了。<br>现在可以先用「描红」在字上练。') + '</div>'; return; }
        var N = D.strokes.length, bw = pS.clientWidth || 380, bh = Math.max(150, pS.clientHeight || 300), cols = 5, cell = 0, rows = 0;
        for (cols = 4; cols <= 9; cols++) { cell = Math.floor(bw / cols); rows = Math.ceil(N / cols); if (rows * cell <= bh) break; }
        if (cols > 9) { cols = 9; cell = Math.floor(bw / cols); rows = Math.ceil(N / cols); }
        strip = CW.canvas(pS, cols * cell, rows * cell, env);
        strip.draw = function (g) {
          for (var i = 0; i < N; i++) {
            var x = (i % cols) * cell, y = Math.floor(i / cols) * cell, on = st.mode !== 'idle' && st.mode !== 'trace' && i === st.n - 1;
            g.save(); g.translate(x + 3, y + 3); g.fillStyle = on ? '#fdecea' : '#f6f6f5'; CW.G.rr(g, 0, 0, cell - 6, cell - 6, 10); g.fill();
            CW.hzDraw(g, D, 6, 6, cell - 18, { n: i + 1, hi: i, ghost: null, c: '#8f8f8b' }); g.restore();
            CW.G.text(g, String(i + 1), x + 9, y + 20, { size: 13, c: '#9a9a97', bold: 1 });
          }
        };
        strip.paint();
        strip.el.style.cursor = 'pointer';
        strip.el.onclick = function (e) { var q = strip.pos(e), i = Math.floor(q.y / cell) * cols + Math.floor(q.x / cell); if (i >= 0 && i < N) { st.mode = 'pause'; st.n = i + 1; st.t = 0; st.ink = []; say('第 ' + (i + 1) + ' 笔'); paint(); btns(); } };
      }
      function paint() { cv.paint(); if (strip) strip.paint(); }
      function info() {
        var x = p.chars[st.i], N = total();
        pI.innerHTML = '<div class="cw-hz-py">' + E(x.py || '') + '<button type="button" class="cw-btn sm" data-a="say">' + CW.ICO.sound + '<span>读一读</span></button></div><div class="cw-kv2">' + (N ? '<div><span>笔画</span><b>' + N + ' 画</b></div>' : '') + (x.rad ? '<div><span>部首</span><b>' + E(x.rad) + '</b></div>' : '') + (x.struct ? '<div><span>结构</span><b>' + E(x.struct) + '</b></div>' : '') + '</div>' +
          (x.words.length ? '<div class="cw-hz-words">' + x.words.map(function (wd) { return '<button type="button" data-w="' + E(wd) + '">' + E(wd).split(E(x.c)).join('<b>' + E(x.c) + '</b>') + '</button>'; }).join('') + '</div>' : '') + (x.tip ? '<div class="cw-tip warn" style="margin-top:12px">' + CW.rich(x.tip) + '</div>' : '');
      }
      CW.on(env, pI, 'click', function (e) { var x = p.chars[st.i], b = e.target.closest('[data-w]'); if (b) { CW.speak(env, { text: b.getAttribute('data-w'), lang: 'zh', rate: 0.85 }); return; } if (e.target.closest('[data-a=say]')) CW.speak(env, { text: x.c + (x.words[0] ? '，' + x.words[0] + '的' + x.c : ''), lang: 'zh', rate: 0.8 }); });
      function btns() {
        ctl.innerHTML = ''; var has = !!st.D, N = total();
        CW.btn(ctl, (st.mode === 'play' ? CW.ICO.pause : CW.ICO.play) + '<span>' + (st.mode === 'play' ? '停' : '看笔顺') + '</span>', function () { if (st.mode === 'play') { st.mode = 'pause'; } else { st.mode = 'play'; st.n = 0; st.t = 0; st.wait = 0.25; st.ink = []; say('看老师怎么写'); } btns(); paint(); }, 'pri').disabled = !has;
        CW.btn(ctl, CW.ICO.step + '<span>一笔一笔</span>', function () { if (st.mode === 'one') return; if (st.mode === 'idle' || st.mode === 'trace' || st.n >= N) st.n = 0; st.ink = []; st.mode = 'one'; st.t = 0; say('第 ' + (st.n + 1) + ' 笔'); btns(); }).disabled = !has;
        CW.btn(ctl, '描红', function () { st.mode = 'trace'; st.n = 0; st.t = 0; st.ink = []; st.fails = 0; st.miss = 0; say(has ? '照着灰色的字，按笔顺一笔一笔写（用鼠标、手指或者白板笔）' : '在灰色的字上描一描'); btns(); paint(); }, st.mode === 'trace' ? 'on' : '');
        CW.btn(ctl, CW.ICO.reset + '<span>重来</span>', function () { st.mode = 'idle'; st.n = N; st.t = 0; st.ink = []; say(''); btns(); paint(); });
        if (has) CW.seg(ctl, [['0.6', '慢'], ['1', '中'], ['1.7', '快']], String(st.spd), function (v) { st.spd = +v; }).el.style.marginLeft = 'auto';
      }
      function pick(i) {
        st.i = i; st.D = null; st.mode = 'idle'; st.n = 0; st.t = 0; st.ink = []; st.load = 1; say('');
        each(list.children, function (b, k) { b.classList.toggle('on', k === i); });
        info(); stripDraw(); btns(); paint();
        var c = p.chars[i].c;
        env.hanzi(c).then(function (D) { if (st.i !== i || !w.parentNode) return; st.load = 2; st.D = D && D.strokes && D.medians && D.strokes.length ? D : null; st.n = total(); info(); stripDraw(); btns(); paint(); }, function () { if (st.i !== i) return; st.load = 2; stripDraw(); btns(); paint(); });
      }
      CW.on(env, list, 'click', function (e) { var b = e.target.closest('button'); if (b) pick(+b.getAttribute('data-i')); });
      CW.loop(env, function (dt) {
        if (st.mode !== 'play' && st.mode !== 'one') return; var N = total(); if (!N) return;
        if (st.wait > 0) { st.wait -= dt; return; }
        if (st.n >= N) { st.mode = 'pause'; say('写完了，一共 ' + N + ' 画', 'ok'); btns(); paint(); return; }
        st.t += dt * st.spd / (0.32 + plen(st.D.medians[st.n]) / 1024 * 0.95);
        if (st.t >= 1) { st.t = 0; st.n++; if (st.mode === 'one') { st.mode = 'pause'; say('第 ' + st.n + ' 笔' + (st.n >= N ? '，写完了' : ''), st.n >= N ? 'ok' : ''); btns(); } else { st.wait = 0.22 / st.spd; if (st.n >= N) { st.mode = 'pause'; say('写完了，一共 ' + N + ' 画', 'ok'); btns(); } } }
        paint();
      }, true);
      function toData(q) { return [(q.x - PAD) / K, 900 - (q.y - PAD) / K]; }
      function near(pt, m) { var best = 1e9; for (var i = 1; i < m.length; i++) { var ax = m[i - 1][0], ay = m[i - 1][1], bx = m[i][0] - ax, by = m[i][1] - ay, t = CW.clamp(((pt[0] - ax) * bx + (pt[1] - ay) * by) / ((bx * bx + by * by) || 1), 0, 1); best = Math.min(best, Math.hypot(pt[0] - ax - bx * t, pt[1] - ay - by * t)); } return best; }
      function match(s, m) {
        var pts = s.map(toData), a = pts[0], b = pts[pts.length - 1], m0 = m[0], m1 = m[m.length - 1], ml = plen(m), len = plen(pts), avg = 0;
        pts.forEach(function (q) { avg += near(q, m); }); avg /= pts.length;
        var d0 = Math.hypot(a[0] - m0[0], a[1] - m0[1]), d1 = Math.hypot(b[0] - m1[0], b[1] - m1[1]);
        if (ml < 150) return d0 < 250 && d1 < 290 && len < 520;
        var cos = ((b[0] - a[0]) * (m1[0] - m0[0]) + (b[1] - a[1]) * (m1[1] - m0[1])) / ((Math.hypot(b[0] - a[0], b[1] - a[1]) || 1) * (Math.hypot(m1[0] - m0[0], m1[1] - m0[1]) || 1));
        return d0 < 250 && d1 < 290 && cos > 0.3 && len > ml * 0.38 && len < ml * 2.6 && avg < 170;
      }
      cv.drag({
        down: function (q) { if (st.mode !== 'trace') return null; st.cur = [q]; return true; },
        move: function (t, q) { if (!st.cur) return; var l = st.cur[st.cur.length - 1]; if (Math.hypot(q.x - l.x, q.y - l.y) > 3) { st.cur.push(q); cv.paint(); } },
        up: function () {
          var s = st.cur; st.cur = null; if (!s) return;
          if (!st.D) { if (s.length > 1) st.ink.push(s); cv.paint(); return; }
          var N = total(); if (st.n >= N || s.length < 2) { cv.paint(); return; }
          if (match(s, st.D.medians[st.n])) { st.n++; st.fails = 0; if (st.n >= N) { say('写对了！' + (st.miss ? '中间错了 ' + st.miss + ' 笔，再练一遍会更好' : '笔顺全对'), 'ok'); CW.beep(880, 0.25); } else say('对，第 ' + (st.n + 1) + ' 笔'); }
          else { st.fails++; st.miss++; say(st.fails >= 2 ? '看提示：第 ' + (st.n + 1) + ' 笔是这样写的' : '这一笔不对，再想想第 ' + (st.n + 1) + ' 笔该写哪儿', 'bad'); if (st.fails >= 2) { var k0 = st.n; st.mode = 'one'; st.t = 0; var back = function () { if (st.mode === 'pause' && st.n === k0 + 1) { st.mode = 'trace'; st.fails = 0; st.n = k0 + 1; if (st.n >= N) say('写完了，再练一遍吧', 'ok'); btns(); paint(); } else if (st.mode === 'one') CW.after(env, 200, back); }; CW.after(env, 300, back); } }
          paint();
        }
      });
      pick(0);
    }
  });

  /* ---------- 语文：课文结构图 ---------- */
  function parseOutline(s) {
    var root = null, stack = [];
    CW.str(s).split('\n').forEach(function (ln) {
      if (!ln.trim()) return;
      var ind = ln.match(/^[\s　]*/)[0].replace(/\t/g, '  ').replace(/　/g, '  ').length, lv = Math.floor(ind / 2), tx = ln.trim().replace(/^(?:[-•·*#]+|\d+[.、)])\s*/, ''), m = tx.match(/^(.{1,40}?)\s*(?:[:：|｜]\s*|——)(.+)$/), nd = { t: (m ? m[1] : tx).slice(0, 60), d: (m ? m[2] : '').slice(0, 160), kids: [] };
      if (!root) { root = nd; stack = [nd]; return; }
      lv = CW.clamp(lv, 1, stack.length); stack.length = lv; stack[lv - 1].kids.push(nd); stack.push(nd);
    });
    return root;
  }
  function fromNode(x, d) { if (!x || d > 5) return null; if (typeof x === 'string') return { t: x.slice(0, 60), d: '', kids: [] }; return { t: CW.str(x.t || x.title || x.name, 60), d: CW.str(x.d || x.desc || x.note, 160), kids: CW.arr(x.kids || x.children).map(function (k) { return fromNode(k, d + 1); }).filter(Boolean).slice(0, 12) }; }
  CW.def('tree', {
    name: '课文结构图', sub: ['语文', '通用'], ico: '构', desc: '提纲自动排成结构图，一层一层展开',
    ai: '{"outline":"课题\\n  第一部分：一句话概括\\n    要点\\n    要点\\n  第二部分：一句话概括\\n    要点"}（用缩进表示层级，每层两个空格；「标题：说明」；最多四层，每层不超过 6 条；内容必须和课文一致）',
    fields: [{ k: 'outline', l: '提纲', t: 'area', rows: 16, ph: '第一行是中心；往下每缩进两个空格是下一层；「标题：说明」', hint: '缩进表示层级，每层两个空格。写成「标题：说明」，说明会显示成小字。' }],
    presets: [
      { name: '《背影》的结构', sub: ['语文'], desc: '记叙文：线索 + 四次背影', title: '《背影》课文结构', p: { outline: '背影\n  开篇点题：我最不能忘记的是他的背影\n  回家奔丧：祖母去世，父亲赋闲，家境惨淡\n    父亲的话：事已如此，不必难过，好在天无绝人之路\n  车站送别：全文的重点\n    决定亲自送：再三嘱咐茶房，终究不放心\n    细心照料：照看行李、讲价钱、拣座位\n    望父买橘：攀、缩、倾——最动人的背影\n    父亲离去：背影混入来来往往的人里\n  别后思念：读父亲来信，泪光中又见背影\n  线索：背影\n    四次出现：点题 → 买橘 → 离别 → 思念' } },
      { name: '知识结构图', sub: ['通用'], desc: '把要点排成一张图，一层一层展开（怎样做课堂笔记的例子）', title: '怎样做好课堂笔记', p: { outline: '课堂笔记\n  记什么\n    老师反复强调的重点\n    自己没听懂的地方\n    典型例题的思路\n  怎么记\n    先听后记：听懂了再动笔\n    多用关键词和符号，不抄整句\n    留出空白，课后补充\n  课后怎么用\n    当天整理：补全、订正\n    标出疑问，及时去问\n    复习时先看笔记，再做题' } },
      { name: '秦统一中国', sub: ['历史'], desc: '一课的知识结构：灭六国、中央集权、巩固统一的措施、意义', title: '秦统一中国', p: { outline: '秦统一中国\n  秦灭六国\n    时间：公元前 230 年至公元前 221 年\n    顺序：韩、赵、魏、楚、燕、齐\n    结果：公元前 221 年秦朝建立，定都咸阳\n  确立中央集权制度\n    皇帝制度：最高统治者称皇帝\n    中央：设丞相、太尉、御史大夫\n    地方：推行郡县制\n  巩固统一的措施\n    文字：统一文字，把小篆作为规范文字\n    经济：统一货币、统一度量衡\n    交通：车同轨，修驰道\n    军事：北击匈奴，修筑长城；开凿灵渠\n  意义\n    结束了长期分裂割据的局面\n    我国历史上第一个统一的多民族的封建国家' } },
      { name: '做情绪的主人', sub: ['道法'], desc: '一课的知识结构：认识情绪、调节情绪的方法', title: '做情绪的主人', p: { outline: '做情绪的主人\n  认识情绪\n    基本情绪：喜、怒、哀、惧\n    情绪的作用：可能激励人，也可能妨碍人\n  情绪会相互感染\n    我的情绪会影响身边的人\n    表达情绪要看场合，顾及别人的感受\n  调节情绪的方法\n    改变认知评价：换个角度看问题\n    转移注意：做点别的事\n    合理宣泄：找人倾诉、去运动\n    放松训练：深呼吸\n  帮助他人\n    用合适的方式安慰别人\n    把积极的情绪传递给大家' } }
    ],
    norm: function (p) { var root = p.outline ? parseOutline(p.outline) : fromNode(p.root || p.tree, 0); return { root: root || { t: '中心', d: '', kids: [] } }; },
    mount: function (host, p, env) {
      var GAP = 16, HG = 78, root = p.root, all = [], T = { k: 1, ox: 0, oy: 0 }, raf = 0;
      var w = el('div', 'cw-panel cw-tree', '<div class="cw-tree-box"><div class="cw-tree-in"><svg class="cw-tree-ln" width="6000" height="4000"></svg></div></div><div class="cw-row cw-tree-ctl"></div>', host);
      var box = w.querySelector('.cw-tree-box'), inn = w.querySelector('.cw-tree-in'), svg = w.querySelector('svg'), ctl = w.querySelector('.cw-tree-ctl');
      (function walk(nd, d, col, par) {
        nd.dep = d; nd.col = col; nd.par = par; nd.open = !!(env.edit || env.thumb); nd.vis = false;   /* 编辑时、模板馆的小图里：整张图都展开 */
        nd.el = el('div', 'cw-tn d' + Math.min(d, 3) + (nd.kids.length ? ' has' : ''), '<b>' + CW.rich(nd.t) + '</b>' + (nd.d ? '<span>' + CW.rich(nd.d) + '</span>' : '') + (nd.kids.length ? '<i>' + nd.kids.length + '</i>' : ''), inn);
        nd.el.style.setProperty('--c', col); nd.el._nd = nd; all.push(nd);
        nd.kids.forEach(function (k, i) { walk(k, d + 1, d === 0 ? CW.PAL[i % CW.PAL.length] : col, nd); });
      })(root, 0, '#171717', null);
      all.forEach(function (nd) { nd.w = nd.el.offsetWidth; nd.h = nd.el.offsetHeight; nd.el.style.display = 'none'; });
      function lines() {
        var s = ''; all.forEach(function (nd) { if (!nd.vis || !nd.par || !nd.par.vis) return; var a = nd.par, x1 = a.x + a.w, y1 = a.y + a.h / 2, x2 = nd.x, y2 = nd.y + nd.h / 2, mx = (x1 + x2) / 2; s += '<path d="M' + x1.toFixed(1) + ' ' + y1.toFixed(1) + ' C' + mx.toFixed(1) + ' ' + y1.toFixed(1) + ' ' + mx.toFixed(1) + ' ' + y2.toFixed(1) + ' ' + x2.toFixed(1) + ' ' + y2.toFixed(1) + '" fill="none" stroke="' + nd.col + '" stroke-width="3" stroke-linecap="round" opacity="' + (0.55 * nd.o).toFixed(2) + '"/>'; });
        svg.innerHTML = s;
      }
      function apply() { all.forEach(function (nd) { if (!nd.vis) return; nd.el.style.left = nd.x.toFixed(1) + 'px'; nd.el.style.top = nd.y.toFixed(1) + 'px'; nd.el.style.opacity = nd.o; }); inn.style.transform = 'translate(' + T.ox.toFixed(1) + 'px,' + T.oy.toFixed(1) + 'px) scale(' + T.k.toFixed(4) + ')'; lines(); }
      function layout(anim) {
        var vis = [], maxW = [];
        (function v(nd, d) { vis.push(nd); maxW[d] = Math.max(maxW[d] || 0, nd.w); if (nd.open) nd.kids.forEach(function (k) { v(k, d + 1); }); })(root, 0);
        var X = [0], d; for (d = 1; d < maxW.length; d++) X[d] = X[d - 1] + maxW[d - 1] + HG;
        (function size(nd) { var s = 0; if (nd.open) nd.kids.forEach(function (k, i) { s += size(k) + (i ? GAP : 0); }); return nd.sub = Math.max(nd.h, s); })(root);
        (function place(nd, dd, y) { nd.tx = X[dd]; nd.ty = y + (nd.sub - nd.h) / 2; if (nd.open && nd.kids.length) { var tot = 0; nd.kids.forEach(function (k, i) { tot += k.sub + (i ? GAP : 0); }); var cy = y + (nd.sub - tot) / 2; nd.kids.forEach(function (k) { place(k, dd + 1, cy); cy += k.sub + GAP; }); } })(root, 0, 0);
        var TW = X[maxW.length - 1] + maxW[maxW.length - 1], TH = root.sub, bw = box.clientWidth, bh = box.clientHeight, k = Math.min(1.25, bw / TW, bh / TH);
        var to = { k: k, ox: (bw - TW * k) / 2, oy: (bh - TH * k) / 2 }, from = { k: T.k, ox: T.ox, oy: T.oy };
        all.forEach(function (nd) {
          var on = vis.indexOf(nd) >= 0;
          if (on && !nd.vis) { var a = nd.par; nd.x = a && a.vis ? a.x + a.w - nd.w : nd.tx; nd.y = a && a.vis ? a.y + (a.h - nd.h) / 2 : nd.ty; nd.o = 0; }
          nd.vis = on; nd.el.style.display = on ? '' : 'none'; nd.el.classList.toggle('open', nd.open && nd.kids.length > 0);
          nd.sx = nd.x; nd.sy = nd.y; nd.so = nd.o;
        });
        cancelAnimationFrame(raf);
        var t0 = performance.now(), dur = anim ? 420 : 0;
        (function step(now) {
          var u = dur ? Math.min(1, (now - t0) / dur) : 1, e = 1 - Math.pow(1 - u, 3);
          all.forEach(function (nd) { if (!nd.vis) return; nd.x = nd.sx + (nd.tx - nd.sx) * e; nd.y = nd.sy + (nd.ty - nd.sy) * e; nd.o = nd.so + (1 - nd.so) * e; });
          T.k = from.k + (to.k - from.k) * e; T.ox = from.ox + (to.ox - from.ox) * e; T.oy = from.oy + (to.oy - from.oy) * e;
          apply(); if (u < 1) raf = requestAnimationFrame(step);
        })(t0);
        var op = all.filter(function (x) { return x.kids.length && x.open; }).length, tot = all.filter(function (x) { return x.kids.length; }).length;
        cnt.textContent = tot ? '已展开 ' + op + ' / ' + tot : ''; nextB.disabled = op >= tot;
      }
      CW.own(env, function () { cancelAnimationFrame(raf); });
      function nextNode() { var hit = null; (function f(nd) { if (hit) return; if (nd.kids.length && !nd.open) { hit = nd; return; } nd.kids.forEach(f); })(root); return hit; }
      var nextB = CW.btn(ctl, CW.ICO.step + '<span>下一步</span>', function () { var nd = nextNode(); if (nd) { nd.open = true; layout(true); } }, 'pri');
      CW.btn(ctl, '全部展开', function () { all.forEach(function (x) { x.open = true; }); layout(true); });
      CW.btn(ctl, CW.ICO.reset + '<span>收起</span>', function () { all.forEach(function (x) { x.open = false; }); layout(true); });
      var cnt = el('span', 'cw-tree-cnt', '', ctl);
      el('span', 'cw-tree-hint', '点任何一个方块，也能展开或收起它下面的内容', ctl);
      CW.on(env, inn, 'click', function (e) { var t = e.target.closest('.cw-tn'); if (!t || !t._nd.kids.length) return; var nd = t._nd; nd.open = !nd.open; if (!nd.open) (function c(x) { x.kids.forEach(function (k) { k.open = false; c(k); }); })(nd); layout(true); });
      T.k = 1; root.x = 0; root.y = 0; root.o = 1; layout(false);
      return { refit: function () { } };
    }
  });

  /* ---------- 英语：单词卡 ---------- */
  function normWord(x) { x = typeof x === 'string' ? { w: x } : (x || {}); return { w: CW.str(x.w || x.word || x.en, 60).trim(), ph: CW.str(x.ph || x.phonetic, 60), pos: CW.str(x.pos, 20), cn: CW.str(x.cn || x.zh || x.meaning, 80), eg: CW.str(x.eg || x.example, 240), egcn: CW.str(x.egcn || x.egCn, 240), img: CW.str(x.img), audio: CW.str(x.audio), imgPrompt: CW.str(x.imgPrompt, 400), ai: !!x.ai }; }
  /* 没配图的词：认得出来的常见名词，用系统自带的彩色符号当一张图（不用联网，也不花钱）；认不出来的就不放图，绝不拿字母充数 */
  var EMO = {}; 'apple🍎,pear🍐,orange🍊,tangerine🍊,lemon🍋,banana🍌,watermelon🍉,grape🍇,strawberry🍓,melon🍈,cherry🍒,peach🍑,pineapple🍍,mango🥭,kiwi🥝,coconut🥥,tomato🍅,avocado🥑,fruit🍎,carrot🥕,corn🌽,potato🥔,eggplant🍆,cucumber🥒,broccoli🥦,mushroom🍄,pepper🌶️,chili🌶️,peanut🥜,vegetable🥦,bread🍞,rice🍚,noodle🍜,egg🥚,cheese🧀,meat🍖,beef🥩,hamburger🍔,burger🍔,sandwich🥪,pizza🍕,hot dog🌭,french fries🍟,fries🍟,chips🍟,cake🍰,birthday cake🎂,cookie🍪,biscuit🍪,chocolate🍫,candy🍬,ice cream🍦,donut🍩,pie🥧,salad🥗,soup🍲,dumpling🥟,mooncake🥮,popcorn🍿,honey🍯,food🍽️,breakfast🍳,lunch🍱,dinner🍽️,milk🥛,water💧,tea🍵,coffee☕,juice🥤,cola🥤,drink🥤,dog🐶,puppy🐶,cat🐱,kitten🐱,mouse🐭,rabbit🐰,fox🦊,bear🐻,panda🐼,koala🐨,tiger🐯,lion🦁,cow🐮,pig🐷,frog🐸,monkey🐵,chicken🐔,hen🐔,rooster🐓,chick🐥,duck🦆,bird🐦,penguin🐧,eagle🦅,owl🦉,horse🐴,zebra🦓,giraffe🦒,elephant🐘,sheep🐑,goat🐐,deer🦌,wolf🐺,snake🐍,turtle🐢,tortoise🐢,fish🐟,shark🦈,whale🐳,dolphin🐬,crab🦀,butterfly🦋,bee🐝,ant🐜,spider🕷️,ladybug🐞,snail🐌,kangaroo🦘,camel🐫,dinosaur🦕,dragon🐉,squirrel🐿️,hippo🦛,parrot🦜,swan🦢,octopus🐙,animal🐾,book📖,notebook📓,pen🖊️,pencil✏️,ruler📏,bag🎒,schoolbag🎒,backpack🎒,crayon🖍️,scissors✂️,paper📄,map🗺️,globe🌍,computer💻,school🏫,clock🕒,calendar📅,dictionary📕,camera📷,phone📱,telephone☎️,tv📺,television📺,radio📻,light💡,lamp💡,key🔑,door🚪,bed🛏️,sofa🛋️,umbrella☂️,box📦,gift🎁,present🎁,balloon🎈,toy🧸,ball⚽,robot🤖,bell🔔,flag🚩,money💰,letter✉️,email📧,newspaper📰,glasses👓,watch⌚,ring💍,crown👑,shirt👔,t-shirt👕,t shirt👕,dress👗,jeans👖,trousers👖,pants👖,coat🧥,jacket🧥,cap🧢,hat🎩,shoe👟,boot👢,sock🧦,glove🧤,scarf🧣,eye👁️,ear👂,nose👃,mouth👄,hand✋,foot🦶,leg🦵,arm💪,tooth🦷,heart❤️,sun☀️,sunny☀️,moon🌙,star⭐,cloud☁️,cloudy☁️,rain🌧️,rainy🌧️,snow❄️,snowy❄️,windy🌬️,storm⛈️,rainbow🌈,fire🔥,tree🌳,flower🌸,rose🌹,leaf🍃,grass🌱,mountain⛰️,hill⛰️,river🏞️,lake🏞️,sea🌊,ocean🌊,beach🏖️,island🏝️,desert🏜️,forest🌲,earth🌍,world🌍,snowman⛄,car🚗,bus🚌,taxi🚕,train🚆,subway🚇,bike🚲,bicycle🚲,motorbike🏍️,plane✈️,airplane✈️,ship🚢,boat⛵,rocket🚀,truck🚚,helicopter🚁,ambulance🚑,home🏠,house🏠,hospital🏥,bank🏦,hotel🏨,shop🏪,store🏪,supermarket🛒,park🏞️,cinema🎬,post office🏣,restaurant🍽️,station🚉,airport🛫,factory🏭,bridge🌉,city🏙️,village🏡,garden🌷,museum🏛️,football⚽,soccer⚽,basketball🏀,volleyball🏐,tennis🎾,baseball⚾,ping-pong🏓,table tennis🏓,badminton🏸,swimming🏊,swim🏊,running🏃,run🏃,skating⛸️,skiing⛷️,music🎵,song🎵,guitar🎸,piano🎹,violin🎻,drum🥁,dance💃,game🎮,movie🎬,film🎬,painting🎨,drawing🎨,christmas🎄,lantern🏮,firework🎆,red envelope🧧,birthday🎂,party🎉,medal🏅,trophy🏆,baby👶,boy👦,girl👧,man👨,woman👩,family👪,grandfather👴,grandpa👴,grandmother👵,grandma👵,king🤴,queen👸,police👮'.split(',').forEach(function (t) { var m = t.match(/^([a-z][a-z -]*)(.+)$/); if (m) EMO[m[1]] = m[2]; });
  function emoOf(w) {
    var k = CW.str(w).toLowerCase().replace(/^(a|an|the|some)\s+/, '').replace(/[^a-z -]/g, '').replace(/\s+/g, ' ').trim(); if (!k) return '';
    return EMO[k] || EMO[k.replace(/ies$/, 'y')] || EMO[k.replace(/es$/, '')] || EMO[k.replace(/s$/, '')] || '';
  }
  var EFONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Segoe UI Symbol",sans-serif';
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  CW.def('vocab', {
    name: '单词卡', sub: ['英语'], ico: '词', desc: '看图认词、听发音、翻面看释义和例句；点读板点哪个亮哪个，还能听音找图、当堂测',
    imgStyle: '真实照片的质感，像图鉴或者商品摄影：主体居中、完整，浅色干净的背景，柔和的自然光；画面里不要出现任何文字', imgSize: '1:1',
    ai: '{"words":[{"w":"apple","ph":"/ˈæpl/","pos":"n.","cn":"苹果","eg":"I eat an apple every day.","egcn":"我每天吃一个苹果。","imgPrompt":"一个红苹果"}]}（6–12 个词或短语；音标用英式 IPA，短语可以不写音标；例句只用学生学过的词）',
    fields: [{ k: 'words', l: '单词', t: 'list', row: 'w', add: '加一个词', max: 40, of: [{ k: 'w', l: '单词 / 短语', t: 'text' }, { k: 'ph', l: '音标', t: 'text' }, { k: 'pos', l: '词性', t: 'text', ph: 'n. / v. / adj.' }, { k: 'cn', l: '中文意思', t: 'text' }, { k: 'eg', l: '例句', t: 'text' }, { k: 'egcn', l: '例句翻译', t: 'text' }, { k: 'img', l: '配图', t: 'img', alt: function (o) { return o.w + '（' + o.cn + '）'; } }, { k: 'imgPrompt', l: '画面描述（给图像模型）', t: 'text' }, { k: 'audio', l: '发音（不放就用浏览器朗读）', t: 'audio', say: 'w', lang: 'en' }] }],
    presets: [{ name: '水果单词', desc: '8 个单词：认读、点读板、听音找图、选词、拼写', title: 'Fruits · 水果', p: { words: [{ w: 'apple', ph: '/ˈæpl/', pos: 'n.', cn: '苹果', eg: 'I eat an apple every day.', egcn: '我每天吃一个苹果。', imgPrompt: '一个红苹果，带一片绿叶' }, { w: 'banana', ph: '/bəˈnɑːnə/', pos: 'n.', cn: '香蕉', eg: 'Monkeys like bananas.', egcn: '猴子喜欢香蕉。', imgPrompt: '一把黄色的香蕉' }, { w: 'orange', ph: '/ˈɒrɪndʒ/', pos: 'n.', cn: '橙子', eg: 'Would you like some orange juice?', egcn: '你想喝点橙汁吗？', imgPrompt: '一个橙子，旁边是切开的半个' }, { w: 'grape', ph: '/ɡreɪp/', pos: 'n.', cn: '葡萄', eg: 'These grapes are very sweet.', egcn: '这些葡萄很甜。', imgPrompt: '一串紫色的葡萄' }, { w: 'watermelon', ph: '/ˈwɔːtəmelən/', pos: 'n.', cn: '西瓜', eg: 'We often eat watermelon in summer.', egcn: '我们夏天常吃西瓜。', imgPrompt: '一个西瓜，前面放着切好的一角' }, { w: 'strawberry', ph: '/ˈstrɔːbəri/', pos: 'n.', cn: '草莓', eg: 'Strawberries are my favourite fruit.', egcn: '草莓是我最喜欢的水果。', imgPrompt: '几颗新鲜的草莓' }, { w: 'pear', ph: '/peə(r)/', pos: 'n.', cn: '梨', eg: 'This pear is big and sweet.', egcn: '这个梨又大又甜。', imgPrompt: '一个黄绿色的梨' }, { w: 'peach', ph: '/piːtʃ/', pos: 'n.', cn: '桃子', eg: 'Peaches are soft and juicy.', egcn: '桃子又软又多汁。', imgPrompt: '两个粉红色的桃子，带绿叶' }] } }],
    norm: function (p) { return { words: CW.arr(p.words).map(normWord).filter(function (x) { return x.w; }).slice(0, 40) }; },
    mount: function (host, p, env) {
      var N = p.words.length; if (!N) { host.innerHTML = '<div class="cw-empty">还没有单词</div>'; return; }
      var st = { i: 0, flip: false, mode: 'learn', seen: {}, res: {}, ord: [], k: 0, opts: null, picked: -1, typed: null, bd: { sel: -1, names: false, g: null } };
      var w = el('div', 'cw-voc', '<div class="cw-panel cw-voc-main"></div><div class="cw-col cw-voc-side"><div class="cw-voc-top"></div><div class="cw-panel cw-fill cw-scroll cw-voc-list"></div></div>', host);
      var main = w.querySelector('.cw-voc-main'), list = w.querySelector('.cw-voc-list');
      CW.seg(w.querySelector('.cw-voc-top'), [['learn', '学单词'], ['board', '点读板'], ['pick', '看义选词'], ['spell', '听音拼写']], 'learn', function (v) { st.mode = v; st.res = {}; st.flip = false; st.k = 0; st.bd = { sel: -1, names: false, g: null }; st.ord = shuffle(p.words.map(function (x, i) { return i; })); st.i = v === 'learn' || v === 'board' ? 0 : st.ord[0]; ask(); draw(); if (v === 'spell') say(st.i); }, 'dark');
      function say(i, eg) { var x = p.words[i]; CW.speak(env, { text: eg ? x.eg : x.w, lang: 'en', audio: eg ? '' : x.audio, rate: eg ? 0.9 : 0.82 }); }
      /* 一个词的图：有配图用配图；没有，认得出来的名词用彩色符号；都没有就不放图（返回空，卡片改成只有文字的排法） */
      function pic(x, i) { var u = x.img && env.asset(x.img), em = u ? '' : emoOf(x.w); return u ? '<div class="cw-voc-pic"><img src="' + E(u) + '" alt="" draggable="false">' + (x.ai ? '<span class="cw-ai">示意图 · AI 生成</span>' : '') + '</div>' : em ? '<div class="cw-voc-pic emo" style="' + CW.tones(CW.PAL[i % CW.PAL.length]) + '"><span>' + em + '</span></div>' : ''; }
      function card(P, body) { return '<div class="cw-voc-card' + (P ? '' : ' nopic') + '">' + P + body + '</div>'; }
      /* 点读板：所有的词摆成一面图墙，点哪个亮哪个、读哪个；「听音找图」是反过来——听到一个词，在墙上把它找出来 */
      function cols(n) { return n <= 4 ? n : n <= 6 ? 3 : n <= 8 ? 4 : n === 9 ? 3 : n <= 12 ? 4 : n <= 15 ? 5 : n <= 24 ? 6 : n <= 35 ? 7 : 8; }
      function tile(x, i) {
        var B = st.bd, g = B.g, u = x.img && env.asset(x.img), em = u ? '' : emoOf(x.w), found = g && g.done[i], open = g ? found : (B.names || B.sel === i);
        var cls = (g ? (found ? ' ok' : '') + (g.wrong === i ? ' bad' : '') : (B.sel === i ? ' on' : B.sel >= 0 ? ' dim' : ''));
        return '<button type="button" class="cw-voc-t' + cls + '" data-t="' + i + '" style="' + CW.tones(CW.PAL[i % CW.PAL.length]) + '"><div class="cw-voc-tp' + (u ? '' : em ? ' emo' : ' txt') + '">' + (u ? '<img src="' + E(u) + '" alt="" draggable="false">' : em ? '<span>' + em + '</span>' : '<span>' + E(x.cn || '?') + '</span>') + '</div><b>' + (open ? E(x.w) : '&nbsp;') + '</b></button>';
      }
      function boardDraw() {
        var B = st.bd, g = B.g, c = cols(N), rows = Math.ceil(N / c), tw = (996 - 14 * (c - 1)) / c, th = (604 - 14 * (rows - 1)) / rows - 58, fin = g && g.k >= N;
        var h = '<div class="cw-voc-board" style="--n:' + c + ';--r:' + rows + ';--e:' + Math.round(Math.max(40, Math.min(tw, th) * 0.6)) + 'px;--f:' + Math.round(Math.max(18, Math.min(44, tw / 6.2))) + 'px">' + p.words.map(tile).join('') + '</div><div class="cw-row cw-voc-ctl">';
        if (!g) h += '<button type="button" class="cw-btn pri" data-a="find">' + CW.ICO.sound + '<span>听音找图</span></button><button type="button" class="cw-btn" data-a="names">' + (B.names ? '把单词藏起来' : '显示全部单词') + '</button><span class="cw-voc-fb">' + (B.sel >= 0 ? '<b>' + E(p.words[B.sel].w) + '</b>　' + E(p.words[B.sel].cn) : '点一张图：它亮起来，读给你听') + '</span>';
        else if (fin) h += '<span class="cw-voc-fb"><b class="ok">全找到了！</b>　' + N + ' 个词，点错 ' + g.miss + ' 次</span><span style="flex:1"></span><button type="button" class="cw-btn" data-a="find">' + CW.ICO.reset + '<span>再来一轮</span></button><button type="button" class="cw-btn dark" data-a="quit">回到点读</button>';
        else h += '<button type="button" class="cw-btn pri" data-a="again1">' + CW.ICO.sound + '<span>再听一遍</span></button><span class="cw-voc-fb">听到的是哪一个？在图上点出来　<b>' + (g.k + 1) + ' / ' + N + '</b>' + (g.miss ? '　点错 ' + g.miss + ' 次' : '') + '</span><span style="flex:1"></span><button type="button" class="cw-btn sm" data-a="quit">不玩了</button>';
        main.innerHTML = h + '</div>';
      }
      function findStart() { var B = st.bd; B.sel = -1; B.names = false; B.g = { ord: shuffle(p.words.map(function (x, i) { return i; })), k: 0, miss: 0, done: {}, wrong: -1, hit: {} }; st.res = {}; draw(); say(B.g.ord[0]); }
      function tap(i) {
        var B = st.bd, g = B.g;
        if (!g) { B.sel = B.sel === i ? -1 : i; st.i = i; draw(); if (B.sel === i) say(i); return; }
        if (g.k >= N || g.done[i]) return;
        var want = g.ord[g.k];
        if (i === want) { g.done[i] = 1; st.res[i] = g.hit[i] ? 0 : 1; g.wrong = -1; g.k++; CW.beep(880, 0.09); draw(); if (g.k < N) CW.after(env, 650, function () { if (st.bd.g === g) say(g.ord[g.k]); }); }
        else { g.miss++; g.hit[want] = 1; g.wrong = i; CW.beep(220, 0.14); draw(); CW.after(env, 520, function () { if (st.bd.g === g && g.wrong === i) { g.wrong = -1; draw(); } }); }
      }
      function mark(s, wd) { var k = wd.split(/\s+/)[0].replace(/[^A-Za-z]/g, ''); if (k.length > 4) k = k.slice(0, k.length - 1); if (!k) return E(s); return E(s).replace(new RegExp('\\b(' + k + '[a-z]*)', 'i'), '<b>$1</b>'); }
      function ask() { st.picked = -1; st.typed = null; if (st.mode !== 'pick') return; var others = shuffle(p.words.map(function (x, i) { return i; }).filter(function (i) { return i !== st.i; })).slice(0, 3); st.opts = shuffle(others.concat([st.i])); }
      function listDraw() { list.innerHTML = '<div class="cw-voc-g">' + p.words.map(function (x, i) { var r = st.res[i], bd = st.mode === 'board', open = st.mode === 'learn' || (bd && !st.bd.g) || r !== undefined; return '<button type="button" data-i="' + i + '" class="' + ((bd ? i === st.bd.sel : i === st.i) ? 'on ' : '') + (r === 1 ? 'ok' : r === 0 ? 'bad' : st.seen[i] && st.mode === 'learn' ? 'seen' : '') + '"><b>' + (open ? E(x.w) : '· · ·') + '</b><span>' + E(x.cn) + '</span></button>'; }).join('') + '</div>'; }
      function draw() {
        var x = p.words[st.i], done = Object.keys(st.res).length, h;
        if (st.mode === 'board') { boardDraw(); listDraw(); return; }
        if (st.mode !== 'learn' && done >= N && st.picked < 0 && st.typed === null) {
          var ok = Object.keys(st.res).filter(function (k) { return st.res[k] === 1; }).length;
          main.innerHTML = '<div class="cw-voc-end"><div class="cw-voc-sc">' + ok + '<small> / ' + N + '</small></div><p>' + (ok === N ? '全对，真棒！' : ok >= N * 0.7 ? '不错，右边标红的词再看一看' : '右边标红的词，回到「学单词」再学一遍') + '</p><button type="button" class="cw-btn pri" data-a="again">' + CW.ICO.reset + '<span>再来一次</span></button></div>';
          listDraw(); return;
        }
        if (st.mode === 'learn') {
          st.seen[st.i] = 1;
          h = card(pic(x, st.i), '<div class="cw-voc-b">' + (st.flip ? '<div class="cw-voc-cn">' + (x.pos ? '<em>' + E(x.pos) + '</em>' : '') + E(x.cn) + '</div><div class="cw-voc-w2">' + E(x.w) + '</div>' + (x.eg ? '<div class="cw-voc-eg"><p>' + mark(x.eg, x.w) + '</p>' + (x.egcn ? '<span>' + E(x.egcn) + '</span>' : '') + '</div>' : '') : '<div class="cw-voc-w" style="font-size:' + (x.w.length > 14 ? 58 : x.w.length > 9 ? 76 : 96) + 'px">' + E(x.w) + '</div><div class="cw-voc-ph">' + E(x.ph) + (x.pos ? '<em>' + E(x.pos) + '</em>' : '') + '</div>') + '</div>') +
            '<div class="cw-row cw-voc-ctl"><button type="button" class="cw-btn pri" data-a="' + (st.flip && x.eg ? 'eg' : 'say') + '">' + CW.ICO.sound + '<span>' + (st.flip && x.eg ? '读例句' : '读一读') + '</span></button><button type="button" class="cw-btn" data-a="flip">' + (st.flip ? '翻回正面' : '翻面看意思') + '</button><span style="flex:1"></span><button type="button" class="cw-btn sm" data-a="prev"' + (st.i ? '' : ' disabled') + '>上一个</button><span class="cw-voc-pg">' + (st.i + 1) + ' / ' + N + '</span><button type="button" class="cw-btn sm dark" data-a="next"' + (st.i < N - 1 ? '' : ' disabled') + '>下一个</button></div>';
        } else if (st.mode === 'pick') {
          h = card(pic(x, st.i), '<div class="cw-voc-b"><div class="cw-voc-qn">第 ' + (st.k + 1) + ' / ' + N + ' 题 · 选出对应的单词</div><div class="cw-voc-cn">' + (x.pos ? '<em>' + E(x.pos) + '</em>' : '') + E(x.cn) + '</div><div class="cw-voc-opts">' + st.opts.map(function (j) { var c = st.picked < 0 ? '' : j === st.i ? ' ok' : j === st.picked ? ' bad' : ' dim'; return '<button type="button" class="cw-opt' + c + '" data-o="' + j + '"><span>' + E(p.words[j].w) + '</span></button>'; }).join('') + '</div></div>') +
            '<div class="cw-row cw-voc-ctl"><span class="cw-voc-fb">' + (st.picked < 0 ? '' : st.picked === st.i ? '<b class="ok">答对了</b>' : '<b class="bad">正确答案：' + E(x.w) + '</b>') + '</span><span style="flex:1"></span>' + (st.picked >= 0 ? '<button type="button" class="cw-btn dark" data-a="nq">' + (st.k >= N - 1 ? '看结果' : '下一题') + '</button>' : '') + '</div>';
        } else {
          var right = st.typed !== null && st.typed.trim().toLowerCase().replace(/\s+/g, ' ') === x.w.toLowerCase();
          h = card(pic(x, st.i), '<div class="cw-voc-b"><div class="cw-voc-qn">第 ' + (st.k + 1) + ' / ' + N + ' 题 · 听发音，把单词拼出来</div><div class="cw-voc-cn">' + (x.pos ? '<em>' + E(x.pos) + '</em>' : '') + E(x.cn) + '</div>' +
            (st.typed === null ? '<input class="cw-voc-in" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="在这里拼写，按回车检查">' : '<div class="cw-voc-ans ' + (right ? 'ok' : 'bad') + '">' + (right ? '' : '<s>' + E(st.typed || '（没写）') + '</s>') + '<b>' + E(x.w) + '</b></div>') + '</div>') +
            '<div class="cw-row cw-voc-ctl"><button type="button" class="cw-btn pri" data-a="say">' + CW.ICO.sound + '<span>再听一遍</span></button>' + (st.typed === null ? '<button type="button" class="cw-btn" data-a="chk">检查</button>' : '<span class="cw-voc-fb"><b class="' + (right ? 'ok' : 'bad') + '">' + (right ? '拼对了' : '再记一记') + '</b></span>') + '<span style="flex:1"></span>' + (st.typed !== null ? '<button type="button" class="cw-btn dark" data-a="nq">' + (st.k >= N - 1 ? '看结果' : '下一题') + '</button>' : '') + '</div>';
        }
        main.innerHTML = h; listDraw();
        var inp = main.querySelector('.cw-voc-in'); if (inp && !env.edit) try { inp.focus({ preventScroll: true }); } catch (e) { }
      }
      function check() { var inp = main.querySelector('.cw-voc-in'); if (!inp) return; st.typed = inp.value; var x = p.words[st.i]; st.res[st.i] = st.typed.trim().toLowerCase().replace(/\s+/g, ' ') === x.w.toLowerCase() ? 1 : 0; draw(); }
      CW.on(env, w, 'keydown', function (e) { if (e.key === 'Enter' && e.target.classList.contains('cw-voc-in')) { e.preventDefault(); check(); } e.stopPropagation(); });
      CW.on(env, w, 'click', function (e) {
        var tl = e.target.closest('.cw-voc-t'); if (tl && st.mode === 'board') { tap(+tl.getAttribute('data-t')); return; }
        var o = e.target.closest('[data-o]'); if (o && st.picked < 0) { st.picked = +o.getAttribute('data-o'); st.res[st.i] = st.picked === st.i ? 1 : 0; say(st.i); draw(); return; }
        var li = e.target.closest('.cw-voc-g button'); if (li && st.mode === 'learn') { st.i = +li.getAttribute('data-i'); st.flip = false; draw(); say(st.i); return; }
        if (li && st.mode === 'board' && !st.bd.g) { tap(+li.getAttribute('data-i')); return; }
        var b = e.target.closest('[data-a]'); if (!b) { if (e.target.closest('.cw-voc-card') && st.mode === 'learn') { st.flip = !st.flip; draw(); } return; }
        var a = b.getAttribute('data-a');
        if (a === 'find') findStart(); else if (a === 'quit') { st.bd = { sel: -1, names: false, g: null }; st.res = {}; draw(); }
        else if (a === 'names') { st.bd.names = !st.bd.names; draw(); } else if (a === 'again1') { if (st.bd.g && st.bd.g.k < N) say(st.bd.g.ord[st.bd.g.k]); }
        else if (a === 'say') say(st.i); else if (a === 'eg') say(st.i, true);
        else if (a === 'flip') { st.flip = !st.flip; draw(); }
        else if (a === 'prev' || a === 'next') { st.i = CW.clamp(st.i + (a === 'next' ? 1 : -1), 0, N - 1); st.flip = false; draw(); say(st.i); }
        else if (a === 'chk') check();
        else if (a === 'nq') { st.k++; if (st.k < N) { st.i = st.ord[st.k]; ask(); draw(); if (st.mode === 'spell') say(st.i); } else { st.picked = -1; st.typed = null; draw(); } }
        else if (a === 'again') { st.res = {}; st.k = 0; st.ord = shuffle(st.ord); st.i = st.ord[0]; ask(); draw(); if (st.mode === 'spell') say(st.i); }
      });
      draw();
    }
  });

  /* ---------- 英语：情景对话（语文的分角色朗读也能用） ---------- */
  CW.def('dialog', {
    name: '情景对话', sub: ['英语', '语文'], ico: '话', desc: '不同角色不同嗓音，整段播放、逐句跟读、分角色扮演',
    imgStyle: '明快的校园生活插画，人物友好，画面里不要出现任何文字', imgSize: '4:3',
    ai: '{"scene":"在哪里、谁和谁、在做什么（中文一句话）","roles":["Tom","Lucy"],"lines":[{"r":"Tom","en":"Good morning!","cn":"早上好！"}],"imgPrompt":"场景画面描述"}（6–12 句，句子用学生学过的词和句型；语文的分角色朗读把 lang 写成 "zh"，台词写在 en 里）',
    fields: [{ k: 'scene', l: '情景', t: 'text' }, { k: 'lang', l: '语言', t: 'sel', opts: [['en', '英语'], ['zh', '中文（分角色朗读）']] }, { k: 'roles', l: '角色（一行一个）', t: 'lines' },
      { k: 'lines', l: '对话', t: 'list', row: 'en', add: '加一句', max: 40, of: [{ k: 'r', l: '谁说的（角色名）', t: 'text' }, { k: 'en', l: '台词', t: 'area', rows: 2 }, { k: 'cn', l: '中文', t: 'text' }, { k: 'audio', l: '配音（不放就用浏览器朗读）', t: 'audio', say: 'en', role: 'r' }] },
      { k: 'img', l: '场景图', t: 'img', alt: function (o) { return o.scene; } }, { k: 'imgPrompt', l: '画面描述（给图像模型）', t: 'area', rows: 2 }],
    presets: [
      { name: '开学第一天', sub: ['英语'], desc: '问候与自我介绍', title: 'Nice to meet you', p: { scene: '开学第一天，李明和珍妮在校门口认识了', roles: ['Li Ming', 'Jenny'], lines: [{ r: 'Li Ming', en: "Good morning! I'm Li Ming. What's your name?", cn: '早上好！我叫李明。你叫什么名字？' }, { r: 'Jenny', en: 'Good morning, Li Ming! My name is Jenny.', cn: '早上好，李明！我叫珍妮。' }, { r: 'Li Ming', en: 'Nice to meet you, Jenny.', cn: '很高兴认识你，珍妮。' }, { r: 'Jenny', en: 'Nice to meet you, too. Which class are you in?', cn: '我也很高兴认识你。你在哪个班？' }, { r: 'Li Ming', en: "I'm in Class Two, Grade Seven. How about you?", cn: '我在七年级二班。你呢？' }, { r: 'Jenny', en: "Me too! Let's go to the classroom together.", cn: '我也是！我们一起去教室吧。' }, { r: 'Li Ming', en: "Great! Let's go.", cn: '太好了！走吧。' }] } },
      { name: '口语交际 · 劝告', sub: ['语文'], desc: '中文分角色朗读：怎样劝，别人才听得进去', title: '口语交际 · 劝告', p: { lang: 'zh', scene: '课间，小宁看见同桌小安趴在走廊的栏杆上往下看', roles: ['小宁', '小安'], lines: [{ r: '小宁', en: '小安，趴在栏杆上太危险了，万一没站稳，会摔下去的。', cn: '先说清楚危险在哪里' }, { r: '小安', en: '没事儿，我就看一眼楼下的花坛，一会儿就下来。' }, { r: '小宁', en: '我知道你想看花。可是身子探出去，很容易失去平衡。', cn: '先体谅对方，再讲道理' }, { r: '小安', en: '可是站在这里，什么也看不见呀。' }, { r: '小宁', en: '咱们下楼去看好不好？走到花坛边上，看得还更清楚呢。', cn: '给一个更好的办法' }, { r: '小安', en: '这倒是个好主意。谢谢你提醒我，我以后不趴栏杆了。' }, { r: '小宁', en: '不客气。走，我陪你一起下去！' }] } }
    ],
    norm: function (p) {
      var roles = CW.lines(p.roles).map(function (r) { return CW.str(r, 20); }).slice(0, 6);
      var lines = CW.arr(p.lines).map(function (l) { l = l || {}; var r = l.r !== undefined ? l.r : l.role; if (typeof r === 'string' && !/^\d+$/.test(r.trim())) { var nm = r.trim(), k = roles.indexOf(nm); if (k < 0 && nm && roles.length < 6) { roles.push(nm); k = roles.length - 1; } r = Math.max(0, k); } return { r: parseInt(r, 10) || 0, en: CW.str(l.en || l.t || l.text, 500).trim(), cn: CW.str(l.cn || l.zh, 500), audio: CW.str(l.audio) }; }).filter(function (l) { return l.en; }).slice(0, 40);
      if (!roles.length) roles = ['A', 'B'];
      lines.forEach(function (l) { l.r = CW.clamp(l.r, 0, 99) % roles.length; });
      return { scene: CW.str(p.scene, 200), img: CW.str(p.img), ai: !!p.ai, roles: roles, lines: lines, lang: p.lang === 'zh' ? 'zh' : 'en' };
    },
    mount: function (host, p, env) {
      var n = p.lines.length; if (!n) { host.innerHTML = '<div class="cw-empty">还没有对话</div>'; return; }
      var st = { i: -1, run: false, cn: true, slow: false, me: {}, tok: 0, wait: false }, en = p.lang === 'en';
      var w = el('div', 'cw-dlg', '<div class="cw-col cw-dlg-l"></div><div class="cw-panel cw-dlg-r"><div class="cw-dlg-list cw-scroll"></div><div class="cw-row cw-dlg-ctl"></div></div>', host);
      var left = w.querySelector('.cw-dlg-l'), list = w.querySelector('.cw-dlg-list'), ctl = w.querySelector('.cw-dlg-ctl');
      function col(r) { return CW.PAL[r % CW.PAL.length]; }
      function ini(r) { var s = p.roles[r] || '?'; return E(/[A-Za-z]/.test(s.charAt(0)) ? s.charAt(0).toUpperCase() : s.slice(-1)); }
      var u = p.img && env.asset(p.img), pS = el('div', 'cw-panel cw-dlg-scene', '', left);
      pS.innerHTML = (u ? '<div class="cw-img"><img src="' + E(u) + '" alt="" draggable="false">' + (p.ai ? '<span class="cw-ai">示意图 · AI 生成</span>' : '') + '</div>' : '<div class="cw-dlg-stage">' + p.roles.slice(0, 4).map(function (r, k) { return '<div class="cw-dlg-av" data-r="' + k + '"><i style="background:' + col(k) + '">' + ini(k) + '</i><span>' + E(r) + '</span></div>'; }).join('') + '</div>') + (p.scene ? '<div class="cw-dlg-sc">' + E(p.scene) + '</div>' : '');
      var pR = CW.panel(left, '分角色', 'cw-fill');
      function roles() { pR.innerHTML = '<div class="cw-dlg-roles">' + p.roles.map(function (r, k) { return '<div class="cw-dlg-role' + (st.me[k] ? ' me' : '') + '"><i style="background:' + col(k) + '">' + ini(k) + '</i><b>' + E(r) + '</b><button type="button" class="cw-btn sm' + (st.me[k] ? ' on' : '') + '" data-me="' + k + '">' + (st.me[k] ? '学生来读 ✓' : '让学生来读') + '</button></div>'; }).join('') + '</div><div class="cw-dlg-tip">点了「让学生来读」的角色，播放到他的台词时会停下来等学生读。</div>'; }
      list.innerHTML = p.lines.map(function (l, i) { return '<div class="cw-dl ' + (l.r % 2 ? 'rt' : 'lf') + '" data-i="' + i + '"><i style="background:' + col(l.r) + '">' + ini(l.r) + '</i><div class="cw-dl-b" style="--c:' + col(l.r) + '"><small>' + E(p.roles[l.r]) + '</small><p>' + E(l.en) + '</p>' + (l.cn ? '<span>' + E(l.cn) + '</span>' : '') + '<em></em></div></div>'; }).join('');
      var rows = list.querySelectorAll('.cw-dl');
      function ui() {
        each(rows, function (r, k) { r.classList.toggle('cur', k === st.i); r.classList.toggle('wait', k === st.i && st.wait); });
        each(pS.querySelectorAll('.cw-dlg-av'), function (a) { a.classList.toggle('on', st.i >= 0 && +a.getAttribute('data-r') === p.lines[st.i].r); });
        list.classList.toggle('nocn', !st.cn);
        ctl.innerHTML = '';
        CW.btn(ctl, (st.run ? CW.ICO.pause : CW.ICO.play) + '<span>' + (st.run ? '暂停' : st.i > 0 ? '接着放' : '播放对话') + '</span>', function () { if (st.run) { st.run = false; st.tok++; st.wait = false; CW.hush(env); ui(); } else { st.run = true; go(st.i < 0 || st.i >= n - 1 ? 0 : st.i); } }, 'pri');
        CW.btn(ctl, CW.ICO.step + '<span>下一句</span>', function () { st.run = false; go(st.i + 1 >= n ? 0 : st.i + 1); });
        CW.btn(ctl, CW.ICO.reset + '<span>重来</span>', function () { st.run = false; st.tok++; st.wait = false; st.i = -1; CW.hush(env); list.scrollTop = 0; ui(); });
        var sp = el('span', '', '', ctl); sp.style.flex = '1';
        if (p.lines.some(function (l) { return l.cn; })) CW.check(ctl, '显示中文', st.cn, function (v) { st.cn = v; list.classList.toggle('nocn', !v); });
        CW.seg(ctl, [['0', '常速'], ['1', '慢速']], st.slow ? '1' : '0', function (v) { st.slow = v === '1'; });
      }
      function go(i) {
        var tok = ++st.tok; st.wait = false;
        if (i >= n) { st.run = false; st.i = -1; ui(); return; }
        st.i = i; var l = p.lines[i]; ui();
        var r = rows[i]; list.scrollTop = Math.max(0, r.offsetTop - list.clientHeight / 2 + r.offsetHeight / 2);
        function next() { if (tok !== st.tok) return; st.wait = false; if (st.run) CW.after(env, 420, function () { if (tok === st.tok) go(i + 1); }); else ui(); }
        if (st.me[l.r]) {
          var T = Math.max(3, (en ? l.en.split(/\s+/).length * 0.62 : l.en.length * 0.36) + 1.5) * (st.slow ? 1.35 : 1);
          st.wait = true; ui(); var bar = rows[i].querySelector('em'); bar.innerHTML = '<b>该你了</b><u><s style="animation-duration:' + T.toFixed(1) + 's"></s></u><button type="button" data-done="1">读完了</button>';
          CW.after(env, T * 1000, next);
        } else CW.sayThen(env, { text: l.en, lang: p.lang, audio: l.audio, role: l.r, rate: st.slow ? 0.68 : (en ? 0.92 : 0.9) }, next);
      }
      CW.on(env, w, 'click', function (e) {
        var m = e.target.closest('[data-me]'); if (m) { var k = +m.getAttribute('data-me'); st.me[k] = !st.me[k]; roles(); return; }
        if (e.target.closest('[data-done]')) { var keep = st.run; st.tok++; st.wait = false; if (keep) go(st.i + 1); else ui(); return; }
        var r = e.target.closest('.cw-dl'); if (r) { st.run = false; go(+r.getAttribute('data-i')); }
      });
      roles(); ui();
    }
  });

  /* ---------- 英语：跟读（语文朗读也能用） ---------- */
  function toks(s, lang) { return lang === 'en' ? (CW.str(s).replace(/[’‘]/g, "'").match(/[A-Za-z0-9']+|[^A-Za-z0-9'\s]+/g) || []) : Array.from(CW.str(s).replace(/\s+/g, '')); }
  function isWord(t, lang) { return lang === 'en' ? /[A-Za-z0-9]/.test(t) : /[㐀-鿿]/.test(t); }
  function key(t) { return t.toLowerCase().replace(/^'+|'+$/g, ''); }
  /* 把听到的和原句对一对：返回 { hit: [原句每个词对没对上], score } */
  CW.readScore = function (target, heard, lang) {
    var a = toks(target, lang).filter(function (t) { return isWord(t, lang); }).map(key), b = toks(heard, lang).filter(function (t) { return isWord(t, lang); }).map(key), n = a.length, m = b.length, i, j;
    var L = []; for (i = 0; i <= n; i++) { L[i] = []; for (j = 0; j <= m; j++) L[i][j] = 0; }
    for (i = n - 1; i >= 0; i--) for (j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    var hit = []; i = 0; j = 0;
    while (i < n && j < m) { if (a[i] === b[j]) { hit[i] = true; i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) { hit[i] = false; i++; } else j++; }
    for (; i < n; i++) hit[i] = false;
    var ok = hit.filter(Boolean).length, extra = Math.max(0, m - ok);
    return { hit: hit, score: n ? Math.max(0, Math.round((ok / n) * 100 - Math.min(15, extra / n * 25))) : 0 };
  };
  CW.def('shadow', {
    name: '跟读', sub: ['英语', '语文'], ico: '读', desc: '听示范、跟着读，语音识别对一对，读漏读错的词标出来',
    ai: '{"lang":"en","items":[{"en":"How are you today?","cn":"你今天好吗？"}]}（5–8 句，由易到难；语文朗读把 lang 写成 "zh"，句子写在 en 里）',
    fields: [{ k: 'lang', l: '语言', t: 'sel', opts: [['en', '英语'], ['zh', '中文']] }, { k: 'items', l: '句子', t: 'list', row: 'en', add: '加一句', max: 30, of: [{ k: 'en', l: '句子', t: 'area', rows: 2 }, { k: 'cn', l: '中文 / 提示', t: 'text' }, { k: 'audio', l: '示范朗读（不放就用浏览器朗读）', t: 'audio', say: 'en' }] }],
    presets: [
      { name: '日常用语跟读', sub: ['英语'], desc: '5 句英语，读完自动打分', title: 'Read after me', p: { lang: 'en', items: [{ en: 'How are you today?', cn: '你今天好吗？' }, { en: 'I usually get up at six thirty.', cn: '我通常六点半起床。' }, { en: 'What do you want to be when you grow up?', cn: '你长大以后想做什么？' }, { en: 'Could you please tell me how to get to the library?', cn: '你能告诉我去图书馆怎么走吗？' }, { en: 'Practice makes perfect.', cn: '熟能生巧。' }] } },
      { name: '古诗朗读', sub: ['语文'], desc: '中文跟读：《春晓》', title: '跟我读 · 春晓', p: { lang: 'zh', items: [{ en: '春眠不觉晓，处处闻啼鸟。', cn: '读出春天早晨的舒畅' }, { en: '夜来风雨声，花落知多少。', cn: '语速放慢，带一点惋惜' }] } }
    ],
    norm: function (p) { var lang = p.lang === 'zh' ? 'zh' : 'en'; return { lang: lang, items: CW.arr(p.items || p.lines).map(function (x) { x = typeof x === 'string' ? { en: x } : (x || {}); return { en: CW.str(x.en || x.t || x.text, 400).trim(), cn: CW.str(x.cn || x.zh, 300), audio: CW.str(x.audio) }; }).filter(function (x) { return x.en; }).slice(0, 30) }; },
    mount: function (host, p, env) {
      var N = p.items.length; if (!N) { host.innerHTML = '<div class="cw-empty">还没有句子</div>'; return; }
      var SR = window.SpeechRecognition || window.webkitSpeechRecognition, canRec = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
      var engine = env.asr ? 'api' : SR ? 'web' : canRec ? 'rec' : 'none', en = p.lang === 'en';
      var st = { i: 0, rec: false, busy: false, res: {}, urls: {}, err: '', stop: null, tok: 0 };
      var w = el('div', 'cw-shd', '<div class="cw-panel cw-shd-list cw-scroll"></div><div class="cw-panel cw-shd-main"></div>', host), list = w.querySelector('.cw-shd-list'), main = w.querySelector('.cw-shd-main');
      function lab(s) { return s >= 90 ? '很棒' : s >= 75 ? '不错' : s >= 55 ? '还差一点' : '再来一次'; }
      function colS(s) { return s >= 90 ? '#1d9a57' : s >= 75 ? '#2f7ff0' : s >= 55 ? '#e89a0c' : '#e5483b'; }
      function draw() {
        var it = p.items[st.i], r = st.res[st.i], tk = toks(it.en, p.lang), k = 0, len = it.en.length;
        list.innerHTML = p.items.map(function (x, i) { var q = st.res[i]; return '<button type="button" data-i="' + i + '" class="' + (i === st.i ? 'on' : '') + '"><i>' + (i + 1) + '</i><span>' + E(x.en) + '</span>' + (q && q.score !== undefined ? '<b style="background:' + colS(q.score) + '">' + q.score + '</b>' : q ? '<b style="background:#9a9a97">已读</b>' : '') + '</button>'; }).join('');
        var sent = tk.map(function (t, j) { if (!isWord(t, p.lang)) return '<span class="pu">' + E(t) + '</span>'; var h = r && r.hit ? (r.hit[k] ? ' ok' : ' bad') : ''; k++; return (en && j ? ' ' : '') + '<span class="wd' + h + '">' + E(t) + '</span>'; }).join('');
        var hint = engine === 'api' ? '用设置里配的语音识别模型打分' : engine === 'web' ? '用浏览器自带的语音识别打分（需要联网，Edge 浏览器最稳）' : engine === 'rec' ? '这个浏览器不能自动打分：录下来，和示范对比着听' : '这个浏览器用不了麦克风，只能听示范';
        main.innerHTML = '<div class="cw-shd-no">第 ' + (st.i + 1) + ' / ' + N + ' 句</div><div class="cw-shd-s' + (en ? '' : ' zh') + '" style="font-size:' + (en ? (len > 70 ? 42 : len > 40 ? 52 : 64) : (len > 24 ? 50 : 66)) + 'px">' + sent + '</div>' + (it.cn ? '<div class="cw-shd-cn">' + E(it.cn) + '</div>' : '') +
          '<div class="cw-row cw-shd-ctl"><button type="button" class="cw-btn" data-a="say">' + CW.ICO.sound + '<span>听示范</span></button><button type="button" class="cw-btn pri cw-shd-mic' + (st.rec ? ' rec' : '') + '" data-a="rec"' + (engine === 'none' || st.busy ? ' disabled' : '') + '>' + CW.ICO.mic + '<span>' + (st.rec ? '读完了，点这里' : st.busy ? '正在识别…' : r ? '再读一次' : '开始跟读') + '</span></button>' + (st.urls[st.i] ? '<button type="button" class="cw-btn" data-a="me">' + CW.ICO.play + '<span>听我读的</span></button>' : '') + '</div>' +
          '<div class="cw-shd-res">' + (st.err ? '<div class="cw-tip bad">' + E(st.err) + '</div>' : r && r.score !== undefined ? '<div class="cw-shd-sc" style="--c:' + colS(r.score) + '"><b>' + r.score + '</b><span>' + lab(r.score) + '</span></div><div class="cw-shd-fb"><div><span>识别到的</span>' + (r.heard ? E(r.heard) : '（没有听清）') + '</div>' + (r.missed.length ? '<div><span>再注意</span><em>' + r.missed.map(E).join(en ? '、' : ' ') + '</em></div>' : '<div><span>结果</span>每个' + (en ? '词' : '字') + '都读到了</div>') + '</div>' : r ? '<div class="cw-tip">录好了。点「听我读的」，再点「听示范」，对比一下。</div>' : st.rec ? '<div class="cw-shd-wave"><i></i><i></i><i></i><i></i><i></i></div>' : '<div class="cw-shd-hint">' + hint + '<br>识别结果只是帮你找问题，分数仅供参考。</div>') + '</div>' +
          '<div class="cw-row cw-shd-nav"><button type="button" class="cw-btn sm" data-a="prev"' + (st.i ? '' : ' disabled') + '>上一句</button><button type="button" class="cw-btn sm dark" data-a="next"' + (st.i < N - 1 ? '' : ' disabled') + '>下一句</button></div>';
      }
      function grade(heard) { var it = p.items[st.i], g = CW.readScore(it.en, heard, p.lang), ws = toks(it.en, p.lang).filter(function (t) { return isWord(t, p.lang); }); st.res[st.i] = { score: g.score, hit: g.hit, heard: CW.str(heard).trim(), missed: ws.filter(function (x, k) { return !g.hit[k]; }) }; if (g.score >= 90) CW.beep(880, 0.2); draw(); }
      function start() {
        if (st.rec) { if (st.stop) st.stop(); return; }
        CW.hush(env); st.err = ''; st.rec = true; delete st.res[st.i];
        var i = st.i, heard = '', chunks = [], mr = null, stream = null, rec = null, done = false, tok = ++st.tok, it = p.items[i];
        function fail(m) { st.err = m; }
        function finish() {
          if (done) return; done = true; st.rec = false; st.stop = null;
          try { if (rec) rec.stop(); } catch (e) { }
          var after = function (blob) {
            if (stream) stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) { } });
            if (tok !== st.tok || st.i !== i) { draw(); return; }
            if (blob && blob.size) { if (st.urls[i]) URL.revokeObjectURL(st.urls[i]); st.urls[i] = URL.createObjectURL(blob); }
            if (engine === 'api' && blob && blob.size) { st.busy = true; draw(); env.asr(blob, p.lang).then(function (t) { st.busy = false; if (st.i === i) grade(t); else draw(); }, function (e) { st.busy = false; st.err = '语音识别没成功：' + (e && e.message || e); draw(); }); }
            else if (engine === 'web' && !st.err) grade(heard);
            else { if (!st.err && blob && blob.size) st.res[i] = { rec: true }; draw(); }
          };
          if (mr && mr.state !== 'inactive') { mr.onstop = function () { after(new Blob(chunks, { type: mr.mimeType || 'audio/webm' })); }; try { mr.stop(); } catch (e) { after(null); } } else after(null);
        }
        st.stop = finish; draw();
        CW.after(env, ((en ? it.en.split(/\s+/).length * 0.75 : it.en.length * 0.45) + 4) * 1000, function () { if (tok === st.tok) finish(); });
        if (engine === 'web') {
          try {
            rec = new SR(); rec.lang = en ? 'en-US' : 'zh-CN'; rec.interimResults = true; rec.continuous = true;
            rec.onresult = function (e) { var s = ''; for (var k = 0; k < e.results.length; k++) s += e.results[k][0].transcript + ' '; heard = s; };
            rec.onerror = function (e) { var c = e && e.error; if (c === 'aborted') return; fail(c === 'not-allowed' || c === 'service-not-allowed' ? '没有麦克风权限：在浏览器地址栏左边把麦克风打开' : c === 'network' ? '浏览器的语音识别连不上服务，可以换 Edge 浏览器试试' : c === 'no-speech' ? '没有听到声音，离麦克风近一点再试' : '语音识别出错了（' + c + '）'); finish(); };
            rec.onend = function () { finish(); };
            rec.start();
          } catch (e) { fail('语音识别启动不了：' + (e && e.message || e)); finish(); return; }
        }
        if (canRec) navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) { stream = s; if (done) { s.getTracks().forEach(function (t) { t.stop(); }); return; } try { mr = new MediaRecorder(s); mr.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); }; mr.start(); } catch (e) { mr = null; } }, function () { if (engine !== 'web') { fail('没有麦克风权限：在浏览器地址栏左边把麦克风打开'); finish(); } });
      }
      CW.on(env, w, 'click', function (e) {
        var li = e.target.closest('.cw-shd-list button'); if (li) { if (st.stop) st.stop(); st.tok++; st.i = +li.getAttribute('data-i'); st.err = ''; st.rec = false; draw(); return; }
        var b = e.target.closest('[data-a]'); if (!b) return; var a = b.getAttribute('data-a'), it = p.items[st.i];
        if (a === 'say') CW.speak(env, { text: it.en, lang: p.lang, audio: it.audio, rate: en ? 0.88 : 0.82 });
        else if (a === 'rec') start();
        else if (a === 'me') { CW.hush(env); var au = new Audio(st.urls[st.i]); env.speaking = { stop: function () { try { au.pause(); } catch (x) { } env.speaking = null; } }; var pr = au.play(); if (pr && pr.catch) pr.catch(function () { }); }
        else if (a === 'prev' || a === 'next') { if (st.stop) st.stop(); st.tok++; st.i = CW.clamp(st.i + (a === 'next' ? 1 : -1), 0, N - 1); st.err = ''; st.rec = false; draw(); }
      });
      CW.own(env, function () { st.tok++; if (st.stop) st.stop(); Object.keys(st.urls).forEach(function (k) { try { URL.revokeObjectURL(st.urls[k]); } catch (e) { } }); });
      draw();
    }
  });

  CW.css = CW.css.concat([
    '@keyframes cwKb1{from{transform:scale(1.03)}to{transform:scale(1.17) translate(-2.2%,-1.2%)}}',
    '@keyframes cwKb2{from{transform:scale(1.17) translate(2%,1%)}to{transform:scale(1.03)}}',
    '@keyframes cwKb3{from{transform:scale(1.12) translate(-2.6%,0)}to{transform:scale(1.12) translate(2.6%,0)}}',
    '@keyframes cwFade{from{opacity:0}to{opacity:1}}',
    /* 古诗 */
    '.cw-poem{position:absolute;inset:0;overflow:hidden;background:#1a1a1a}',
    '.cw-poem-l{position:absolute;inset:0;opacity:0;transition:opacity 1.5s ease;overflow:hidden}.cw-poem-l.on{opacity:1}',
    '.cw-poem-l .kb{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;border-radius:0;transform-origin:50% 50%}',
    '.cw-poem .cw-ai{left:22px;top:22px;right:auto;bottom:auto}',
    '.cw-poem-paper{position:absolute;right:54px;top:calc(50% - 25px);transform:translateY(-50%);max-height:744px;padding:50px 46px;background:linear-gradient(180deg,rgba(252,249,241,.94),rgba(247,242,230,.94));border-radius:8px;box-shadow:0 24px 70px rgba(0,0,0,.28),0 0 0 1px rgba(120,100,70,.16);writing-mode:vertical-rl}',
    '.cw-poem-paper::before,.cw-poem-paper::after{content:"";position:absolute;left:0;right:0;height:12px;background:#6f5a41;border-radius:6px}.cw-poem-paper::before{top:-6px}.cw-poem-paper::after{bottom:-6px}',
    '.cw-poem-txt{font-family:' + CW.KAI + ';color:#2a2622;line-height:1.3}',
    '.cw-poem-h{margin-block-end:.62em;white-space:nowrap}.cw-poem-h b{font-size:1.1em;letter-spacing:.2em;font-weight:700}',
    '.cw-poem-h span{font-size:.5em;color:#7d7163;margin-inline-start:1.3em;letter-spacing:.16em}',
    '.cw-poem-h em{display:inline-block;font-style:normal;font-size:.4em;width:1.6em;height:1.6em;line-height:1.6em;text-align:center;background:#c23a2e;color:#fff;border-radius:7px;margin-inline-start:.7em;letter-spacing:0;font-weight:700}',
    '.cw-poem-ln{white-space:nowrap;letter-spacing:.19em;margin-block-start:.42em;cursor:pointer;transition:opacity .5s}',
    '.cw-poem-ln i{font-style:normal;display:inline-block;transition:opacity .7s,color .4s,background .4s}.cw-poem-ln i.pu{color:#a3978a}',
    '.cw-poem.playing .cw-poem-ln i{opacity:0}.cw-poem.playing .cw-poem-ln.in i{opacity:1}.cw-poem.playing .cw-poem-ln.in{opacity:.42}.cw-poem.playing .cw-poem-ln.cur{opacity:1}',
    '.cw-poem.m-line .cw-poem-ln{opacity:.36}.cw-poem.m-line .cw-poem-ln.cur{opacity:1}',
    '.cw-poem.m-rec .cw-poem-ln:not(.show) i:not(:first-child):not(.pu){color:transparent;background:rgba(90,70,40,.12);border-radius:10px}',
    '.cw-poem-note{position:absolute;left:54px;bottom:112px;background:rgba(22,22,22,.66);color:#fff;font-size:27px;line-height:1.5;padding:14px 24px;border-radius:18px;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);animation:cwFade .6s}',
    '.cw-poem-note b{display:block;font-family:' + CW.KAI + ';font-size:21px;font-weight:400;opacity:.72;letter-spacing:.12em;margin-bottom:2px}',
    '.cw-poem-bar{position:absolute;left:54px;bottom:26px;display:flex;gap:10px;align-items:center;background:rgba(255,255,255,.95);border-radius:999px;padding:8px 10px;box-shadow:0 10px 34px rgba(0,0,0,.22)}',
    '.cw-poem-side{position:absolute;left:54px;top:54px;width:600px;max-height:640px;background:rgba(255,255,255,.97);border-radius:22px;padding:24px 26px;box-shadow:0 24px 70px rgba(0,0,0,.28);transform:translateX(-720px);transition:transform .35s ease;z-index:4}.cw-poem-side.on{transform:none}',
    '.cw-poem-about{font-size:21px;line-height:1.7;color:#333;margin-bottom:14px}',
    /* 生字 */
    '.cw-hz{display:grid;grid-template-columns:132px 1fr 440px;gap:18px;height:100%}',
    '.cw-hz-list{display:flex;flex-direction:column;gap:10px;padding:2px}',
    '.cw-stage .cw-hz-list button{background:#fff;border-radius:18px;box-shadow:0 0 0 1px #e6e6e3;padding:8px 0 10px;display:flex;flex-direction:column;align-items:center;flex:none}',
    '.cw-hz-list b{font-family:' + CW.KAI + ';font-size:54px;line-height:1.15;font-weight:400}.cw-hz-list span{font-size:16px;color:#7a7a77}',
    '.cw-stage .cw-hz-list button.on{background:#171717;color:#fff;box-shadow:none}.cw-hz-list button.on span{color:#c9c9c6}',
    '.cw-hz-main{display:flex;flex-direction:column;align-items:center;padding:22px 26px 18px}',
    '.cw-hz-cv{flex:none}.cw-hz-cv canvas{border-radius:26px;cursor:crosshair}',
    '.cw-hz-msg{height:44px;line-height:44px;font-size:21px;color:#5c5c5a;font-weight:600;white-space:nowrap}.cw-hz-msg.ok{color:#167a45}.cw-hz-msg.bad{color:#c23a2e}',
    '.cw-hz-ctl{width:100%;padding-top:14px;border-top:1px solid #ececea;margin-top:auto}',
    '.cw-hz-py{font-size:54px;font-weight:700;color:#2f7ff0;line-height:1.2;display:flex;align-items:center;gap:16px;min-height:66px}.cw-hz-py button{margin-left:auto}',
    '.cw-kv2{display:flex;gap:10px;margin-top:10px;flex-wrap:wrap}.cw-kv2 div{background:#f6f6f5;border-radius:12px;padding:6px 14px}.cw-kv2 span{font-size:14px;color:#7a7a77;display:block}.cw-kv2 b{font-size:20px}',
    '.cw-hz-words{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.cw-stage .cw-hz-words button{font-family:' + CW.KAI + ';font-size:30px;padding:4px 16px;border-radius:12px;background:#f6f6f5}.cw-hz-words button b{color:#e5483b;font-weight:400}',
    '.cw-hz-no{font-size:18px;color:#7a7a77;line-height:1.7}',
    '.cw-hz-side .cw-fill .cw-pbody{height:calc(100% - 40px);overflow:hidden}',
    /* 结构图 */
    '.cw-tree{height:100%;display:flex;flex-direction:column;padding:16px 22px}.cw-tree-box{flex:1;min-height:0;position:relative;overflow:hidden}',
    '.cw-tree-in{position:absolute;left:0;top:0;width:6000px;height:4000px;transform-origin:0 0}.cw-tree-ln{position:absolute;left:0;top:0;pointer-events:none}',
    '.cw-tn{position:absolute;left:0;top:0;border-radius:16px;padding:11px 18px;cursor:default;max-width:330px;line-height:1.4}',
    '.cw-tn b{display:block;font-size:22px;font-weight:700}.cw-tn span{display:block;font-size:17px;color:#5c5c5a;margin-top:2px;line-height:1.45}',
    '.cw-tn.d0{background:#171717;color:#fff;padding:18px 28px;border-radius:22px;max-width:300px}.cw-tn.d0 b{font-size:30px}.cw-tn.d0 span{color:#c9c9c6}',
    '.cw-tn.d1{background:var(--c);color:#fff;max-width:340px}.cw-tn.d1 b{font-size:24px}.cw-tn.d1 span{color:rgba(255,255,255,.88)}',
    '.cw-tn.d2,.cw-tn.d3{background:#fff;box-shadow:0 0 0 1.5px #e2e2df,inset 5px 0 0 var(--c);padding-left:22px;max-width:400px}.cw-tn.d3 b{font-size:20px;font-weight:600}',
    '.cw-tn>i{position:absolute;right:-13px;top:50%;margin-top:-13px;width:26px;height:26px;border-radius:50%;background:#fff;color:#171717;box-shadow:0 0 0 2px var(--c);font-style:normal;font-size:14px;font-weight:700;display:grid;place-items:center;cursor:pointer}',
    '.cw-tn.open>i{display:none}.cw-tn.has{cursor:pointer}',
    '.cw-tree-ctl{padding-top:12px;border-top:1px solid #ececea}.cw-tree-cnt{font-size:16px;color:#9a9a97;margin-left:6px}.cw-tree-hint{margin-left:auto;font-size:16px;color:#b0b0ad}',
    /* 单词卡 */
    '.cw-voc{display:grid;grid-template-columns:1fr 470px;gap:18px;height:100%}',
    '.cw-voc-main{display:flex;flex-direction:column;padding:22px;min-height:0}',
    '.cw-voc-card{flex:1;min-height:0;display:grid;grid-template-columns:500px 1fr;gap:28px;align-items:center;cursor:pointer}',
    '.cw-voc-pic{position:relative;width:500px;height:500px;border-radius:28px;overflow:hidden;background:#f1f1ef}.cw-voc-pic img{width:100%;height:100%;object-fit:cover;display:block}',
    '.cw-voc-pic.emo,.cw-voc-tp.emo{display:grid;place-items:center;background:radial-gradient(circle at 32% 26%,#fff 0,rgba(255,255,255,.2) 62%),var(--c1)}.cw-voc-pic.emo span{font-size:290px;line-height:1;font-family:' + EFONT + ';filter:drop-shadow(0 16px 18px rgba(0,0,0,.16))}',
    '.cw-voc-card.nopic{grid-template-columns:1fr;justify-items:center;text-align:center}.cw-voc-card.nopic .cw-voc-b{width:100%;max-width:920px}.cw-voc-card.nopic .cw-voc-eg{display:inline-block;text-align:left}.cw-voc-card.nopic .cw-voc-ans{justify-content:center}',
    '.cw-voc-board{flex:1;min-height:0;display:grid;grid-template-columns:repeat(var(--n),1fr);grid-template-rows:repeat(var(--r),1fr);gap:14px}',
    '.cw-stage .cw-voc-t{display:flex;flex-direction:column;min-width:0;min-height:0;border-radius:22px;background:#fff;box-shadow:0 0 0 1.5px #e6e6e3 inset;padding:8px 8px 0;transition:transform .18s,opacity .18s,box-shadow .18s,filter .18s}',
    '.cw-voc-tp{position:relative;flex:1;min-height:0;border-radius:16px;overflow:hidden;background:#f1f1ef}.cw-voc-tp img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}.cw-voc-tp.emo span{font-size:var(--e);line-height:1;font-family:' + EFONT + ';filter:drop-shadow(0 8px 10px rgba(0,0,0,.14))}',
    '.cw-voc-tp.txt{display:grid;place-items:center;background:var(--c1)}.cw-voc-tp.txt span{font-size:calc(var(--f) * 1.05);font-weight:800;color:var(--c2);padding:0 10px;text-align:center;line-height:1.25}',
    '.cw-voc-t>b{flex:none;height:58px;display:grid;place-items:center;font-size:var(--f);font-weight:800;white-space:nowrap;overflow:hidden;max-width:100%}',
    '.cw-stage .cw-voc-t.on{transform:scale(1.035);box-shadow:0 0 0 4px var(--c) inset,0 14px 34px var(--c3);z-index:1}.cw-voc-t.on>b{color:var(--c2)}.cw-voc-t.dim{opacity:.42;filter:saturate(.5)}',
    '.cw-stage .cw-voc-t.ok{box-shadow:0 0 0 4px #22a35a inset}.cw-voc-t.ok>b{color:#167a45}.cw-stage .cw-voc-t.bad{box-shadow:0 0 0 4px #e5483b inset;animation:cwVocNo .42s}@keyframes cwVocNo{20%{transform:translateX(-9px)}45%{transform:translateX(8px)}70%{transform:translateX(-5px)}}',
    '.cw-voc-b{min-width:0}.cw-voc-w{font-weight:800;line-height:1.1;letter-spacing:-1px;word-break:break-word}.cw-voc-w2{font-size:34px;font-weight:700;color:#2f7ff0;margin-top:4px}',
    '.cw-voc-ph{font-size:34px;color:#7a7a77;margin-top:14px;font-family:"Lucida Sans Unicode","Arial Unicode MS","Segoe UI",sans-serif}.cw-voc-ph em,.cw-voc-cn em{font-style:italic;font-size:26px;color:#2f7ff0;margin:0 12px;font-family:Georgia,serif}.cw-voc-cn em{margin-left:0}',
    '.cw-voc-cn{font-size:66px;font-weight:800;line-height:1.25}',
    '.cw-voc-eg{margin-top:22px;border-left:5px solid #2f7ff0;padding-left:18px}.cw-voc-eg p{margin:0;font-size:32px;line-height:1.4}.cw-voc-eg p b{color:#2f7ff0}.cw-voc-eg span{font-size:23px;color:#7a7a77}',
    '.cw-voc-ctl{padding-top:16px;border-top:1px solid #ececea;margin-top:16px;min-height:63px}.cw-voc-pg{font-size:18px;color:#7a7a77;font-variant-numeric:tabular-nums;min-width:64px;text-align:center}',
    '.cw-voc-top{display:flex}.cw-voc-list{padding:14px}.cw-voc-g{display:grid;grid-template-columns:1fr 1fr;gap:8px}',
    '.cw-stage .cw-voc-g button{text-align:left;background:#f6f6f5;border-radius:14px;padding:9px 14px;min-width:0;box-shadow:inset 4px 0 0 transparent}.cw-voc-g b{display:block;font-size:21px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.cw-voc-g span{font-size:16px;color:#7a7a77}',
    '.cw-stage .cw-voc-g button.on{background:#171717;color:#fff}.cw-voc-g button.on span{color:#c9c9c6}.cw-stage .cw-voc-g button.seen{box-shadow:inset 4px 0 0 #2f7ff0}.cw-stage .cw-voc-g button.ok{box-shadow:inset 4px 0 0 #1d9a57;background:#e9f6ee;color:#171717}.cw-stage .cw-voc-g button.bad{box-shadow:inset 4px 0 0 #e5483b;background:#fdecea;color:#171717}.cw-voc-g button.ok span,.cw-voc-g button.bad span{color:#7a7a77}',
    '.cw-voc-qn{font-size:19px;color:#9a9a97;margin-bottom:8px}.cw-voc-opts{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:22px}.cw-voc-opts .cw-opt{justify-content:center;font-size:28px;font-weight:700;min-height:78px}',
    '.cw-voc-fb b{font-size:22px}.cw-voc-fb b.ok{color:#167a45}.cw-voc-fb b.bad{color:#c23a2e}',
    '.cw-stage .cw-voc-in{margin-top:24px;width:100%;height:84px;border-radius:18px;border:2.5px solid #dcdcd9;padding:0 24px;font-size:44px;font-weight:700;outline:none;background:#fff;letter-spacing:1px}.cw-stage .cw-voc-in:focus{border-color:#2f7ff0}',
    '.cw-voc-ans{margin-top:24px;font-size:50px;font-weight:800;display:flex;gap:22px;align-items:baseline;flex-wrap:wrap}.cw-voc-ans s{color:#c23a2e;font-weight:600;font-size:38px}.cw-voc-ans.ok b{color:#167a45}',
    '.cw-voc-end{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px}.cw-voc-sc{font-size:150px;font-weight:800;color:#2f7ff0;line-height:1}.cw-voc-sc small{font-size:54px;color:#9a9a97}.cw-voc-end p{font-size:26px;color:#5c5c5a;margin:6px 0 22px}',
    /* 对话 */
    '.cw-dlg{display:grid;grid-template-columns:520px 1fr;gap:18px;height:100%}',
    '.cw-dlg-scene{padding:14px}.cw-dlg-scene .cw-img{height:330px}.cw-dlg-sc{font-size:19px;color:#5c5c5a;padding:10px 6px 0;line-height:1.5}',
    '.cw-dlg-stage{height:250px;border-radius:14px;background:linear-gradient(180deg,#eaf3ff,#f7f9fc);display:flex;align-items:center;justify-content:space-evenly}',
    '.cw-dlg-av{display:flex;flex-direction:column;align-items:center;gap:10px;transition:transform .25s}.cw-dlg-av i{width:104px;height:104px;border-radius:50%;display:grid;place-items:center;color:#fff;font-style:normal;font-size:46px;font-weight:800;box-shadow:0 10px 24px rgba(0,0,0,.14);transition:box-shadow .25s}.cw-dlg-av span{font-size:21px;font-weight:700}',
    '.cw-dlg-av.on{transform:translateY(-8px) scale(1.08)}.cw-dlg-av.on i{box-shadow:0 0 0 6px #fff,0 0 0 10px #171717}',
    '.cw-dlg-roles{display:flex;flex-direction:column;gap:10px}.cw-dlg-role{display:flex;align-items:center;gap:12px;background:#f6f6f5;border-radius:14px;padding:9px 12px}.cw-dlg-role i{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;color:#fff;font-style:normal;font-weight:800;font-size:19px;flex:none}.cw-dlg-role b{font-size:21px;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.cw-dlg-role.me{background:#e8f1fe}',
    '.cw-dlg-tip{font-size:16px;color:#9a9a97;margin-top:12px;line-height:1.6}',
    '.cw-dlg-r{display:flex;flex-direction:column;padding:18px 22px;min-height:0}.cw-dlg-list{flex:1;min-height:0;display:flex;flex-direction:column;gap:14px;padding:6px 8px 12px 4px;position:relative}',
    '.cw-dl{display:flex;gap:12px;align-items:flex-start;max-width:86%;cursor:pointer;flex:none}.cw-dl.rt{flex-direction:row-reverse;align-self:flex-end}',
    '.cw-dl>i{flex:none;width:46px;height:46px;border-radius:50%;display:grid;place-items:center;color:#fff;font-style:normal;font-weight:800;font-size:21px;margin-top:20px}',
    '.cw-dl-b{background:#f4f4f2;border-radius:6px 20px 20px 20px;padding:10px 18px 12px;transition:background .2s,box-shadow .2s;min-width:0}.cw-dl.rt .cw-dl-b{border-radius:20px 6px 20px 20px}',
    '.cw-dl-b small{font-size:15px;color:var(--c);font-weight:700;display:block}.cw-dl-b p{margin:0;font-size:27px;line-height:1.4;font-weight:600}.cw-dl-b span{display:block;font-size:19px;color:#7a7a77;margin-top:2px}.cw-dlg-list.nocn .cw-dl-b span{display:none}',
    '.cw-dl.cur .cw-dl-b{background:#fff;box-shadow:0 0 0 2.5px var(--c),0 10px 26px rgba(0,0,0,.1)}',
    '.cw-dl-b em{display:none;font-style:normal}.cw-dl.wait .cw-dl-b em{display:flex;align-items:center;gap:12px;margin-top:8px}.cw-dl-b em b{font-size:17px;color:#fff;background:#e5483b;border-radius:999px;padding:2px 12px}.cw-dl-b em u{flex:1;height:8px;border-radius:8px;background:#e4e4e1;overflow:hidden;min-width:120px;text-decoration:none}.cw-dl-b em s{display:block;height:100%;background:#e5483b;transform-origin:0 50%;animation:cwBar linear forwards}',
    '.cw-stage .cw-dl-b em button{font-size:17px;font-weight:700;color:#2f7ff0;white-space:nowrap}',
    '@keyframes cwBar{from{transform:scaleX(1)}to{transform:scaleX(0)}}',
    '.cw-dlg-ctl{padding-top:14px;border-top:1px solid #ececea}',
    /* 跟读 */
    '.cw-shd{display:grid;grid-template-columns:440px 1fr;gap:18px;height:100%}.cw-shd-list{padding:14px;display:flex;flex-direction:column;gap:8px}',
    '.cw-stage .cw-shd-list button{display:flex;gap:12px;align-items:center;text-align:left;background:#f6f6f5;border-radius:14px;padding:11px 14px;flex:none}.cw-shd-list i{flex:none;width:30px;height:30px;border-radius:50%;background:#e4e4e1;font-style:normal;font-weight:700;font-size:16px;display:grid;place-items:center}.cw-shd-list span{flex:1;min-width:0;font-size:19px;line-height:1.4;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.cw-shd-list b{flex:none;color:#fff;border-radius:999px;font-size:16px;padding:2px 11px}',
    '.cw-stage .cw-shd-list button.on{background:#171717;color:#fff}.cw-shd-list button.on i{background:#fff;color:#171717}',
    '.cw-shd-main{display:flex;flex-direction:column;padding:28px 40px 22px;min-height:0}.cw-shd-no{font-size:19px;color:#9a9a97}',
    '.cw-shd-s{font-weight:800;line-height:1.35;margin-top:14px;letter-spacing:-.3px}.cw-shd-s.zh{font-family:' + CW.KAI + ';font-weight:400;letter-spacing:.08em}.cw-shd-s .wd{border-radius:8px;transition:color .3s,background .3s}.cw-shd-s .wd.ok{color:#167a45}.cw-shd-s .wd.bad{color:#c23a2e;background:#fdecea;text-decoration:underline wavy #e5483b;text-underline-offset:8px}.cw-shd-s .pu{color:#9a9a97}',
    '.cw-shd-cn{font-size:25px;color:#7a7a77;margin-top:12px}.cw-shd-ctl{margin-top:28px}',
    '.cw-stage .cw-shd-mic{height:58px;padding:0 28px;font-size:21px}.cw-stage .cw-shd-mic.rec{background:#e5483b;animation:cwPulse 1.2s ease-in-out infinite}',
    '@keyframes cwPulse{0%,100%{box-shadow:0 0 0 0 rgba(229,72,59,.5)}50%{box-shadow:0 0 0 16px rgba(229,72,59,0)}}',
    '.cw-shd-res{flex:1;min-height:0;margin-top:26px;display:flex;gap:28px;align-items:flex-start}.cw-shd-res .cw-tip{font-size:20px;flex:1}',
    '.cw-shd-sc{flex:none;width:170px;height:170px;border-radius:50%;border:12px solid var(--c);display:flex;flex-direction:column;align-items:center;justify-content:center;color:var(--c)}.cw-shd-sc b{font-size:66px;line-height:1;font-weight:800}.cw-shd-sc span{font-size:19px;font-weight:700;margin-top:2px}',
    '.cw-shd-fb{flex:1;min-width:0;display:flex;flex-direction:column;gap:10px;font-size:23px;line-height:1.5}.cw-shd-fb div{background:#f6f6f5;border-radius:14px;padding:10px 16px}.cw-shd-fb span{display:block;font-size:15px;color:#9a9a97}.cw-shd-fb em{font-style:normal;color:#c23a2e;font-weight:700}',
    '.cw-shd-hint{font-size:19px;color:#9a9a97;line-height:1.7}',
    '.cw-shd-wave{display:flex;gap:9px;align-items:center;height:80px}.cw-shd-wave i{width:10px;height:26px;border-radius:6px;background:#e5483b;animation:cwWave .9s ease-in-out infinite}.cw-shd-wave i:nth-child(2){animation-delay:.12s}.cw-shd-wave i:nth-child(3){animation-delay:.24s}.cw-shd-wave i:nth-child(4){animation-delay:.36s}.cw-shd-wave i:nth-child(5){animation-delay:.48s}',
    '@keyframes cwWave{0%,100%{transform:scaleY(.5)}50%{transform:scaleY(2.6)}}',
    '.cw-shd-nav{padding-top:14px;border-top:1px solid #ececea;justify-content:flex-end}'
  ]);
});
CW_PARTS.push(function (CW) {
  var E = CW.esc, el = CW.el, each = function (l, f) { Array.prototype.forEach.call(l, f); };
  function rng(seed) { var s = (seed | 0) % 2147483647; if (s <= 0) s += 2147483646; return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; }; }
  function QS(p) { return CW.arr(p.qs).slice(0, 8); }
  var QOF = [{ k: 'q', l: '问题', t: 'area', rows: 2 }, { k: 'a', l: '参考答案', t: 'area', rows: 2 }];
  var PU = /[，。、；：？！,.;:?!「」『』《》·—…\s]/;
  /* 字幕用楷体；机器上没有楷体就退到宋体（比黑体更像片子里的字） */
  var SONG = '"Songti SC","STSong","STZhongsong","Noto Serif CJK SC","Source Han Serif SC","SimSun","宋体",serif';
  var KAI = CW.KAI.replace(/,\s*serif$/, '') + ',' + SONG, XING = KAI;

  /* ---------- 实景远景：没有配图的时候，按诗句里的意象现画一张（山、江、海、大漠、草原；晨昏昼夜雪） ----------
     o = { tone, kind, seed, low 太阳贴着地平线, fall 瀑布, boat 小船, smoke 孤烟, bird 飞鸟, tower 楼阁城关, stars 银河, herd 牛羊 } */
  var SKY = {
    dawn: { s: ['#232e58', '#76679a', '#e79f7c', '#fbdcb0'], haze: [250, 216, 184], far: [128, 120, 160], near: [24, 28, 44], sun: '#fff4da', glow: [255, 188, 128], water: [[244, 190, 150], [58, 62, 104]] },
    day: { s: ['#2c69ad', '#78aad8', '#c9deee', '#edf3f7'], haze: [224, 235, 243], far: [124, 156, 188], near: [22, 42, 44], sun: '#ffffff', glow: [255, 251, 232], water: [[188, 212, 230], [36, 84, 124]] },
    dusk: { s: ['#272650', '#8f4568', '#e88150', '#f8c676'], haze: [244, 178, 126], far: [128, 82, 102], near: [26, 18, 28], sun: '#ffd596', glow: [255, 138, 66], water: [[244, 166, 100], [62, 44, 84]] },
    night: { s: ['#040711', '#0a1230', '#182850', '#2c3e68'], haze: [62, 82, 126], far: [28, 42, 76], near: [4, 7, 14], sun: '#f6f2de', glow: [186, 206, 255], water: [[52, 70, 112], [6, 10, 24]] },
    snow: { s: ['#6a7a8f', '#9fadbd', '#cbd4dc', '#e9edf0'], haze: [230, 235, 241], far: [170, 182, 196], near: [58, 68, 82], sun: '#ffffff', glow: [255, 255, 255], water: [[198, 208, 218], [84, 100, 120]] }
  };
  function sense(s) {
    s = CW.str(s); var s2 = s.replace(/银河|河汉|星河|天河|山河/g, ''), s3 = s.replace(/[一二三四五六七八九十正腊冬]月|岁月|月份|雪山|雪峰|雪白|似雪|如雪/g, '');
    return {
      tone: /夜|月|星|银河|宵|烛/.test(s3) ? 'night' : /夕|暮|落日|黄昏|傍晚|残阳|斜阳|白日依山|晚霞/.test(s) ? 'dusk' : /雪|冰封|霜天/.test(s3) ? 'snow' : /朝辞|朝阳|晓|晨|曙|旭|日出|黎明|彩云|紫烟/.test(s) ? 'dawn' : '',
      kind: /漠|沙|戈壁|烽|胡天|塞/.test(s) ? 'sand' : /海|沧|涛|潮|洪波|澹/.test(s) ? 'sea' : /草原|牛羊|野茫|穹庐|敕勒|牧/.test(s) ? 'grass' : /江|河|湖|舟|帆|船|渡|浦|溪|水/.test(s2) ? 'river' : /山|峰|岳|岭|崖|峡|岱/.test(s) ? 'peak' : '',
      fall: /瀑|飞流|飞泉/.test(s), boat: /舟|帆|船/.test(s), smoke: /孤烟|烽烟|烟直/.test(s), bird: /雁|鸟|鹰|鹭|燕|鸥/.test(s), tower: /楼|塔|城|关|阁|烽火台/.test(s), low: /落日|夕阳|白日依山|日边|日出|旭日|红日|朝阳/.test(s), stars: /星|银河|河汉/.test(s), herd: /牛羊|羊群|牛群/.test(s)
    };
  }
  CW.vista = function (g, W, H, o) {
    o = o || {};
    var tone = SKY[o.tone] ? o.tone : 'day', T = SKY[tone], R = rng(o.seed || 7), kind = o.kind || 'peak', nt = tone === 'night', i, x, y, k;
    var tab = []; for (i = 0; i < 256; i++) tab.push(R());
    function n1(v) { var a = Math.floor(v), f = v - a; f = f * f * (3 - 2 * f); return tab[a & 255] * (1 - f) + tab[(a + 1) & 255] * f; }
    function fbm(v, oct) { var s = 0, a = 1, tot = 0; for (var q = 0; q < oct; q++) { s += a * n1(v + q * 31.7); tot += a; a *= 0.5; v *= 2.03; } return s / tot; }
    function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
    function rgb(c, a) { return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + (a === undefined ? 1 : a) + ')'; }
    function blob(cx, cy, rx, ry, c, a) { g.save(); g.translate(cx, cy); g.scale(1, ry / rx); var gr = g.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, rgb(c, a)); gr.addColorStop(1, rgb(c, 0)); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, 6.2832); g.fill(); g.restore(); }
    var hy = H * (kind === 'sea' ? 0.58 : kind === 'grass' ? 0.62 : kind === 'sand' ? 0.64 : kind === 'river' ? 0.66 : 0.8);
    /* 天 */
    var sg = g.createLinearGradient(0, 0, 0, hy); T.s.forEach(function (c, q) { sg.addColorStop(q / (T.s.length - 1), c); }); g.fillStyle = sg; g.fillRect(0, 0, W, H);
    if (nt) {
      g.fillStyle = '#fff'; for (i = 0; i < 260; i++) { g.globalAlpha = 0.15 + R() * 0.75; var sr0 = 0.5 + R() * 1.4; g.beginPath(); g.arc(R() * W, R() * hy * 0.95, sr0, 0, 6.2832); g.fill(); }
      if (o.stars) { for (i = 0; i < 1500; i++) { var u0 = R(), d0 = (R() + R() + R() - 1.5) * 0.11; x = W * (0.08 + u0 * 0.84); y = hy * (0.86 - u0 * 0.82) + d0 * H; g.globalAlpha = 0.1 + R() * 0.55; g.beginPath(); g.arc(x + d0 * W * 0.5, y, 0.4 + R() * 1.1, 0, 6.2832); g.fill(); } g.globalAlpha = 1; for (i = 0; i < 9; i++) { var u1 = i / 8; blob(W * (0.1 + u1 * 0.8), hy * (0.84 - u1 * 0.8), 190, 90, [150, 170, 230], 0.11); } }
      g.globalAlpha = 1;
    }
    function peaks(fq, ph, valley) { return function (u) { var e = CW.clamp((fbm(u * fq * 0.45 + ph, 3) - 0.2) / 0.6, 0, 1), r = 1 - Math.abs(2 * fbm(u * fq + ph * 1.9, 5) - 1), v = Math.pow(e, 1.3) * (0.34 + 0.66 * Math.pow(r, 1.2)) + 0.08 * fbm(u * fq * 4 + ph, 3) + 0.03 * fbm(u * fq * 13 + ph, 2); if (valley) v *= 0.3 + 0.8 * Math.pow(Math.abs(2 * u - 1), valley); return v; }; }
    var PK = [[0.5, 0.2, 3.6], [0.58, 0.26, 3.2], [0.68, 0.3, 2.6], [0.8, 0.3, 2.2], [0.93, 0.26, 1.9], [1.04, 0.24, 1.7]];
    var sx0 = R(), sx = W * (o.sx != null ? o.sx : 0.24 + sx0 * 0.52), sr = H * (o.low ? 0.062 : nt ? 0.036 : 0.04), sy = o.low ? (kind === 'peak' ? H * (PK[0][0] - PK[0][1] * peaks(PK[0][2], 1.7)(sx / W)) - sr * 0.25 : hy - H * (0.02 + R() * 0.05)) : H * (0.12 + R() * 0.13);
    if (!(nt && o.stars)) {
      var dayL = tone === 'day' || tone === 'snow'; g.globalCompositeOperation = 'lighter'; blob(sx, sy, H * (o.low ? 0.9 : dayL ? 0.42 : 0.6), H * (o.low ? 0.55 : dayL ? 0.42 : 0.6), T.glow, nt ? 0.28 : dayL ? 0.2 : 0.5); blob(sx, sy, sr * 3.2, sr * 3.2, T.glow, dayL ? 0.3 : 0.55); g.globalCompositeOperation = 'source-over';
      if (tone !== 'snow') { g.fillStyle = T.sun; g.beginPath(); g.arc(sx, sy, sr * (tone === 'day' && !o.low ? 0.7 : 1), 0, 6.2832); g.fill(); }
    }
    /* 云 */
    var nc = tone === 'snow' ? 9 : nt ? 3 : 7, cc = nt ? [70, 86, 130] : tone === 'day' ? [255, 255, 255] : mix(T.haze, [255, 255, 255], 0.35);
    for (i = 0; i < nc; i++) { var cx0 = R() * W, cy0 = hy * (0.1 + R() * 0.55), cw0 = 220 + R() * 420; for (k = 0; k < 5; k++) blob(cx0 + (R() - 0.5) * cw0, cy0 + (R() - 0.5) * 30, cw0 * (0.3 + R() * 0.4), 16 + R() * 26, cc, nt ? 0.2 : kind === 'grass' ? 0.5 : 0.32); }
    if (o.bird && !nt) { g.strokeStyle = rgb(T.near, 0.8); g.lineWidth = 2.2; g.lineCap = 'round'; var bx = W * (0.3 + R() * 0.4), by = hy * (0.24 + R() * 0.2); for (i = 0; i < 7; i++) { var qx = bx + (i - 3) * 34 + (R() - 0.5) * 10, qy = by + Math.abs(i - 3) * 15 + (R() - 0.5) * 6, s0 = 8 + R() * 4; g.beginPath(); g.moveTo(qx - s0, qy - s0 * 0.25); g.quadraticCurveTo(qx - s0 * 0.4, qy - s0 * 0.7, qx, qy); g.quadraticCurveTo(qx + s0 * 0.4, qy - s0 * 0.7, qx + s0, qy - s0 * 0.25); g.stroke(); } }
    /* 一层山：h(u) 是这一层的高度（0–1），越靠后的越淡，山脚化进雾里 */
    function layer(base, amp, fn, c, trees, fog) {
      var pts = []; for (x = 0; x <= W; x += 4) pts.push([x, base - amp * fn(x / W)]);
      g.beginPath(); g.moveTo(0, H); pts.forEach(function (q) { g.lineTo(q[0], q[1]); }); g.lineTo(W, H); g.closePath();
      var gr = g.createLinearGradient(0, base - amp, 0, base + H * 0.1); gr.addColorStop(0, rgb(c)); gr.addColorStop(1, rgb(mix(c, T.haze, fog))); g.fillStyle = gr; g.fill();
      if (trees) { g.fillStyle = rgb(c); g.beginPath(); for (x = 0; x <= W; x += 5) { var q0 = pts[Math.min(pts.length - 1, Math.round(x / 4))], th = trees * (0.35 + 0.65 * n1(x * 0.29 + base)); g.moveTo(x - 3.2, q0[1] + 2); g.lineTo(x, q0[1] - th); g.lineTo(x + 3.2, q0[1] + 2); } g.fill(); }
      return pts;
    }
    function hills(fq, ph) { return function (u) { return fbm(u * fq + ph, 2); }; }
    function mist(yc, hh, a) { var mg = g.createLinearGradient(0, yc - hh * 2.2, 0, yc + hh * 2.2); mg.addColorStop(0, rgb(T.haze, 0)); mg.addColorStop(0.5, rgb(T.haze, a * 0.5)); mg.addColorStop(1, rgb(T.haze, 0)); g.fillStyle = mg; g.fillRect(0, yc - hh * 2.2, W, hh * 4.4); for (var q = 0; q < 7; q++) blob(R() * W, yc + (R() - 0.5) * hh * 1.6, 240 + R() * 380, 22 + R() * 34, T.haze, a * 0.8); }
    function water(y0) {
      var wg = g.createLinearGradient(0, y0, 0, H); wg.addColorStop(0, rgb(mix(T.water[0], T.haze, 0.3))); wg.addColorStop(0.35, rgb(mix(T.water[0], T.water[1], 0.45))); wg.addColorStop(1, rgb(T.water[1])); g.fillStyle = wg; g.fillRect(0, y0, W, H - y0);
      g.globalCompositeOperation = 'lighter';
      for (i = 0; i < 150; i++) { var d = R(), yy = y0 + 3 + d * d * (H - y0), ww = (10 + R() * 70) * (0.4 + d * 1.6), off = (R() + R() - 1) * (26 + d * 190); g.fillStyle = rgb(T.glow, (nt ? 0.16 : 0.3) * (1 - d * 0.6)); g.fillRect(sx + off - ww / 2, yy, ww, 1.2 + d * 2.4); }
      g.globalCompositeOperation = 'source-over';
      for (i = 0; i < 90; i++) { var d2 = R(), y2 = y0 + 6 + d2 * (H - y0), w2 = (30 + R() * 130) * (0.4 + d2 * 1.5); g.fillStyle = 'rgba(255,255,255,' + (0.03 + R() * 0.05) + ')'; g.fillRect(R() * W - w2 / 2, y2, w2, 1 + d2 * 1.6); }
    }
    function tower(tx, ty, sc, c) {
      g.fillStyle = rgb(c); g.fillRect(tx - 64 * sc, ty - 8 * sc, 128 * sc, 30 * sc);
      for (var q = 0; q < 3; q++) { var bw = (46 - q * 9) * sc, bh = 30 * sc, yb = ty - 8 * sc - q * 40 * sc; g.fillRect(tx - bw, yb - bh, bw * 2, bh); var rw = bw + 22 * sc, yr = yb - bh; g.beginPath(); g.moveTo(tx - rw - 8 * sc, yr - 3 * sc); g.quadraticCurveTo(tx - rw * 0.6, yr + 3 * sc, tx - bw * 0.8, yr - 12 * sc); g.lineTo(tx + bw * 0.8, yr - 12 * sc); g.quadraticCurveTo(tx + rw * 0.6, yr + 3 * sc, tx + rw + 8 * sc, yr - 3 * sc); g.lineTo(tx + rw, yr + 6 * sc); g.lineTo(tx - rw, yr + 6 * sc); g.closePath(); g.fill(); }
      g.fillRect(tx - 2 * sc, ty - 8 * sc - 3 * 40 * sc - 24 * sc, 4 * sc, 30 * sc);
    }
    var L, pts, c0;
    if (kind === 'sea') {
      water(hy);
      for (i = 0; i < 3; i++) { var ic = 0.14 + R() * 0.72, iw = 0.05 + R() * 0.08, ih = H * (0.05 + R() * 0.1), f0 = peaks(9, i * 7.3 + 2); c0 = mix(T.far, T.near, 0.35 + i * 0.18); g.fillStyle = rgb(c0); g.beginPath(); g.moveTo((ic - iw * 1.6) * W, hy + 2); for (x = (ic - iw * 1.6) * W; x <= (ic + iw * 1.6) * W; x += 4) { var uu = (x / W - ic) / iw; g.lineTo(x, hy + 2 - ih * Math.exp(-uu * uu) * (0.5 + f0(x / W) * 1.4)); } g.lineTo((ic + iw * 1.6) * W, hy + 2); g.closePath(); g.fill(); }
      mist(hy, 26, 0.5);
      for (i = 0; i < 46; i++) { var d3 = i / 46, y3 = hy + 14 + d3 * d3 * (H - hy), n3 = 3 + Math.floor(R() * 4); for (k = 0; k < n3; k++) { var x3 = R() * W, w3 = (40 + R() * 150) * (0.3 + d3 * 1.7); g.strokeStyle = 'rgba(255,255,255,' + (0.05 + d3 * 0.16) + ')'; g.lineWidth = 1 + d3 * 2.6; g.beginPath(); g.moveTo(x3 - w3 / 2, y3); g.quadraticCurveTo(x3, y3 - 3 - d3 * 9, x3 + w3 / 2, y3); g.stroke(); } }
      var fr = peaks(5, 4.4); g.fillStyle = rgb(T.near); g.beginPath(); g.moveTo(0, H); for (x = 0; x <= W * 0.36; x += 4) { var uf = x / (W * 0.36); g.lineTo(x, H - H * 0.2 * (1 - uf) * (0.5 + fr(x / W))); } g.lineTo(W * 0.36, H); g.closePath(); g.fill();
    } else if (kind === 'sand') {
      var sl = nt ? mix(T.haze, [150, 150, 170], 0.3) : mix(T.haze, [232, 184, 124], 0.6), sd = nt ? T.near : mix(T.near, [116, 66, 30], 0.6), pg0 = g.createLinearGradient(0, hy, 0, H); pg0.addColorStop(0, rgb(mix(sl, T.haze, 0.5))); pg0.addColorStop(1, rgb(mix(sl, sd, 0.5))); g.fillStyle = pg0; g.fillRect(0, hy, W, H - hy);
      if (o.smoke) { var mx = sx + W * (sx > W / 2 ? -0.3 : 0.3), my = hy + 10, mc = mix(sd, T.haze, 0.35), sm = g.createLinearGradient(0, my - H * 0.34, 0, my); sm.addColorStop(0, rgb(mc, 0)); sm.addColorStop(0.3, rgb(mc, 0.3)); sm.addColorStop(1, rgb(mc, 0.85)); g.fillStyle = sm; g.beginPath(); g.moveTo(mx - 2, my); g.lineTo(mx - 6, my - H * 0.34); g.lineTo(mx + 8, my - H * 0.34); g.lineTo(mx + 2, my); g.closePath(); g.fill(); g.fillStyle = rgb(sd, 0.9); g.fillRect(mx - 7, my - 9, 14, 10); }
      g.globalCompositeOperation = 'lighter'; var rv = []; for (i = 0; i <= 40; i++) { var ru = i / 40; rv.push([sx + Math.pow(ru, 0.8) * W * (sx > W / 2 ? -0.4 : 0.4) + Math.sin(ru * 6.3) * (20 + 90 * ru), hy + 3 + Math.pow(ru, 1.6) * H * 0.2, 1 + Math.pow(ru, 1.4) * 20]); }
      g.fillStyle = rgb(T.glow, nt ? 0.3 : 0.42); g.beginPath(); rv.forEach(function (q, j) { if (j) g.lineTo(q[0], q[1] - q[2] / 2); else g.moveTo(q[0], q[1]); }); for (i = rv.length - 1; i >= 0; i--) g.lineTo(rv[i][0], rv[i][1] + rv[i][2] / 2); g.closePath(); g.fill(); g.globalCompositeOperation = 'source-over';
      for (L = 0; L < 4; L++) {
        var dt = L / 3, dc = mix(mix(sl, T.haze, 0.25), sd, Math.pow(dt, 1.15)), dbase = hy + H * (0.17 + L * 0.075), damp = H * (0.055 + L * 0.03), df = hills(1.1 + L * 0.45, L * 11.7 + 3), dp = [];
        for (x = 0; x <= W; x += 4) dp.push([x, dbase - damp * df(x / W)]);
        g.save(); g.beginPath(); g.moveTo(0, H); dp.forEach(function (q) { g.lineTo(q[0], q[1]); }); g.lineTo(W, H); g.closePath(); g.clip();
        var dg = g.createLinearGradient(0, dbase - damp, 0, dbase + H * 0.12); dg.addColorStop(0, rgb(mix(dc, T.glow, nt ? 0.06 : 0.3))); dg.addColorStop(0.5, rgb(dc)); dg.addColorStop(1, rgb(mix(dc, sd, 0.5))); g.fillStyle = dg; g.fillRect(0, 0, W, H);
        var sh = g.createLinearGradient(sx, 0, sx > W / 2 ? 0 : W, 0); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,' + (0.16 + dt * 0.14) + ')'); g.fillStyle = sh; g.fillRect(0, 0, W, H);
        g.restore();
      }
    } else if (kind === 'grass') {
      layer(hy + H * 0.012, H * 0.2, peaks(3.4, 5.1), mix(T.far, T.haze, 0.4), 0, 0.75); layer(hy + H * 0.02, H * 0.11, peaks(4.6, 8.3), mix(T.far, T.haze, 0.15), 0, 0.7); mist(hy + H * 0.01, 22, 0.5);
      var gc = nt ? [[40, 62, 84], [8, 16, 20]] : tone === 'dusk' ? [[176, 158, 78], [44, 46, 20]] : tone === 'dawn' ? [[160, 180, 116], [34, 60, 36]] : tone === 'snow' ? [[226, 232, 236], [120, 132, 140]] : [[142, 190, 98], [28, 78, 34]];
      for (L = 0; L < 4; L++) {
        pts = layer(hy + H * (0.035 + L * L * 0.036), H * (0.03 + L * 0.03), hills(0.9 + L * 0.5, L * 9.1 + 1), mix(mix(gc[0], T.haze, 0.4 - L * 0.1), gc[1], Math.pow(L / 3, 1.5)), 0, 0.3 - L * 0.08);
        if (L === 0) { for (i = 0; i < 4; i++) { var yx = W * (0.12 + R() * 0.76), yq = pts[Math.round(yx / 4)][1] + 12; g.fillStyle = 'rgba(250,248,240,.96)'; g.beginPath(); g.moveTo(yx - 9, yq); g.lineTo(yx - 9, yq - 5); g.quadraticCurveTo(yx, yq - 14, yx + 9, yq - 5); g.lineTo(yx + 9, yq); g.closePath(); g.fill(); } }
        if (L === 1) { for (i = 0; i < 5; i++) { var hcx = W * (0.1 + R() * 0.8), hn = 8 + Math.floor(R() * 16); for (k = 0; k < hn; k++) { var hx = hcx + (R() + R() - 1) * 90, hq = pts[CW.clamp(Math.round(hx / 4), 0, pts.length - 1)][1] + 12 + R() * 34; g.fillStyle = R() < 0.65 ? 'rgba(250,250,246,.95)' : 'rgba(70,48,30,.9)'; g.beginPath(); g.ellipse(hx, hq, 3.4, 2.2, 0, 0, 6.2832); g.fill(); } } }
      }
      for (i = 0; i < 900; i++) { var gx = R() * W, gd = R() * R(), gy = H - gd * H * 0.17, gh = (10 + R() * 26) * (1 - gd * 0.5); g.strokeStyle = R() < 0.5 ? rgb(mix(gc[1], gc[0], 0.55), 0.5) : rgb(gc[1], 0.75); g.lineWidth = 1.6; g.beginPath(); g.moveTo(gx, gy); g.quadraticCurveTo(gx + 3, gy - gh * 0.6, gx + 9, gy - gh); g.stroke(); }
    } else {
      var NL = kind === 'river' ? 5 : 6;
      for (L = 0; L < NL; L++) {
        var tt = L / (NL - 1), nearL = L >= NL - 2, lb, la; c0 = mix(mix(T.far, T.haze, 0.42 - tt * 0.3), T.near, Math.pow(tt, 1.25));
        if (kind === 'river') { lb = nearL ? hy + H * 0.3 : hy + (L - 1) * H * 0.012; la = nearL ? H * 0.56 : H * (0.36 - L * 0.06); } else { lb = H * PK[L][0]; la = H * PK[L][1]; }
        if (kind === 'river' && L === NL - 2) water(hy);
        pts = layer(lb, la, peaks(kind === 'river' ? 1.7 + L * 0.8 : PK[L][2], L * 13.3 + 1.7, kind === 'river' ? (nearL ? 1.5 : 0) : L === NL - 1 ? 1.6 : 0), c0, L >= NL - 3 ? 5 + L * 2.6 : 0, 0.62 - tt * 0.36);
        if (o.fall && L === NL - 3) {
          var fx = 0, fy = H; pts.forEach(function (q) { if (q[0] > W * 0.3 && q[0] < W * 0.7 && q[1] < fy) { fy = q[1]; fx = q[0]; } }); fy += 26; var fh = H * 0.27;
          g.lineCap = 'round'; for (k = 0; k < 9; k++) { var fo = (k - 4) * 2.1, fa = 0.16 + 0.34 * (1 - Math.abs(k - 4) / 5), fg = g.createLinearGradient(0, fy, 0, fy + fh); fg.addColorStop(0, 'rgba(255,255,255,0)'); fg.addColorStop(0.1, 'rgba(255,255,255,' + fa + ')'); fg.addColorStop(0.82, 'rgba(255,255,255,' + fa * 0.9 + ')'); fg.addColorStop(1, 'rgba(255,255,255,0)'); g.strokeStyle = fg; g.lineWidth = 1.6 + R() * 2; g.beginPath(); g.moveTo(fx + fo * 0.6, fy); g.bezierCurveTo(fx + fo * 0.8 + (R() - 0.5) * 4, fy + fh * 0.35, fx + fo * 1.6 + (R() - 0.5) * 6, fy + fh * 0.7, fx + fo * 2.6, fy + fh); g.stroke(); }
          blob(fx, fy + fh, 150, 46, [255, 255, 255], 0.5);
        }
        if (o.tower && L === NL - 2) { var tx0 = W * (kind === 'river' ? 0.16 : 0.24), tq = pts[Math.round(tx0 / 4)]; tower(tx0, tq[1] + 6, 1.15, c0); }
        if (L < NL - 1) mist(kind === 'river' ? hy - H * 0.02 : H * (PK[L][0] + 0.03), 30 + L * 5, (kind === 'river' && nearL ? 0.2 : 0.42) - tt * 0.18);
      }
      if (o.boat && kind === 'river') { var ox = W * (0.42 + R() * 0.2), oy = hy + (H - hy) * 0.42, kk = 1.5; g.fillStyle = rgb(T.near, 0.92); g.beginPath(); g.moveTo(ox - 34 * kk, oy - 4 * kk); g.quadraticCurveTo(ox, oy + 9 * kk, ox + 36 * kk, oy - 5 * kk); g.lineTo(ox + 26 * kk, oy + 3 * kk); g.lineTo(ox - 26 * kk, oy + 3 * kk); g.closePath(); g.fill(); g.beginPath(); g.moveTo(ox - 2 * kk, oy - 4 * kk); g.lineTo(ox - 2 * kk, oy - 50 * kk); g.quadraticCurveTo(ox + 26 * kk, oy - 30 * kk, ox + 20 * kk, oy - 6 * kk); g.closePath(); g.fill(); g.fillStyle = rgb(T.near, 0.25); g.fillRect(ox - 30 * kk, oy + 5 * kk, 60 * kk, 3 * kk); }
    }
    if (tone === 'snow') { g.fillStyle = '#fff'; for (i = 0; i < 520; i++) { g.globalAlpha = 0.3 + R() * 0.6; g.beginPath(); g.arc(R() * W, R() * H, 0.8 + R() * 2.6, 0, 6.2832); g.fill(); } g.globalAlpha = 1; }
    /* 胶片的颗粒和暗角 */
    for (i = 0; i < 2600; i++) { g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.045)'; g.fillRect(R() * W, R() * H, 1.6, 1.6); }
    var vg = g.createRadialGradient(W / 2, H / 2, H * 0.5, W / 2, H / 2, H * 1.08); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,' + (nt ? 0.5 : 0.3) + ')'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  };
  CW.vista.sense = sense;

  /* ---------- 语文：诗词短片 ----------
     整页是一块画布：一句（或一联）一个镜头，有视频放视频，有图就缓缓推拉，都没有就现画一张远景；
     字幕、片头、片尾都画在画布上，所以放映什么样、录成视频文件就是什么样 */
  function normShot(l) { l = typeof l === 'string' ? { t: l } : (l || {}); return { t: CW.str(l.t || l.text, 60).trim(), say: CW.str(l.say, 60).trim(), note: CW.str(l.note || l.cn, 400), img: CW.str(l.img), audio: CW.str(l.audio), video: CW.str(l.video), imgPrompt: CW.str(l.imgPrompt, 600), videoPrompt: CW.str(l.videoPrompt, 600), ai: !!l.ai }; }
  function sayLine(o) { return o.say || o.t; }
  function sayTitle(p, title) { return CW.str(title) + '。' + (p.dynasty ? p.dynasty + '，' : '') + CW.str(p.author); }
  CW.def('pfilm', {
    name: '诗词短片', sub: ['语文'], ico: '影', bare: true, desc: '把一首诗拍成短片：一句一个实景镜头，字幕、朗诵、配乐自己走，还能录成视频文件',
    imgStyle: '写实摄影风格，电影感宽画幅构图，大场景远景，光影层次丰富，色彩自然厚重，纪录片质感；画面里不要出现任何文字、印章和水印，不要出现现代建筑、电线、公路和穿现代衣服的人', imgSize: '16:9',
    ai: '{"author":"作者","dynasty":"朝代","lines":[{"t":"一句或一联诗（原文，带标点）","note":"这一句的意思","imgPrompt":"这个镜头的实景画面：景别、景物、光线、天气，写具体","videoPrompt":"画面怎么动：镜头的运动和景物的动态"}],"about":"背景或主旨，一两句话","qs":[{"q":"赏析问题","a":"参考答案"}]}（诗题写在这一页的 title 里；绝句一句一个镜头，律诗和长诗一联一个镜头，一共 4–8 个镜头；原文必须和教材一致，一个字都不能错，拿不准的诗不要写；画面是实景，不要写地图）',
    fields: [{ k: 'author', l: '作者', t: 'text' }, { k: 'dynasty', l: '朝代', t: 'text' },
      { k: 'lines', l: '镜头（一句或一联一个）', t: 'list', row: 't', add: '加一个镜头', max: 16, of: [{ k: 't', l: '诗句（字幕）', t: 'text' }, { k: 'note', l: '这一句的意思', t: 'area', rows: 2 },
        { k: 'img', l: '画面（不放就沿用上一个镜头的；都不放就现画一张远景）', t: 'img', alt: function (o) { return '古诗「' + o.t + '」描绘的实景画面'; } }, { k: 'imgPrompt', l: '画面描述（给图像模型）', t: 'area', rows: 2 },
        { k: 'video', l: '视频（选填：先有画面再生成，画面就动起来了）', t: 'video', frame: 'img' }, { k: 'videoPrompt', l: '镜头怎么动（给视频模型）', t: 'area', rows: 2 },
        { k: 'audio', l: '朗诵（不放就用浏览器朗读）', t: 'audio', say: sayLine, lang: 'zh', slow: 1 }, { k: 'say', l: '朗读时怎么念（有多音字、通假字就写成同音的字；不填照诗句念）', t: 'text' }] },
      { k: 'taudio', l: '片头朗诵：诗题和作者（不放就用浏览器朗读）', t: 'audio', say: function (o, sc) { return sayTitle(o, sc && sc.title); }, lang: 'zh', slow: 1 },
      { k: 'bgm', l: '配乐（不放就用内置的音色）', t: 'audio' },
      { k: 'tone', l: '没有画面时，现画的远景用什么色调', t: 'sel', opts: [['auto', '跟着诗句走'], ['dawn', '清晨'], ['day', '白天'], ['dusk', '黄昏'], ['night', '夜晚'], ['snow', '雪天']] },
      { k: 'full', l: '画面铺满整页（不留上下的电影黑边）', t: 'bool' },
      { k: 'about', l: '背景 / 主旨', t: 'area', rows: 3 }, { k: 'qs', l: '赏析问题', t: 'list', row: 'q', add: '加一个问题', of: QOF }],
    presets: [{ name: '《望庐山瀑布》', desc: '瀑布 · 紫烟 · 银河，带一张实景示例画面', title: '望庐山瀑布', p: { author: '李白', dynasty: '唐', lines: [{ t: '日照香炉生紫烟，', note: '太阳照在香炉峰上，山间升起紫色的云烟。', img: 'b:lushan-1', ai: true, imgPrompt: '清晨的庐山香炉峰，阳光从侧面照在山峰上，山间升起淡紫色的云雾，近处是苍翠的松林，远处群山层叠', videoPrompt: '镜头缓缓向前推进，紫色的云雾在山间慢慢升腾流动，阳光一点点照亮山峰' }, { t: '遥看瀑布挂前川。', note: '远远望去，瀑布像一匹白练挂在山前。', imgPrompt: '远景，高耸的青色山崖上一道白色瀑布垂直落下，像白绢挂在山前，山腰云雾缭绕，山下是幽深的山谷和树林', videoPrompt: '镜头缓慢横移，远处的瀑布静静垂落，山腰的云雾轻轻飘动' }, { t: '飞流直下三千尺，', note: '瀑布从高高的山崖上飞泻而下，好像有三千尺长。', imgPrompt: '仰拍，巨大的瀑布从极高的悬崖顶端飞泻而下，水流湍急，水雾弥漫，阳光下水花闪亮，崖壁陡峭湿润', videoPrompt: '镜头自上而下跟着水流缓缓下摇，瀑布奔涌直下，水雾翻腾' }, { t: '疑是银河落九天。', note: '让人以为是银河从天上落到了人间。', imgPrompt: '夜色初临，深蓝色的天空中银河横贯，银河的光带与山崖上的瀑布上下相接，仿佛银河从天上倾泻下来，山影深沉', videoPrompt: '镜头缓缓向上摇，从瀑布升到天上的银河，星光微微闪烁' }], about: '李白游庐山时所作。前两句写远望，后两句用夸张和比喻，把瀑布写得雄奇壮丽。', qs: [{ q: '「挂」字好在哪里？', a: '化动为静：瀑布本来是奔流的，远远看去却像一匹白布静静挂在山前。一个「挂」字写出了「遥看」时的样子。' }, { q: '后两句用了哪些修辞手法？写出了瀑布的什么特点？', a: '夸张（三千尺）和比喻（把瀑布比作银河）。写出了瀑布又高又急、气势磅礴的特点，也表现了诗人丰富的想象。' }] } }],
    norm: function (p) {
      var lines = CW.arr(typeof p.lines === 'string' ? p.lines.split(/\n+/) : p.lines).map(normShot).filter(function (l) { return l.t; }).slice(0, 16);
      return { author: CW.str(p.author, 20), dynasty: CW.str(p.dynasty, 10).replace(/[〔〕\[\]【】（）()代朝]/g, ''), tone: SKY[p.tone] ? p.tone : 'auto', lines: lines, bgm: CW.str(p.bgm), taudio: CW.str(p.taudio), music: p.music !== false, full: !!p.full, about: CW.str(p.about, 800), qs: QS(p) };
    },
    mount: function (host, p, env) {
      var n = p.lines.length; if (!n) { host.innerHTML = '<div class="cw-empty" style="padding-top:340px">还没有诗句</div>'; return; }
      var W = 1600, H = 900, BAR = p.full ? 0 : 66, LOW = BAR || 58, FADE = 1.3, title = CW.str(env.title), hasNote = p.lines.some(function (l) { return l.note; });
      var st = { mode: 'view', phase: 'idle', i: 0, prev: -1, ts: 0, tl: 0, tp: 0, tf: -9, dirty: 1, play: false, music: p.music, note: false, tok: 0, shown: {}, step: 0.3, rec: null, rows: [], last: 0 }, A = { t: 1, e: 0, s: 0 };
      var w = el('div', 'cw-film', '<div class="cw-film-cv"></div><button type="button" class="cw-film-big">' + CW.ICO.play + '<span>播放短片</span></button><div class="cw-film-bar"></div><div class="cw-poem-side cw-scroll"></div><div class="cw-film-rec"></div>', host);
      var cv = CW.canvas(w.firstChild, W, H, env), big = w.querySelector('.cw-film-big'), bar = w.querySelector('.cw-film-bar'), side = w.querySelector('.cw-poem-side'), recEl = w.querySelector('.cw-film-rec'), loop = null;
      function T() { return performance.now() / 1000; }
      function repaint() { st.dirty = 1; if (!loop || !loop.run) cv.paint(); }
      side.innerHTML = '<div class="cw-ptitle">赏析</div>' + (p.about ? '<div class="cw-poem-about">' + CW.rich(p.about) + '</div>' : ''); CW.qa(side, p.qs);

      /* 每个镜头的素材 */
      var M = p.lines.map(function (ln, i) {
        var m = { ai: ln.ai }, u = ln.img && !(env.thumb && i) ? env.asset(ln.img) : '', v = ln.video && !env.thumb ? env.asset(ln.video) : '';
        if (u) { m.im = new Image(); m.im.onload = repaint; m.im.onerror = function () { m.im = null; repaint(); }; m.im.src = u; }
        if (v) { m.v = document.createElement('video'); m.v.muted = true; m.v.playsInline = true; m.v.setAttribute('playsinline', ''); m.v.preload = 'auto'; m.v.onloadeddata = repaint; m.v.onerror = function () { m.v = null; repaint(); }; m.v.src = v; }
        return m;
      });
      CW.own(env, function () { M.forEach(function (m) { if (m.v) try { m.v.pause(); m.v.removeAttribute('src'); m.v.load(); } catch (e) { } }); });
      function imgOf(m) { return m.im && m.im.complete && m.im.naturalWidth ? { el: m.im, w: m.im.naturalWidth, h: m.im.naturalHeight, ai: m.ai } : null; }
      var feel = [];
      p.lines.forEach(function (ln, i) { var o = sense(ln.t + ' ' + ln.imgPrompt), pv = feel[i - 1]; if (!o.tone) o.tone = pv ? pv.tone : 'day'; if (!o.kind) o.kind = pv ? pv.kind : 'peak'; if (p.tone !== 'auto') o.tone = p.tone; o.seed = (i + 3) * 7919 + n * 131 + title.length * 17; feel.push(o); });
      function gen(i) { var kk = CW.clamp(cv.k || 1, 0.25, 1.25), c = document.createElement('canvas'); c.width = Math.round(W * kk); c.height = Math.round(H * kk); var g = c.getContext('2d'); g.scale(kk, kk); CW.vista(g, W, H, feel[i]); return c; }
      function src(i) {
        var m = M[i], r, j;
        if (m.v && m.v.readyState >= 2 && m.v.videoWidth) return { el: m.v, w: m.v.videoWidth, h: m.v.videoHeight, v: 1, ai: m.ai };
        if ((r = imgOf(m))) return r;
        if (M.some(function (x) { return x.im || x.v; })) { for (j = i - 1; j >= 0; j--) if ((r = imgOf(M[j]))) return r; for (j = i + 1; j < n; j++) if ((r = imgOf(M[j]))) return r; return null; }
        if (!m.gen) m.gen = gen(i);
        return { el: m.gen, w: m.gen.width, h: m.gen.height };
      }
      function dur(i) { return Math.max(5.4, 2.6 + Array.from(p.lines[i].t).length * 0.34); }
      function vplay(i) { M.forEach(function (m, k) { if (!m.v) return; try { if (k === i) { m.v.currentTime = 0; var d = m.v.duration; m.v.playbackRate = d && isFinite(d) ? CW.clamp(d / dur(i), 0.5, 1) : 1; var pr = m.v.play(); if (pr && pr.catch) pr.catch(function () { }); } else if (k !== st.prev || i < 0) m.v.pause(); } catch (e) { } }); }
      function goShot(i, roll) { var now = T(); if (i !== st.i) { st.prev = st.i; st.tp = st.ts; st.tf = now; } st.i = i; st.ts = st.tl = now; st.dirty = 1; if (roll) vplay(i); }

      /* ---- 画一帧 ---- */
      function ease(u) { u = CW.clamp(u, 0, 1); return u * u * (3 - 2 * u); }
      function drawM(g, s, i, t, a) {
        var u = CW.clamp(t / 16, 0, 1), k = i % 4, z, dx = 0, dy = 0; u = 1 - (1 - u) * (1 - u);
        if (s.v) z = 1 + 0.035 * u; else if (k === 0) { z = 1.05 + 0.11 * u; dx = 0.012 * u; dy = -0.008 * u; } else if (k === 1) { z = 1.13; dx = 0.032 - 0.064 * u; } else if (k === 2) { z = 1.17 - 0.11 * u; dx = -0.01 * u; dy = 0.006 * u; } else { z = 1.12; dy = -0.03 + 0.06 * u; }
        var sc = Math.max(W / s.w, H / s.h) * z, dw = s.w * sc, dh = s.h * sc;
        g.globalAlpha = a; try { g.drawImage(s.el, (W - dw) / 2 + dx * W, (H - dh) / 2 + dy * H, dw, dh); } catch (e) { } g.globalAlpha = 1;
      }
      function shadow(g, size) { g.shadowColor = 'rgba(0,0,0,.72)'; g.shadowBlur = size * 0.3; g.shadowOffsetY = 2; }
      function noShadow(g) { g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0; }
      function spaced(g, s, cx, cy, font, sp) { var cs = Array.from(s), wd = [], tot = 0, j, x; g.font = font; g.textBaseline = 'middle'; g.textAlign = 'left'; for (j = 0; j < cs.length; j++) { wd[j] = g.measureText(cs[j]).width; tot += wd[j] + (j ? sp : 0); } x = cx - tot / 2; for (j = 0; j < cs.length; j++) { g.fillText(cs[j], x, cy); x += wd[j] + sp; } return tot; }
      /* 一行诗：rt 是这一行已经出现了几秒（一个字一个字浮出来），mask 是背诵时只留第一个字 */
      function drawLine(g, s, cx, cy, size, rt, a, mask) {
        if (a <= 0.004) return;
        var cs = Array.from(s), sp = size * 0.13, wd = [], tot = 0, j, last = cs.length - 1, x;
        g.font = size + 'px ' + KAI; g.textBaseline = 'middle'; g.textAlign = 'left';
        for (j = 0; j < cs.length; j++) wd[j] = PU.test(cs[j]) ? size * 0.56 : Math.max(size * 0.92, g.measureText(cs[j]).width);
        while (last > 0 && PU.test(cs[last])) last--;
        for (j = 0; j <= last; j++) tot += wd[j] + (j ? sp : 0);
        x = cx - tot / 2; shadow(g, size);
        for (j = 0; j < cs.length; j++) {
          var pu = PU.test(cs[j]), r = CW.clamp((rt - j * st.step) / 0.45, 0, 1);
          if (r > 0.004) {
            if (mask && j > 0 && !pu) { noShadow(g); g.fillStyle = 'rgba(255,255,255,' + 0.24 * r * a + ')'; CW.G.rr(g, x + size * 0.06, cy - size * 0.44, wd[j] - size * 0.12, size * 0.88, size * 0.16); g.fill(); shadow(g, size); }
            else { g.fillStyle = 'rgba(255,255,255,' + (pu ? 0.74 : 1) * r * a + ')'; g.fillText(cs[j], x, cy + (1 - r) * 9); }
          }
          x += wd[j] + sp;
        }
        noShadow(g);
      }
      /* 一句太长（古文里常有）就折成两行：在最靠近中间的标点后面断开 */
      function rowsOf(t) { var cs = Array.from(t), best = -1, j; if (cs.length <= 24) return [t]; for (j = 4; j < cs.length - 4; j++) if (PU.test(cs[j]) && (best < 0 || Math.abs(j + 1 - cs.length / 2) < Math.abs(best + 1 - cs.length / 2))) best = j; if (best < 0) best = Math.floor(cs.length / 2) - 1; return [cs.slice(0, best + 1).join(''), cs.slice(best + 1).join('')]; }
      function wrap(g, s, max) { var out = [], cur = ''; Array.from(s).forEach(function (c) { if (g.measureText(cur + c).width > max && cur) { out.push(cur); cur = c; } else cur += c; }); if (cur) out.push(cur); return out.slice(0, 2); }
      function drawTitle(g, a) {
        if (a <= 0.004) return;
        var cs = Array.from(title), L = cs.length, size = Math.min(L <= 3 ? 168 : L <= 5 ? 146 : L <= 7 ? 122 : L <= 10 ? 98 : 78, Math.floor(1420 / (L * 1.2))), cy = H * 0.415;
        g.globalAlpha = a; shadow(g, size * 0.5); g.fillStyle = '#fff';
        spaced(g, title, W / 2, cy, size + 'px ' + XING, size * 0.2);
        noShadow(g); g.fillStyle = '#e2c07a'; g.fillRect(W / 2 - 70 * a, cy + size * 0.5 + 34, 140 * a, 2.5);
        if (p.author) {
          var by = (p.dynasty ? '〔' + p.dynasty + '〕' : '') + p.author, yy = cy + size * 0.5 + 86, seal = p.dynasty ? 46 : 0;
          shadow(g, 30); g.fillStyle = 'rgba(255,255,255,.94)'; var tw = spaced(g, by, W / 2 - seal / 2 - (seal ? 8 : 0), yy, '34px ' + SONG, 9); noShadow(g);
          if (seal) { var sx0 = W / 2 - seal / 2 - 8 + tw / 2 + 18; g.fillStyle = '#c23a2e'; CW.G.rr(g, sx0, yy - seal / 2, seal, seal, 9); g.fill(); g.fillStyle = '#fff'; g.font = '30px ' + KAI; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(Array.from(p.author)[0], sx0 + seal / 2, yy + 1); }
        }
        g.globalAlpha = 1;
      }
      function drawEnd(g, a, mask) {
        if (a <= 0.004) { st.rows = []; return; }
        var long = 4; p.lines.forEach(function (l) { long = Math.max(long, Array.from(l.t).length); });
        var headH = 132, room = H - 2 * LOW - 36 - headH, size = Math.min(n <= 4 ? 60 : n <= 6 ? 52 : n <= 8 ? 46 : 40, Math.floor(1260 / (long * 1.08)), Math.floor(room / n / 1.5)), gap = Math.min(size * 1.6, room / n), total = headH + n * gap, y0 = LOW + (H - 2 * LOW - total) / 2 + 14;
        g.globalAlpha = a; shadow(g, 40); g.fillStyle = '#fff'; spaced(g, title, W / 2, y0 + 22, '50px ' + XING, 12);
        g.fillStyle = 'rgba(255,255,255,.82)'; if (p.author) spaced(g, (p.dynasty ? '〔' + p.dynasty + '〕' : '') + p.author, W / 2, y0 + 76, '25px ' + SONG, 7); noShadow(g); g.globalAlpha = 1;
        st.rows = [];
        p.lines.forEach(function (l, i) { var cy = y0 + headH + gap * (i + 0.5); st.rows.push([cy - gap / 2, cy + gap / 2]); drawLine(g, l.t, W / 2, cy, size, 99, a, mask && !st.shown[i]); });
      }
      function tag(g, s) { g.font = '15px ' + CW.FONT; var tw = g.measureText(s).width; g.fillStyle = 'rgba(0,0,0,.4)'; CW.G.rr(g, 22, BAR + 18, tw + 24, 30, 15); g.fill(); g.fillStyle = 'rgba(255,255,255,.88)'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(s, 34, BAR + 33.5); }
      cv.draw = function (g) {
        var now = T(), dt = Math.min(0.1, st.last ? now - st.last : 0), i = st.i, cur = src(i), ft = now - st.tf, view = st.mode === 'view', kt = view && st.phase === 'idle' ? 0 : now - st.ts; st.last = now;
        function to(c, tg, sp) { var d = tg - c, m = dt * sp; return Math.abs(d) <= m ? tg : c + (d > 0 ? m : -m); }
        A.t = to(A.t, view && (st.phase === 'idle' || st.phase === 'title') ? 1 : 0, 1.3); A.e = to(A.e, st.mode === 'rec' || (view && st.phase === 'end') ? 1 : 0, 1.1); A.s = to(A.s, st.mode === 'line' || (view && st.phase === 'shot') ? 1 : 0, 2.6);
        g.fillStyle = '#0b0c0f'; g.fillRect(0, 0, W, H);
        if (st.prev >= 0 && ft < FADE) { var pv = src(st.prev); if (pv) drawM(g, pv, st.prev, now - st.tp, 1); if (cur) drawM(g, cur, i, kt, ease(ft / FADE)); } else if (cur) drawM(g, cur, i, kt, 1);
        var lg = g.createLinearGradient(0, H * 0.5, 0, H - BAR); lg.addColorStop(0, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(0,0,0,.62)'); g.fillStyle = lg; g.fillRect(0, H * 0.5, W, H * 0.5);
        var veil = Math.max(A.t * 0.3, A.e * 0.64); if (veil > 0.004) { g.fillStyle = 'rgba(6,8,12,' + veil + ')'; g.fillRect(0, 0, W, H); }
        if (A.s > 0.004 && A.e < 0.6) {
          var ln = p.lines[i], rows = rowsOf(ln.t), long = 1; rows.forEach(function (r) { long = Math.max(long, Array.from(r).length); });
          var size = CW.clamp(Math.floor(1340 / (long * 1.08)), 30, 66), note = st.note && ln.note && st.mode !== 'rec', sy = H - LOW - (note ? 126 : 84), sa = A.s * (1 - A.e), rt = st.mode === 'line' ? 99 : now - st.tl - 0.5, used = 0;
          rows.forEach(function (r, k) { drawLine(g, r, W / 2, sy - (rows.length - 1 - k) * size * 1.34, size, rt - used * st.step, sa, false); used += Array.from(r).length; });
          if (note) { g.font = '27px ' + CW.FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; shadow(g, 27); g.fillStyle = 'rgba(255,255,255,' + 0.9 * sa * (st.mode === 'line' ? 1 : CW.clamp(now - st.tl - 0.8, 0, 1)) + ')'; wrap(g, ln.note, 1320).forEach(function (x, k, arr) { g.fillText(x, W / 2, sy + size * 0.5 + 38 + k * 36 - (arr.length - 1) * 10); }); noShadow(g); }
        }
        drawTitle(g, A.t); drawEnd(g, A.e, st.mode === 'rec');
        if (cur && cur.ai) tag(g, cur.v ? 'AI 生成' : '示意图 · AI 生成');
        if (BAR) { g.fillStyle = '#000'; g.fillRect(0, 0, W, BAR); g.fillRect(0, H - BAR, W, BAR); }
        if (!st.rec && (st.mode === 'line' || (view && st.phase === 'shot'))) { var pw = (W - 96 - (n - 1) * 6) / n; for (var k = 0; k < n; k++) { var px = 48 + k * (pw + 6), f = k < i ? 1 : k > i ? 0 : st.mode === 'line' ? 1 : CW.clamp((now - st.tl) / dur(i), 0, 1); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(px, H - BAR - 4, pw, 3); if (f) { g.fillStyle = 'rgba(255,255,255,.92)'; g.fillRect(px, H - BAR - 4, pw * f, 3); } } }
      };

      /* ---- 配乐 ---- */
      var synth = CW.bgm(env, true), bgmA = null;
      function tap(a) { if (!CW._tap || !CW._ac || !a) return; try { if (!a._src) { a._src = CW._ac.createMediaElementSource(a); a._src.connect(CW._ac.destination); } a._src.connect(CW._tap); } catch (e) { } }
      function music(on) {
        var u = p.bgm ? env.asset(p.bgm) : '';
        if (u) { if (on) { if (!bgmA) { bgmA = new Audio(u); bgmA.loop = true; bgmA.volume = 0.34; } tap(bgmA); var pr = bgmA.play(); if (pr && pr.catch) pr.catch(function () { }); } else if (bgmA) bgmA.pause(); }
        else if (on) synth.start(); else synth.stop();
      }
      CW.own(env, function () { if (bgmA) try { bgmA.pause(); } catch (e) { } });

      /* ---- 放映 ---- */
      function say(o, next) {
        if (st.rec && !(o.audio && env.asset(o.audio))) { CW.after(env, 700 + Array.from(o.text).length * 330, next); return; }
        CW.sayThen(env, o, next); if (st.rec && env.speaking) tap(env.speaking.audio);
      }
      function shot(i, tok) {
        if (tok !== st.tok) return;
        if (i >= n) { st.phase = 'end'; st.play = false; st.dirty = 1; ui(); CW.after(env, st.rec ? 5200 : 3800, function () { if (tok !== st.tok) return; if (st.rec) recStop(true); else music(false); }); return; }
        var keep = (st.phase === 'title' && i === 0) || (st.phase === 'shot' && i === st.i);
        st.phase = 'shot'; if (keep) vplay(i); else goShot(i, true); st.tl = T(); st.step = 0.3; st.dirty = 1;
        var ln = p.lines[i], t0 = Date.now();
        say({ text: sayLine(ln), lang: 'zh', audio: ln.audio, rate: 0.78 }, function () { if (tok !== st.tok) return; CW.after(env, Math.max(1500, dur(i) * 1000 - (Date.now() - t0)), function () { shot(i + 1, tok); }); });
        var sp = env.speaking && env.speaking.audio; if (sp) { var fit = function () { if (sp.duration && isFinite(sp.duration)) st.step = CW.clamp(sp.duration * 0.86 / Math.max(1, Array.from(ln.t).length), 0.12, 0.6); }; fit(); sp.addEventListener('loadedmetadata', fit); }
      }
      function pause() { st.tok++; st.play = false; CW.hush(env); vplay(-1); music(false); ui(); }
      function play() {
        if (st.play) { pause(); return; }
        var tok = ++st.tok; st.play = true; music(st.music);
        if (st.phase === 'shot') { ui(); shot(st.i, tok); return; }
        st.phase = 'title'; goShot(0); vplay(-1); ui();
        CW.after(env, 900, function () { if (tok !== st.tok) return; say({ text: sayTitle(p, title), lang: 'zh', audio: p.taudio, rate: 0.8 }, function () { if (tok !== st.tok) return; CW.after(env, 800, function () { shot(0, tok); }); }); });
      }
      function pick(i) { if (i === st.i) { st.tl = T(); st.dirty = 1; vplay(i); } else goShot(i, true); CW.speak(env, { text: sayLine(p.lines[i]), lang: 'zh', audio: p.lines[i].audio, rate: 0.8 }); }
      function setMode(v) {
        if (st.rec) recStop(false);
        st.tok++; st.play = false; CW.hush(env); vplay(-1); music(false); st.mode = v; st.shown = {};
        if (v === 'view') { st.phase = 'idle'; goShot(0); } else if (v === 'line') { st.phase = 'shot'; st.note = true; goShot(st.i); }
        st.dirty = 1; ui();
      }
      function ui() {
        bar.innerHTML = '';
        CW.seg(bar, [['view', '欣赏'], ['line', '逐句'], ['rec', '背诵']], st.mode, setMode);
        if (st.mode === 'view') { CW.btn(bar, (st.play ? CW.ICO.pause : CW.ICO.play) + '<span>' + (st.play ? '暂停' : st.phase === 'shot' ? '接着放' : st.phase === 'end' ? '再放一遍' : '播放短片') + '</span>', play, 'pri'); if (st.phase === 'shot' || st.phase === 'title') CW.btn(bar, CW.ICO.reset + '<span>从头</span>', function () { setMode('view'); play(); }); }
        if (st.mode === 'line') { CW.btn(bar, CW.ICO.prev, function () { pick(Math.max(0, st.i - 1)); }); CW.btn(bar, CW.ICO.next, function () { pick(Math.min(n - 1, st.i + 1)); }); CW.btn(bar, CW.ICO.sound + '<span>读这一句</span>', function () { pick(st.i); }); }
        if (st.mode === 'rec') { CW.btn(bar, '全部显示', function () { p.lines.forEach(function (l, k) { st.shown[k] = 1; }); repaint(); }); CW.btn(bar, CW.ICO.reset + '<span>再来一次</span>', function () { st.shown = {}; repaint(); }); }
        if (hasNote && st.mode !== 'rec') CW.btn(bar, '译文', function (b) { st.note = !st.note; b.classList.toggle('on', st.note); repaint(); }, st.note ? 'on' : '');
        CW.btn(bar, '配乐', function (b) { st.music = !st.music; b.classList.toggle('on', st.music); if (st.play) music(st.music); }, st.music ? 'on' : '');
        if (p.about || p.qs.length) CW.btn(bar, '赏析', function (b) { b.classList.toggle('on', side.classList.toggle('on')); }, side.classList.contains('on') ? 'on' : '');
        if (st.mode === 'view' && canRec()) CW.btn(bar, '<i class="cw-film-dot"></i><span>录成视频</span>', function () { rec(); });
        big.style.display = st.mode === 'view' && !st.play && st.phase === 'idle' ? '' : 'none';
        w.classList.toggle('playing', st.play);
      }
      var hotT = 0;
      CW.on(env, w, 'pointermove', function () { w.classList.add('hot'); clearTimeout(hotT); hotT = setTimeout(function () { w.classList.remove('hot'); }, 2600); });
      CW.own(env, function () { clearTimeout(hotT); });
      CW.on(env, big, 'click', function () { play(); });
      CW.on(env, cv.el, 'click', function (e) {
        var q = cv.pos(e);
        if (st.mode === 'rec') { st.rows.forEach(function (r, k) { if (q.y >= r[0] && q.y < r[1]) st.shown[k] = !st.shown[k]; }); repaint(); }
        else if (st.mode === 'line') { if (q.x < W * 0.3) pick(Math.max(0, st.i - 1)); else if (q.x > W * 0.7) pick(Math.min(n - 1, st.i + 1)); else pick(st.i); }
        else if (!st.rec) play();
      });

      /* ---- 录成视频文件：把画布和声音一起录下来 ---- */
      function canRec() { return !env.thumb && !!(cv.el.captureStream && window.MediaRecorder); }
      /* MP4 只认 H.264 + AAC 的（到处都能放）；浏览器录不了这种就录 WebM */
      function recMimes() { return ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].filter(function (m) { try { return MediaRecorder.isTypeSupported(m); } catch (e) { return false; } }); }
      function recUI(msg) { recEl.innerHTML = msg || ''; recEl.style.display = msg ? '' : 'none'; }
      function recStop(save) {
        var r = st.rec; if (!r) return; st.rec = null; clearInterval(r.tm); r.save = save;
        try { if (r.mr.state !== 'inactive') r.mr.stop(); } catch (e) { }
        cv.fit = r.fit; cv.fit(); CW._tap = null; w.classList.remove('recording'); st.dirty = 1;
        if (save) music(false);
        if (!save) { st.tok++; st.play = false; CW.hush(env); vplay(-1); music(false); st.phase = 'idle'; goShot(0); recUI(''); ui(); }
      }
      function rec() {
        if (st.rec) { recStop(false); return; }
        setMode('view');
        var AC = window.AudioContext || window.webkitAudioContext, mime = '', r = { chunks: [], fit: cv.fit, t0: Date.now() }, stream, noVoice = p.lines.some(function (l) { return !(l.audio && env.asset(l.audio)); });
        try {
          cv.fit = function () { cv.k = 1.2; if (cv.el.width !== 1920 || cv.el.height !== 1080) { cv.el.width = 1920; cv.el.height = 1080; } }; cv.fit(); M.forEach(function (m) { m.gen = null; });
          stream = cv.el.captureStream(30);
          if (AC) { var ac = CW._ac || (CW._ac = new AC()); if (ac.state === 'suspended') ac.resume(); var dest = ac.createMediaStreamDestination(); CW._tap = ac.createDynamicsCompressor(); CW._tap.connect(dest); dest.stream.getAudioTracks().forEach(function (t) { stream.addTrack(t); }); }
          recMimes().some(function (m) { try { r.mr = new MediaRecorder(stream, { mimeType: m, videoBitsPerSecond: 6000000, audioBitsPerSecond: 128000 }); mime = m; return true; } catch (e) { return false; } });
          if (!r.mr) r.mr = new MediaRecorder(stream);
        } catch (e) { cv.fit = r.fit; cv.fit(); CW._tap = null; recUI('<b>录不了</b><span>这个浏览器不支持把画面录成视频，换 Edge 或 Chrome 试试。</span>'); CW.after(env, 4200, function () { recUI(''); }); return; }
        r.mr.ondataavailable = function (e) { if (e.data && e.data.size) r.chunks.push(e.data); };
        r.mr.onerror = function () { if (st.rec === r) { recStop(false); recUI('<b>录制出错了</b><span>换新版的 Edge 或 Chrome 再试一次。</span>'); CW.after(env, 6000, function () { if (!st.rec) recUI(''); }); } };
        r.mr.onstop = function () {
          stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) { } });
          if (!r.save || !r.chunks.length) return;
          var type = (r.mr.mimeType || mime || 'video/webm').split(';')[0], ext = /mp4/.test(type) ? 'mp4' : 'webm', blob = new Blob(r.chunks, { type: type }), name = (title || '诗词短片').replace(/[\\\/:*?"<>|]/g, '_') + '.' + ext;
          if (env.saveFile) env.saveFile(blob, name); else { var u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); URL.revokeObjectURL(u); }, 5000); }
          recUI('<b>录好了</b><span>' + E(name) + '（' + (blob.size / 1048576).toFixed(1) + ' MB）已经存到浏览器的下载文件夹。' + (ext === 'webm' ? '这个浏览器录出来的是 WebM 格式，想要 MP4 请用新版的 Edge 或 Chrome 录。' : '') + '</span>'); CW.after(env, 9000, function () { if (!st.rec) recUI(''); });
        };
        st.rec = r; w.classList.add('recording'); r.mr.start(1000);
        function tick() { var s = Math.floor((Date.now() - r.t0) / 1000); recUI('<i></i><b>正在录制 ' + ('0' + Math.floor(s / 60)).slice(-2) + ':' + ('0' + s % 60).slice(-2) + '</b><span>放完会自动存成视频文件，这期间别切到别的窗口。' + (noVoice ? '没有配音素材的句子录不进朗读声。' : '') + '</span><button type="button" data-a="stop">不录了</button>'); }
        tick(); r.tm = setInterval(tick, 1000); play();
      }
      CW.on(env, recEl, 'click', function (e) { if (e.target.closest('[data-a=stop]')) recStop(false); });
      CW.on(env, document, 'visibilitychange', function () { if (document.hidden && st.rec) { recStop(false); recUI('<b>录制停下了</b><span>录的时候不能切到别的窗口，请重新录一次。</span>'); CW.after(env, 6000, function () { if (!st.rec) recUI(''); }); } });
      CW.own(env, function () { if (st.rec) recStop(false); });

      recUI(''); ui(); cv.paint(); st.dirty = 0;
      function moving() {
        var now = T(), view = st.mode === 'view';
        if (st.play || st.rec || now - st.tf < FADE + 0.2 || !(view && st.phase === 'idle') && now - st.ts < 16.5) return true;
        if (A.t !== (view && (st.phase === 'idle' || st.phase === 'title') ? 1 : 0) || A.e !== (st.mode === 'rec' || (view && st.phase === 'end') ? 1 : 0) || A.s !== (st.mode === 'line' || (view && st.phase === 'shot') ? 1 : 0)) return true;
        return M.some(function (m) { return m.v && !m.v.paused && !m.v.ended; });
      }
      loop = CW.loop(env, function () { if (st.dirty || moving()) { st.dirty = 0; cv.paint(); } else st.last = 0; }, true);
      return { refit: function () { M.forEach(function (m) { m.gen = null; }); st.dirty = 1; } };
    }
  });

  /* ---------- 英语：场景话题（语文的口语交际也能用） ----------
     一个情景三步走：看图说 → 练句型（句子里能替换的部分点一下就换）→ 做任务（两人一组，抽任务、计时） */
  function normTw(x) { x = typeof x === 'string' ? { w: x } : (x || {}); var wd = CW.str(x.w || x.word || x.en, 60).trim(), cn = CW.str(x.cn || x.zh, 60).trim(); if (!cn && /[=＝]/.test(wd)) { var q = wd.split(/[=＝]/); wd = q[0].trim(); cn = q.slice(1).join('=').trim(); } return { w: wd, cn: cn, audio: CW.str(x.audio) }; }
  /* 句型：一行一句，行首可以写「A:」「B:」；{选项1|选项2} 是能替换的部分，{=选项1|选项2} 跟着前一个空一起换（is / are 这类要配套的）。
     返回 [{ who, toks: [{ t } 或 { k 第几个空, opts, tie }] }] */
  function parsePat(s) {
    var k = 0;
    /* AI 有时把换行写成字面上的「\n」，或者把 A、B 两句挤在一行里：先掰开 */
    s = CW.str(s).replace(/\\n/g, '\n').replace(/([。？！.?!])\s*(?=[A-D甲乙丙丁]\s*[:：])/g, '$1\n');
    return s.split(/\n+/).map(function (ln) {
      ln = ln.trim(); if (!ln) return null;
      var who = '', m = ln.match(/^([A-Za-z][A-Za-z ]{0,11}|[一-龥]{1,4})\s*[:：]\s*/), toks = [];
      if (m) { who = m[1].trim(); ln = ln.slice(m[0].length); }
      ln.split(/(\{[^{}]*\})/).forEach(function (seg) {
        if (!seg) return; if (seg.charAt(0) !== '{') { toks.push({ t: seg }); return; }
        var body = seg.slice(1, -1), tie = body.charAt(0) === '=' && k > 0, opts = (tie ? body.slice(1) : body).split('|').map(function (x) { return x.trim(); }); if (!tie) opts = opts.map(function (x) { return x.replace(/^=+\s*/, ''); }).filter(function (x, j, arr) { return x && arr.indexOf(x) === j; });
        if (opts.length) toks.push(tie ? { k: k - 1, opts: opts, tie: 1 } : { k: k++, opts: opts });
      });
      return { who: who, toks: toks };
    }).filter(Boolean);
  }
  function patSlots(L, all) { var out = []; L.forEach(function (l) { l.toks.forEach(function (t) { if (t.opts && (all || !t.tie)) out.push(t); }); }); return out; }
  function patText(L, sel) { return L.map(function (l) { return l.toks.map(function (t) { return t.t !== undefined ? t.t : t.opts[(sel[t.k] || 0) % t.opts.length]; }).join(''); }); }
  var SLOT = ['#2f7ff0', '#e0762b', '#1d9a57', '#7a5af5'], DICE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="9" cy="9" r="1.3" fill="currentColor"/><circle cx="15" cy="15" r="1.3" fill="currentColor"/><circle cx="15" cy="9" r="1.3" fill="currentColor"/><circle cx="9" cy="15" r="1.3" fill="currentColor"/></svg>';
  CW.def('topic', {
    name: '场景话题', sub: ['英语'], ico: '景', desc: '一张场景图带出一个话题：看图说、句型替换、两人对话任务，一页走完',
    imgStyle: '精致的现代插画风格，线条干净，配色明快温暖，有细节有层次，像优质英语教材里的情景插图；画面里不要出现任何文字、招牌字样和水印', imgSize: '4:3',
    ai: '{"lang":"en","scene":"情景：在哪里、谁和谁、做什么（中文一句话）","goals":["I can …（2–3 条学完能做到的事）"],"imgPrompt":"场景图的画面描述","qs":[{"q":"看图提问（英文）","a":"参考回答"}],"words":[{"w":"menu","cn":"菜单"}],"pats":[{"use":"这个句型用来做什么（中文）","en":"A: What would you like?\\nB: I\'d like {some noodles|a hamburger|some rice}, please.","cn":"A：你想吃点什么？\\nB：我想要{一些面条|一个汉堡|一些米饭}。"}],"tasks":[{"t":"情景任务的说明","a":"A 同学的角色和要做的事","b":"B 同学的角色和要做的事"}]}（8–12 个词、3–4 个句型、2–3 个任务；句型里能替换的部分写成 {选项1|选项2|选项3}，中文里按同样的顺序也写成 {…|…|…}，同一个句型里各个空的选项要能随意搭配；一问一答分成两行；用学生学过的词和句型自己编写，不要照抄教材课文；语文的口语交际把 lang 写成 "zh"，句子写在 en 里）',
    fields: [{ k: 'lang', l: '语言', t: 'sel', opts: [['en', '英语'], ['zh', '中文（口语交际）']] }, { k: 'scene', l: '情景（在哪里、谁和谁、做什么）', t: 'text' },
      { k: 'img', l: '场景图', t: 'img', alt: function (o) { return o.scene; } }, { k: 'imgPrompt', l: '画面描述（给图像模型）', t: 'area', rows: 2 },
      { k: 'video', l: '场景短视频（选填：有了就循环播放，代替场景图）', t: 'video', frame: 'img' },
      { k: 'goals', l: '学完能做到什么（一行一条）', t: 'lines' },
      { k: 'qs', l: '看图说：提问', t: 'list', row: 'q', add: '加一个问题', of: QOF },
      { k: 'words', l: '词汇', t: 'list', row: 'w', add: '加一个词', max: 16, of: [{ k: 'w', l: '单词 / 短语', t: 'text' }, { k: 'cn', l: '中文意思', t: 'text' }, { k: 'audio', l: '发音（不放就用浏览器朗读）', t: 'audio', say: 'w' }] },
      { k: 'pats', l: '句型', t: 'list', row: 'en', add: '加一个句型', max: 8, of: [{ k: 'use', l: '用来做什么', t: 'text', ph: '如：点餐' }, { k: 'en', l: '句子：能替换的部分写成 {选项1|选项2|选项3}；要跟着前一个空一起换的写成 {=选项1|选项2|选项3}；一问一答分两行写，行首写 A: 和 B:', t: 'area', rows: 3 }, { k: 'cn', l: '中文（能替换的部分按同样的顺序、同样的写法）', t: 'area', rows: 3 }] },
      { k: 'tasks', l: '情景任务（两人一组）', t: 'list', row: 't', add: '加一个任务', max: 8, of: [{ k: 't', l: '情景', t: 'area', rows: 2 }, { k: 'a', l: 'A 同学', t: 'area', rows: 2 }, { k: 'b', l: 'B 同学', t: 'area', rows: 2 }] }],
    presets: [{ name: '餐厅点餐 · At the Restaurant', desc: '一套 4 页：话题、对话、跟读、练习', title: 'At the Restaurant', p: { lang: 'en', scene: '周末，李华和妈妈来到一家餐厅，服务员过来请他们点餐', img: 'b:restaurant', ai: true, imgPrompt: '一家明亮整洁的家常餐厅里，一位系着围裙的年轻服务员拿着点菜本，微笑着站在餐桌旁；桌边坐着一个十三四岁的中学生和他的妈妈，正在看菜单点餐，桌上有茶壶、水杯和餐具', goals: ['I can name some food and drinks.', 'I can order food politely with "I\'d like …".', 'I can ask about the price and ask for the bill.'], qs: [{ q: 'Where are they?', a: 'They are in a restaurant.' }, { q: 'Who is standing by the table? What is he or she doing?', a: 'A waiter / waitress. He / She is taking their order.' }, { q: 'What would you like to eat in this restaurant?', a: 'I\'d like … （说说自己想吃的）' }], words: [{ w: 'menu', cn: '菜单' }, { w: 'waiter / waitress', cn: '服务员' }, { w: 'order', cn: '点菜' }, { w: 'noodles', cn: '面条' }, { w: 'dumplings', cn: '饺子' }, { w: 'fried rice', cn: '炒饭' }, { w: 'beef', cn: '牛肉' }, { w: 'vegetables', cn: '蔬菜' }, { w: 'orange juice', cn: '橙汁' }, { w: 'a bowl of', cn: '一碗' }, { w: 'delicious', cn: '美味的' }, { w: 'bill', cn: '账单' }], pats: [{ use: '点餐', en: 'A: What would you like to eat?\nB: I\'d like {a bowl of beef noodles|some dumplings|a plate of fried rice}, please.', cn: 'A：你想吃点什么？\nB：我想要{一碗牛肉面|一些饺子|一盘炒饭}。' }, { use: '点饮料', en: 'A: Would you like something to drink?\nB: Yes, please. I\'d like {a glass of orange juice|a cup of tea|some water}.', cn: 'A：你想喝点什么吗？\nB：好的。我想要{一杯橙汁|一杯茶|一些水}。' }, { use: '说要多大份', en: 'A: What size would you like?\nB: A {small|medium|large} bowl, please.', cn: 'A：你要多大碗的？\nB：请给我{小|中|大}碗的。' }, { use: '问价钱', en: 'A: How much is it?\nB: It\'s {twenty-five|thirty-two|forty} yuan.', cn: 'A：一共多少钱？\nB：{二十五|三十二|四十}元。' }], tasks: [{ t: 'You are in a noodle restaurant.', a: 'You are the waiter. Greet the customer, take the order, and ask about the size.', b: 'You are the customer. Order a bowl of noodles and a drink.' }, { t: 'It\'s your friend\'s birthday. You are having dinner together.', a: 'You are the waiter. Tell the customers what is special today.', b: 'You are the customer. Order two dishes and a drink, then ask for the bill.' }, { t: 'The food on the table is not what you ordered.', a: 'You are the customer. Politely tell the waiter about the problem.', b: 'You are the waiter. Say sorry and solve the problem.' }] }, more: [{ type: 'dialog', title: 'Dialogue · May I take your order?', p: { scene: '在餐厅，服务员来为李华和妈妈点餐', roles: ['Waiter', 'Li Hua', 'Mum'], lines: [{ r: 'Waiter', en: 'Good evening! Here is the menu.', cn: '晚上好！这是菜单。' }, { r: 'Mum', en: 'Thank you.', cn: '谢谢。' }, { r: 'Waiter', en: 'May I take your order now?', cn: '现在可以点餐了吗？' }, { r: 'Li Hua', en: 'Yes, please. I\'d like a bowl of beef noodles.', cn: '可以。我想要一碗牛肉面。' }, { r: 'Waiter', en: 'What size would you like?', cn: '你要多大碗的？' }, { r: 'Li Hua', en: 'A large bowl, please. I\'m really hungry.', cn: '大碗的。我真的很饿。' }, { r: 'Mum', en: 'And I\'d like some dumplings and a plate of vegetables.', cn: '我要一些饺子和一盘蔬菜。' }, { r: 'Waiter', en: 'Would you like something to drink?', cn: '需要喝点什么吗？' }, { r: 'Mum', en: 'Two glasses of orange juice, please.', cn: '请来两杯橙汁。' }, { r: 'Waiter', en: 'OK. Your food will be ready soon.', cn: '好的，饭菜很快就好。' }], img: 'b:restaurant', ai: true, imgPrompt: '一家明亮整洁的家常餐厅里，一位系着围裙的年轻服务员拿着点菜本，微笑着站在餐桌旁；桌边坐着一个十三四岁的中学生和他的妈妈，正在看菜单点餐，桌上有茶壶、水杯和餐具' } }, { type: 'shadow', title: 'Read after me · 点餐用语', p: { lang: 'en', items: [{ en: 'May I take your order?', cn: '可以点餐了吗？' }, { en: 'I\'d like a bowl of beef noodles, please.', cn: '我想要一碗牛肉面。' }, { en: 'What size would you like?', cn: '你要多大碗的？' }, { en: 'Would you like something to drink?', cn: '你想喝点什么吗？' }, { en: 'Could we have the bill, please?', cn: '请给我们账单好吗？' }] } }, { type: 'quiz', title: 'Practice · 当堂练', p: { qs: [{ stem: '— What would you like to eat?\n— ________ some dumplings, please.', opts: ['I like', 'I\'d like', 'I\'m like', 'I likes'], ans: 'B', ana: '点餐时用 I\'d like …（= I would like …）表示「我想要……」，比 I want 更礼貌。I like 是「我喜欢」。' }, { stem: 'I\'d like a ________ of noodles and a ________ of orange juice.', opts: ['bowl; glass', 'glass; bowl', 'plate; bowl', 'cup; plate'], ans: 'A', ana: '面条用碗装：a bowl of noodles；果汁用玻璃杯装：a glass of orange juice。' }, { stem: '— ________ is the fried rice?\n— It\'s eighteen yuan.', opts: ['How many', 'How much', 'How old', 'How often'], ans: 'B', ana: '问价钱用 How much。' }, { stem: '在餐厅想请服务员拿账单，下面哪一句最得体？', opts: ['Give me the bill!', 'I want money.', 'Could we have the bill, please?', 'How are you?'], ans: 'C', ana: '用 Could we …, please? 提出请求，语气礼貌。' }] } }] }],
    norm: function (p) {
      return { lang: p.lang === 'zh' ? 'zh' : 'en', scene: CW.str(p.scene, 200), img: CW.str(p.img), video: CW.str(p.video), ai: !!p.ai, goals: CW.lines(p.goals).slice(0, 5), qs: QS(p),
        words: CW.arr(p.words).map(normTw).filter(function (x) { return x.w; }).slice(0, 16),
        pats: CW.arr(p.pats || p.patterns).map(function (x) { x = typeof x === 'string' ? { en: x } : (x || {}); return { use: CW.str(x.use, 40), en: CW.str(x.en || x.t, 500).trim(), cn: CW.str(x.cn || x.zh, 500).trim() }; }).filter(function (x) { return x.en; }).slice(0, 8),
        tasks: CW.arr(p.tasks).map(function (x) { x = typeof x === 'string' ? { t: x } : (x || {}); return { t: CW.str(x.t || x.scene, 300), a: CW.str(x.a, 300), b: CW.str(x.b, 300) }; }).filter(function (x) { return x.t || x.a || x.b; }).slice(0, 8) };
    },
    mount: function (host, p, env) {
      var en = p.lang === 'en', tabs = [], st = { tab: '', pi: 0, sel: {}, cn: true, ti: 0, tick: {}, total: 120, left: 120, run: false, t0: 0, l0: 0, tok: 0, hint: false, wi: -1 };
      if (p.words.length || p.qs.length) tabs.push(['look', '看图说']); if (p.pats.length) tabs.push(['pat', '练句型']); if (p.tasks.length) tabs.push(['task', '做任务']);
      if (!tabs.length) { host.innerHTML = '<div class="cw-empty">还没有内容：在右边填上词汇、句型或者任务</div>'; return; }
      st.tab = tabs[0][0];
      var w = el('div', 'cw-tp', '<div class="cw-col cw-tp-l"><div class="cw-panel cw-tp-scene"></div><div class="cw-panel cw-fill cw-tp-goal cw-scroll"></div></div><div class="cw-col cw-tp-r"><div class="cw-tp-top"></div><div class="cw-panel cw-fill cw-tp-main"></div></div>', host);
      var sc = w.querySelector('.cw-tp-scene'), goal = w.querySelector('.cw-tp-goal'), top = w.querySelector('.cw-tp-top'), main = w.querySelector('.cw-tp-main');
      var v = p.video && !env.thumb ? env.asset(p.video) : '', u = p.img ? env.asset(p.img) : '', hasCn = p.words.some(function (x) { return x.cn; });
      sc.innerHTML = '<div class="cw-tp-pic">' + (v ? '<video src="' + E(v) + '" muted loop autoplay playsinline></video>' : u ? '<img src="' + E(u) + '" alt="" draggable="false">' : '<div class="cw-tp-art"><i></i><i></i><b>' + E(env.title || '') + '</b></div>') + ((v || u) && p.ai ? '<span class="cw-ai">' + (v ? '' : '示意图 · ') + 'AI 生成</span>' : '') + '</div>' + (p.scene ? '<div class="cw-tp-sc"><b>情景</b>' + E(p.scene) + '</div>' : '');
      if (p.goals.length) goal.innerHTML = '<div class="cw-ptitle">' + (en ? '学完这一页，我能 · I can…' : '学完这一页，我能……') + '</div>' + p.goals.map(function (s, i) { return '<button type="button" class="cw-tp-g" data-g="' + i + '"><i>' + CW.ICO.check + '</i><span>' + E(s) + '</span></button>'; }).join('');
      else { goal.style.display = 'none'; sc.classList.add('tall'); }
      if (tabs.length > 1) CW.seg(top, tabs.map(function (t, i) { return [t[0], '<i>' + (i + 1) + '</i>' + t[1]]; }), st.tab, function (x) { st.tab = x; draw(); }, 'dark'); else top.style.display = 'none';
      function mmss(n) { return ('0' + Math.floor(n / 60)).slice(-2) + ':' + ('0' + n % 60).slice(-2); }
      function word(i, next) { st.wi = i; each(main.querySelectorAll('.cw-tp-w'), function (b, k) { b.classList.toggle('cur', k === i); }); var x = p.words[i]; if (next) CW.sayThen(env, { text: x.w, lang: p.lang, audio: x.audio, rate: en ? 0.82 : 0.9 }, next); else CW.speak(env, { text: x.w, lang: p.lang, audio: x.audio, rate: en ? 0.82 : 0.9 }); }
      function look() {
        main.innerHTML = (p.qs.length ? '<div class="cw-tp-qs"></div>' : '') + (p.words.length ? '<div class="cw-tp-wh"><div class="cw-ptitle">' + (en ? '词汇 · Word bank' : '词语库') + '<small>点一个词，听一听、读一读</small></div><button type="button" class="cw-btn sm" data-a="all">' + CW.ICO.play + '<span>连起来读一遍</span></button>' + (hasCn ? '<button type="button" class="cw-btn sm' + (st.cn ? ' on' : '') + '" data-a="cn">中文</button>' : '') + '</div><div class="cw-tp-ws cw-scroll' + (st.cn ? '' : ' nocn') + (p.words.length > 12 ? ' c4' : '') + '">' + p.words.map(function (x, i) { return '<button type="button" class="cw-tp-w' + (en ? '' : ' zh') + '" data-w="' + i + '"><b>' + E(x.w) + '</b><span>' + E(x.cn) + '</span></button>'; }).join('') + '</div>' : '');
        if (p.qs.length) CW.qa(main.querySelector('.cw-tp-qs'), p.qs, en ? '看图说一说 · Look and say' : '看图说一说');
      }
      function pat() {
        var P = p.pats[st.pi], L = parsePat(P.en), C = parsePat(P.cn), sel = st.sel[st.pi] || (st.sel[st.pi] = {}), slots = patSlots(L), as = patSlots(L, 1), cs = patSlots(C, 1);
        var cnOK = cs.length === as.length && cs.every(function (c, k) { return c.k === as[k].k && c.opts.length === as[k].opts.length; }), len = patText(L, sel).join(' ').length;
        var fs = en ? (len > 96 ? 31 : len > 64 ? 37 : len > 38 ? 44 : 52) : (len > 44 ? 32 : len > 26 ? 40 : 50);
        main.innerHTML = '<div class="cw-tp-ph"><div class="cw-tp-pn">' + p.pats.map(function (x, i) { return '<button type="button" data-p="' + i + '"' + (i === st.pi ? ' class="on"' : '') + '>' + (i + 1) + '</button>'; }).join('') + '</div>' + (P.use ? '<span class="cw-tp-use">' + E(P.use) + '</span>' : '') + '<span style="flex:1"></span>' + (P.cn ? '<button type="button" class="cw-btn sm' + (st.cn ? ' on' : '') + '" data-a="cn">中文</button>' : '') + '</div>' +
          '<div class="cw-tp-sent' + (en ? '' : ' zh') + '" style="font-size:' + fs + 'px">' + L.map(function (l, li) { return '<div class="cw-tp-ln" data-l="' + li + '">' + (l.who ? '<i style="background:' + CW.PAL[li % 2] + '">' + E(/^[A-Za-z]/.test(l.who) ? l.who.charAt(0).toUpperCase() : l.who.slice(0, 1)) + '</i>' : '') + '<p>' + l.toks.map(function (t) { return t.t !== undefined ? E(t.t) : '<button type="button" class="cw-tp-slot" data-k="' + t.k + '" style="' + CW.tones(SLOT[t.k % SLOT.length]) + '">' + E(t.opts[(sel[t.k] || 0) % t.opts.length]) + '</button>'; }).join('') + '</p></div>'; }).join('') + '</div>' +
          (P.cn && st.cn ? '<div class="cw-tp-cn">' + patText(C, cnOK ? sel : {}).map(E).join('<br>') + '</div>' : '') +
          (slots.length ? '<div class="cw-tp-bank"><div class="cw-tp-bt">点一点，换一换</div>' + slots.map(function (t) { return '<div class="cw-tp-ops" style="' + CW.tones(SLOT[t.k % SLOT.length]) + '">' + t.opts.map(function (o, j) { return '<button type="button" data-k="' + t.k + '" data-o="' + j + '"' + (j === (sel[t.k] || 0) % t.opts.length ? ' class="on"' : '') + '>' + E(o) + '</button>'; }).join('') + '</div>'; }).join('') + '</div>' : '') +
          '<div class="cw-row cw-tp-pc"><button type="button" class="cw-btn pri" data-a="say">' + CW.ICO.sound + '<span>读一读</span></button>' + (slots.length ? '<button type="button" class="cw-btn" data-a="mix">' + DICE + '<span>随机换一组</span></button>' : '') + '<span style="flex:1"></span><button type="button" class="cw-btn sm" data-a="pprev"' + (st.pi ? '' : ' disabled') + '>上一个句型</button><button type="button" class="cw-btn sm dark" data-a="pnext"' + (st.pi < p.pats.length - 1 ? '' : ' disabled') + '>下一个句型</button></div>';
      }
      function sayPat() {
        var L = parsePat(p.pats[st.pi].en), tx = patText(L, st.sel[st.pi] || {}), tok = ++st.tok, lns = main.querySelectorAll('.cw-tp-ln');
        (function go(i) { each(lns, function (e, k) { e.classList.toggle('cur', k === i); }); if (i >= tx.length || tok !== st.tok) return; CW.sayThen(env, { text: tx[i], lang: p.lang, role: i % 2, rate: 0.9 }, function () { if (tok === st.tok) CW.after(env, 260, function () { go(i + 1); }); }); })(0);
      }
      function timer() {
        var t = main.querySelector('.cw-tp-timer'); if (!t) return; t.innerHTML = '';
        CW.seg(t, [['60', '1 分钟'], ['120', '2 分钟'], ['180', '3 分钟']], String(st.total), function (x) { st.total = st.left = +x; st.run = false; timer(); });
        el('b', 'cw-tp-time' + (st.left === 0 ? ' end' : st.run && st.left <= 10 ? ' hot' : ''), st.left === 0 ? '时间到' : mmss(st.left), t);
        CW.btn(t, (st.run ? CW.ICO.pause : CW.ICO.play) + '<span>' + (st.run ? '暂停' : st.left === 0 ? '再来一次' : st.left < st.total ? '继续' : '开始计时') + '</span>', function () { if (st.left === 0) st.left = st.total; st.run = !st.run; st.t0 = Date.now(); st.l0 = st.left; timer(); }, 'dark');
      }
      function task() {
        var K = p.tasks[st.ti];
        main.innerHTML = '<div class="cw-tp-wh"><div class="cw-ptitle">' + (en ? '情景任务 · Speak up' : '情景任务') + '<small>两人一组，分角色说一说</small></div></div>' +
          '<div class="cw-tp-card"><div class="cw-tp-tn">任务 ' + (st.ti + 1) + ' / ' + p.tasks.length + '</div>' + (K.t ? '<div class="cw-tp-tt">' + CW.rich(K.t) + '</div>' : '') + '<div class="cw-tp-roles">' + (K.a ? '<div class="a"><b>' + (en ? 'A' : '甲') + '</b><p>' + CW.rich(K.a) + '</p></div>' : '') + (K.b ? '<div class="b"><b>' + (en ? 'B' : '乙') + '</b><p>' + CW.rich(K.b) + '</p></div>' : '') + '</div></div>' +
          (st.hint && p.pats.length ? '<div class="cw-tp-hint cw-scroll">' + p.pats.map(function (x) { return '<span>' + E(patText(parsePat(x.en), {}).join('  ')) + '</span>'; }).join('') + '</div>' : '<div style="flex:1"></div>') +
          '<div class="cw-row cw-tp-pc">' + (p.tasks.length > 1 ? '<button type="button" class="cw-btn pri" data-a="draw">' + DICE + '<span>抽一个任务</span></button><button type="button" class="cw-btn sm" data-a="tprev"' + (st.ti ? '' : ' disabled') + '>上一个</button><button type="button" class="cw-btn sm" data-a="tnext"' + (st.ti < p.tasks.length - 1 ? '' : ' disabled') + '>下一个</button>' : '') + (p.pats.length ? '<button type="button" class="cw-btn sm' + (st.hint ? ' on' : '') + '" data-a="hint">提示句型</button>' : '') + '<span style="flex:1"></span><div class="cw-tp-timer"></div></div>';
        timer();
      }
      function draw() { CW.hush(env); st.tok++; main.className = 'cw-panel cw-fill cw-tp-main t-' + st.tab; if (st.tab === 'look') look(); else if (st.tab === 'pat') pat(); else task(); }
      CW.every(env, 250, function () {
        if (!st.run) return; var l = Math.max(0, st.l0 - Math.floor((Date.now() - st.t0) / 1000)); if (l === st.left) return; st.left = l;
        if (l === 0) { st.run = false; if (CW.beep) CW.beep(880, 0.5); timer(); return; }
        var e = main.querySelector('.cw-tp-time'); if (e) { e.textContent = mmss(l); e.classList.toggle('hot', l <= 10); }
      });
      CW.on(env, w, 'click', function (e) {
        var t = e.target, b, a, k;
        if ((b = t.closest('.cw-tp-zoom'))) { b.remove(); return; }
        if ((b = t.closest('.cw-tp-pic')) && (u || v)) { var z = el('div', 'cw-tp-zoom', '', w), src0 = b.querySelector('img, video').cloneNode(true); if (src0.tagName === 'VIDEO') { src0.muted = true; var zp = src0.play(); if (zp && zp.catch) zp.catch(function () { }); } z.appendChild(src0); if (p.ai) el('span', 'cw-ai', (v ? '' : '示意图 · ') + 'AI 生成', z); return; }
        if ((b = t.closest('[data-g]'))) { k = +b.getAttribute('data-g'); st.tick[k] = !st.tick[k]; b.classList.toggle('on', !!st.tick[k]); return; }
        if ((b = t.closest('[data-w]'))) { st.tok++; word(+b.getAttribute('data-w')); return; }
        if ((b = t.closest('[data-p]'))) { st.pi = +b.getAttribute('data-p'); draw(); return; }
        if ((b = t.closest('.cw-tp-ops button'))) { st.tok++; CW.hush(env); st.sel[st.pi][b.getAttribute('data-k')] = +b.getAttribute('data-o'); pat(); return; }
        if ((b = t.closest('.cw-tp-slot'))) { st.tok++; CW.hush(env); k = b.getAttribute('data-k'); st.sel[st.pi][k] = (st.sel[st.pi][k] || 0) + 1; pat(); return; }
        if (!(b = t.closest('[data-a]'))) return; a = b.getAttribute('data-a');
        if (a === 'cn') { st.cn = !st.cn; draw(); }
        else if (a === 'all') { var tok = ++st.tok; (function go(i) { if (tok !== st.tok) return; if (i >= p.words.length) { each(main.querySelectorAll('.cw-tp-w'), function (x) { x.classList.remove('cur'); }); return; } word(i, function () { if (tok === st.tok) CW.after(env, 320, function () { go(i + 1); }); }); })(0); }
        else if (a === 'say') sayPat();
        else if (a === 'mix') { st.tok++; CW.hush(env); patSlots(parsePat(p.pats[st.pi].en)).forEach(function (s0) { var cur = (st.sel[st.pi][s0.k] || 0) % s0.opts.length, nx = cur; if (s0.opts.length > 1) while (nx === cur) nx = Math.floor(Math.random() * s0.opts.length); st.sel[st.pi][s0.k] = nx; }); pat(); }
        else if (a === 'pprev' || a === 'pnext') { st.pi = CW.clamp(st.pi + (a === 'pnext' ? 1 : -1), 0, p.pats.length - 1); draw(); }
        else if (a === 'tprev' || a === 'tnext') { st.ti = CW.clamp(st.ti + (a === 'tnext' ? 1 : -1), 0, p.tasks.length - 1); task(); }
        else if (a === 'hint') { st.hint = !st.hint; task(); }
        else if (a === 'draw') { var tk = ++st.tok, n0 = 0, pickT = function () { var nx = st.ti; while (p.tasks.length > 1 && nx === st.ti) nx = Math.floor(Math.random() * p.tasks.length); st.ti = nx; task(); main.querySelector('.cw-tp-card').classList.add('roll'); if (++n0 < 9 && tk === st.tok) CW.after(env, 70 + n0 * 16, pickT); else { main.querySelector('.cw-tp-card').classList.remove('roll'); if (CW.beep) CW.beep(660, 0.12); } }; pickT(); }
      });
      draw();
    }
  });

  CW.css = CW.css.concat([
    /* 诗词短片 */
    '.cw-film{position:absolute;inset:0;overflow:hidden;background:#000}',
    '.cw-film-cv{position:absolute;inset:0}.cw-film-cv canvas{border-radius:0;cursor:pointer}',
    '.cw-stage .cw-film-big{position:absolute;left:50%;top:624px;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:14px;color:#fff;font-size:21px;letter-spacing:.3em;text-indent:.3em;text-shadow:0 2px 10px rgba(0,0,0,.6)}',
    '.cw-film-big svg{width:38px;height:38px;padding:25px 23px 25px 27px;border-radius:50%;background:rgba(255,255,255,.16);box-shadow:0 0 0 2px rgba(255,255,255,.82),0 14px 40px rgba(0,0,0,.35);box-sizing:content-box;transition:transform .2s,background .2s}',
    '.cw-film-big:hover svg{transform:scale(1.07);background:rgba(255,255,255,.28)}',
    '.cw-film-bar{position:absolute;left:50%;bottom:10px;transform:translateX(-50%);display:flex;gap:7px;align-items:center;background:rgba(34,34,36,.88);border-radius:999px;padding:4px 6px;transition:opacity .5s;white-space:nowrap;box-shadow:0 0 0 1px rgba(255,255,255,.08)}',
    '.cw-film.playing .cw-film-bar{opacity:0}.cw-film.playing.hot .cw-film-bar,.cw-film.playing .cw-film-bar:hover{opacity:1}.cw-film.recording .cw-film-bar{display:none}',
    '.cw-stage .cw-film-bar .cw-btn{height:38px;padding:0 15px;font-size:16px;background:rgba(255,255,255,.1);color:#f1f1ef;box-shadow:none}.cw-stage .cw-film-bar .cw-btn:hover{background:rgba(255,255,255,.2)}',
    '.cw-stage .cw-film-bar .cw-btn.pri{background:#f5f5f3;color:#171717}.cw-stage .cw-film-bar .cw-btn.pri:hover{background:#fff}.cw-stage .cw-film-bar .cw-btn.on{background:rgba(255,255,255,.3);color:#fff}',
    '.cw-film-bar .cw-seg{background:rgba(255,255,255,.1);padding:3px}.cw-stage .cw-film-bar .cw-seg button{height:32px;padding:0 14px;font-size:16px;color:#cfcfcc}.cw-stage .cw-film-bar .cw-seg button.on{background:#f5f5f3;color:#171717;box-shadow:none}',
    '.cw-film-dot{width:11px;height:11px;border-radius:50%;background:#ff5a4d;flex:none}',
    '.cw-film .cw-poem-side{top:90px;max-height:600px}',
    '.cw-film-rec{position:absolute;right:22px;top:84px;max-width:560px;background:rgba(24,24,26,.9);color:#fff;border-radius:16px;padding:12px 16px;font-size:16px;line-height:1.5;display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;box-shadow:0 12px 40px rgba(0,0,0,.4)}',
    '.cw-film-rec i{width:12px;height:12px;border-radius:50%;background:#ff5a4d;animation:cwBlink 1.1s ease-in-out infinite}.cw-film-rec b{font-size:17px}.cw-film-rec span{flex-basis:100%;color:#cfcfcc;font-size:15px}',
    '.cw-stage .cw-film-rec button{margin-left:auto;color:#fff;background:rgba(255,255,255,.16);border-radius:999px;padding:3px 14px;font-size:15px}',
    '@keyframes cwBlink{0%,100%{opacity:1}50%{opacity:.25}}',
    /* 场景话题 */
    '.cw-tp{display:grid;grid-template-columns:600px 1fr;gap:18px;height:100%}',
    '.cw-tp-scene{padding:14px}.cw-tp-scene.tall{flex:1;display:flex;flex-direction:column}.cw-tp-scene.tall .cw-tp-pic{flex:1;height:auto}',
    '.cw-tp-pic{position:relative;height:408px;border-radius:14px;overflow:hidden;background:#f1f1ef}.cw-tp-pic img,.cw-tp-pic video{width:100%;height:100%;object-fit:cover;display:block}',
    '.cw-tp-pic img,.cw-tp-pic video{cursor:zoom-in}.cw-tp{position:relative}.cw-tp-zoom{position:absolute;inset:-76px -36px -30px;background:rgba(18,18,20,.9);z-index:6;display:grid;place-items:center;cursor:zoom-out;animation:cwFade .25s}.cw-tp-zoom img,.cw-tp-zoom video{max-width:1480px;max-height:840px;border-radius:18px;box-shadow:0 30px 90px rgba(0,0,0,.5)}.cw-tp-zoom .cw-ai{right:24px;bottom:20px}',
    '.cw-tp-art{position:absolute;inset:0;background:linear-gradient(135deg,#efeaff 0%,#e3efff 60%,#e8f7f1 100%);display:grid;place-items:center;overflow:hidden}',
    '.cw-tp-art b{position:relative;font-size:56px;font-weight:800;color:#2d2466;letter-spacing:-.5px;text-align:center;padding:0 54px;line-height:1.18}',
    '.cw-tp-art i{position:absolute;display:block}.cw-tp-art i:nth-child(1){left:40px;top:36px;width:176px;height:112px;border-radius:44px 44px 44px 10px;background:rgba(255,255,255,.82);box-shadow:0 10px 30px rgba(80,70,160,.1)}.cw-tp-art i:nth-child(2){right:40px;bottom:36px;width:196px;height:122px;border-radius:46px 46px 10px 46px;background:rgba(122,90,245,.14)}',
    '.cw-tp-art i::after{content:"";position:absolute;left:50%;top:50%;width:12px;height:12px;margin:-6px 0 0 -34px;border-radius:50%;background:rgba(122,90,245,.42);box-shadow:28px 0 0 rgba(122,90,245,.42),56px 0 0 rgba(122,90,245,.42)}',
    '.cw-tp-sc{font-size:19px;color:#5c5c5a;padding:11px 6px 1px;line-height:1.5}.cw-tp-sc b{display:inline-block;font-size:15px;color:#fff;background:#171717;border-radius:999px;padding:0 11px;margin-right:10px;line-height:1.7;vertical-align:2px}',
    '.cw-tp-goal{padding:16px 20px}',
    '.cw-stage .cw-tp-g{display:flex;gap:12px;align-items:flex-start;width:100%;text-align:left;padding:7px 8px;border-radius:12px;font-size:21px;line-height:1.45}.cw-stage .cw-tp-g:hover{background:#f6f6f5}',
    '.cw-tp-g i{flex:none;width:28px;height:28px;border-radius:50%;box-shadow:0 0 0 2px #cfcfcc inset;display:grid;place-items:center;color:transparent;margin-top:2px;transition:background .2s}.cw-tp-g i svg{width:18px;height:18px}.cw-tp-g.on i{background:#1d9a57;box-shadow:none;color:#fff}.cw-tp-g.on span{color:#167a45}',
    '.cw-tp-top{display:flex}.cw-tp-top .cw-seg button i{font-style:normal;display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;background:#e4e4e1;color:#5c5c5a;font-size:14px;font-weight:700;margin-right:8px;vertical-align:1px}.cw-tp-top .cw-seg button.on i{background:#fff;color:#171717}',
    '.cw-tp-main{display:flex;flex-direction:column;padding:20px 24px 18px;min-height:0;overflow:hidden}',
    '.cw-tp-qs{margin-bottom:16px}.cw-tp-qs .cw-q{padding:8px 14px;align-items:center}.cw-tp-qs .cw-q-b{display:flex;flex-wrap:wrap;align-items:center;gap:2px 16px}.cw-tp-qs .cw-q-q{flex:1;min-width:0;font-size:23px;font-weight:600}.cw-tp-qs .cw-q-a{order:3;flex-basis:100%;font-size:20px}',
    '.cw-tp-wh{display:flex;align-items:center;gap:10px;margin-bottom:12px}.cw-tp-wh .cw-ptitle{margin:0;flex:1}.cw-tp-wh .cw-ptitle small{margin-left:14px}',
    '.cw-tp-ws{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;align-content:start;flex:1;min-height:0;padding:2px}.cw-tp-ws.c4{grid-template-columns:repeat(4,1fr)}',
    '.cw-stage .cw-tp-w{text-align:left;background:#f6f6f5;border-radius:16px;padding:10px 16px 11px;min-width:0;box-shadow:0 0 0 2px transparent inset;transition:background .15s,box-shadow .15s,transform .1s}.cw-stage .cw-tp-w:active{transform:scale(.97)}',
    '.cw-tp-w b{display:block;font-size:25px;font-weight:700;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.cw-tp-w.zh b{font-size:24px}.cw-tp-w span{display:block;font-size:17px;color:#7a7a77;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-height:27px}.cw-tp-ws.nocn .cw-tp-w span{visibility:hidden}',
    '.cw-stage .cw-tp-w.cur{background:#e8f1fe;box-shadow:0 0 0 2px #2f7ff0 inset}.cw-tp-w.cur b{color:#1f63c7}',
    '.cw-tp-ph{display:flex;align-items:center;gap:14px;margin-bottom:6px}.cw-tp-pn{display:flex;gap:6px}',
    '.cw-stage .cw-tp-pn button{width:40px;height:40px;border-radius:50%;background:#f1f1ef;font-size:18px;font-weight:700;color:#5c5c5a}.cw-stage .cw-tp-pn button.on{background:#171717;color:#fff}',
    '.cw-tp-use{font-size:18px;color:#1f63c7;background:#e8f1fe;border-radius:999px;padding:3px 16px;font-weight:600}',
    '.cw-tp-sent{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:.36em;font-weight:700;line-height:1.5;letter-spacing:-.2px;padding:8px 0}.cw-tp-sent.zh{font-family:' + CW.KAI + ';font-weight:400;letter-spacing:.04em}',
    '.cw-tp-ln{display:flex;gap:.4em;align-items:flex-start;border-radius:16px;padding:.08em .3em;margin:0 -.3em;transition:background .2s}.cw-tp-ln.cur{background:#f3f7fe}.cw-tp-ln p{margin:0;min-width:0}',
    '.cw-tp-ln>i{flex:none;width:1.22em;height:1.22em;border-radius:50%;display:grid;place-items:center;color:#fff;font-style:normal;font-size:.56em;font-weight:800;margin-top:.5em;font-family:' + CW.FONT + '}',
    '.cw-stage .cw-tp-slot{display:inline;font-weight:inherit;color:var(--c);background:linear-gradient(transparent 62%,var(--c4) 62%);border-bottom:3px solid var(--c);padding:0 .12em;margin:0 .06em;border-radius:4px 4px 0 0;line-height:1.25}.cw-stage .cw-tp-slot:hover{background:var(--c4)}',
    '.cw-tp-cn{font-size:23px;color:#7a7a77;line-height:1.6;margin-bottom:12px}',
    '.cw-tp-bank{background:#f8f8f7;border-radius:18px;padding:12px 16px 14px;margin-bottom:14px}.cw-tp-bt{font-size:15px;color:#9a9a97;margin-bottom:8px}',
    '.cw-tp-ops{display:flex;gap:8px;flex-wrap:wrap}.cw-tp-ops+.cw-tp-ops{margin-top:9px}',
    '.cw-stage .cw-tp-ops button{font-size:21px;font-weight:600;padding:5px 16px;border-radius:999px;background:#fff;color:#333;box-shadow:0 0 0 1.5px #dcdcd9 inset}.cw-stage .cw-tp-ops button.on{background:var(--c);color:#fff;box-shadow:none}',
    '.cw-tp-pc{padding-top:14px;border-top:1px solid #ececea}',
    '.cw-tp-card{background:#f8f8f7;border-radius:22px;padding:20px 24px 22px;transition:transform .12s}.cw-tp-card.roll{transform:scale(.985)}.cw-tp-tn{font-size:16px;color:#9a9a97;font-weight:600}',
    '.cw-tp-tt{font-size:27px;font-weight:700;line-height:1.45;margin:4px 0 16px}',
    '.cw-tp-roles{display:grid;grid-template-columns:1fr 1fr;gap:14px}.cw-tp-roles>div{background:#fff;border-radius:16px;padding:14px 18px 16px 62px;position:relative;box-shadow:0 0 0 1px #e6e6e3;min-height:96px}.cw-tp-roles p{margin:0;font-size:22px;line-height:1.5}',
    '.cw-tp-roles b{position:absolute;left:14px;top:14px;width:36px;height:36px;border-radius:50%;display:grid;place-items:center;color:#fff;font-size:18px;background:#2f7ff0}.cw-tp-roles .b b{background:#e5483b}',
    '.cw-tp-hint{flex:1;min-height:0;display:flex;flex-direction:column;gap:6px;margin-top:14px}.cw-tp-hint span{font-size:20px;color:#333;background:#eef4fe;border-radius:12px;padding:6px 14px;border-left:4px solid #2f7ff0}',
    '.cw-tp-timer{display:flex;align-items:center;gap:10px}.cw-tp-time{font-size:34px;font-weight:800;font-variant-numeric:tabular-nums;min-width:104px;text-align:center;letter-spacing:.5px}.cw-tp-time.hot{color:#e5483b}.cw-tp-time.end{color:#e5483b;font-size:24px}'
  ]);
});
CW_PARTS.push(function (CW) {
  var E = CW.esc, el = CW.el, VW = 1600, VH = 900, PI2 = 6.2832;
  var QF = { k: 'qs', l: '引导问题', t: 'list', row: 'q', add: '加一个问题', of: [{ k: 'q', l: '问题', t: 'area', rows: 2 }, { k: 'a', l: '参考答案', t: 'area', rows: 2 }] };
  var KAI = CW.KAI.replace(/,\s*serif$/, '') + ',"Songti SC","STSong","SimSun","Noto Serif CJK SC",serif';
  function rng(seed) { var s = (seed | 0) % 2147483647; if (s <= 0) s += 2147483646; return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; }; }
  function mod(a, n) { return ((a % n) + n) % n; }

  /* ---------- 内置的一幅：小石潭。4800 × 900，左右首尾相接。
     从左到右就是课文的顺序：篁竹 → 伐竹取道 → 小潭（石底、近岸的石头、潭中鱼）→ 青树翠蔓 → 西南望去的小溪 → 四面竹树环合 ---------- */
  var PW = 4800, GY = 548;
  function dens(x) { x = mod(x, PW); return x < 1080 ? 1 : x < 1620 ? 0.42 : x < 3250 ? 0.1 : x < 3950 ? 0.22 : 1; }
  function each(x, pad, fn) { fn(x); if (x < pad) fn(x + PW); if (x > PW - pad) fn(x - PW); }
  function stalk(g, x, y0, y1, w, c1, c2, lean, R) {
    var gr = g.createLinearGradient(x - w, 0, x + w, 0); gr.addColorStop(0, c2); gr.addColorStop(0.45, c1); gr.addColorStop(1, c2);
    g.strokeStyle = gr; g.lineWidth = w; g.lineCap = 'butt'; g.beginPath(); g.moveTo(x, y0); g.quadraticCurveTo(x + lean * 0.3, (y0 + y1) / 2, x + lean, y1); g.stroke();
    if (w >= 6) { g.strokeStyle = 'rgba(255,255,255,.42)'; g.lineWidth = Math.max(1, w * 0.16); for (var y = y0 - 30 - R() * 40; y > y1; y -= 54 + R() * 34) { var k = (y0 - y) / (y0 - y1), xx = x + lean * (0.3 * 2 * k * (1 - k) + k * k); g.beginPath(); g.moveTo(xx - w / 2, y); g.lineTo(xx + w / 2, y); g.stroke(); } }
  }
  function leaf(g, x, y, len, an, col) { var c = Math.cos(an), s = Math.sin(an), w = len * 0.16; g.fillStyle = col; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + c * len * 0.5 - s * w, y + s * len * 0.5 + c * w, x + c * len, y + s * len); g.quadraticCurveTo(x + c * len * 0.5 + s * w, y + s * len * 0.5 - c * w, x, y); g.fill(); }
  function spray(g, x, y, n, len, col, R) { for (var i = 0; i < n; i++) leaf(g, x + (R() - 0.5) * len * 0.5, y + (R() - 0.5) * len * 0.3, len * (0.7 + 0.6 * R()), 0.5 + R() * 2.1, col); }
  function rock(g, x, y, w, h, seed, c1, c2) {
    var R = rng(seed), n = 9, i, pts = [];
    for (i = 0; i < n; i++) { var a = Math.PI + i / (n - 1) * Math.PI, k = 0.82 + 0.3 * R(); pts.push([x + Math.cos(a) * w / 2 * k, y + Math.sin(a) * h * k]); }
    var gr = g.createLinearGradient(0, y - h, 0, y); gr.addColorStop(0, c1); gr.addColorStop(1, c2);
    g.beginPath(); g.moveTo(x - w / 2, y); pts.forEach(function (q) { g.lineTo(q[0], q[1]); }); g.lineTo(x + w / 2, y); g.closePath(); g.fillStyle = gr; g.fill(); g.strokeStyle = 'rgba(60,66,62,.5)'; g.lineWidth = 2; g.lineJoin = 'round'; g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(pts[2][0], pts[2][1] + 4); g.lineTo(pts[4][0], pts[4][1] + 5); g.stroke();
  }
  /* 小潭的岸线：中心 (2440, 742)，横向半径 690、纵向 118，加一点不规则 */
  function pondEdge(a) { var k = 1 + 0.07 * Math.sin(3 * a + 0.6) + 0.05 * Math.sin(5 * a + 2.1) + 0.03 * Math.sin(9 * a); return [2440 + Math.cos(a) * 690 * k, 742 + Math.sin(a) * 118 * k]; }
  function pondPath(g) { g.beginPath(); for (var i = 0; i <= 90; i++) { var q = pondEdge(i / 90 * PI2); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); } g.closePath(); }
  /* 往西南去的小溪：像北斗七星那样折来折去，越远越细，中间被岸遮住几段（明灭可见） */
  var BROOK = [[3090, 722, 100], [3350, 684, 80], [3215, 646, 62], [3480, 618, 47], [3360, 592, 35], [3580, 572, 25], [3490, 557, 17], [3660, 546, 10]];
  function paintPond(g) {
    var R = rng(60722), i, x, H = VH;
    var sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#f1f6ea'); sky.addColorStop(0.55, '#e3edda'); sky.addColorStop(1, '#d2dfc2'); g.fillStyle = sky; g.fillRect(0, 0, PW, H);
    /* 远处的小丘，两层 */
    [[330, 46, 24, 'rgba(176,200,182,.62)', 1.1], [392, 34, 18, 'rgba(160,190,166,.6)', 3.4]].forEach(function (q) { g.fillStyle = q[3]; g.beginPath(); g.moveTo(0, H); for (x = 0; x <= PW; x += 24) g.lineTo(x, q[0] + q[1] * Math.sin(x / PW * PI2 * 2 + q[4]) + q[2] * Math.sin(x / PW * PI2 * 5 + q[4] * 2) + 9 * Math.sin(x / PW * PI2 * 13)); g.lineTo(PW, H); g.closePath(); g.fill(); });
    /* 远处的竹林：细细的、淡淡的，潭的上空稀一些，天光能透下来 */
    for (i = 0; i < 620; i++) { x = R() * PW; var d = dens(x); if (R() > d * 0.85 + 0.12) continue; each(x, 40, function (xx) { stalk(g, xx, GY + 14, -20, 2.5 + R() * 4, 'rgba(158,188,156,.7)', 'rgba(140,174,142,.7)', (R() - 0.5) * 50, R); }); }
    for (i = 0; i < 380; i++) { x = R() * PW; if (R() > dens(x) * 0.8 + 0.16) continue; var ly = 30 + R() * 330; each(x, 90, function (xx) { spray(g, xx, ly, 7, 50, 'rgba(142,178,140,' + (0.3 + R() * 0.22) + ')', R); }); }
    /* 一层薄雾，把远近隔开 */
    var mist = g.createLinearGradient(0, 380, 0, 600); mist.addColorStop(0, 'rgba(244,248,240,0)'); mist.addColorStop(0.55, 'rgba(244,248,240,.62)'); mist.addColorStop(1, 'rgba(244,248,240,0)'); g.fillStyle = mist; g.fillRect(0, 380, PW, 220);
    /* 地面 */
    var gd = g.createLinearGradient(0, GY - 20, 0, H); gd.addColorStop(0, '#cbd8b0'); gd.addColorStop(0.5, '#b4c796'); gd.addColorStop(1, '#93ab77'); g.fillStyle = gd; g.beginPath(); g.moveTo(0, H);
    for (x = 0; x <= PW; x += 20) g.lineTo(x, GY + 12 * Math.sin(x / PW * PI2 * 4 + 1) + 7 * Math.sin(x / PW * PI2 * 11)); g.lineTo(PW, H); g.closePath(); g.fill();
    /* 伐竹取道：一条踩出来的土路，从竹林里弯下来通到潭边，路边是砍倒的竹子和竹桩 */
    g.fillStyle = 'rgba(226,214,180,.86)'; g.beginPath(); g.moveTo(1180, GY + 6); g.bezierCurveTo(1300, 590, 1440, 640, 1700, 720); g.lineTo(1820, 790); g.bezierCurveTo(1560, 720, 1330, 640, 1090, GY + 22); g.closePath(); g.fill();
    for (i = 0; i < 7; i++) { var sx = 1160 + i * 62 + R() * 26, sy = GY + 22 + i * 17 + (i % 2 ? 26 : -16); g.fillStyle = '#7fa468'; g.fillRect(sx - 7, sy - 20 - R() * 12, 14, 22 + R() * 10); g.fillStyle = '#d9e3ba'; g.beginPath(); g.ellipse(sx, sy - 20 - 6, 7, 3.2, 0, 0, PI2); g.fill(); }
    [[1250, 676, 190, -0.16], [1420, 742, 220, 0.1], [1560, 640, 150, -0.3]].forEach(function (q) { g.save(); g.translate(q[0], q[1]); g.rotate(q[3]); g.strokeStyle = '#86ad70'; g.lineWidth = 11; g.beginPath(); g.moveTo(0, 0); g.lineTo(q[2], 0); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 2; for (var k = 40; k < q[2]; k += 56) { g.beginPath(); g.moveTo(k, -5.5); g.lineTo(k, 5.5); g.stroke(); } g.restore(); });
    /* 小溪：画在潭的后面 */
    g.fillStyle = '#9fd6d6'; g.beginPath(); BROOK.forEach(function (q, k) { if (k) g.lineTo(q[0], q[1] - q[2] * 0.16); else g.moveTo(q[0], q[1] - q[2] * 0.16); }); for (i = BROOK.length - 1; i >= 0; i--) g.lineTo(BROOK[i][0] + (i % 2 ? 16 : -10), BROOK[i][1] + BROOK[i][2] * 0.3); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2.5; g.lineCap = 'round'; for (i = 0; i < BROOK.length - 1; i++) { var a0 = BROOK[i], a1 = BROOK[i + 1]; for (var t = 0.2; t < 1; t += 0.3) { var bx = a0[0] + (a1[0] - a0[0]) * t, by2 = a0[1] + (a1[1] - a0[1]) * t + a0[2] * 0.08; g.beginPath(); g.moveTo(bx - a0[2] * 0.2, by2); g.lineTo(bx + a0[2] * 0.2, by2 - 2); g.stroke(); } }
    /* 犬牙差互的岸：一块一块压在溪上 */
    BROOK.forEach(function (q, k) { if (k > 6) return; var nx = BROOK[k + 1]; rock(g, (q[0] + nx[0]) / 2 + (k % 2 ? -1 : 1) * q[2] * 0.2, (q[1] + nx[1]) / 2 + q[2] * 0.34, q[2] * 1.5, q[2] * 0.3, 300 + k, '#cbd6b6', '#9fb287'); });
    /* 小潭：水、石底、日光 */
    pondPath(g); var wt = g.createLinearGradient(0, 630, 0, 870); wt.addColorStop(0, '#c9e9e2'); wt.addColorStop(0.5, '#a5d9d2'); wt.addColorStop(1, '#84c6c2'); g.fillStyle = wt; g.fill();
    g.save(); pondPath(g); g.clip();
    for (i = 0; i < 46; i++) { var px = 1800 + R() * 1280, py = 650 + R() * 190, pw = 70 + R() * 130, ph = 16 + R() * 22; g.fillStyle = 'rgba(236,232,206,' + (0.26 + R() * 0.22) + ')'; g.beginPath(); g.ellipse(px, py, pw / 2, ph / 2, (R() - 0.5) * 0.3, 0, PI2); g.fill(); g.strokeStyle = 'rgba(110,150,146,.3)'; g.lineWidth = 1.5; g.stroke(); }
    g.globalCompositeOperation = 'lighter'; [[2120, 150], [2360, 120], [2650, 170]].forEach(function (q) { var bm = g.createLinearGradient(q[0] - 260, 560, q[0], 860); bm.addColorStop(0, 'rgba(255,250,214,0)'); bm.addColorStop(1, 'rgba(255,250,214,.2)'); g.fillStyle = bm; g.beginPath(); g.moveTo(q[0] - 330, 560); g.lineTo(q[0] - 330 + q[1], 560); g.lineTo(q[0] + q[1], 880); g.lineTo(q[0], 880); g.closePath(); g.fill(); }); g.globalCompositeOperation = 'source-over';
    g.restore();
    pondPath(g); g.strokeStyle = 'rgba(96,128,104,.55)'; g.lineWidth = 3; g.stroke();
    /* 天上斜下来的几道日光 */
    g.save(); g.globalCompositeOperation = 'lighter'; [[1900, 190], [2180, 150], [2470, 210]].forEach(function (q) { var bm = g.createLinearGradient(q[0], 0, q[0] + 180, 640); bm.addColorStop(0, 'rgba(255,248,205,.22)'); bm.addColorStop(1, 'rgba(255,248,205,0)'); g.fillStyle = bm; g.beginPath(); g.moveTo(q[0], 0); g.lineTo(q[0] + q[1], 0); g.lineTo(q[0] + q[1] + 220, 700); g.lineTo(q[0] + 220, 700); g.closePath(); g.fill(); }); g.restore();
    /* 近岸翻卷出水面的石头：坻、屿、嵁、岩 */
    [[1905, 772, 150, 34], [2030, 818, 190, 44], [1830, 716, 110, 26], [2230, 850, 150, 30], [2950, 806, 170, 46], [3060, 744, 130, 34], [2790, 846, 140, 30], [2470, 706, 90, 20], [2560, 716, 56, 14]].forEach(function (q, k) { g.fillStyle = 'rgba(60,110,110,.16)'; g.beginPath(); g.ellipse(q[0] + 8, q[1] + 5, q[2] * 0.56, 9, 0, 0, PI2); g.fill(); rock(g, q[0], q[1], q[2], q[3], 100 + k, '#d6d8cc', '#9aa39a'); });
    /* 中景的竹子：粗一些、绿一些，有竹节和竹叶 */
    for (i = 0; i < 300; i++) { x = R() * PW; if (R() > dens(x)) continue; var w = 7 + R() * 9, yb = GY + 20 + R() * 70, ln = (R() - 0.5) * 80, c = R() > 0.5; each(x, 120, function (xx) { stalk(g, xx, yb, -30, w, c ? '#8fb878' : '#7daa6c', c ? '#5f8e56' : '#4f7f50', ln, R); for (var k = 0; k < 3; k++) spray(g, xx + ln * (0.3 + 0.25 * k) + (R() - 0.5) * 70, 60 + k * 120 + R() * 90, 8, 64, 'rgba(84,138,84,' + (0.62 + R() * 0.3) + ')', R); }); }
    /* 潭东边的一棵斜出来的老树，藤蔓缠着垂下来：青树翠蔓，蒙络摇缀 */
    g.strokeStyle = '#6b5a45'; g.lineCap = 'round'; g.lineWidth = 34; g.beginPath(); g.moveTo(3190, 800); g.bezierCurveTo(3170, 600, 3080, 430, 2900, 330); g.stroke(); g.lineWidth = 16; g.beginPath(); g.moveTo(3105, 470); g.bezierCurveTo(3190, 380, 3270, 330, 3370, 318); g.stroke(); g.lineWidth = 12; g.beginPath(); g.moveTo(2990, 372); g.bezierCurveTo(2920, 300, 2820, 270, 2720, 276); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 6; g.beginPath(); g.moveTo(3180, 780); g.bezierCurveTo(3160, 600, 3074, 440, 2912, 344); g.stroke();
    for (i = 0; i < 60; i++) { var tx = 2700 + R() * 700, ty = 190 + R() * 190; spray(g, tx, ty, 9, 58, 'rgba(62,128,78,' + (0.6 + R() * 0.35) + ')', R); }
    for (i = 0; i < 26; i++) { var vx = 2720 + i * 26 + R() * 14, vy = 300 + 40 * Math.sin(i * 0.7) + R() * 30, vl = 120 + R() * 250; g.strokeStyle = 'rgba(70,128,78,.85)'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(vx, vy); g.bezierCurveTo(vx + 14, vy + vl * 0.4, vx - 12, vy + vl * 0.7, vx + 6, vy + vl); g.stroke(); for (var k2 = 0.15; k2 < 1; k2 += 0.11) leaf(g, vx + 8 * Math.sin(k2 * 9), vy + vl * k2, 17, (k2 * 13) % 3, 'rgba(78,150,90,.9)'); }
    /* 岸边的草 */
    for (i = 0; i < 520; i++) { x = R() * PW; var gy2 = GY + 16 + R() * 330, inP = x > 1760 && x < 3130 && gy2 > 640 && gy2 < 850; if (inP) continue; g.strokeStyle = 'rgba(96,140,84,' + (0.4 + R() * 0.4) + ')'; g.lineWidth = 1.8; for (var b = 0; b < 4; b++) { g.beginPath(); g.moveTo(x + b * 3, gy2); g.quadraticCurveTo(x + b * 3 + (R() - 0.5) * 14, gy2 - 12, x + b * 3 + (R() - 0.5) * 22, gy2 - 18 - R() * 14); g.stroke(); } }
    /* 四面竹树环合的那一段：罩一层冷而暗的色，幽深一些 */
    var fd = g.createLinearGradient(3700, 0, 4150, 0); fd.addColorStop(0, 'rgba(38,66,70,0)'); fd.addColorStop(1, 'rgba(38,66,70,.4)'); g.fillStyle = fd; g.fillRect(3700, 0, 450, H);
    g.fillStyle = 'rgba(38,66,70,.4)'; g.fillRect(4150, 0, PW - 4150, H); g.fillRect(0, 0, 160, H);
    fd = g.createLinearGradient(160, 0, 900, 0); fd.addColorStop(0, 'rgba(38,66,70,.4)'); fd.addColorStop(1, 'rgba(38,66,70,0)'); g.fillStyle = fd; g.fillRect(160, 0, 740, H);
    rock(g, 4380, 812, 260, 54, 777, '#b8beb2', '#7f8a84');
    /* 最前面的几竿竹子和叶子：颜色深，压住画面的两头 */
    [[120, 20, 30], [640, 16, -40], [980, 22, 26], [4040, 22, -24], [4300, 18, 34], [4660, 24, -30], [1560, 15, 46], [3660, 16, -50]].forEach(function (q) { each(q[0], 200, function (xx) { stalk(g, xx, H + 10, -40, q[1], '#4f8057', '#2f5b45', q[2], R); for (var k = 0; k < 4; k++) spray(g, xx + q[2] * (0.2 + 0.2 * k) + (R() - 0.5) * 120, 40 + k * 150 + R() * 80, 9, 96, 'rgba(40,92,62,.92)', R); }); });
  }
  /* 会动的部分：潭里的鱼。大多数停着不动（佁然不动），隔一阵有一条忽然游远（俶尔远逝） */
  var FISH = (function () { var R = rng(4242), a = []; for (var i = 0; i < 16; i++) a.push({ x: 1980 + R() * 900, y: 690 + R() * 120, s: 0.75 + R() * 0.6, d: R() > 0.5 ? 1 : -1, p: R() * 10, g: i % 5 }); return a; })();
  function livePond(g, T, ox) {
    FISH.forEach(function (f, i) {
      var cyc = (T * 0.16 + f.p) % 5, dart = i % 4 === 1 && cyc > 4.3 ? (cyc - 4.3) / 0.7 : 0, x = f.x + f.d * (Math.sin(T * 0.25 + f.p) * 16 + dart * dart * 260) - ox, y = f.y + Math.sin(T * 0.4 + f.p * 2) * 5 - dart * 18, wag = Math.sin(T * (dart ? 22 : 3.2) + f.p) * (dart ? 0.5 : 0.22), L = 34 * f.s, al = dart ? 1 - dart * 0.7 : 1;
      [mod(x + 300, PW) - 300].forEach(function (sx) {
        if (sx < -80 || sx > VW + 80) return;
        g.save(); g.globalAlpha = 0.17 * al; g.fillStyle = '#2f4f4c'; g.beginPath(); g.ellipse(sx + 16, y + 20, L * 0.5, L * 0.15, 0, 0, PI2); g.fill();
        g.globalAlpha = 0.85 * al; g.translate(sx, y); g.scale(f.d, 1); g.fillStyle = f.g === 0 ? '#c9643a' : '#48595a';
        g.beginPath(); g.ellipse(0, 0, L * 0.5, L * 0.16, 0, 0, PI2); g.fill(); g.beginPath(); g.moveTo(-L * 0.42, 0); g.lineTo(-L * 0.78, -L * 0.2 + wag * L * 0.4); g.lineTo(-L * 0.78, L * 0.2 + wag * L * 0.4); g.closePath(); g.fill(); g.restore();
      });
    });
  }
  var SCENES = { pond: { name: '内置：小石潭（淡彩长卷）', w: PW, paint: paintPond, live: livePond } };

  var POND_TEXT = '从小丘西行百二十步，隔篁竹，闻水声，如鸣珮环，心乐之。伐竹取道，下见小潭，水尤清冽。全石以为底，近岸，卷石底以出，为坻，为屿，为嵁，为岩。青树翠蔓，蒙络摇缀，参差披拂。\n潭中鱼可百许头，皆若空游无所依，日光下澈，影布石上。佁然不动，俶尔远逝，往来翕忽，似与游者相乐。\n潭西南而望，斗折蛇行，明灭可见。其岸势犬牙差互，不可知其源。\n坐潭上，四面竹树环合，寂寥无人，凄神寒骨，悄怆幽邃。以其境过清，不可久居，乃记之而去。\n同游者：吴武陵，龚古，余弟宗玄。隶而从者，崔氏二小生：曰恕己，曰奉壹。';

  function normSpot(s, i, n) { s = s || {}; return { t: CW.str(s.t || s.name || s.n, 24), q: CW.str(s.q || s.quote, 300), d: CW.str(s.d || s.desc, 600), x: CW.num(s.x, (i + 0.5) / n * 100, 0, 100), y: CW.num(s.y, 56, 4, 96) }; }
  CW.def('pano', {
    name: '情境漫游', sub: ['语文'], ico: '境', bare: true, desc: '把写景的课文变成能「走进去」的情境：一幅水平 360° 的画面拖着看，观察点对着原文，一处一处看过去',
    imgStyle: '中国山水的写实意境，电影感的宽画幅大场景，空气感和层次感强，光影柔和自然；画面里不要出现任何文字、印章和水印，不要出现现代建筑、电线、公路和穿现代衣服的人', imgSize: '16:9',
    ai: '{"scene":"","sub":"小标题，如：循声访潭","text":"课文原文，必须和教材一字不差，拿不准就留空","imgPrompt":"整个情境的全景画面描述","spots":[{"t":"观察点的名字，4–8 个字","q":"对应的原文句子，照抄课文","d":"讲解：这一句写了什么、好在哪里"}],"qs":[{"q":"问题","a":"参考答案"}]}（4–8 个观察点，照课文的顺序排；位置不用写，老师配好图以后在预览里拖到对的地方。《小石潭记》可以直接写 "scene":"pond" 用内置的画面）',
    fields: [{ k: 'scene', l: '画面', t: 'sel', opts: [['', '自己的图（上传或 AI 生成）'], ['pond', SCENES.pond.name]] }, { k: 'img', l: '情境画面（横幅的图，越宽越好）', t: 'img' }, { k: 'imgPrompt', l: '画面描述（给图像模型）', t: 'area', rows: 3 },
      { k: 'loop', l: '画面怎么接', t: 'sel', opts: [['mirror', '水平 360°：首尾相接，一直能拖'], ['once', '长卷：拖到头就停']], hint: '自己的图一般不是真正的环绕画面：选 360° 时会把画面左右翻转着接起来，接缝处看不出断开。' },
      { k: 'sub', l: '小标题', t: 'text', ph: '循声访潭' }, { k: 'text', l: '课文原文（放映时点「原文」能看）', t: 'area', rows: 6, hint: '原文请对照教材，一个字都不能错。' },
      { k: 'spots', l: '观察点（位置在左边的预览里拖）', t: 'list', row: 't', add: '加一个观察点', max: 12, of: [{ k: 't', l: '名字', t: 'text' }, { k: 'q', l: '对应的原文', t: 'area', rows: 2 }, { k: 'd', l: '讲解', t: 'area', rows: 3 }, { k: 'x', l: '横向位置（%）', t: 'num', min: 0, max: 100, step: 0.5 }, { k: 'y', l: '纵向位置（%）', t: 'num', min: 4, max: 96, step: 0.5 }] }, QF],
    presets: [
      { name: '《小石潭记》循声访潭', desc: '内置的一幅淡彩长卷：从隔竹闻声到坐潭上，七处观察对着原文', title: '小石潭记', p: { scene: 'pond', sub: '柳宗元 · 循声访潭', text: POND_TEXT, spots: [
        { t: '隔篁竹，闻水声', x: 10.5, y: 46, q: '从小丘西行百二十步，隔篁竹，闻水声，如鸣珮环，心乐之。', d: '还没看见潭，先听见水声。「如鸣珮环」：水声像玉佩、玉环相碰那样清脆。「心乐之」点出此时的心情——**乐**。' },
        { t: '伐竹取道', x: 28.5, y: 70, q: '伐竹取道，下见小潭，水尤清冽。', d: '砍倒竹子，开出一条路，往下走才看见小潭。「尤」是格外的意思：潭水格外清凉。这是**正面**写水。' },
        { t: '全石以为底', x: 38.1, y: 79, q: '全石以为底，近岸，卷石底以出，为坻，为屿，为嵁，为岩。', d: '潭底是一整块石头。靠近岸边，石底向上翻卷，露出水面，成为坻、屿、嵁、岩各种不同的形状。' },
        { t: '潭中鱼', x: 51, y: 79, q: '潭中鱼可百许头，皆若空游无所依，日光下澈，影布石上。佁然不动，俶尔远逝，往来翕忽，似与游者相乐。', d: '写鱼，其实是在写水：鱼好像在空中游，什么依托也没有——水清到了极点，这是**侧面**描写。「佁然不动」是静，「俶尔远逝，往来翕忽」是动，一静一动。' },
        { t: '青树翠蔓', x: 62.5, y: 42, q: '青树翠蔓，蒙络摇缀，参差披拂。', d: '青葱的树，翠绿的藤蔓，遮掩缠绕，摇动下垂，参差不齐，随风飘拂。四个短句，写出了藤蔓的姿态。' },
        { t: '斗折蛇行', x: 71.6, y: 67, q: '潭西南而望，斗折蛇行，明灭可见。其岸势犬牙差互，不可知其源。', d: '向西南望去，小溪像北斗星那样曲折，像蛇爬行那样蜿蜒，一段看得见、一段看不见。两岸像狗的牙齿那样互相交错，不知道源头在哪里。' },
        { t: '四面竹树环合', x: 91, y: 62, q: '坐潭上，四面竹树环合，寂寥无人，凄神寒骨，悄怆幽邃。以其境过清，不可久居，乃记之而去。', d: '坐在潭边，四周被竹子和树木围住，寂静冷清，让人心神凄凉、寒气透骨。心情由「乐」转成了「**凄**」：这里太冷清了，不能久留。' }],
        qs: [{ q: '作者的心情前后有什么变化？从哪些词句看出来？', a: '先「乐」后「凄」。闻水声「心乐之」，观鱼「似与游者相乐」；坐潭上则「凄神寒骨，悄怆幽邃」。' }, { q: '写潭水的清，哪一句是正面写的？又是怎样从侧面写的？', a: '正面：「水尤清冽」。侧面：写鱼「皆若空游无所依」，写光影「日光下澈，影布石上」——水清得好像不存在。' }] } }
    ],
    norm: function (p) {
      var sp = CW.arr(p.spots), n = Math.max(1, sp.length);
      return { scene: SCENES[p.scene] ? p.scene : '', img: CW.str(p.img), ai: !!p.ai, loop: p.loop === 'once' ? 'once' : 'mirror', sub: CW.str(p.sub, 40), text: CW.str(p.text, 6000), spots: sp.map(function (s, i) { return normSpot(s, i, n); }).filter(function (s) { return s.t; }).slice(0, 12), qs: CW.arr(p.qs).slice(0, 8) };
    },
    mount: function (host, p, env) {
      var SC = SCENES[p.scene] || null, u = !SC && p.img ? env.asset(p.img) : '', N = p.spots.length;
      var W0 = { w: SC ? SC.w : 3200, h: VH, period: SC ? SC.w : 3200, loop: true, mirror: false, ok: !!SC };
      var st = { ox: 0, oy: 0, v: 0, sel: -1, seen: {}, hide: false, map: false, text: false, qa: false, drag: null, anim: null, T: 0, touched: false, moved: true };
      var wrap = el('div', 'cw-pn' + (env.edit ? ' edit' : ''), '', host), cv = CW.canvas(wrap, VW, VH, env), strip = null, im = null;
      var layer = el('div', 'cw-pn-spots', '', wrap);
      var hd = el('div', 'cw-pn-hd', '<b>' + E(env.title || '情境漫游') + '</b>' + (p.sub ? '<span>' + E(p.sub) + '</span>' : ''), wrap);
      var tag = el('div', 'cw-pn-tag', '', wrap), card = el('div', 'cw-pn-card', '', wrap), side = el('div', 'cw-pn-side', '', wrap), mapBox = el('div', 'cw-pn-map', '', wrap);
      var bar = el('div', 'cw-pn-bar', '', wrap), hint = el('div', 'cw-pn-hint', '<span>按住画面左右拖，四处看看</span>', wrap);
      el('button', 'cw-pn-arr l', CW.ICO.prev, wrap).type = 'button'; el('button', 'cw-pn-arr r', CW.ICO.next, wrap).type = 'button';
      var mcv = null;

      /* 画面：内置的现画一遍存起来；自己的图放大一点（上下也能看），首尾用镜像接上 */
      function build() {
        if (SC) { var ks = env.thumb ? 0.34 : CW.clamp(cv.k || 1, 1, 1.5); strip = document.createElement('canvas'); strip.width = Math.round(SC.w * ks); strip.height = Math.round(VH * ks); var sg = strip.getContext('2d'); sg.scale(ks, ks); SC.paint(sg); }
        else if (u) {
          im = new Image(); im.onload = function () {
            var ar = im.naturalWidth / Math.max(1, im.naturalHeight), z = ar >= 3 ? 1 : 1.5;
            W0.h = VH * z; W0.w = W0.h * ar; W0.mirror = p.loop === 'mirror'; W0.loop = W0.mirror; W0.period = W0.mirror ? W0.w * 2 : W0.w; W0.ok = true; strip = im;
            if (W0.w < VW) { W0.w = VW; W0.h = VW / ar; W0.period = W0.mirror ? W0.w * 2 : W0.w; }
            st.oy = (W0.h - VH) / 2; home(true); st.moved = true; drawMap(); if (env.thumb) { cv.paint(); place(); }
          }; im.src = u;
        }
        else if (CW.vista) {
          /* 还没配图：照课文里的字眼现画一幅远景先顶着（和诗词短片用的是同一个画法），左右翻转着接成一圈 */
          var k2 = env.thumb ? 0.34 : CW.clamp(cv.k || 1, 0.5, 1.25), o = CW.vista.sense(p.text || env.title || ''); o.seed = 11 + (p.text || '').length % 97; o.sx = 0.5; /* 太阳放在正中：左右翻转着接起来以后，两个太阳不会同时出现在画面里 */
          strip = document.createElement('canvas'); strip.width = Math.round(2400 * k2); strip.height = Math.round(VH * k2); var vg = strip.getContext('2d'); vg.scale(k2, k2); CW.vista(vg, 2400, VH, o);
          W0.w = 2400; W0.h = VH; W0.mirror = p.loop === 'mirror'; W0.loop = W0.mirror; W0.period = W0.mirror ? 4800 : 2400; W0.ok = true; W0.demo = true;
        }
      }
      function clampO() { if (W0.loop) st.ox = mod(st.ox, W0.period); else st.ox = CW.clamp(st.ox, 0, Math.max(0, W0.w - VW)); st.oy = CW.clamp(st.oy, 0, Math.max(0, W0.h - VH)); }
      function sxy(s) { var wx = s.x / 100 * W0.w, wy = s.y / 100 * W0.h, dx = W0.loop ? mod(wx - (st.ox + VW / 2) + W0.period / 2, W0.period) - W0.period / 2 : wx - (st.ox + VW / 2); return [VW / 2 + dx, wy - st.oy]; }
      function target(i) { var s = p.spots[i], tx = s.x / 100 * W0.w - VW / 2, ty = s.y / 100 * W0.h - VH * 0.46; return [W0.loop ? tx : CW.clamp(tx, 0, Math.max(0, W0.w - VW)), CW.clamp(ty, 0, Math.max(0, W0.h - VH))]; }
      function glide(tx, ty, done) { var dx = W0.loop ? mod(tx - st.ox + W0.period / 2, W0.period) - W0.period / 2 : tx - st.ox; st.v = 0; st.anim = { x0: st.ox, y0: st.oy, dx: dx, dy: ty - st.oy, t: 0, d: CW.clamp(Math.abs(dx) / 1500, 0.5, 1.5), done: done }; }
      function home(now) { var t = N ? target(0) : [0, (W0.h - VH) / 2]; t[0] = W0.loop ? t[0] - 260 : Math.max(0, t[0] - 260); if (now) { st.ox = t[0]; st.oy = t[1]; clampO(); } else glide(t[0], t[1]); }

      cv.draw = function (g) {
        if (!W0.ok) { var pg = g.createLinearGradient(0, 0, 0, VH); pg.addColorStop(0, '#f3efe2'); pg.addColorStop(1, '#e6dfcc'); g.fillStyle = pg; g.fillRect(0, 0, VW, VH); g.fillStyle = 'rgba(120,104,70,.07)'; for (var k = 0; k < 9; k++) g.fillRect(0, 60 + k * 96, VW, 1.5); g.font = '600 30px ' + CW.FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#9a8f74'; g.fillText(env.edit ? '还没有画面：在右边上传一张横幅的图，或者点「AI 配图」' : '这一页还没有配画面', VW / 2, VH * 0.36); return; }
        var x = -mod(st.ox, W0.period), w = W0.w, h = W0.h;
        if (!W0.loop) g.drawImage(strip, -st.ox, -st.oy, w, h);
        else for (; x < VW; x += W0.period) {
          g.drawImage(strip, x, -st.oy, w, h);
          if (W0.mirror) { g.save(); g.translate(x + 2 * w, -st.oy); g.scale(-1, 1); g.drawImage(strip, 0, 0, w, h); g.restore(); }
        }
        if (SC && SC.live && !env.thumb) SC.live(g, st.T, mod(st.ox, W0.period));
        var vg = g.createRadialGradient(VW / 2, VH / 2, VH * 0.5, VW / 2, VH / 2, VW * 0.74); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.26)'); g.fillStyle = vg; g.fillRect(0, 0, VW, VH);
      };
      function place() { Array.prototype.forEach.call(layer.children, function (b, i) { var q = sxy(p.spots[i]), on = q[0] > -80 && q[0] < VW + 80; b.style.display = on && W0.ok ? '' : 'none'; if (on) b.style.transform = 'translate(' + q[0].toFixed(1) + 'px,' + q[1].toFixed(1) + 'px)'; }); if (mcv && st.map) mcv.paint(); }
      function spots() { layer.innerHTML = p.spots.map(function (s, i) { return '<button type="button" class="cw-pn-s' + (st.sel === i ? ' on' : '') + (st.seen[i] ? ' seen' : '') + (s.x > 70 && !W0.loop ? ' lf' : '') + '" data-i="' + i + '"><i>' + (i + 1) + '</i><b>' + E(s.t) + '</b></button>'; }).join(''); layer.classList.toggle('hide', st.hide); place(); }
      function seenN() { return Object.keys(st.seen).length; }
      function ui() {
        var n = seenN(), all = N > 0 && n >= N;
        tag.innerHTML = '<span>文学情境 · ' + (W0.loop ? '水平 360°' : '长卷') + '</span>' + (N ? '<b class="' + (all ? 'ok' : '') + '">' + (all ? N + ' 处都看过了' : '已看 ' + n + ' / ' + N + ' 处') + '</b>' : '') + (p.ai && u ? '<em>示意图 · AI 生成</em>' : W0.demo ? '<em>' + (env.edit ? '还没配图：右边上传，或者点「AI 配图」' : '还没配图 · 现画的远景') + '</em>' : '');
        bar.innerHTML = '<button type="button" data-a="map" class="' + (st.map ? 'on' : '') + '">全景</button><button type="button" data-a="home">复位</button>' + (N ? '<button type="button" data-a="next" class="pri">' + (st.sel < 0 && !n ? '开始观察' : '下一处观察') + CW.ICO.next + '</button><button type="button" data-a="hide">' + (st.hide ? '显示热点' : '隐藏热点') + '</button>' : '') + (p.text ? '<button type="button" data-a="text" class="' + (st.text ? 'on' : '') + '">原文</button>' : '') + (p.qs.length ? '<button type="button" data-a="qa" class="' + (st.qa ? 'on' : '') + '">想一想</button>' : '');
        var s = p.spots[st.sel];
        card.className = 'cw-pn-card' + (s ? ' on' : '');
        if (s) card.innerHTML = '<div class="cw-pn-ch"><i>' + (st.sel + 1) + '</i><b>' + E(s.t) + '</b><em>' + (st.sel + 1) + ' / ' + N + '</em><button type="button" data-a="close" aria-label="收起">' + CW.ICO.x + '</button></div>' + (s.q ? '<blockquote>' + E(s.q) + '</blockquote>' : '') + (s.d ? '<p>' + CW.rich(s.d) + '</p>' : '') + '<div class="cw-pn-cb">' + (s.q ? '<button type="button" class="cw-btn sm" data-a="say">' + CW.ICO.sound + '<span>读原文</span></button>' : '') + '<span style="flex:1"></span><button type="button" class="cw-btn sm dark" data-a="next"><span>下一处</span>' + CW.ICO.next + '</button></div>';
        side.className = 'cw-pn-side' + (st.text || st.qa ? ' on' : '');
        if (st.text) { var t = E(p.text), q = s && s.q ? E(s.q) : ''; if (q && t.indexOf(q) >= 0) t = t.replace(q, '<mark>' + q + '</mark>'); side.innerHTML = '<div class="cw-pn-sh"><b>原文</b><button type="button" data-a="text" aria-label="关上">' + CW.ICO.x + '</button></div><div class="cw-pn-tx cw-scroll">' + t.split(/\n+/).map(function (x) { return '<p>' + x + '</p>'; }).join('') + '</div>'; var mk = side.querySelector('mark'); if (mk && mk.scrollIntoView) try { mk.scrollIntoView({ block: 'center' }); } catch (e) { } }
        else if (st.qa) { side.innerHTML = '<div class="cw-pn-sh"><b>想一想</b><button type="button" data-a="qa" aria-label="关上">' + CW.ICO.x + '</button></div><div class="cw-pn-qa cw-scroll"></div>'; CW.qa(side.querySelector('.cw-pn-qa'), p.qs); }
        mapBox.className = 'cw-pn-map' + (st.map ? ' on' : '');
        spots();
      }
      function open(i, fly) { st.touched = true; hint.classList.add('off'); st.sel = i; st.seen[i] = 1; CW.hush(env); if (fly && W0.ok) { var t = target(i); glide(t[0], t[1]); } ui(); }
      function next() { if (!N) return; var i = st.sel < 0 ? 0 : (st.sel + 1) % N; for (var k = 0; k < N && st.seen[i] && seenN() < N; k++) i = (i + 1) % N; open(i, true); }
      /* 全景小图：整幅画缩小了放在下面，白框是现在看到的这一段，点哪儿去哪儿 */
      function drawMap() {
        if (!W0.ok) return; var mw = 1180, mh = Math.round(mw * W0.h / W0.w); if (mh > 300) { mh = 300; mw = Math.round(mh * W0.w / W0.h); }
        mapBox.innerHTML = ''; mapBox.style.width = (mw + 20) + 'px'; mcv = CW.canvas(mapBox, mw, mh, env);
        mcv.draw = function (g) {
          g.drawImage(strip, 0, 0, mw, mh); var k = mw / W0.w, x = mod(st.ox, W0.period) * k, vw = VW * k, y = st.oy * k, vh = VH * k;
          g.fillStyle = 'rgba(0,0,0,.34)'; g.fillRect(0, 0, mw, mh);
          [x, x - W0.period * k, x + W0.period * k].forEach(function (xx) { if (xx > mw || xx + vw < 0) return; g.save(); g.beginPath(); g.rect(Math.max(0, xx), y, Math.min(mw, xx + vw) - Math.max(0, xx), vh); g.clip(); g.drawImage(strip, 0, 0, mw, mh); g.restore(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(xx + 1.5, y + 1.5, vw - 3, vh - 3); });
          p.spots.forEach(function (s, i) { var px = s.x / 100 * mw, py = s.y / 100 * mh; g.beginPath(); g.arc(px, py, 11, 0, PI2); g.fillStyle = st.sel === i ? '#ffd23f' : st.seen[i] ? '#22a35a' : '#fff'; g.fill(); g.fillStyle = '#171717'; g.font = '700 13px ' + CW.FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i + 1, px, py + 0.5); });
        };
        mcv.el.style.borderRadius = '10px'; mcv.paint();
        CW.on(env, mcv.el, 'click', function (e) { var q = mcv.pos(e); st.touched = true; glide(q.x / mw * W0.w - VW / 2, q.y / mh * W0.h - VH / 2); });
      }

      /* 拖动：按住画面左右（自己的图还能上下）拖；编辑的时候，拖观察点是在改它的位置 */
      var cap = null;
      CW.on(env, wrap, 'pointerdown', function (e) {
        if (e.target.closest('.cw-pn-bar,.cw-pn-card,.cw-pn-side,.cw-pn-map,.cw-pn-arr')) return;
        var sp = e.target.closest('.cw-pn-s'), q = cv.pos(e);
        st.touched = true; hint.classList.add('off'); st.anim = null; st.v = 0;
        st.drag = { x: q.x, y: q.y, ox: st.ox, oy: st.oy, t: performance.now(), lx: q.x, lt: performance.now(), spot: sp ? +sp.getAttribute('data-i') : -1, far: 0 };
        cap = e.pointerId; try { wrap.setPointerCapture(cap); } catch (x) { }
      });
      CW.on(env, wrap, 'pointermove', function (e) {
        var d = st.drag; if (!d) return; var q = cv.pos(e), dx = q.x - d.x, dy = q.y - d.y, now = performance.now();
        d.far = Math.max(d.far, Math.abs(dx) + Math.abs(dy));
        if (d.spot >= 0 && env.edit) { if (d.far > 6) { var s = p.spots[d.spot]; s.x = CW.clamp((W0.loop ? mod(st.ox + q.x, W0.w) : st.ox + q.x) / W0.w * 100, 0, 100); s.y = CW.clamp((st.oy + q.y) / W0.h * 100, 4, 96); place(); } return; }
        st.ox = d.ox - dx; st.oy = d.oy - dy; clampO(); st.moved = true;
        if (now - d.lt > 16) { st.v = -(q.x - d.lx) / ((now - d.lt) / 1000); d.lx = q.x; d.lt = now; }
      });
      function up(e) {
        var d = st.drag; if (!d) return; st.drag = null; try { wrap.releasePointerCapture(cap); } catch (x) { }
        if (d.spot >= 0) { if (d.far <= 6) open(d.spot, true); else if (env.edit && env.change) env.change({ spots: p.spots.map(function (s) { return { t: s.t, q: s.q, d: s.d, x: +s.x.toFixed(1), y: +s.y.toFixed(1) }; }) }); st.v = 0; return; }
        if (performance.now() - d.lt > 90) st.v = 0;
      }
      CW.on(env, wrap, 'pointerup', up); CW.on(env, wrap, 'pointercancel', up);
      CW.on(env, wrap, 'click', function (e) {
        var ar = e.target.closest('.cw-pn-arr'); if (ar) { st.touched = true; hint.classList.add('off'); glide(st.ox + (ar.classList.contains('l') ? -620 : 620), st.oy); return; }
        var b = e.target.closest('[data-a]'); if (!b) return; var a = b.getAttribute('data-a');
        if (a === 'next') next(); else if (a === 'home') { st.sel = -1; home(); ui(); }
        else if (a === 'hide') { st.hide = !st.hide; ui(); } else if (a === 'map') { st.map = !st.map; ui(); }
        else if (a === 'text') { st.text = !st.text; st.qa = false; ui(); } else if (a === 'qa') { st.qa = !st.qa; st.text = false; ui(); }
        else if (a === 'close') { st.sel = -1; CW.hush(env); ui(); }
        else if (a === 'say') { var s = p.spots[st.sel]; if (s) CW.speak(env, { text: s.q, lang: 'zh', rate: 0.82 }); }
      });

      build(); if (W0.ok) { home(true); drawMap(); }
      ui(); cv.paint();
      if (env.thumb) return;
      CW.loop(env, function (dt) {
        st.T += dt; var before = st.ox + st.oy * 7;
        if (st.anim) { var A = st.anim; A.t = Math.min(1, A.t + dt / A.d); var k = A.t < 0.5 ? 2 * A.t * A.t : 1 - Math.pow(-2 * A.t + 2, 2) / 2; st.ox = A.x0 + A.dx * k; st.oy = A.y0 + A.dy * k; clampO(); if (A.t >= 1) { st.anim = null; if (A.done) A.done(); } }
        else if (!st.drag) { if (Math.abs(st.v) > 4) { st.ox += st.v * dt; st.v *= Math.pow(0.04, dt); clampO(); } else if (!st.touched && W0.ok && !env.edit) { st.ox += 14 * dt; clampO(); } }
        var ch = st.ox + st.oy * 7 !== before || st.moved; st.moved = false;
        if (ch) place();
        if (ch || (SC && SC.live)) cv.paint();
      }, true);
    }
  });

  CW.css = CW.css.concat([
    '.cw-pn{position:absolute;inset:0;overflow:hidden;background:#1c2420;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none}.cw-pn:active{cursor:grabbing}.cw-pn>canvas{position:absolute;left:0;top:0;display:block}',
    '.cw-pn-hd{position:absolute;left:44px;top:34px;color:#fff;text-shadow:0 2px 14px rgba(0,0,0,.55);pointer-events:none}.cw-pn-hd b{display:block;font-family:' + KAI + ';font-size:56px;font-weight:700;letter-spacing:6px;line-height:1.15}.cw-pn-hd span{display:block;font-size:21px;letter-spacing:3px;margin-top:6px;opacity:.94}',
    '.cw-pn-tag{position:absolute;right:36px;top:34px;display:flex;gap:10px;align-items:center;pointer-events:none}.cw-pn-tag span,.cw-pn-tag b,.cw-pn-tag em{height:38px;padding:0 16px;border-radius:19px;display:inline-flex;align-items:center;font-size:17px;font-style:normal;font-weight:600;background:rgba(20,26,24,.56);color:#fff;backdrop-filter:blur(6px)}.cw-pn-tag b{background:rgba(255,255,255,.92);color:#171717}.cw-pn-tag b.ok{background:#22a35a;color:#fff}.cw-pn-tag em{font-weight:500;font-size:15px;background:rgba(20,26,24,.4)}',
    '.cw-pn-spots{position:absolute;left:0;top:0;width:0;height:0}.cw-pn-spots.hide{display:none}',
    '.cw-stage .cw-pn-s{position:absolute;left:0;top:0;display:flex;align-items:center;gap:10px;margin:-23px 0 0 -23px;height:46px;white-space:nowrap;cursor:pointer}.cw-pn.edit .cw-pn-s{cursor:move}',
    '.cw-pn-s i{position:relative;flex:none;width:46px;height:46px;border-radius:50%;background:#fff;color:#171717;font-style:normal;font-weight:800;font-size:20px;display:grid;place-items:center;box-shadow:0 4px 16px rgba(0,0,0,.4)}.cw-pn-s i::after{content:"";position:absolute;inset:-9px;border-radius:50%;border:3px solid rgba(255,255,255,.85);animation:cwPnPulse 2.2s ease-out infinite}',
    '@keyframes cwPnPulse{0%{transform:scale(.72);opacity:.95}100%{transform:scale(1.5);opacity:0}}',
    '.cw-pn-s b{height:40px;padding:0 16px;border-radius:20px;background:rgba(20,26,24,.66);color:#fff;font-size:20px;font-weight:700;display:inline-flex;align-items:center;backdrop-filter:blur(6px);letter-spacing:1px}.cw-pn-s.lf{flex-direction:row-reverse;margin-left:0;transform-origin:23px 23px}',
    '.cw-pn-s.seen i{background:#22a35a;color:#fff}.cw-pn-s.seen i::after{display:none}.cw-pn-s.on i{background:#ffd23f;color:#171717;transform:scale(1.14)}.cw-pn-s.on b{background:#ffd23f;color:#171717}',
    '.cw-pn-bar{position:absolute;left:50%;bottom:30px;transform:translateX(-50%);display:flex;gap:8px;padding:8px;border-radius:999px;background:rgba(20,26,24,.6);backdrop-filter:blur(10px);box-shadow:0 10px 30px rgba(0,0,0,.3);cursor:default}',
    '.cw-stage .cw-pn-bar button{height:50px;padding:0 22px;border-radius:25px;color:#fff;font-size:19px;font-weight:600;display:inline-flex;align-items:center;gap:6px;white-space:nowrap}.cw-stage .cw-pn-bar button:hover{background:rgba(255,255,255,.14)}.cw-stage .cw-pn-bar button.on{background:rgba(255,255,255,.24)}.cw-stage .cw-pn-bar button.pri{background:#fff;color:#171717;font-weight:700;padding:0 18px 0 24px}.cw-pn-bar svg{width:20px;height:20px}',
    '.cw-pn-card{position:absolute;left:88px;bottom:112px;width:560px;max-height:560px;padding:22px 24px 18px;border-radius:24px;background:rgba(252,251,246,.96);box-shadow:0 20px 60px rgba(0,0,0,.36);opacity:0;transform:translateY(16px);pointer-events:none;transition:opacity .25s,transform .25s;cursor:default;display:flex;flex-direction:column}.cw-pn-card.on{opacity:1;transform:none;pointer-events:auto}',
    '.cw-pn-ch{display:flex;align-items:center;gap:12px}.cw-pn-ch i{flex:none;width:36px;height:36px;border-radius:50%;background:#ffd23f;color:#171717;font-style:normal;font-weight:800;font-size:18px;display:grid;place-items:center}.cw-pn-ch b{font-size:27px;letter-spacing:1px}.cw-pn-ch em{font-style:normal;font-size:16px;color:#9a9a97;margin-left:auto}.cw-stage .cw-pn-ch button{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;color:#7a7a77}.cw-pn-ch button svg{width:18px;height:18px}',
    '.cw-pn-card blockquote{margin:14px 0 0;padding:12px 16px;border-left:5px solid #c9a34a;background:#f6f1df;border-radius:0 12px 12px 0;font-family:' + KAI + ';font-size:27px;line-height:1.62;color:#2a2418}.cw-pn-card p{margin:12px 0 0;font-size:20px;line-height:1.68;color:#333;overflow:auto}.cw-pn-card p b{color:#b3541e}',
    '.cw-pn-cb{display:flex;align-items:center;gap:10px;margin-top:14px}',
    '.cw-pn-side{position:absolute;right:88px;top:92px;bottom:112px;width:520px;padding:20px 22px;border-radius:24px;background:rgba(252,251,246,.96);box-shadow:0 20px 60px rgba(0,0,0,.36);display:none;flex-direction:column;cursor:default}.cw-pn-side.on{display:flex}',
    '.cw-pn-sh{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}.cw-pn-sh b{font-size:24px}.cw-stage .cw-pn-sh button{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;color:#7a7a77}.cw-pn-sh button svg{width:18px;height:18px}',
    '.cw-pn-tx{flex:1;min-height:0;overflow:auto;font-family:' + KAI + ';font-size:27px;line-height:1.86;color:#2a2418;user-select:text;-webkit-user-select:text}.cw-pn-tx p{margin:0 0 .5em;text-indent:2em}.cw-pn-tx mark{background:#ffe08a;color:inherit;border-radius:4px;padding:1px 0}.cw-pn-qa{flex:1;min-height:0;overflow:auto}',
    '.cw-pn-map{position:absolute;left:50%;bottom:112px;transform:translateX(-50%);padding:10px;border-radius:18px;background:rgba(20,26,24,.7);backdrop-filter:blur(10px);box-shadow:0 14px 40px rgba(0,0,0,.4);display:none;cursor:pointer}.cw-pn-map.on{display:block}.cw-pn-map canvas{display:block}',
    '.cw-stage .cw-pn-arr{position:absolute;top:50%;margin-top:-34px;width:56px;height:68px;border-radius:16px;background:rgba(20,26,24,.42);color:#fff;display:grid;place-items:center;backdrop-filter:blur(6px)}.cw-pn-arr.l{left:14px}.cw-pn-arr.r{right:14px}.cw-pn-arr svg{width:26px;height:26px}.cw-stage .cw-pn-arr:hover{background:rgba(20,26,24,.66)}',
    '.cw-pn-hint{position:absolute;left:0;right:0;top:46%;text-align:center;pointer-events:none;transition:opacity .5s}.cw-pn-hint.off{opacity:0}.cw-pn-hint span{display:inline-block;padding:12px 26px;border-radius:999px;background:rgba(20,26,24,.56);color:#fff;font-size:21px;letter-spacing:2px;backdrop-filter:blur(6px)}'
  ]);
});
CW_PARTS.push(function (CW) {
  var E = CW.esc, el = CW.el, G = CW.G, C = CW.COL, each = function (l, f) { Array.prototype.forEach.call(l, f); };
  var QF = { k: 'qs', l: '引导问题', t: 'list', row: 'q', add: '加一个问题', of: [{ k: 'q', l: '问题', t: 'area', rows: 2 }, { k: 'a', l: '参考答案', t: 'area', rows: 2 }] };
  function rng(seed) { var s = (seed | 0) % 2147483647; if (s <= 0) s += 2147483646; return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; }; }
  function ell(g, x, y, rx, ry, rot, fill, stroke, lw) { g.save(); g.translate(x, y); g.rotate(rot || 0); g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, 6.2832); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 2; g.stroke(); } g.restore(); }
  function blob(g, x, y, rx, ry, seed, wob) { var R = rng(seed), p1 = R() * 6.28, p2 = R() * 6.28; g.beginPath(); for (var i = 0; i <= 72; i++) { var a = i / 72 * 6.2832, k = 1 + (wob || 0.05) * Math.sin(3 * a + p1) + (wob || 0.05) * 0.6 * Math.sin(5 * a + p2); if (i) g.lineTo(x + rx * k * Math.cos(a), y + ry * k * Math.sin(a)); else g.moveTo(x + rx * k * Math.cos(a), y + ry * k * Math.sin(a)); } g.closePath(); }
  function chloro(g, x, y, rot) { ell(g, x, y, 46, 25, rot, '#5fae55', '#3d8a3c', 2.5); g.save(); g.translate(x, y); g.rotate(rot); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2; for (var i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * 15, -12 + Math.abs(i) * 3); g.lineTo(i * 15, 12 - Math.abs(i) * 3); g.stroke(); } g.restore(); }
  function mito(g, x, y, rot) { ell(g, x, y, 32, 15, rot, '#f2b66d', '#d07f2c', 2.5); g.save(); g.translate(x, y); g.rotate(rot); g.strokeStyle = '#d07f2c'; g.lineWidth = 1.8; g.beginPath(); for (var i = -22; i <= 22; i += 2) { var yy = 7 * Math.sin(i * 0.42); if (i === -22) g.moveTo(i, yy); else g.lineTo(i, yy); } g.stroke(); g.restore(); }
  function nucleus(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fillStyle = '#d5c4f0'; g.fill(); g.strokeStyle = '#8a63d2'; g.lineWidth = 3; g.setLineDash([14, 5]); g.stroke(); g.setLineDash([]); g.beginPath(); g.arc(x + r * 0.2, y - r * 0.1, r * 0.3, 0, 6.2832); g.fillStyle = '#8a63d2'; g.fill(); }
  /* 内置的两张细胞模式图，画在 960 × 720 的格子里 */
  var CELL = {
    plant: {
      name: '植物细胞', draw: function (g) {
        g.fillStyle = '#86b963'; G.rr(g, 140, 70, 680, 580, 48); g.fill();
        g.fillStyle = '#edf6dc'; G.rr(g, 158, 88, 644, 544, 34); g.fill(); g.strokeStyle = '#d98a3a'; g.lineWidth = 3.5; g.stroke();
        blob(g, 525, 385, 190, 168, 7, 0.04); g.fillStyle = '#cfe6f7'; g.fill(); g.strokeStyle = '#8dbbe0'; g.lineWidth = 3; g.stroke();
        nucleus(g, 292, 232, 60);
        [[700, 176, 0.3], [246, 470, -0.5], [338, 572, 0.2], [742, 528, -0.3], [486, 150, 0], [754, 344, 1.3]].forEach(function (c) { chloro(g, c[0], c[1], c[2]); });
        [[606, 590, 0.1], [226, 350, 1.2], [628, 120, -0.2]].forEach(function (c) { mito(g, c[0], c[1], c[2]); });
      },
      pins: [[149, 430, '细胞壁', '在细胞最外层，保护和支持细胞。'], [802, 300, '细胞膜', '紧贴细胞壁内侧，控制物质进出细胞。'], [440, 606, '细胞质', '细胞膜以内、细胞核以外的部分，能缓缓流动，加快物质交换。'], [292, 232, '细胞核', '里面有遗传物质，是细胞的控制中心。'], [525, 385, '液泡', '里面的细胞液溶解着多种物质，比如糖分、色素。'], [700, 176, '叶绿体', '光合作用的场所，把光能转变成化学能，储存在有机物里。'], [606, 590, '线粒体', '呼吸作用的主要场所，分解有机物，为生命活动提供能量。']]
    },
    animal: {
      name: '动物细胞', draw: function (g) {
        blob(g, 480, 360, 300, 250, 11, 0.035); g.fillStyle = '#fbe9dc'; g.fill(); g.strokeStyle = '#d98a3a'; g.lineWidth = 4; g.stroke();
        nucleus(g, 452, 344, 72);
        [[640, 250, 0.4], [300, 470, -0.3], [622, 482, 0.1], [322, 224, 1.1]].forEach(function (c) { mito(g, c[0], c[1], c[2]); });
      },
      pins: [[196, 282, '细胞膜', '细胞的边界，控制物质进出细胞。动物细胞最外面就是细胞膜，没有细胞壁。'], [520, 520, '细胞质', '细胞膜以内、细胞核以外的部分，许多生命活动在这里进行。'], [452, 344, '细胞核', '里面有遗传物质，是细胞的控制中心。'], [640, 250, '线粒体', '呼吸作用的主要场所，分解有机物，为生命活动提供能量。']]
    }
  };
  /* 地理用的一张：地球的内部圈层。把地球放大、切开四分之一看里面；球面上只画海和云，不画任何陆地轮廓（不是地图） */
  CELL.earth = {
    name: '地球的内部圈层', draw: function (g) {
      var cx = 250, cy = 570, R = 520, a0 = -Math.PI / 2, a1 = 0, R2 = 6.2832;
      function sector(r, fill) { g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r, a0, a1); g.closePath(); g.fillStyle = fill; g.fill(); }
      function arc(r, col, lw, dash) { g.beginPath(); g.arc(cx, cy, r, a0, a1); g.strokeStyle = col; g.lineWidth = lw; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); }
      g.save(); g.beginPath(); g.rect(0, 0, 960, 720); g.clip();
      var sea = g.createRadialGradient(cx - 150, cy - 260, 40, cx, cy, R); sea.addColorStop(0, '#a9d6ff'); sea.addColorStop(0.55, '#4f97e0'); sea.addColorStop(1, '#2562ad');
      g.beginPath(); g.arc(cx, cy, R, 0, R2); g.fillStyle = sea; g.fill();
      g.save(); g.beginPath(); g.arc(cx, cy, R, 0, R2); g.clip(); g.fillStyle = 'rgba(255,255,255,.32)';
      [[96, 300, 110, 20, -0.5], [150, 470, 130, 22, 0.15], [60, 610, 90, 17, 0.35], [430, 650, 150, 22, -0.1], [650, 640, 80, 15, 0.3], [130, 180, 70, 13, -0.7]].forEach(function (c) { g.beginPath(); g.ellipse(c[0], c[1], c[2], c[3], c[4], 0, R2); g.fill(); });
      g.restore();
      sector(R, '#8a6748');
      var man = g.createRadialGradient(cx, cy, R * 0.545, cx, cy, R - 22); man.addColorStop(0, '#c4432a'); man.addColorStop(1, '#ef8a45'); sector(R - 22, man);
      g.save(); g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R - 46, a0, a1); g.closePath(); g.clip(); g.beginPath(); g.arc(cx, cy, R - 66, 0, R2); g.strokeStyle = 'rgba(255,226,150,.6)'; g.lineWidth = 34; g.stroke(); g.restore();
      var oc = g.createRadialGradient(cx, cy, R * 0.19, cx, cy, R * 0.545); oc.addColorStop(0, '#ffd45a'); oc.addColorStop(1, '#f39a2c'); sector(R * 0.545, oc);
      var ic = g.createRadialGradient(cx, cy, 0, cx, cy, R * 0.19); ic.addColorStop(0, '#fffbe6'); ic.addColorStop(1, '#ffe58a'); sector(R * 0.19, ic);
      arc(R - 22, '#fff', 3, [11, 7]); arc(R * 0.545, '#7a2a12', 5); arc(R * 0.19, 'rgba(180,110,20,.8)', 2.5);
      g.strokeStyle = 'rgba(60,30,10,.55)'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy - R); g.lineTo(cx, cy); g.lineTo(cx + R, cy); g.stroke();
      g.beginPath(); g.arc(cx, cy, R, 0, R2); g.strokeStyle = '#1f4f8f'; g.lineWidth = 3.5; g.stroke();
      g.restore();
      g.font = '600 19px ' + CW.FONT; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillStyle = '#7a7a77'; g.fillText('示意图：把地球切开四分之一，各层厚度不按比例', 944, 28);
    },
    pins: [[734, 413, '地壳', '地球表面一层薄薄的、由岩石组成的坚硬外壳。大陆部分比较厚，大洋部分比较薄。'], [668, 299, '莫霍界面', '地壳和地幔的分界面，在地面以下平均约 33 千米处（指大陆部分）。地震波经过这里，纵波和横波的传播速度都明显加快。'], [530, 212, '软流层', '在上地幔的上部，一般认为是岩浆的主要发源地。软流层以上的部分（地壳和上地幔的顶部）合起来叫岩石圈。'], [383, 204, '地幔', '在莫霍界面和古登堡界面之间，分成上地幔和下地幔。'], [467, 388, '古登堡界面', '地幔和地核的分界面，在地下约 2900 千米处。地震波经过这里，纵波的传播速度突然下降，横波完全消失。'], [342, 398, '外核', '横波不能通过，推测这里的物质是液态或者熔融状态。'], [290, 537, '内核', '地球的最里面，一般认为是固态，温度很高，压力很大。']]
  };
  function basePins(k) { return CELL[k].pins.map(function (q) { return { x: +(q[0] / 9.6).toFixed(1), y: +(q[1] / 7.2).toFixed(1), n: q[2], d: q[3] }; }); }

  /* ---------- 结构标注 ---------- */
  CW.def('hotspot', {
    name: '结构标注', sub: ['生物', '地理', '通用'], ico: '标', desc: '在结构图上点一点认结构，还能当堂「找一找」',
    imgStyle: '教科书风格的结构示意图，线条清楚，颜色干净，白色背景，画面里不要出现任何文字和标注线', imgSize: '4:3',
    ai: '{"base":"用内置的图时写 plant（植物细胞）、animal（动物细胞）或 earth（地球的内部圈层），否则不写","imgPrompt":"结构图的画面描述（不用内置图时写）","pins":[{"n":"结构名称","d":"功能或特点，一句话"}],"qs":[{"q":"问题","a":"参考答案"}]}（用内置图时 pins 可以不写；AI 生成的图，标注的位置要老师在编辑器里拖到对的地方）',
    fields: [{ k: 'base', l: '底图', t: 'sel', opts: [['', '自己的图（上传或 AI 生成）'], ['plant', '内置：植物细胞'], ['animal', '内置：动物细胞'], ['earth', '内置：地球的内部圈层']] }, { k: 'img', l: '结构图', t: 'img' }, { k: 'imgPrompt', l: '画面描述（给图像模型）', t: 'area', rows: 2 },
      { k: 'pins', l: '标注（位置在左边的预览里拖）', t: 'list', row: 'n', add: '加一个标注', max: 24, of: [{ k: 'n', l: '名称', t: 'text' }, { k: 'd', l: '说明', t: 'area', rows: 2 }, { k: 'x', l: '横向位置（%）', t: 'num', min: 0, max: 100, step: 0.5 }, { k: 'y', l: '纵向位置（%）', t: 'num', min: 0, max: 100, step: 0.5 }] }, QF],
    presets: [
      { name: '植物细胞的结构', sub: ['生物'], desc: '点一点认结构，再来一轮「找一找」', title: '植物细胞的结构', p: { base: 'plant', qs: [{ q: '和动物细胞相比，植物细胞特有的结构有哪些？', a: '细胞壁、液泡；绿色部分的细胞还有叶绿体。' }, { q: '西瓜甘甜的汁水主要来自细胞的哪个结构？', a: '液泡。液泡里的细胞液溶解着糖分等多种物质。' }] } },
      { name: '动物细胞的结构', sub: ['生物'], desc: '细胞膜、细胞质、细胞核、线粒体', title: '动物细胞的结构', p: { base: 'animal', qs: [{ q: '动物细胞没有叶绿体，它的能量从哪里来？', a: '从食物里的有机物来：线粒体通过呼吸作用分解有机物，把储存的化学能释放出来。' }] } },
      { name: '地球的内部圈层', sub: ['地理'], desc: '地壳、地幔、地核和两个界面，点一点认，再「找一找」', title: '地球的内部圈层', p: { base: 'earth', qs: [{ q: '地震波经过古登堡界面时，横波和纵波各有什么变化？说明了什么？', a: '横波完全消失，纵波的传播速度突然下降。横波只能在固体里传播，所以推测外核的物质是液态或者熔融状态。' }, { q: '岩石圈包括哪些部分？', a: '地壳和上地幔的顶部（软流层以上的部分），它们都由坚硬的岩石组成。' }] } },
      { name: '看图认结构（自己的图）', sub: ['通用'], desc: '上传一张图，或者让 AI 画一张示意图，再在图上点一点加标注', title: '看图认结构', p: {} }
    ],
    norm: function (p) {
      var base = CELL[p.base] ? p.base : '', pins = CW.arr(p.pins).map(function (x) { x = x || {}; return { x: CW.num(x.x, 50, 0, 100), y: CW.num(x.y, 50, 0, 100), n: CW.str(x.n || x.name, 30), d: CW.str(x.d || x.desc, 300) }; }).filter(function (x) { return x.n; }).slice(0, 24);
      if (!pins.length && base) pins = basePins(base);
      return { base: base, img: CW.str(p.img), ai: !!p.ai, pins: pins, qs: CW.arr(p.qs).slice(0, 8) };
    },
    mount: function (host, p, env) {
      var st = { mode: 'learn', sel: -1, names: false, ask: [], k: 0, miss: 0, done: {} }, N = p.pins.length;
      var L = CW.lab(host, { left: 0, right: 440 }), pM = CW.panel(L.mid, ''); pM.parentNode.style.padding = '12px'; CW.qaBar(L.mid, p.qs);
      var BW = pM.clientWidth || 1000, BH = pM.clientHeight || 640, u = p.img ? env.asset(p.img) : '', box = el('div', 'cw-hs', '', pM), cv = null;
      function size(iw, ih) { var k = Math.min(BW / iw, BH / ih), w = Math.round(iw * k), h = Math.round(ih * k); box.style.cssText = 'width:' + w + 'px;height:' + h + 'px;left:' + Math.round((BW - w) / 2) + 'px;top:' + Math.round((BH - h) / 2) + 'px'; return k; }
      if (u) { size(4, 3); var im = el('img', '', null, box); im.draggable = false; im.onload = function () { if (im.naturalWidth) size(im.naturalWidth, im.naturalHeight); }; im.src = u; if (p.ai) el('span', 'cw-ai', '示意图 · AI 生成', box); }
      else if (p.base) { var k0 = size(960, 720); cv = CW.canvas(box, Math.round(960 * k0), Math.round(720 * k0), env); cv.draw = function (g) { g.save(); g.scale(k0, k0); CELL[p.base].draw(g); g.restore(); }; cv.paint(); }
      else { size(4, 3); el('div', 'cw-img-0', '还没有结构图：在编辑器里上传，或者让图像模型生成', box).style.borderRadius = '14px'; }
      var layer = el('div', 'cw-hs-pins', '', box);
      var pT = el('div', 'cw-hs-top', '', L.right), pI = CW.panel(L.right, '结构', 'cw-fill cw-scroll');
      CW.seg(pT, [['learn', '认一认'], ['quiz', '找一找']], 'learn', function (v) { st.mode = v; st.sel = -1; st.done = {}; st.miss = 0; st.k = 0; st.ask = p.pins.map(function (x, i) { return i; }).sort(function () { return Math.random() - 0.5; }); draw(); }, 'dark');
      var nameC = CW.check(pT, '显示全部名称', false, function (v) { st.names = v; draw(); });
      function draw() {
        var quiz = st.mode === 'quiz', fin = quiz && st.k >= N;
        nameC.el.style.display = quiz ? 'none' : '';
        layer.innerHTML = p.pins.map(function (x, i) {
          var show = quiz ? st.done[i] : (st.names || st.sel === i), cls = (st.sel === i && !quiz ? ' on' : '') + (quiz && st.done[i] ? ' ok' : '') + (x.x > 62 ? ' lf' : '');
          return '<div class="cw-pin' + cls + '" data-i="' + i + '" style="left:' + x.x + '%;top:' + x.y + '%"><i>' + (quiz && !st.done[i] ? '?' : i + 1) + '</i>' + (show ? '<b>' + E(x.n) + '</b>' : '') + '</div>';
        }).join('');
        if (!N) { pI.innerHTML = '<div class="cw-hs-0">' + (env.edit ? '在左边的图上点一下，就加一个标注；名称和说明在右边的表单里填。' : '这张图还没有标注') + '</div>'; return; }
        if (quiz) {
          pI.innerHTML = fin ? '<div class="cw-hs-fin"><b>' + (st.miss ? '找完了' : '全对！') + '</b><span>' + N + ' 个结构，点错了 ' + st.miss + ' 次</span><button type="button" class="cw-btn pri" data-a="again">' + CW.ICO.reset + '<span>再来一轮</span></button></div>'
            : '<div class="cw-hs-ask"><span>第 ' + (st.k + 1) + ' / ' + N + ' 个 · 在图上点出</span><b>' + E(p.pins[st.ask[st.k]].n) + '</b><em>' + (st.hint || '') + '</em></div><div class="cw-hs-prog">' + st.ask.map(function (j, q) { return '<i class="' + (q < st.k ? 'ok' : q === st.k ? 'on' : '') + '"></i>'; }).join('') + '</div>';
        } else {
          pI.innerHTML = '<div class="cw-hs-list">' + p.pins.map(function (x, i) { return '<button type="button" data-i="' + i + '" class="' + (st.sel === i ? 'on' : '') + '"><i>' + (i + 1) + '</i><div><b>' + E(x.n) + '</b>' + (st.sel === i && x.d ? '<span>' + CW.rich(x.d) + '</span>' : '') + '</div></button>'; }).join('') + '</div>' + (env.edit ? '<div class="cw-hs-0" style="margin-top:10px">编辑中：拖动图上的圆点调整位置，点空白处加一个标注。</div>' : '');
        }
      }
      function hit(i) {
        if (st.mode !== 'quiz') { st.sel = st.sel === i ? -1 : i; draw(); return; }
        if (st.k >= N || st.done[i]) return;
        if (i === st.ask[st.k]) { st.done[i] = 1; st.k++; st.hint = ''; CW.beep(st.k >= N ? 880 : 660, 0.16); draw(); }
        else { st.miss++; st.hint = '不是这里，这是别的结构，再找找'; draw(); var pe = layer.querySelector('[data-i="' + i + '"]'); if (pe) pe.classList.add('bad'); }
      }
      CW.on(env, L.right, 'click', function (e) { var b = e.target.closest('.cw-hs-list button'); if (b) { hit(+b.getAttribute('data-i')); return; } if (e.target.closest('[data-a=again]')) { st.done = {}; st.miss = 0; st.k = 0; st.ask.sort(function () { return Math.random() - 0.5; }); draw(); } });
      function save() { env.change({ pins: p.pins.map(function (x) { return { n: x.n, d: x.d, x: +x.x.toFixed(1), y: +x.y.toFixed(1) }; }) }); }
      var drag = null;
      CW.on(env, box, 'pointerdown', function (e) {
        var pe = e.target.closest('.cw-pin');
        if (env.edit) {
          var r = box.getBoundingClientRect(), px = CW.clamp((e.clientX - r.left) / r.width * 100, 0, 100), py = CW.clamp((e.clientY - r.top) / r.height * 100, 0, 100);
          if (pe) { drag = { i: +pe.getAttribute('data-i'), moved: false }; try { box.setPointerCapture(e.pointerId); } catch (x) { } }
          else if (N < 24) { p.pins.push({ x: px, y: py, n: '新标注', d: '' }); N = p.pins.length; st.sel = N - 1; draw(); save(); }
          e.preventDefault(); return;
        }
        if (pe) hit(+pe.getAttribute('data-i'));
      });
      CW.on(env, box, 'pointermove', function (e) { if (!drag) return; var r = box.getBoundingClientRect(), q = p.pins[drag.i]; q.x = CW.clamp((e.clientX - r.left) / r.width * 100, 0, 100); q.y = CW.clamp((e.clientY - r.top) / r.height * 100, 0, 100); drag.moved = true; var pe = layer.querySelector('[data-i="' + drag.i + '"]'); if (pe) { pe.style.left = q.x + '%'; pe.style.top = q.y + '%'; } });
      CW.on(env, box, 'pointerup', function () { if (!drag) return; if (drag.moved) save(); else { st.sel = drag.i; draw(); } drag = null; });
      draw();
    }
  });

  /* ---------- 过程动画 ---------- */
  var MIT = [
    { n: '间期', k: '复制、合成，为分裂做准备', d: '细胞在为分裂做准备：完成 **DNA 分子的复制**和有关**蛋白质的合成**，细胞适度生长。复制以后，每条染色体含有两条姐妹染色单体（这时还是细丝状的染色质，在显微镜下看不出来）。' },
    { n: '前期', k: '膜仁消失现两体', d: '染色质丝螺旋缠绕，缩短变粗，成为**染色体**；**核仁**逐渐解体，**核膜**逐渐消失；从细胞的两极发出纺锤丝，形成**纺锤体**。染色体散乱地分布在纺锤体中央。' },
    { n: '中期', k: '形定数晰赤道齐', d: '纺锤丝牵引着染色体运动，使每条染色体的**着丝粒排列在赤道板**上。这时染色体形态比较稳定、数目比较清晰，是**观察染色体的最佳时期**。' },
    { n: '后期', k: '点裂数加均两极', d: '每个**着丝粒分裂**成两个，姐妹染色单体分开，成为两条染色体，由纺锤丝牵引着分别向细胞的两极移动。这时细胞里的**染色体数目加倍**。' },
    { n: '末期', k: '两消两现重开始', d: '染色体到达两极后，逐渐变成细长而盘曲的染色质丝；纺锤丝逐渐消失；出现新的**核膜**和**核仁**。植物细胞在赤道板的位置出现**细胞板**，向四周扩展形成新的细胞壁；动物细胞是细胞膜从中部向内凹陷，把细胞缢裂成两部分。' }
  ];
  function ramp(t, a, b) { return CW.clamp((t - a) / (b - a), 0, 1); }
  function ease(u) { return u * u * (3 - 2 * u); }
  function mitDNA(t) { return t < 4.9 ? 4 + 4 * ramp(t, 0.3, 0.8) : 4; }
  function mitChr(t) { return t >= 3 && t < 4.9 ? 8 : 4; }
  function mitosis(host, p, env) {
    var st = { t: 0, run: false, spd: 1, animal: p.cell === 'animal' };
    var L = CW.lab(host, { left: 0, right: 470 }), pM = CW.panel(L.mid, ''); pM.parentNode.style.padding = '12px'; CW.qaBar(L.mid, p.qs);
    var bar = el('div', 'cw-row cw-simbar', '', pM.parentNode), W = pM.clientWidth || 1000, H = (pM.clientHeight || 640) - 58, cv = CW.canvas(pM, W, H, env);
    var tabs = el('div', 'cw-mit-tabs', MIT.map(function (m, i) { return '<button type="button" data-i="' + i + '"><b>' + m.n + '</b><span>' + m.k + '</span></button>'; }).join(''), L.right);
    var pR = CW.panel(L.right, '一个细胞里的数量<small>以 2n = 4 为例</small>'), pD = CW.panel(L.right, '这个时期', 'cw-fill cw-scroll');
    var reads = CW.read(pR, [{ k: 'c', l: '染色体', u: '条', c: C.red }, { k: 's', l: '染色单体', u: '条', c: C.amber }, { k: 'd', l: '核 DNA', u: '个', c: C.blue }], 3);
    var plot = CW.plot(pR, (pR.clientWidth || 420), 218, env); plot.cv.el.style.marginTop = '10px';
    var R = rng(23), threads = [], scat = [], i, j, COLS = [C.red, C.blue, C.red, C.blue], LEN = [64, 44, 44, 64], MY = [-97, -29, 29, 97];
    for (i = 0; i < 4; i++) { var pts = [], a = R() * 6.28, r = 20 + R() * 40; for (j = 0; j < 26; j++) { a += (R() - 0.5) * 1.9; r = CW.clamp(r + (R() - 0.5) * 34, 6, 62); pts.push([Math.cos(a + j * 0.5) * r, Math.sin(a + j * 0.5) * r]); } threads.push(pts); }
    scat = [[-34, -30, 0.5], [30, -36, 2.2], [-28, 34, 1.4], [36, 26, -0.4]];
    function thread(g, pts, x, y, k, col, al, dbl) { if (al <= 0) return; g.save(); g.globalAlpha = al; g.strokeStyle = col; g.lineWidth = 2.6; g.lineJoin = 'round'; g.lineCap = 'round'; for (var q = 0; q < (dbl > 0 ? 2 : 1); q++) { if (q) g.globalAlpha = al * dbl; g.beginPath(); pts.forEach(function (pt, n) { var X = x + pt[0] * k + q * 4, Y = y + pt[1] * k + q * 4; if (n) g.lineTo(X, Y); else g.moveTo(X, Y); }); g.stroke(); } g.restore(); }
    function tid(g, Ln, s, off, e, c) { g.beginPath(); g.moveTo(-Ln / 2, s * (off + e)); g.quadraticCurveTo(0, s * (off + c), Ln / 2, s * (off + e)); g.stroke(); }
    cv.draw = function (g) {
      var t = st.t, cx = W / 2, cy = H / 2 + 4, a = Math.min(W * 0.36, 330), b = Math.min(H * 0.38, 215), an = st.animal;
      var split = ramp(t, 4.2, 4.95), fin = t >= 4.95;
      /* 细胞 */
      g.save();
      if (an) { g.beginPath(); for (i = 0; i <= 120; i++) { var th = i / 120 * 6.2832, c0 = Math.cos(th), px = cx + a * c0, py = cy + b * Math.sin(th) * (1 - ease(split) * 0.985 * Math.exp(-(c0 / 0.3) * (c0 / 0.3))); if (i) g.lineTo(px, py); else g.moveTo(px, py); } g.closePath(); g.fillStyle = '#fbeee3'; g.fill(); g.strokeStyle = '#d98a3a'; g.lineWidth = 4; g.stroke(); }
      else { g.fillStyle = '#86b963'; G.rr(g, cx - a - 12, cy - b - 12, a * 2 + 24, b * 2 + 24, 34); g.fill(); g.fillStyle = '#f0f7e2'; G.rr(g, cx - a, cy - b, a * 2, b * 2, 24); g.fill(); g.strokeStyle = '#d98a3a'; g.lineWidth = 3; g.stroke();
        if (split > 0) { var hh = b * ease(split); g.strokeStyle = fin ? '#86b963' : '#a9cf8c'; g.lineWidth = fin ? 12 : 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx, cy - hh - (fin ? 6 : 0)); g.lineTo(cx, cy + hh + (fin ? 6 : 0)); g.stroke(); if (!fin) G.text(g, '细胞板', cx + 12, cy + b - 16, { size: 17, c: '#3d7a2c', halo: 1 }); } }
      g.restore();
      var D = a * 0.56, pl = cx - a * 0.8, pr = cx + a * 0.8, sp = ramp(t, 1.3, 2) * (1 - ramp(t, 4, 4.6));
      /* 纺锤体 */
      if (sp > 0) {
        g.save(); g.globalAlpha = sp * 0.75; g.strokeStyle = '#b9b3a2'; g.lineWidth = 1.6;
        for (i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(pl, cy); g.quadraticCurveTo(cx, cy + i * b * 0.42, pr, cy); g.stroke(); }
        if (an) [pl, pr].forEach(function (x) { for (var q = 0; q < 10; q++) { var aa = q / 10 * 6.2832; g.beginPath(); g.moveTo(x, cy); g.lineTo(x + Math.cos(aa) * 26, cy + Math.sin(aa) * 26); g.stroke(); } g.fillStyle = '#7a6f55'; g.fillRect(x - 7, cy - 2.5, 14, 5); g.fillRect(x - 2.5, cy - 7, 5, 14); });
        g.restore();
        if (t >= 1.4 && t < 4.2) G.text(g, '纺锤体', cx, cy - b + 26, { size: 17, c: '#8b846f', align: 'center', halo: 1 });
      }
      /* 细胞核：核膜、核仁、染色质 */
      var env0 = 1 - ramp(t, 1.15, 1.8), nu0 = 1 - ramp(t, 1, 1.5), chr = ramp(t, 1.1, 1.75), tin = 1 - ramp(t, 1, 1.6), env2 = ramp(t, 4.3, 4.9), dbl = ramp(t, 0.3, 0.8);
      if (env0 > 0) { g.save(); g.globalAlpha = env0; g.beginPath(); g.arc(cx, cy, 86, 0, 6.2832); g.fillStyle = 'rgba(213,196,240,.5)'; g.fill(); g.strokeStyle = '#8a63d2'; g.lineWidth = 3; g.setLineDash([14, 5]); g.stroke(); g.restore(); }
      if (nu0 > 0) { g.save(); g.globalAlpha = nu0; g.beginPath(); g.arc(cx + 34, cy + 40, 17, 0, 6.2832); g.fillStyle = '#8a63d2'; g.fill(); g.restore(); }
      threads.forEach(function (pts, q) { thread(g, pts, cx, cy, 1.15, COLS[q], tin, dbl); });
      if (env2 > 0) [-1, 1].forEach(function (sd) { var nx = cx + sd * D, ny = cy; g.save(); g.globalAlpha = env2; g.beginPath(); g.arc(nx, ny, 66, 0, 6.2832); g.fillStyle = 'rgba(213,196,240,.5)'; g.fill(); g.strokeStyle = '#8a63d2'; g.lineWidth = 3; g.setLineDash([14, 5]); g.stroke(); g.setLineDash([]); g.beginPath(); g.arc(nx + 24, ny + 28, 12, 0, 6.2832); g.fillStyle = '#8a63d2'; g.fill(); g.restore(); threads.forEach(function (pts, q) { thread(g, pts, nx, ny, 0.82, COLS[q], env2, 0); }); });
      /* 染色体 */
      var toM = ease(ramp(t, 2, 2.75)), sepv = ease(ramp(t, 3, 3.9)), out = 1 - ramp(t, 4.25, 4.85);
      if (chr > 0 && out > 0) for (i = 0; i < 4; i++) {
        var x = cx + scat[i][0] * (1 - toM), y = cy + scat[i][1] * (1 - toM) + MY[i] * toM, ang = scat[i][2] + (Math.PI / 2 - scat[i][2]) * toM;
        if (sp > 0 && t < 4.2) { g.save(); g.globalAlpha = sp * 0.8 * Math.min(1, toM + 0.25); g.strokeStyle = '#b9b3a2'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(pl, cy); g.lineTo(x - sepv * D, y); g.moveTo(pr, cy); g.lineTo(x + sepv * D, y); g.stroke(); g.restore(); }
        g.save(); g.globalAlpha = chr * out; g.translate(x, y); g.rotate(ang); g.strokeStyle = COLS[i]; g.lineWidth = 4 + 5 * chr; g.lineCap = 'round';
        tid(g, LEN[i], 1, sepv * D, 9 - 9 * sepv, -1.5 + 23.5 * sepv); tid(g, LEN[i], -1, sepv * D, 9 - 9 * sepv, -1.5 + 23.5 * sepv);
        if (sepv < 0.05) { g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 3.2, 0, 6.2832); g.fill(); }
        g.restore();
      }
      if (t >= 2.6 && t < 3.15) { g.save(); g.strokeStyle = 'rgba(232,154,12,.8)'; g.lineWidth = 2; g.setLineDash([8, 7]); g.beginPath(); g.moveTo(cx, cy - b + 8); g.lineTo(cx, cy + b - 8); g.stroke(); g.restore(); G.text(g, '赤道板（假想的平面）', cx + 10, cy + b - 14, { size: 17, c: '#a86c00', halo: 1 }); }
      var si = Math.min(4, Math.floor(t));
      G.text(g, (an ? '动物细胞' : '植物细胞') + ' · 有丝分裂' + MIT[si].n, 22, 34, { size: 22, bold: 1 });
      G.dot(g, W - 250, 27, 7, C.red); G.text(g, '来自父方', W - 236, 34, { size: 16, c: '#5c5c5a' }); G.dot(g, W - 140, 27, 7, C.blue); G.text(g, '来自母方', W - 126, 34, { size: 16, c: '#5c5c5a' });
    };
    var tr = CW.transport(bar, { toggle: function () { if (st.t >= 5) st.t = 0; st.run = !st.run; st.stepStop = false; tr.state(st.run); }, reset: function () { st.run = false; st.t = 0; tr.state(false); upd(); } });
    var sl = CW.slider(bar, { label: '进度', min: 0, max: 5, step: 0.01, val: 0, fmt: function (v) { return MIT[Math.min(4, Math.floor(v))].n; }, on: function (v) { st.t = v; st.run = false; tr.state(false); upd(true); } }); sl.el.classList.add('cw-inl');
    CW.seg(bar, [['0', '植物'], ['1', '动物']], st.animal ? '1' : '0', function (v) { st.animal = v === '1'; cv.paint(); });
    var lastS = -1;
    function upd(fromSl) {
      var t = st.t, si = Math.min(4, Math.floor(t)), dna = mitDNA(t), ch = mitChr(t), tids = t < 0.3 ? 0 : t < 3 ? Math.round(ramp(t, 0.3, 0.8) * 8) : 0;
      if (!fromSl) sl.set(t, true);
      if (si !== lastS) { lastS = si; each(tabs.children, function (bt, q) { bt.classList.toggle('on', q === si); }); pD.innerHTML = '<div class="cw-mit-k">' + MIT[si].k + '</div><div class="cw-mit-d">' + CW.rich(MIT[si].d) + '</div>'; }
      reads.set({ c: String(ch), s: String(tids), d: CW.trim0(dna, 1) });
      var a1 = [], a2 = []; for (var q = 0; q <= 500; q++) { var tt = q / 100; a1.push([tt, mitDNA(tt)]); a2.push([tt, mitChr(tt)]); }
      plot.set({ xr: [0, 5], yr: [0, 10], xl: '间 · 前 · 中 · 后 · 末', series: [{ pts: a1, c: C.blue, name: '核 DNA' }, { pts: a2, c: C.red, name: '染色体', dash: [7, 4] }], vl: [{ x: t, c: '#171717' }] });
      cv.paint();
    }
    CW.on(env, tabs, 'click', function (e) { var bt = e.target.closest('button'); if (!bt) return; st.t = +bt.getAttribute('data-i') + 0.001; st.run = true; st.stepStop = true; tr.state(true); upd(); });
    CW.loop(env, function (dt) { if (!st.run) return; var before = Math.floor(st.t); st.t = Math.min(5, st.t + dt * 0.22 * st.spd); if (st.stepStop && Math.floor(st.t) > before) st.t = before + 0.999; if (st.t >= 5 || st.stepStop && st.t >= before + 0.999) { st.run = false; tr.state(false); } upd(); }, true);
    upd();
  }

  /* 流程图式的过程：节点、连线、分步点亮 */
  var FLOW = {
    photo: {
      name: '光合作用（初中）', formula: '二氧化碳 + 水 —（光、叶绿体）→ 有机物（储存着能量）+ 氧气',
      nodes: [{ id: 'sun', x: 120, y: 80, t: '光', s: '条件', shape: 'sun' }, { id: 'co2', x: 130, y: 290, t: '二氧化碳', s: '原料 · 从气孔进入', c: '#7a7a77' }, { id: 'h2o', x: 130, y: 490, t: '水', s: '原料 · 根吸收，导管运输', c: C.blue },
        { id: 'leaf', x: 500, y: 300, w: 290, h: 250, t: '叶绿体', s: '场所', c: C.green, shape: 'leaf' }, { id: 'org', x: 860, y: 190, t: '有机物（淀粉）', s: '产物 · 储存着能量，筛管运输', c: C.amber }, { id: 'o2', x: 860, y: 430, t: '氧气', s: '产物 · 从气孔释放', c: C.teal }],
      links: [{ a: 'sun', b: 'leaf', t: '光能', c: C.amber }, { a: 'co2', b: 'leaf', c: '#7a7a77' }, { a: 'h2o', b: 'leaf', c: C.blue }, { a: 'leaf', b: 'org', c: C.amber }, { a: 'leaf', b: 'o2', c: C.teal }],
      steps: [{ t: '场所和条件', d: '光合作用在叶片细胞的**叶绿体**里进行，必须有**光**。', on: ['leaf', 'sun', 'sun>leaf'] }, { t: '原料', d: '原料是**二氧化碳**和**水**。二氧化碳从叶片的气孔进入，水由根吸收，经导管运到叶片。', on: ['co2', 'h2o', 'co2>leaf', 'h2o>leaf'] }, { t: '产物', d: '产物是**有机物**（主要是淀粉）和**氧气**。有机物经筛管运到植物体各处，氧气从气孔释放到空气里。', on: ['org', 'o2', 'leaf>org', 'leaf>o2'] }, { t: '实质', d: '物质变化：把简单的无机物合成复杂的**有机物**。能量变化：把**光能**转变成储存在有机物里的**化学能**。', on: [], formula: 1 }]
    },
    photo2: {
      name: '光合作用（高中：光反应和暗反应）', formula: 'CO₂ + H₂O —（光能、叶绿体）→ (CH₂O) + O₂',
      nodes: [{ id: 'light', x: 80, y: 110, t: '光能', shape: 'sun' }, { id: 'h2o', x: 80, y: 330, t: 'H₂O', c: C.blue }, { id: 'o2', x: 80, y: 520, t: 'O₂', c: C.teal },
        { id: 'lr', x: 322, y: 300, w: 236, h: 330, t: '光反应', s: '类囊体薄膜', c: C.green, lines: ['水的光解：', 'H₂O → O₂ + H⁺', 'H⁺ + NADP⁺ → NADPH', 'ATP 的合成：', 'ADP + Pi → ATP'] },
        { id: 'dr', x: 716, y: 300, w: 236, h: 330, t: '暗反应', s: '叶绿体基质', c: C.amber, lines: ['CO₂ 的固定：', 'CO₂ + C₅ → 2C₃', 'C₃ 的还原：', '2C₃ → (CH₂O) + C₅', '消耗 ATP 和 NADPH'] },
        { id: 'co2', x: 935, y: 105, t: 'CO₂', c: '#7a7a77' }, { id: 'sugar', x: 935, y: 515, t: '(CH₂O)', s: '糖类', c: C.amber }],
      links: [{ a: 'light', b: 'lr', c: C.amber }, { a: 'h2o', b: 'lr', c: C.blue }, { a: 'lr', b: 'o2', c: C.teal }, { a: 'lr', b: 'dr', t: 'ATP、NADPH', c: C.red, dy: -92 }, { a: 'dr', b: 'lr', t: 'ADP + Pi、NADP⁺', c: C.violet, dy: 92 }, { a: 'co2', b: 'dr', c: '#7a7a77' }, { a: 'dr', b: 'sugar', c: C.amber }],
      steps: [{ t: '光反应：场所和条件', d: '光反应在叶绿体的**类囊体薄膜**上进行，必须有光，还需要色素和酶。', on: ['light', 'lr', 'light>lr'] },
        { t: '水的光解，ATP 的合成', d: '色素吸收的光能有两个用途：一是把水分解成氧和 H⁺，氧直接以 **O₂** 的形式释放，H⁺ 与 NADP⁺ 结合成 **NADPH**；二是促使 ADP 和 Pi 合成 **ATP**。', on: ['h2o', 'h2o>lr', 'o2', 'lr>o2'] },
        { t: '暗反应：CO₂ 的固定', d: '暗反应在**叶绿体基质**中进行，有光无光都能进行，需要多种酶。**CO₂ 的固定**：CO₂ 与 C₅ 结合，形成两个 C₃。', on: ['dr', 'co2', 'co2>dr'] },
        { t: 'C₃ 的还原', d: 'C₃ 接受 ATP 和 NADPH 释放的能量，并被 NADPH 还原。一部分经过一系列反应转化为**糖类**，另一部分又形成 **C₅**。', on: ['lr>dr', 'sugar', 'dr>sugar'] },
        { t: '两个阶段的联系', d: '光反应为暗反应提供 **ATP 和 NADPH**；暗反应为光反应提供 **ADP、Pi 和 NADP⁺**。能量的去向：光能 → ATP 和 NADPH 中活跃的化学能 → 糖类中稳定的化学能。', on: ['dr>lr'], formula: 1 }]
    }
  };
  function normFlow(f) {
    f = f || {}; var ids = {};
    var nodes = CW.arr(f.nodes).map(function (n, i) { n = n || {}; var id = CW.str(n.id || 'n' + i, 20); ids[id] = 1; return { id: id, x: CW.num(n.x, 500, 0, 1000), y: CW.num(n.y, 300, 0, 600), w: CW.num(n.w, 0, 0, 600), h: CW.num(n.h, 0, 0, 500), t: CW.str(n.t || n.name, 30), s: CW.str(n.s || n.sub, 40), c: /^#[0-9a-f]{6}$/i.test(n.c) ? n.c : (C[n.c] || '#2f7ff0'), shape: /^(sun|leaf)$/.test(n.shape) ? n.shape : 'box', lines: CW.lines(n.lines).slice(0, 6) }; }).slice(0, 14);
    var links = CW.arr(f.links).map(function (l) { l = l || {}; return { a: CW.str(l.a || l.from), b: CW.str(l.b || l.to), t: CW.str(l.t || l.label, 24), c: /^#[0-9a-f]{6}$/i.test(l.c) ? l.c : (C[l.c] || '#7a7a77'), dy: CW.num(l.dy, 0, -200, 200) }; }).filter(function (l) { return ids[l.a] && ids[l.b] && l.a !== l.b; }).slice(0, 24);
    var steps = CW.arr(f.steps).map(function (s) { s = s || {}; return { t: CW.str(s.t || s.title, 40), d: CW.str(s.d || s.desc, 600), on: CW.arr(s.on).map(function (x) { return CW.str(x).replace(/\s*(?:->|→|＞)\s*/, '>'); }), formula: !!s.formula }; }).filter(function (s) { return s.t; }).slice(0, 10);
    return { name: CW.str(f.name, 40), formula: CW.str(f.formula, 200), nodes: nodes, links: links, steps: steps };
  }
  function flowPage(host, p, env) {
    var F = p.flow, st = { i: 0, run: false }, N = F.steps.length;
    var L = CW.lab(host, { left: 0, right: 470 }), pM = CW.panel(L.mid, ''); pM.parentNode.style.padding = '12px'; CW.qaBar(L.mid, p.qs);
    var W = pM.clientWidth || 1000, H = pM.clientHeight || 640, cv = CW.canvas(pM, W, H, env), k = Math.min(W / 1000, H / 600), ox = (W - 1000 * k) / 2, oy = (H - 600 * k) / 2, T = 0;
    var side = el('div', 'cw-panel cw-fill cw-flow-side', '<div class="cw-ptitle">一步一步看</div><div class="cw-flow-steps cw-scroll"></div><div class="cw-row cw-flow-ctl"></div>', L.right), list = side.querySelector('.cw-flow-steps'), ctl = side.querySelector('.cw-flow-ctl'), byId = {};
    F.nodes.forEach(function (n) { byId[n.id] = n; });
    function box(n) { var g = cv.g; g.font = '600 24px ' + CW.FONT; var tw = g.measureText(n.t).width; g.font = '16px ' + CW.FONT; var sw = n.s ? g.measureText(n.s).width : 0; return { w: n.w || Math.max(tw, sw) + 44, h: n.h || (n.s ? 78 : 56) }; }
    function edge(n, tx, ty) { var b = box(n), dx = tx - n.x, dy = ty - n.y; if (n.shape === 'sun') { var d = Math.hypot(dx, dy) || 1; return [n.x + dx / d * 58, n.y + dy / d * 58]; } var sx = dx ? (b.w / 2 + 8) / Math.abs(dx) : 1e9, sy = dy ? (b.h / 2 + 8) / Math.abs(dy) : 1e9, s = Math.min(sx, sy); return [n.x + dx * s, n.y + dy * s]; }
    function state(id) { var at = -1; F.steps.forEach(function (s, q) { if (at < 0 && s.on.indexOf(id) >= 0) at = q; }); return at < 0 ? 2 : at > st.i ? 0 : at === st.i ? 2 : 1; }
    cv.draw = function (g) {
      g.save(); g.translate(ox, oy); g.scale(k, k);
      F.links.forEach(function (l) {
        var a = byId[l.a], b = byId[l.b], s = state(l.a + '>' + l.b), A = [a.x, a.y + l.dy], B = [b.x, b.y + l.dy], p0 = edge(a, B[0], B[1]), p1 = edge(b, A[0], A[1]);
        if (l.dy) { p0[1] = a.y + l.dy; p1[1] = b.y + l.dy; }
        g.globalAlpha = s ? 1 : 0.13;
        G.arrow(g, p0[0], p0[1], p1[0], p1[1], { c: s ? l.c : '#9a9a97', w: s === 2 ? 5 : 3.5 });
        if (l.t) G.text(g, l.t, (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2 - 16, { size: 17, bold: 1, c: s ? l.c : '#9a9a97', align: 'center', halo: 1 });
        if (s === 2) for (var q = 0; q < 3; q++) { var u = (T * 0.45 + q / 3) % 1; G.dot(g, p0[0] + (p1[0] - p0[0]) * u, p0[1] + (p1[1] - p0[1]) * u, 6.5, l.c, '#fff'); }
        g.globalAlpha = 1;
      });
      F.nodes.forEach(function (n) {
        var s = state(n.id), b = box(n); g.globalAlpha = s ? 1 : 0.15;
        if (n.shape === 'sun') { var gl = g.createRadialGradient(n.x, n.y, 10, n.x, n.y, 92); gl.addColorStop(0, 'rgba(247,190,60,.55)'); gl.addColorStop(1, 'rgba(247,190,60,0)'); g.fillStyle = gl; g.beginPath(); g.arc(n.x, n.y, 92, 0, 6.2832); g.fill(); G.dot(g, n.x, n.y, 44, '#f6b63c'); G.text(g, n.t, n.x, n.y + 1, { size: 22, bold: 1, c: '#fff', align: 'center', base: 'middle' }); if (n.s) G.text(g, n.s, n.x, n.y + 76, { size: 16, c: '#a86c00', align: 'center' }); }
        else {
          var x0 = n.x - b.w / 2, y0 = n.y - b.h / 2, big = b.h > 120;
          if (s === 2) { g.shadowColor = n.c; g.shadowBlur = 22; }
          g.fillStyle = big ? '#fff' : n.c; G.rr(g, x0, y0, b.w, b.h, n.shape === 'leaf' ? 110 : 18); g.fill(); g.shadowBlur = 0;
          if (big) { g.strokeStyle = n.c; g.lineWidth = 4; g.stroke(); if (n.shape === 'leaf') { g.save(); g.clip(); g.fillStyle = 'rgba(29,154,87,.1)'; g.fillRect(x0, y0, b.w, b.h); for (var q = 0; q < 5; q++) ell(g, x0 + 60 + (q % 3) * 84, y0 + 150 + Math.floor(q / 3) * 52, 30, 13, 0.3 * (q - 2), 'rgba(29,154,87,.32)'); g.restore(); } }
          G.text(g, n.t, n.x, big ? y0 + 42 : n.y - (n.s ? 10 : 0) + 1, { size: big ? 28 : 24, bold: 1, c: big ? n.c : '#fff', align: 'center', base: 'middle' });
          if (n.s) G.text(g, n.s, n.x, big ? y0 + 74 : n.y + 20, { size: 16, c: big ? '#5c5c5a' : 'rgba(255,255,255,.9)', align: 'center', base: 'middle' });
          if (big && n.lines.length && s) n.lines.forEach(function (ln, q) { var head = /[:：]$/.test(ln); G.text(g, ln, x0 + 18, y0 + 122 + q * 34, { size: head ? 16 : 17, c: head ? '#9a9a97' : '#171717', bold: head ? 0 : 1 }); });
        }
        g.globalAlpha = 1;
      });
      var cur = F.steps[st.i];
      if (F.formula && cur && cur.formula) G.text(g, F.formula, 500, 578, { size: 23, bold: 1, align: 'center', c: '#171717', bg: '#fdf3df' });
      g.restore();
    };
    function draw() {
      list.innerHTML = F.steps.map(function (s, q) { return '<button type="button" data-i="' + q + '" class="' + (q === st.i ? 'on' : q < st.i ? 'done' : '') + '"><i>' + (q + 1) + '</i><div><b>' + CW.rich(s.t) + '</b>' + (q === st.i ? '<span>' + CW.rich(s.d) + '</span>' : '') + '</div></button>'; }).join('');
      prevB.disabled = st.i <= 0; nextB.disabled = st.i >= N - 1; cv.paint();
    }
    var prevB = CW.btn(ctl, CW.ICO.prev + '<span>上一步</span>', function () { st.i = Math.max(0, st.i - 1); draw(); }), nextB = CW.btn(ctl, '<span>下一步</span>' + CW.ICO.next, function () { st.i = Math.min(N - 1, st.i + 1); draw(); }, 'pri');
    CW.on(env, list, 'click', function (e) { var b = e.target.closest('button'); if (b) { st.i = +b.getAttribute('data-i'); draw(); } });
    CW.loop(env, function (dt) { T += dt; cv.paint(); }, true);
    if (env.edit) st.i = N - 1;
    draw();
  }
  /* 分阶段的图片 */
  function stagePage(host, p, env) {
    var S = p.stages, N = S.length, st = { i: 0, run: false };
    if (!N) { host.innerHTML = '<div class="cw-empty">还没有阶段</div>'; return; }
    var w = el('div', 'cw-stg', '<div class="cw-panel cw-stg-main"><div class="cw-stg-pic"></div><div class="cw-stg-cap"></div></div><div class="cw-panel cw-stg-side"><div class="cw-stg-list cw-scroll"></div><div class="cw-row cw-flow-ctl"></div></div>', host);
    var pic = w.querySelector('.cw-stg-pic'), cap = w.querySelector('.cw-stg-cap'), list = w.querySelector('.cw-stg-list'), ctl = w.querySelector('.cw-flow-ctl');
    function draw() {
      var x = S[st.i], u = x.img ? env.asset(x.img) : '';
      pic.innerHTML = u ? '<img src="' + E(u) + '" alt="" draggable="false">' + (x.ai ? '<span class="cw-ai">示意图 · AI 生成</span>' : '') : '<div class="cw-stg-0" style="background:' + CW.PAL[st.i % CW.PAL.length] + '"><b>' + (st.i + 1) + '</b><span>' + E(x.n) + '</span></div>';
      cap.innerHTML = '<b>' + (st.i + 1) + ' / ' + N + '　' + E(x.n) + '</b>' + CW.rich(x.d);
      list.innerHTML = S.map(function (s, q) { return '<button type="button" data-i="' + q + '" class="' + (q === st.i ? 'on' : q < st.i ? 'done' : '') + '"><i>' + (q + 1) + '</i><div><b>' + E(s.n) + '</b></div></button>'; }).join('');
      prevB.disabled = st.i <= 0; nextB.disabled = st.i >= N - 1;
    }
    var prevB = CW.btn(ctl, CW.ICO.prev + '<span>上一步</span>', function () { st.i = Math.max(0, st.i - 1); draw(); }), nextB = CW.btn(ctl, '<span>下一步</span>' + CW.ICO.next, function () { st.i = Math.min(N - 1, st.i + 1); draw(); }, 'pri');
    var autoB = CW.btn(ctl, CW.ICO.play + '<span>连着放</span>', function () { st.run = !st.run; autoB.innerHTML = (st.run ? CW.ICO.pause : CW.ICO.play) + '<span>' + (st.run ? '停' : '连着放') + '</span>'; if (st.run && st.i >= N - 1) { st.i = 0; draw(); } });
    CW.every(env, 3200, function () { if (!st.run) return; if (st.i >= N - 1) { st.run = false; autoB.innerHTML = CW.ICO.play + '<span>连着放</span>'; return; } st.i++; draw(); });
    CW.on(env, list, 'click', function (e) { var b = e.target.closest('button'); if (b) { st.i = +b.getAttribute('data-i'); draw(); } });
    draw();
  }
  CW.def('process', {
    name: '过程动画', sub: ['生物', '地理', '化学', '通用'], ico: '程', desc: '有丝分裂、光合作用这类过程，一步一步动起来',
    imgStyle: '教科书风格的科学示意插画，线条清楚，颜色干净，浅色背景，画面里不要出现任何文字', imgSize: '4:3',
    ai: '三种写法选一种：① 内置动画 {"kind":"mitosis"}（有丝分裂）、{"kind":"photo"}（光合作用，初中）、{"kind":"photo2"}（光反应和暗反应，高中）；② 分阶段图片 {"kind":"stages","stages":[{"n":"阶段名","d":"这个阶段发生了什么","imgPrompt":"这个阶段的画面描述"}]}（3–6 个阶段）；③ 流程图 {"kind":"flow","flow":{"formula":"总结的式子（选填）","nodes":[{"id":"a","x":120,"y":300,"t":"名称","s":"小字说明","c":"blue"}],"links":[{"a":"a","b":"b","t":"线上的字"}],"steps":[{"t":"这一步的标题","d":"讲解","on":["a","b","a>b"]}]}}（画布 1000×600，x、y 是节点中心；on 里写这一步要点亮的节点 id 和连线「起点>终点」）。都可以加 "qs":[{"q":"问题","a":"参考答案"}]',
    fields: [{ k: 'kind', l: '哪一种', t: 'sel', opts: [['mitosis', '内置：有丝分裂'], ['photo', '内置：光合作用（初中）'], ['photo2', '内置：光反应和暗反应（高中）'], ['stages', '分阶段图片'], ['flow', '自己编的流程图']] },
      { k: 'stages', l: '阶段（选「分阶段图片」时用）', t: 'list', row: 'n', add: '加一个阶段', max: 10, of: [{ k: 'n', l: '阶段名', t: 'text' }, { k: 'd', l: '发生了什么', t: 'area', rows: 2 }, { k: 'img', l: '图片', t: 'img', alt: function (o) { return o.n + '：' + o.d; } }, { k: 'imgPrompt', l: '画面描述（给图像模型）', t: 'area', rows: 2 }] },
      { k: 'flow', l: '流程图数据（选「自己编的流程图」时用，一般让 AI 写）', t: 'json' }, QF],
    presets: [
      { name: '有丝分裂', sub: ['生物'], desc: '间、前、中、后、末，染色体和 DNA 数量跟着变', title: '细胞的有丝分裂', p: { kind: 'mitosis', qs: [{ q: '观察染色体的形态和数目，最好选哪个时期？为什么？', a: '中期。这时染色体的着丝粒排列在赤道板上，形态比较稳定、数目比较清晰。' }, { q: '染色体数目加倍发生在哪个时期？核 DNA 数目加倍呢？', a: '染色体数目在后期加倍（着丝粒分裂）；核 DNA 在间期加倍（DNA 复制）。' }, { q: '动物细胞和植物细胞的有丝分裂，主要有哪两点不同？', a: '一是前期纺锤体的来源：植物由细胞两极发出纺锤丝，动物由中心粒周围发出星射线；二是末期细胞质的分裂方式：植物形成细胞板，动物是细胞膜向内凹陷缢裂。' }] } },
      { name: '光合作用（初中）', sub: ['生物'], desc: '场所、条件、原料、产物，分步点亮', title: '光合作用', p: { kind: 'photo', qs: [{ q: '光合作用的原料、产物、条件、场所分别是什么？', a: '原料：二氧化碳和水；产物：有机物（淀粉）和氧气；条件：光；场所：叶绿体。' }, { q: '「绿叶在光下制造有机物」的实验里，为什么要先把天竺葵放在黑暗处一昼夜？', a: '让叶片里原有的淀粉运走或消耗掉，这样后来检验到的淀粉，只能是实验过程中新制造的。' }] } },
      { name: '光反应和暗反应（高中）', sub: ['生物'], desc: '两个阶段的场所、物质变化和联系', title: '光合作用的过程', p: { kind: 'photo2', qs: [{ q: '突然停止光照，短时间内叶绿体里 C₃ 和 C₅ 的含量怎样变化？', a: '光反应停止，ATP 和 NADPH 减少，C₃ 的还原受阻而 CO₂ 的固定仍在进行，所以 C₃ 增多、C₅ 减少。' }, { q: '光反应和暗反应是什么关系？', a: '光反应为暗反应提供 ATP 和 NADPH，暗反应为光反应提供 ADP、Pi 和 NADP⁺，两者紧密联系、缺一不可。' }] } },
      { name: '种子的萌发（分阶段图片）', sub: ['生物'], desc: '配上图片（上传或 AI 生成）就是一组过程图', title: '种子萌发的过程', p: { kind: 'stages', stages: [{ n: '吸水膨胀', d: '种子吸收水分，体积胀大，种皮变软；子叶或胚乳里的营养物质开始转运给胚。', imgPrompt: '一粒菜豆种子在湿润的土壤里吸水膨胀，剖面示意' }, { n: '胚根突破种皮', d: '**胚根**最先发育，突破种皮，向下生长，形成根。', imgPrompt: '菜豆种子的胚根突破种皮向下生长，剖面示意' }, { n: '胚轴伸长', d: '**胚轴**伸长，把子叶和胚芽顶出土面。', imgPrompt: '菜豆幼苗的胚轴弯曲着伸长，把子叶顶出土面' }, { n: '长出茎和叶', d: '**胚芽**发育成茎和叶，幼苗开始进行光合作用，能够独立生活。', imgPrompt: '菜豆幼苗长出两片真叶，根系在土壤里伸展' }], qs: [{ q: '种子萌发时，最先突破种皮的是什么？它发育成什么？', a: '胚根，发育成根。' }] } },
      { name: '鸟的双重呼吸', sub: ['生物'], desc: '吸气、呼气各走一遍：每呼吸一次，气体两次经过肺', title: '鸟的双重呼吸', p: { kind: 'flow', flow: { formula: '每呼吸一次，气体两次经过肺，在肺里进行两次气体交换',
        nodes: [{ id: 'air', x: 96, y: 300, t: '外界的空气', s: '含氧多', c: 'blue' }, { id: 'tr', x: 304, y: 300, t: '气管', s: '气体的通道', c: '#7a7a77' }, { id: 'lung', x: 540, y: 300, w: 210, h: 170, t: '肺', s: '气体交换的场所', c: 'red' }, { id: 'sac', x: 888, y: 300, w: 180, h: 150, t: '气囊', s: '暂时储存空气', c: 'teal' }],
        links: [{ a: 'air', b: 'tr', t: '吸气', c: 'blue', dy: -34 }, { a: 'tr', b: 'lung', c: 'blue', dy: -34 }, { a: 'lung', b: 'sac', t: '存进气囊', c: 'blue', dy: -34 }, { a: 'sac', b: 'lung', t: '回到肺里', c: 'amber', dy: 34 }, { a: 'lung', b: 'tr', c: 'amber', dy: 34 }, { a: 'tr', b: 'air', t: '呼气', c: 'amber', dy: 34 }],
        steps: [{ t: '吸气', d: '空气经过气管进入**肺**，在肺里进行**第一次气体交换**；同时有一部分空气穿过肺，进入**气囊**暂时储存起来。', on: ['air', 'tr', 'lung', 'sac', 'air>tr', 'tr>lung', 'lung>sac'] }, { t: '呼气', d: '气囊里储存的空气又回到**肺**，在肺里进行**第二次气体交换**，然后经过气管排出体外。', on: ['sac', 'lung', 'tr', 'air', 'sac>lung', 'lung>tr', 'tr>air'] }, { t: '小结', d: '鸟每呼吸一次，气体**两次**经过肺，在肺里进行两次气体交换，这种特有的呼吸方式叫**双重呼吸**，它提高了气体交换的效率。气囊本身不能进行气体交换，只是**辅助呼吸**。', on: [], formula: 1 }] },
        qs: [{ q: '双重呼吸对鸟的飞行有什么意义？', a: '飞行要消耗大量的能量，需要充足的氧气。双重呼吸提高了气体交换的效率，保证飞行时氧气的供应。' }, { q: '气囊除了辅助呼吸，还有什么作用？', a: '减轻身体的比重；减少飞行时内脏器官之间的摩擦；散发飞行时产生的大量热量。' }] } },
      { name: '水循环', sub: ['地理'], desc: '海陆间循环的六个环节，一步一步点亮', title: '水循环的过程', p: { kind: 'flow', flow: { formula: '蒸发 → 水汽输送 → 降水 → 地表径流、下渗、地下径流',
        nodes: [{ id: 'sea', x: 190, y: 470, w: 250, h: 110, t: '海洋', s: '水的大本营', c: 'blue' }, { id: 'air1', x: 190, y: 120, t: '海洋上空', s: '水汽', c: 'teal' }, { id: 'air2', x: 790, y: 120, t: '陆地上空', s: '云', c: 'teal' }, { id: 'land', x: 790, y: 310, w: 250, h: 96, t: '陆地表面', s: '河流、湖泊、植被', c: 'green' }, { id: 'gw', x: 790, y: 535, t: '地下', s: '地下水', c: 'amber' }],
        links: [{ a: 'sea', b: 'air1', t: '蒸发', c: 'teal' }, { a: 'air1', b: 'air2', t: '水汽输送', c: 'teal' }, { a: 'air2', b: 'land', t: '降水', c: 'blue' }, { a: 'land', b: 'sea', t: '地表径流', c: 'blue' }, { a: 'land', b: 'gw', t: '下渗', c: 'amber' }, { a: 'gw', b: 'sea', t: '地下径流', c: 'amber' }],
        steps: [{ t: '蒸发', d: '海洋表面的水在太阳辐射下**蒸发**，变成水汽进入大气。陆地上的水体蒸发、植物蒸腾，也向大气输送水汽。', on: ['sea', 'air1', 'sea>air1'] }, { t: '水汽输送', d: '海洋上空的水汽被气流带到陆地上空，这个环节叫**水汽输送**。', on: ['air2', 'air1>air2'] }, { t: '降水', d: '水汽在一定条件下凝结，以雨、雪等形式落到地面，这就是**降水**。', on: ['land', 'air2>land'] }, { t: '地表径流和下渗', d: '落到地面的水，一部分沿着地表流动，形成**地表径流**；一部分**下渗**到地下，成为地下水。', on: ['land>sea', 'gw', 'land>gw'] }, { t: '地下径流', d: '地下水也在缓慢地流动，形成**地下径流**。地表径流和地下径流最终把水送回海洋。', on: ['gw>sea'] }, { t: '小结', d: '水在海洋和陆地之间循环往复，叫**海陆间循环**，它使陆地上的淡水不断得到补充和更新。水循环还有**陆地内循环**、**海上内循环**两种类型。', on: [], formula: 1 }] },
        qs: [{ q: '修水库、跨流域调水，主要改变了水循环的哪个环节？', a: '地表径流。人类活动对水循环影响最大的环节就是地表径流。' }, { q: '城市的路面硬化以后，下暴雨容易内涝，和哪个环节有关？', a: '下渗减少，地表径流增加，雨水来不及排走。铺透水砖、建「海绵城市」，就是为了增加下渗。' }] } },
      { name: '粗盐中难溶性杂质的去除', sub: ['化学'], desc: '溶解、过滤、蒸发、计算产率，每一步玻璃棒起什么作用', title: '粗盐中难溶性杂质的去除', p: { kind: 'flow', flow: { formula: '溶解 → 过滤 → 蒸发 → 计算产率（玻璃棒：搅拌 · 引流 · 搅拌 · 转移）',
        nodes: [{ id: 'w', x: 100, y: 290, w: 140, h: 96, t: '称量', s: '托盘天平', c: '#7a7a77' }, { id: 'd', x: 300, y: 290, w: 140, h: 96, t: '溶解', s: '烧杯、玻璃棒', c: 'blue' }, { id: 'f', x: 500, y: 290, w: 140, h: 96, t: '过滤', s: '漏斗、滤纸', c: 'teal' }, { id: 'e', x: 700, y: 290, w: 140, h: 96, t: '蒸发', s: '蒸发皿、酒精灯', c: 'amber' }, { id: 'c', x: 900, y: 290, w: 140, h: 96, t: '计算产率', s: '称量精盐', c: 'green' }],
        links: [{ a: 'w', b: 'd' }, { a: 'd', b: 'f' }, { a: 'f', b: 'e' }, { a: 'e', b: 'c' }],
        steps: [{ t: '溶解', d: '用托盘天平称取粗盐，放进烧杯里加水溶解。**玻璃棒的作用**：搅拌，加快溶解。', on: ['w', 'd', 'w>d'] }, { t: '过滤', d: '把不溶于水的泥沙等杂质除去，操作要点是「**一贴、二低、三靠**」。**玻璃棒的作用**：引流。', on: ['f', 'd>f'] }, { t: '蒸发', d: '把滤液倒进蒸发皿，用酒精灯加热。**玻璃棒的作用**：搅拌，防止局部温度过高造成液滴飞溅。蒸发皿里出现**较多固体**时停止加热，利用余热把水蒸干。', on: ['e', 'f>e'] }, { t: '计算产率', d: '把精盐转移到纸上称量：产率 = 精盐的质量 ÷ 溶解的粗盐的质量 × 100%。**玻璃棒的作用**：转移固体。', on: ['c', 'e>c'], formula: 1 }] },
        qs: [{ q: '过滤以后滤液还是浑浊的，可能是什么原因？', a: '滤纸破了；漏斗里的液面高过了滤纸的边缘；接滤液的烧杯不干净。' }, { q: '这样得到的精盐是纯净物吗？', a: '不是。过滤只能除去难溶性杂质，精盐里还有氯化镁、氯化钙等可溶性杂质。' }] } },
      { name: '科学探究的一般过程', sub: ['通用'], desc: '流程图的例子：六个环节一步一步点亮，内容可以整个换掉', title: '科学探究的一般过程', p: { kind: 'flow', flow: { formula: '提出问题 → 作出假设 → 制定计划 → 实施计划 → 得出结论 → 表达和交流',
        nodes: [{ id: 'a', x: 170, y: 170, t: '提出问题', s: '从观察里来', c: 'blue' }, { id: 'b', x: 500, y: 170, t: '作出假设', s: '有依据的猜想', c: 'violet' }, { id: 'c', x: 830, y: 170, t: '制定计划', s: '变量、对照、步骤', c: 'teal' }, { id: 'd', x: 830, y: 430, t: '实施计划', s: '动手做，如实记录', c: 'amber' }, { id: 'e', x: 500, y: 430, t: '得出结论', s: '分析数据', c: 'green' }, { id: 'f', x: 170, y: 430, t: '表达和交流', s: '写报告，互相质疑', c: 'red' }],
        links: [{ a: 'a', b: 'b' }, { a: 'b', b: 'c' }, { a: 'c', b: 'd' }, { a: 'd', b: 'e' }, { a: 'e', b: 'f' }],
        steps: [{ t: '提出问题', d: '从生活、实验的观察里发现问题，把它说清楚：**问的是什么和什么的关系**。', on: ['a'] }, { t: '作出假设', d: '根据已有的知识和经验，对问题的答案作出**有依据的猜想**。', on: ['b', 'a>b'] }, { t: '制定计划', d: '想清楚要改变哪一个量、哪些量保持不变，设置**对照**，写出步骤，准备材料。', on: ['c', 'b>c'] }, { t: '实施计划', d: '按计划去做，**如实记录**看到的现象和数据；一次不够，就多做几次。', on: ['d', 'c>d'] }, { t: '得出结论', d: '整理、分析数据，看结果**支持不支持假设**；不支持也是有价值的发现。', on: ['e', 'd>e'] }, { t: '表达和交流', d: '把探究的过程和结论写出来、讲出来，听听别人的疑问和建议。', on: ['f', 'e>f'], formula: 1 }] } } }
    ],
    norm: function (p) {
      var kind = /^(mitosis|photo|photo2|stages|flow)$/.test(p.kind) ? p.kind : (CW.arr(p.stages).length ? 'stages' : p.flow ? 'flow' : 'mitosis'), flow = null;
      if (kind === 'photo' || kind === 'photo2') flow = normFlow(FLOW[kind]);
      else if (kind === 'flow') { var f = p.flow; if (typeof f === 'string') { try { f = JSON.parse(f); } catch (e) { f = null; } } flow = normFlow(f); }
      return { kind: kind, cell: p.cell === 'animal' ? 'animal' : 'plant', flow: flow, stages: CW.arr(p.stages).map(function (s) { s = s || {}; return { n: CW.str(s.n || s.name, 30), d: CW.str(s.d || s.desc, 500), img: CW.str(s.img), ai: !!s.ai }; }).filter(function (s) { return s.n; }).slice(0, 10), qs: CW.arr(p.qs).slice(0, 8) };
    },
    mount: function (host, p, env) {
      if (p.kind === 'mitosis') mitosis(host, p, env);
      else if (p.kind === 'stages') stagePage(host, p, env);
      else if (p.flow && p.flow.nodes.length && p.flow.steps.length) flowPage(host, p, env);
      else host.innerHTML = '<div class="cw-empty">流程图还没有内容：在编辑器里让 AI 写这一页的流程</div>';
    }
  });

  /* ---------- 遗传模拟 ---------- */
  function gam(gt) { return gt.length === 2 ? [gt.charAt(0), gt.charAt(1)] : [gt.charAt(0) + gt.charAt(2), gt.charAt(0) + gt.charAt(3), gt.charAt(1) + gt.charAt(2), gt.charAt(1) + gt.charAt(3)]; }
  function pair(a, b) { return a === 'Y' ? b + a : (a <= b ? a + b : b + a); }
  function zyg(g1, g2) { return g1.length === 1 ? pair(g1, g2) : pair(g1.charAt(0), g2.charAt(0)) + pair(g1.charAt(1), g2.charAt(1)); }
  CW.def('genetics', {
    name: '遗传模拟', sub: ['生物'], ico: '遗', desc: '棋盘法 + 随机抽样：抽得越多，比例越接近 3 : 1',
    ai: '{"mode":"mono（一对相对性状）/ di（两对相对性状）/ sex（生男生女）","gene":"D","dom":"高茎","rec":"矮茎","gene2":"R","dom2":"圆粒","rec2":"皱粒","p1":"Dd","p2":"Dd","qs":[{"q":"问题","a":"参考答案"}]}（di 时 p1、p2 写成 "YyRr" 这样四个字母；sex 时不用写基因）',
    fields: [{ k: 'mode', l: '模拟什么', t: 'sel', opts: [['mono', '一对相对性状'], ['di', '两对相对性状'], ['sex', '生男生女']] }, { k: 'gene', l: '基因字母（大写）', t: 'text' }, { k: 'dom', l: '显性性状', t: 'text' }, { k: 'rec', l: '隐性性状', t: 'text' }, { k: 'gene2', l: '第二对：基因字母', t: 'text' }, { k: 'dom2', l: '第二对：显性性状', t: 'text' }, { k: 'rec2', l: '第二对：隐性性状', t: 'text' }, { k: 'p1', l: '亲本 1 的基因型', t: 'text', ph: '如 Dd；两对写 YyRr' }, { k: 'p2', l: '亲本 2 的基因型', t: 'text' }, QF],
    presets: [
      { name: '性状分离比的模拟', desc: 'Dd × Dd：两个小桶里抓小球', title: '性状分离比的模拟实验', p: { mode: 'mono', gene: 'D', dom: '高茎', rec: '矮茎', p1: 'Dd', p2: 'Dd', qs: [{ q: '只抓 4 次，一定是 3 个显性、1 个隐性吗？抓的次数多了又怎样？', a: '不一定。每一次抓取都是随机的，次数少时偏差可能很大；次数越多，统计出来的比例越接近 3 : 1。孟德尔也是统计了大量后代才发现规律的。' }, { q: '两个小桶、桶里的小球，各代表什么？', a: '两个小桶代表雌、雄生殖器官，小球代表配子；从两个桶里各抓一个小球放在一起，模拟雌雄配子的随机结合。' }] } },
      { name: '测交', desc: 'Dd × dd：后代 1 : 1', title: '对分离现象解释的验证：测交', p: { mode: 'mono', gene: 'D', dom: '高茎', rec: '矮茎', p1: 'Dd', p2: 'dd', qs: [{ q: '测交后代高茎和矮茎接近 1 : 1，说明了什么？', a: '说明 F₁ 产生了数量相等的两种配子（D 和 d），也就是 F₁ 是杂合子 Dd，成对的遗传因子在形成配子时彼此分离。' }] } },
      { name: '两对相对性状', desc: 'YyRr × YyRr：9 : 3 : 3 : 1', title: '两对相对性状的杂交实验', p: { mode: 'di', gene: 'Y', dom: '黄色', rec: '绿色', gene2: 'R', dom2: '圆粒', rec2: '皱粒', p1: 'YyRr', p2: 'YyRr', qs: [{ q: 'F₂ 的 4 种表型里，哪些是亲本没有的「重组类型」？各占多少？', a: '黄色皱粒和绿色圆粒，各占 3/16，合起来占 6/16（3/8）。' }, { q: 'F₁（YyRr）能产生几种配子？比例是多少？', a: '4 种：YR、Yr、yR、yr，比例 1 : 1 : 1 : 1。' }] } },
      { name: '生男生女', desc: '精子带 X 还是带 Y，机会均等', title: '生男生女机会均等', p: { mode: 'sex', qs: [{ q: '生男生女取决于什么？', a: '取决于和卵细胞结合的精子类型：含 X 染色体的精子和卵细胞结合，受精卵（XX）发育成女孩；含 Y 染色体的精子和卵细胞结合，受精卵（XY）发育成男孩。两种精子数量相等、结合机会均等，所以生男生女的机会各占一半。' }] } }
    ],
    norm: function (p) {
      var mode = /^(di|sex)$/.test(p.mode) ? p.mode : 'mono', A = (CW.str(p.gene).replace(/[^A-Za-z]/g, '').charAt(0) || 'D').toUpperCase(), B = (CW.str(p.gene2).replace(/[^A-Za-z]/g, '').charAt(0) || 'R').toUpperCase();
      if (B === A) B = A === 'R' ? 'Y' : 'R';
      function gt(s, d) { s = CW.str(s).replace(/[^A-Za-z]/g, ''); var out = ''; [A, B].slice(0, mode === 'di' ? 2 : 1).forEach(function (L) { var u = 0, l = 0; s.split('').forEach(function (ch) { if (ch === L) u++; else if (ch === L.toLowerCase()) l++; }); out += u >= 2 ? L + L : u === 1 && l >= 1 ? L + L.toLowerCase() : l >= 2 ? L.toLowerCase() + L.toLowerCase() : d.replace(/D/g, L).replace(/d/g, L.toLowerCase()); }); return out; }
      if (mode === 'sex') return { mode: mode, A: 'X', B: '', p1: 'XX', p2: 'XY', dom: '', rec: '', dom2: '', rec2: '', qs: CW.arr(p.qs).slice(0, 8) };
      return { mode: mode, A: A, B: B, p1: gt(p.p1, 'Dd'), p2: gt(p.p2, 'Dd'), dom: CW.str(p.dom, 10) || '显性', rec: CW.str(p.rec, 10) || '隐性', dom2: CW.str(p.dom2, 10) || '显性', rec2: CW.str(p.rec2, 10) || '隐性', qs: CW.arr(p.qs).slice(0, 8) };
    },
    mount: function (host, p, env) {
      var sex = p.mode === 'sex', di = p.mode === 'di', st = { p1: p.p1, p2: p.p2, cnt: {}, n: 0, hist: [], last: null, anim: 0 };
      var L = CW.lab(host, { left: 330, right: 430 }), pP = CW.panel(L.left, sex ? '父母' : '亲本'), pB = CW.panel(L.left, '抽样', 'cw-fill'), pM = CW.panel(L.mid, ''); pM.parentNode.style.padding = '12px'; CW.qaBar(L.mid, p.qs);
      var W = pM.clientWidth || 800, H = pM.clientHeight || 640, cv = CW.canvas(pM, W, H, env), pS = CW.panel(L.right, '统计', 'cw-fill cw-scroll'), pC = CW.panel(L.right, sex ? '男孩所占的比例' : (di ? '双显性' : '显性') + '性状所占的比例');
      function phen(g) { if (sex) return g === 'XY' ? '男孩' : '女孩'; var a = g.indexOf(p.A) >= 0 ? p.dom : p.rec; if (!di) return a; return a + (g.indexOf(p.B) >= 0 ? p.dom2 : p.rec2); }
      function colG(g) { if (sex) return g === 'XY' ? C.blue : C.pink; var d1 = g.indexOf(p.A) >= 0; if (!di) return d1 ? C.green : C.amber; var d2 = g.indexOf(p.B) >= 0; return d1 && d2 ? C.green : d1 ? C.teal : d2 ? C.amber : C.red; }
      function opts() { var o = [p.A + p.A, p.A + p.A.toLowerCase(), p.A.toLowerCase() + p.A.toLowerCase()]; if (!di) return o; var o2 = [p.B + p.B, p.B + p.B.toLowerCase(), p.B.toLowerCase() + p.B.toLowerCase()], out = []; o.forEach(function (x) { o2.forEach(function (y) { out.push(x + y); }); }); return out; }
      function expect() { var g1 = gam(st.p1), g2 = gam(st.p2), ex = {}, tot = g1.length * g2.length; g1.forEach(function (x) { g2.forEach(function (y) { var z = zyg(x, y); ex[z] = (ex[z] || 0) + 1 / tot; }); }); return ex; }
      function phenEx() { var ex = expect(), o = {}; Object.keys(ex).forEach(function (g) { var f = phen(g); o[f] = (o[f] || 0) + ex[g]; }); return o; }
      function colP(k) { if (sex) return k === '男孩' ? C.blue : C.pink; var ex = expect(), hit = Object.keys(ex).filter(function (g) { return phen(g) === k; })[0]; return hit ? colG(hit) : C.blue; }
      function keyP() { return sex ? '男孩' : di ? p.dom + p.dom2 : p.dom; }
      function reset() { st.cnt = {}; st.n = 0; st.hist = []; st.last = null; upd(); }
      function one() { var g1 = gam(st.p1), g2 = gam(st.p2), a = g1[Math.floor(Math.random() * g1.length)], b = g2[Math.floor(Math.random() * g2.length)], z = zyg(a, b); st.cnt[z] = (st.cnt[z] || 0) + 1; st.n++; st.last = { a: a, b: b, z: z }; }
      function tally() { var o = {}; Object.keys(st.cnt).forEach(function (g) { var f = phen(g); o[f] = (o[f] || 0) + st.cnt[g]; }); return o; }
      function draw(times) { var left = times, per = Math.max(1, Math.ceil(times / 16)); (function go() { for (var q = 0; q < per && left > 0; q++, left--) one(); var t = tally(); st.hist.push([st.n, st.n ? (t[keyP()] || 0) / st.n * 100 : 0]); st.anim = 1; upd(); if (left > 0) CW.after(env, 40, go); })(); }
      if (!sex) { var row = function (lab, k) { var r = el('div', 'cw-gen-par', '<span>' + lab + '</span>', pP), sel = el('select', '', opts().map(function (o) { return '<option' + (o === st[k] ? ' selected' : '') + '>' + o + '</option>'; }).join(''), r); sel.onchange = function () { st[k] = sel.value; reset(); }; }; row('亲本 1（♀）', 'p1'); row('亲本 2（♂）', 'p2'); el('div', 'cw-gen-tr', '<i style="background:' + C.green + '"></i>' + E(p.A) + '：' + E(p.dom) + '　<i style="background:' + C.amber + '"></i>' + E(p.A.toLowerCase()) + '：' + E(p.rec) + (di ? '<br><i style="background:#9a9a97"></i>' + E(p.B) + '：' + E(p.dom2) + '　<i style="background:#9a9a97"></i>' + E(p.B.toLowerCase()) + '：' + E(p.rec2) : ''), pP); }
      else pP.innerHTML = '<div class="cw-gen-par"><span>母亲</span><b>XX</b></div><div class="cw-gen-par"><span>父亲</span><b>XY</b></div><div class="cw-gen-tr">卵细胞只有一种：含 X<br>精子有两种：含 X、含 Y，数量相等</div>';
      var br = el('div', 'cw-gen-btns', '', pB);
      CW.btn(br, '抽 1 次', function () { draw(1); }, 'pri'); CW.btn(br, '抽 10 次', function () { draw(10); }); CW.btn(br, '抽 100 次', function () { draw(100); }); CW.btn(br, '抽 1000 次', function () { draw(1000); }); CW.btn(br, CW.ICO.reset + '<span>清零</span>', reset);
      var nEl = el('div', 'cw-gen-n', '', pB), tbl = el('div', 'cw-gen-tbl', '', pS);
      var plot = CW.plot(pC, pC.clientWidth || 380, 224, env);
      cv.draw = function (g) {
        var g1 = gam(st.p1), g2 = gam(st.p2), n1 = g1.length, n2 = g2.length, topH = Math.min(230, H * 0.36), by = 32, bw = 150, bh = topH - 60, x1 = W * 0.2, x2 = W * 0.8, i, j;
        /* 两个小桶 */
        [[x1, st.p1, g1, sex ? '母亲 XX' : '亲本 1　' + st.p1, sex ? '卵细胞' : '雌配子'], [x2, st.p2, g2, sex ? '父亲 XY' : '亲本 2　' + st.p2, sex ? '精子' : '雄配子']].forEach(function (b, bi) {
          var x = b[0]; g.fillStyle = '#f1f1ef'; g.strokeStyle = '#c9c9c6'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - bw / 2, by + 26); g.lineTo(x - bw / 2 + 14, by + bh); g.quadraticCurveTo(x, by + bh + 16, x + bw / 2 - 14, by + bh); g.lineTo(x + bw / 2, by + 26); g.closePath(); g.fill(); g.stroke();
          ell(g, x, by + 26, bw / 2, 12, 0, '#e4e4e1', '#c9c9c6', 3);
          var R = rng(bi * 31 + 5); for (i = 0; i < 14; i++) { var gm = b[2][i % b[2].length], bx = x + (R() - 0.5) * (bw - 52), byy = by + 54 + R() * (bh - 76); G.dot(g, bx, byy, 15, sex ? (gm === 'Y' ? C.blue : C.pink) : gm === gm.toUpperCase() ? C.green : gm === gm.toLowerCase() ? C.amber : C.teal, '#fff'); G.text(g, gm, bx, byy + 1, { size: gm.length > 1 ? 12 : 15, bold: 1, c: '#fff', align: 'center', base: 'middle' }); }
          G.text(g, b[3], x, by + 4, { size: 19, bold: 1, align: 'center' }); G.text(g, b[4] + '：' + b[2].filter(function (v, q, l) { return l.indexOf(v) === q; }).join('、'), x, by + bh + 38, { size: 16, c: '#7a7a77', align: 'center' });
        });
        /* 刚抽到的 */
        if (st.last) { var lz = st.last, mx = W / 2, my = by + bh / 2 + 6; G.text(g, '这一次抽到', mx, my - 50, { size: 16, c: '#9a9a97', align: 'center' }); G.text(g, lz.a + ' + ' + lz.b + ' → ' + lz.z, mx, my - 12, { size: 30, bold: 1, align: 'center' }); G.text(g, phen(lz.z), mx, my + 30, { size: 24, bold: 1, c: colG(lz.z), align: 'center', bg: '#f6f6f5' }); G.arrow(g, x1 + bw / 2 + 8, my - 22, mx - 110, my - 22, { c: '#c9c9c6', w: 2.5 }); G.arrow(g, x2 - bw / 2 - 8, my - 22, mx + 110, my - 22, { c: '#c9c9c6', w: 2.5 }); }
        else G.text(g, '点左边的「抽 1 次」', W / 2, by + bh / 2, { size: 19, c: '#b0b0ad', align: 'center' });
        /* 棋盘 */
        var gy = topH + 48, gh = H - gy - 14, cell = Math.min((W - 190) / (n2 + 0.8), gh / (n1 + 0.8), 150), gw = cell * n2, ghh = cell * n1, gx = (W - gw) / 2 + cell * 0.35, gy0 = gy + cell * 0.75;
        G.text(g, '棋盘法：所有可能的组合', 22, gy - 4, { size: 18, bold: 1 });
        for (j = 0; j < n2; j++) { g.fillStyle = '#e8f1fe'; G.rr(g, gx + j * cell + 3, gy0 - cell * 0.62, cell - 6, cell * 0.56, 10); g.fill(); G.text(g, g2[j], gx + j * cell + cell / 2, gy0 - cell * 0.33, { size: Math.min(26, cell * 0.3), bold: 1, c: '#1f63c7', align: 'center', base: 'middle' }); }
        for (i = 0; i < n1; i++) {
          g.fillStyle = '#fdeef5'; G.rr(g, gx - cell * 0.72, gy0 + i * cell + 3, cell * 0.66, cell - 6, 10); g.fill(); G.text(g, g1[i], gx - cell * 0.39, gy0 + i * cell + cell / 2, { size: Math.min(26, cell * 0.3), bold: 1, c: '#b83a78', align: 'center', base: 'middle' });
          for (j = 0; j < n2; j++) { var z = zyg(g1[i], g2[j]), hit = st.last && st.last.z === z, cc = colG(z); g.fillStyle = cc; g.globalAlpha = hit ? 0.3 : 0.12; G.rr(g, gx + j * cell + 3, gy0 + i * cell + 3, cell - 6, cell - 6, 12); g.fill(); g.globalAlpha = 1; if (hit) { g.strokeStyle = cc; g.lineWidth = 3; g.stroke(); }
            G.text(g, z, gx + j * cell + cell / 2, gy0 + i * cell + cell * (di ? 0.5 : 0.4), { size: Math.min(30, cell * (di ? 0.21 : 0.3)), bold: 1, align: 'center', base: 'middle' }); if (!di) G.text(g, phen(z), gx + j * cell + cell / 2, gy0 + i * cell + cell * 0.72, { size: Math.min(18, cell * 0.16), c: cc, bold: 1, align: 'center', base: 'middle' }); }
        }
        G.text(g, sex ? '精子' : '♂ 配子', gx + gw + 12, gy0 - cell * 0.33, { size: 16, c: '#1f63c7', base: 'middle' }); G.text(g, sex ? '卵细胞' : '♀ 配子', gx - cell * 0.39, gy0 + ghh + 20, { size: 16, c: '#b83a78', align: 'center' });
      };
      function upd() {
        var ex = phenEx(), t = tally(), keys = Object.keys(ex).sort(function (a, b) { return ex[b] - ex[a]; }), min = 1; keys.forEach(function (k) { min = Math.min(min, ex[k]); });
        nEl.innerHTML = '已经抽了 <b>' + st.n + '</b> 次';
        tbl.innerHTML = keys.map(function (k) { var c = t[k] || 0, pc = st.n ? c / st.n * 100 : 0; return '<div class="cw-gen-row"><div class="cw-gen-h"><b>' + E(k) + '</b><span>' + c + ' 个　' + (st.n ? CW.fx(pc, 1) + '%' : '—') + '</span></div><div class="cw-gen-bar"><i style="width:' + pc.toFixed(1) + '%;background:' + colP(k) + '"></i><u style="left:' + (ex[k] * 100).toFixed(1) + '%"></u></div></div>'; }).join('') +
          '<div class="cw-gen-ratio"><span>理论比例</span><b>' + keys.map(function (k) { return CW.trim0(ex[k] / min, 2); }).join(' : ') + '</b></div><div class="cw-gen-ratio"><span>抽到的比例</span><b>' + (st.n && keys.every(function (k) { return t[k]; }) ? keys.map(function (k) { return CW.fx(t[k] / t[keys[keys.length - 1]], 2); }).join(' : ') : '—') + '</b></div>';
        var kp = keyP(), e0 = (ex[kp] || 0) * 100, xm = Math.max(20, st.n);
        plot.set({ xr: [0, xm], yr: [0, 100], xl: '抽的次数', yl: '%', series: [{ pts: st.hist.length ? st.hist : [[0, 0]], c: C.blue, name: kp }], hl: [{ y: e0, c: C.amber, label: '理论值 ' + CW.trim0(e0, 2) + '%' }] });
        cv.paint();
      }
      upd();
    }
  });

  CW.css = CW.css.concat([
    /* 结构标注 */
    '.cw-hs{position:absolute;border-radius:14px}.cw-hs img{width:100%;height:100%;display:block;border-radius:14px;object-fit:contain;background:#fafaf9}.cw-hs canvas{position:absolute;left:0;top:0}',
    '.cw-hs-pins{position:absolute;inset:0}',
    '.cw-pin{position:absolute;width:0;height:0;cursor:pointer}',
    '.cw-pin i{position:absolute;left:-19px;top:-19px;width:38px;height:38px;border-radius:50%;background:#171717;color:#fff;font-style:normal;font-weight:700;font-size:18px;display:grid;place-items:center;box-shadow:0 0 0 4px rgba(255,255,255,.9),0 4px 14px rgba(0,0,0,.3);transition:transform .15s,background .15s}',
    '.cw-pin:hover i{transform:scale(1.14)}.cw-pin.on i{background:#2f7ff0;transform:scale(1.18)}.cw-pin.ok i{background:#1d9a57}.cw-pin.bad i{background:#e5483b;animation:cwShake .4s}',
    '.cw-pin b{position:absolute;left:28px;top:-19px;height:38px;line-height:38px;padding:0 14px;border-radius:999px;background:#fff;box-shadow:0 0 0 1.5px #d9d9d6,0 4px 14px rgba(0,0,0,.14);font-size:19px;white-space:nowrap;animation:cwPop .25s}.cw-pin.lf b{left:auto;right:28px}',
    '.cw-pin.on b{background:#2f7ff0;color:#fff;box-shadow:0 4px 14px rgba(47,127,240,.4)}.cw-pin.ok b{background:#e6f5ec;color:#167a45;box-shadow:0 0 0 1.5px #9dd3b3}',
    '.cw-hs-top{display:flex;align-items:center;justify-content:space-between;gap:10px}',
    '.cw-hs-list{display:flex;flex-direction:column;gap:8px}.cw-stage .cw-hs-list button{display:flex;gap:12px;align-items:flex-start;text-align:left;background:#f6f6f5;border-radius:14px;padding:10px 14px}',
    '.cw-hs-list i{flex:none;width:30px;height:30px;border-radius:50%;background:#171717;color:#fff;font-style:normal;font-weight:700;font-size:15px;display:grid;place-items:center;margin-top:1px}.cw-hs-list button>div>b{font-size:21px;display:block}.cw-hs-list button>div>span{font-size:18px;color:#5c5c5a;line-height:1.55;display:block;margin-top:2px}',
    '.cw-stage .cw-hs-list button.on{background:#e8f1fe;box-shadow:0 0 0 1.5px #a9c9f6 inset}.cw-hs-list button.on i{background:#2f7ff0}',
    '.cw-hs-0{font-size:17px;color:#9a9a97;line-height:1.7}',
    '.cw-hs-ask{text-align:center;padding:26px 0 8px}.cw-hs-ask span{font-size:18px;color:#9a9a97;display:block}.cw-hs-ask b{font-size:54px;display:block;margin:10px 0;line-height:1.25}.cw-hs-ask em{font-style:normal;font-size:19px;color:#c23a2e;min-height:30px;display:block}',
    '.cw-hs-prog{display:flex;gap:7px;justify-content:center;flex-wrap:wrap;margin-top:8px}.cw-hs-prog i{width:15px;height:15px;border-radius:50%;background:#dcdcd9}.cw-hs-prog i.ok{background:#1d9a57}.cw-hs-prog i.on{background:#171717}',
    '.cw-hs-fin{text-align:center;padding:30px 0;display:flex;flex-direction:column;align-items:center;gap:8px}.cw-hs-fin b{font-size:50px;color:#167a45}.cw-hs-fin span{font-size:21px;color:#5c5c5a;margin-bottom:16px}',
    /* 有丝分裂、流程图、阶段图 */
    '.cw-slider.cw-inl{flex:1;margin:0 6px;min-width:200px}',
    '.cw-mit-tabs{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}.cw-stage .cw-mit-tabs button{background:#fff;border-radius:14px;box-shadow:0 0 0 1px #e6e6e3;padding:9px 2px;text-align:center}.cw-mit-tabs b{display:block;font-size:20px}.cw-mit-tabs span{display:none}',
    '.cw-stage .cw-mit-tabs button.on{background:#171717;color:#fff;box-shadow:none}',
    '.cw-mit-k{font-size:23px;font-weight:700;color:#2f7ff0;margin-bottom:6px}.cw-mit-d{font-size:18.5px;line-height:1.65;color:#333}',
    '.cw-flow-side{display:flex;flex-direction:column;min-height:0}.cw-flow-steps{display:flex;flex-direction:column;gap:8px;flex:1;min-height:0;padding:2px}.cw-stage .cw-flow-steps button,.cw-stage .cw-stg-list button{display:flex;gap:12px;align-items:flex-start;text-align:left;background:#f6f6f5;border-radius:14px;padding:11px 14px;flex:none}',
    '.cw-flow-steps i,.cw-stg-list i{flex:none;width:30px;height:30px;border-radius:50%;background:#c9c9c6;color:#fff;font-style:normal;font-weight:700;font-size:15px;display:grid;place-items:center;margin-top:1px}.cw-flow-steps button>div>b,.cw-stg-list button>div>b{font-size:21px;display:block}.cw-flow-steps button>div>span{font-size:18.5px;color:#333;line-height:1.65;display:block;margin-top:4px}',
    '.cw-stage .cw-flow-steps button.on,.cw-stage .cw-stg-list button.on{background:#e8f1fe;box-shadow:0 0 0 1.5px #a9c9f6 inset}.cw-flow-steps button.on i,.cw-stg-list button.on i{background:#2f7ff0}.cw-flow-steps button.done i,.cw-stg-list button.done i{background:#171717}',
    '.cw-flow-ctl{padding-top:12px;border-top:1px solid #ececea;margin-top:8px}',
    '.cw-stg{display:grid;grid-template-columns:1fr 420px;gap:18px;height:100%}.cw-stg-main{display:flex;flex-direction:column;padding:14px;min-height:0}.cw-stg-pic{flex:1;min-height:0;position:relative;border-radius:14px;overflow:hidden;background:#f1f1ef}.cw-stg-pic img{width:100%;height:100%;object-fit:contain;display:block}',
    '.cw-stg-0{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff}.cw-stg-0 b{font-size:210px;line-height:1;font-weight:800;opacity:.92}.cw-stg-0 span{font-size:40px;font-weight:700;margin-top:6px}',
    '.cw-stg-cap{font-size:23px;line-height:1.6;padding:12px 8px 2px;min-height:98px}.cw-stg-cap>b{display:block;font-size:25px;color:#2f7ff0}',
    '.cw-stg-side{display:flex;flex-direction:column;padding:16px;min-height:0}.cw-stg-list{flex:1;min-height:0;display:flex;flex-direction:column;gap:8px}',
    /* 遗传 */
    '.cw-gen-par{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;font-size:19px}.cw-gen-par b{font-size:24px}',
    '.cw-stage .cw-gen-par select{height:46px;border-radius:12px;border:1.5px solid #dcdcd9;padding:0 12px;font-size:22px;font-weight:700;background:#fff;min-width:120px}',
    '.cw-gen-tr{font-size:17px;color:#5c5c5a;line-height:1.8;background:#f6f6f5;border-radius:12px;padding:8px 12px}.cw-gen-tr i{display:inline-block;width:12px;height:12px;border-radius:50%;margin-right:6px}',
    '.cw-gen-btns{display:grid;grid-template-columns:1fr 1fr;gap:8px}.cw-gen-btns .cw-btn:first-child{grid-column:1/3}.cw-gen-n{font-size:19px;color:#5c5c5a;margin-top:14px;text-align:center}.cw-gen-n b{font-size:40px;color:#171717;margin:0 6px;font-variant-numeric:tabular-nums}',
    '.cw-gen-row{margin-bottom:10px}.cw-gen-h{display:flex;justify-content:space-between;align-items:baseline;font-size:18px}.cw-gen-h b{font-size:20px}.cw-gen-h span{color:#5c5c5a;font-variant-numeric:tabular-nums}',
    '.cw-gen-bar{position:relative;height:16px;border-radius:8px;background:#eeeeec;margin-top:3px}.cw-gen-bar i{position:absolute;left:0;top:0;bottom:0;border-radius:8px;transition:width .2s}.cw-gen-bar u{position:absolute;top:-4px;bottom:-4px;width:3px;background:#171717;border-radius:2px}',
    '.cw-gen-ratio{display:flex;justify-content:space-between;align-items:baseline;font-size:17px;color:#7a7a77;margin-top:6px}.cw-gen-ratio b{font-size:21px;color:#171717;font-variant-numeric:tabular-nums}'
  ]);
});
CW_PARTS.push(function (CW) {
  var E = CW.esc, el = CW.el, G = CW.G, C = CW.COL;
  var QF = { k: 'qs', l: '引导问题', t: 'list', row: 'q', add: '加一个问题', of: [{ k: 'q', l: '问题', t: 'area', rows: 2 }, { k: 'a', l: '参考答案', t: 'area', rows: 2 }] };

  /* ---------- 地球运动 ---------- */
  var ANC = [80, 173, 266, 356, 445], MD = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], TERM = ['春分', '夏至', '秋分', '冬至'], TILT = 23.44;
  /* 从春分起算，地球在公转轨道上转过的角度（按二分二至的日期分段，这样春分、秋分正好直射赤道） */
  function sunAng(N) { if (N < 80) N += 365; for (var i = 0; i < 4; i++) if (N <= ANC[i + 1]) return (i + (N - ANC[i]) / (ANC[i + 1] - ANC[i])) * Math.PI / 2; return 0; }
  function decl(N) { return TILT * Math.sin(sunAng(N)); }
  function dayLen(lat, d) { var x = -Math.tan(CW.rad(CW.clamp(lat, -89.9, 89.9))) * Math.tan(CW.rad(d)); return x <= -1 ? 24 : x >= 1 ? 0 : 2 * CW.deg(Math.acos(x)) / 15; }
  function dateOf(N) { N = Math.round(N); var m = 0; while (N > MD[m]) { N -= MD[m]; m++; } return [m + 1, N]; }
  function hm(h) { var m = Math.round(h * 60); return Math.floor(m / 60) + ' 时 ' + ('0' + m % 60).slice(-2) + ' 分'; }
  function latS(v) { return Math.abs(v) < 0.05 ? '0°' : CW.trim0(Math.abs(v), 1) + '°' + (v > 0 ? 'N' : 'S'); }
  function globe(g, x, y, r, sx, sy, big) {
    var a = Math.atan2(sy - y, sx - x), e = CW.rad(TILT), nx = Math.sin(e), ny = -Math.cos(e);
    g.save(); g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fillStyle = '#5aa5ee'; g.fill(); g.clip();
    g.translate(x, y); g.rotate(a); g.fillStyle = 'rgba(18,26,58,.62)'; g.fillRect(-r * 2, -r * 2, r * 2, r * 4); g.restore();
    g.save(); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = big ? 1.6 : 1; g.beginPath(); g.moveTo(x - ny * r * -1, y + nx * r * -1); g.lineTo(x + ny * r * -1, y - nx * r * -1); g.stroke();
    g.strokeStyle = '#171717'; g.lineWidth = big ? 2.2 : 1.5; g.beginPath(); g.moveTo(x - nx * (r + 9), y - ny * (r + 9)); g.lineTo(x + nx * (r + 9), y + ny * (r + 9)); g.stroke(); g.restore();
  }
  CW.def('earth', {
    name: '地球运动', sub: ['地理'], ico: '球', desc: '公转和光照图连着动：拖日期、拖纬度，看直射点、昼长、正午太阳高度',
    ai: '{"day":173,"lat":40,"qs":[{"q":"问题","a":"参考答案"}]}（day 是一年里的第几天：春分 80、夏至 173、秋分 266、冬至 356；lat 是要观察的纬度，北纬为正、南纬为负）',
    fields: [{ k: 'day', l: '一开始的日期（一年里的第几天）', t: 'num', min: 1, max: 365, step: 1, hint: '春分 80、夏至 173、秋分 266、冬至 356' }, { k: 'lat', l: '一开始观察的纬度（北纬为正）', t: 'num', min: -90, max: 90, step: 0.5 }, QF],
    presets: [
      { name: '昼夜长短和四季', desc: '拖日期：直射点移动、昼长变化、正午太阳高度', title: '地球的公转：昼夜长短和正午太阳高度的变化', p: { day: 173, lat: 40, qs: [{ q: '把日期从春分拖到秋分：太阳直射点怎样移动？北半球各地的昼长怎样变化？', a: '春分直射赤道，之后直射点北移，夏至到达北回归线，再南移，秋分回到赤道。这半年北半球昼长夜短，纬度越高白昼越长，夏至日白昼最长。' }, { q: '夏至日，北纬 40° 的昼长和正午太阳高度各是多少？和冬至日比一比。', a: '夏至日昼长约 14 时 50 分，正午太阳高度约 73.4°；冬至日昼长约 9 时 10 分，正午太阳高度约 26.6°。白昼长、太阳高度大，得到的太阳热量多，所以是夏季。' }, { q: '春分和秋分这两天，全球各地的昼夜长短有什么特点？', a: '太阳直射赤道，全球各地昼夜等长，都是 12 小时。' }] } },
      { name: '极昼和极夜', desc: '把纬度拖到极圈以内', title: '极昼和极夜', p: { day: 173, lat: 70, qs: [{ q: '北极圈以内，什么时候有极昼？极昼的范围什么时候最大？', a: '太阳直射点在北半球的时候（春分到秋分），北极附近有极昼；夏至日极昼的范围最大，扩大到整个北极圈以内。' }, { q: '这时候南极圈以内是什么现象？为什么？', a: '极夜。南北半球的昼夜长短正好相反：北半球昼长夜短时，南半球昼短夜长；北极圈内极昼时，南极圈内极夜。' }] } }
    ],
    norm: function (p) { return { day: Math.round(CW.num(p.day, 173, 1, 365)), lat: CW.num(p.lat, 40, -90, 90), qs: CW.arr(p.qs).slice(0, 8) }; },
    mount: function (host, p, env) {
      var st = { day: p.day, lat: p.lat, run: false };
      var L = CW.lab(host, { left: 320, right: 400 }), pP = CW.panel(L.left, '日期和纬度', 'cw-fill cw-scroll'), pM = CW.panel(L.mid, ''); pM.parentNode.style.padding = '12px'; CW.qaBar(L.mid, p.qs);
      var W = pM.clientWidth || 760, H = pM.clientHeight || 640, cv = CW.canvas(pM, W, H, env);
      var pR = CW.panel(L.right, '读数'), reads = CW.read(pR, [{ k: 'd', l: '太阳直射点的纬度', c: C.amber, w: 2 }, { k: 'len', l: '这个纬度的昼长', c: C.blue, w: 2 }, { k: 'rise', l: '日出（地方时）' }, { k: 'set', l: '日落（地方时）' }, { k: 'alt', l: '正午太阳高度', c: C.red, w: 2 }]);
      var pG = CW.panel(L.right, '这个纬度一年里的昼长', 'cw-fill'), plot = CW.plot(pG, pG.clientWidth || 356, 214, env);
      var sD = CW.slider(pP, { label: '日期', min: 1, max: 365, step: 1, val: st.day, fmt: function (v) { var d = dateOf(v); return d[0] + ' 月 ' + d[1] + ' 日'; }, on: function (v) { st.day = v; upd(); } });
      var q1 = el('div', 'cw-geo-q', '', pP); [80, 173, 266, 356].forEach(function (d, i) { CW.btn(q1, TERM[i], function () { st.day = d; sD.set(d, true); upd(); }, 'sm'); });
      var sL = CW.slider(pP, { label: '纬度', min: -90, max: 90, step: 0.5, val: st.lat, fmt: latS, on: function (v) { st.lat = v; upd(); } }); sL.el.style.marginTop = '18px';
      var q2 = el('div', 'cw-geo-q', '', pP); [['北极圈', 66.5], ['40°N', 40], ['北回归线', 23.5], ['赤道', 0], ['南回归线', -23.5], ['南极圈', -66.5]].forEach(function (x) { CW.btn(q2, x[0], function () { st.lat = x[1]; sL.set(x[1], true); upd(); }, 'sm'); });
      var pb = CW.btn(pP, CW.ICO.play + '<span>让地球转一年</span>', function () { st.run = !st.run; pb.innerHTML = (st.run ? CW.ICO.pause : CW.ICO.play) + '<span>' + (st.run ? '停下' : '让地球转一年') + '</span>'; }, 'pri'); pb.style.cssText = 'margin-top:18px;width:100%';
      CW.tip(pP, '上面是地球绕太阳公转的示意图，下面是这一天的光照图（太阳光从左边来）。两张图是连着的。').style.marginTop = '14px';
      cv.draw = function (g) {
        var d = decl(st.day), dr = CW.rad(d), oh = Math.round(H * 0.38), i;
        /* 上：公转 */
        var cx = W / 2, cy = oh * 0.55, rx = Math.min(W * 0.36, 290), ry = oh * 0.3, a = -Math.PI / 2 - sunAng(st.day);
        g.save(); g.strokeStyle = '#c9c9c6'; g.lineWidth = 2; g.setLineDash([8, 7]); g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 6.2832); g.stroke(); g.restore();
        var gl = g.createRadialGradient(cx, cy, 6, cx, cy, 62); gl.addColorStop(0, 'rgba(247,180,50,.6)'); gl.addColorStop(1, 'rgba(247,180,50,0)'); g.fillStyle = gl; g.beginPath(); g.arc(cx, cy, 62, 0, 6.2832); g.fill(); G.dot(g, cx, cy, 21, '#f6b63c'); G.text(g, '太阳', cx, cy + 1, { size: 14, bold: 1, c: '#fff', align: 'center', base: 'middle' });
        for (i = 0; i < 4; i++) { var aa = -Math.PI / 2 - i * Math.PI / 2, px = cx + rx * Math.cos(aa), py = cy + ry * Math.sin(aa), on = Math.abs(st.day - ANC[i]) < 2; globe(g, px, py, 11, cx, cy); G.text(g, TERM[i], px + (i === 1 ? -22 : i === 3 ? 22 : 0), py + (i === 0 ? -24 : i === 2 ? 34 : 5), { size: 16, bold: on ? 1 : 0, c: on ? C.red : '#7a7a77', align: i === 1 ? 'right' : i === 3 ? 'left' : 'center' }); }
        g.save(); g.strokeStyle = '#9a9a97'; g.lineWidth = 2; g.beginPath(); g.ellipse(cx, cy, rx + 16, ry + 13, 0, 2.2, 1.75, true); g.stroke(); var hx = cx + (rx + 16) * Math.cos(1.75), hy = cy + (ry + 13) * Math.sin(1.75); g.fillStyle = '#9a9a97'; g.beginPath(); g.moveTo(hx + 11, hy + 1); g.lineTo(hx - 3, hy - 7); g.lineTo(hx - 3, hy + 8); g.closePath(); g.fill(); g.restore(); G.text(g, '公转方向', cx - rx * 0.62, cy + ry + 34, { size: 14, c: '#9a9a97', align: 'center' });
        var ex0 = cx + rx * Math.cos(a), ey0 = cy + ry * Math.sin(a); globe(g, ex0, ey0, 21, cx, cy, 1); var dt = dateOf(st.day); G.text(g, dt[0] + ' 月 ' + dt[1] + ' 日', ex0, ey0 - 36, { size: 16, bold: 1, align: 'center', bg: '#fff' });
        G.line(g, 16, oh, W - 16, oh, '#ececea', 1.5);
        /* 下：光照图 */
        var R = Math.min((H - oh) / 2 - 64, W * 0.26), ex = W * 0.56, ey = oh + (H - oh) / 2 + 2, nx = -Math.sin(dr), ny = -Math.cos(dr), tx = Math.cos(dr), ty = -Math.sin(dr);
        for (i = -2; i <= 2; i++) G.arrow(g, ex - R - 190, ey + i * R * 0.42, ex - R - 44, ey + i * R * 0.42, { c: '#f0a82a', w: 2.5 });
        G.text(g, '太阳光', ex - R - 190, ey - R * 0.84 - 20, { size: 17, c: '#c98510', bold: 1 });
        g.save(); g.beginPath(); g.arc(ex, ey, R, 0, 6.2832); g.fillStyle = '#d6e9fd'; g.fill(); g.clip(); g.fillStyle = 'rgba(18,26,58,.6)'; g.fillRect(ex, ey - R, R, R * 2); g.restore();
        g.save(); g.beginPath(); g.arc(ex, ey, R, 0, 6.2832); g.strokeStyle = '#5c7fa8'; g.lineWidth = 2.5; g.stroke(); g.restore();
        function chord(lat, col, w, dash, label) { var s = Math.sin(CW.rad(lat)), c = Math.cos(CW.rad(lat)), mx = ex + nx * R * s, my = ey + ny * R * s; G.line(g, mx - tx * R * c, my - ty * R * c, mx + tx * R * c, my + ty * R * c, col, w, dash); if (label) G.text(g, label, mx + tx * R * c + 9, my + ty * R * c + 5, { size: 14, c: col === '#fff' ? '#5c5c5a' : col }); }
        chord(0, '#3f6a9c', 2, null, '赤道'); chord(23.44, '#d9930f', 1.6, [7, 5], '北回归线'); chord(-23.44, '#d9930f', 1.6, [7, 5], '南回归线'); chord(66.56, '#4f8fd6', 1.6, [7, 5], '北极圈'); chord(-66.56, '#4f8fd6', 1.6, [7, 5], '南极圈');
        G.line(g, ex - nx * (R + 36), ey - ny * (R + 36), ex + nx * (R + 36), ey + ny * (R + 36), '#171717', 2.4);
        G.text(g, 'N', ex + nx * (R + 52), ey + ny * (R + 52), { size: 18, bold: 1, align: 'center', base: 'middle' }); G.text(g, 'S', ex - nx * (R + 52), ey - ny * (R + 52), { size: 18, bold: 1, align: 'center', base: 'middle' });
        G.line(g, ex, ey - R - 8, ex, ey + R + 8, '#e5483b', 2, [3, 5]); G.text(g, '晨昏线', ex + 7, ey + R + 22, { size: 14, c: C.red });
        G.text(g, '昼', ex - R * 0.62, ey + R * 0.3, { size: 22, bold: 1, c: '#c98510', align: 'center', halo: 1 }); G.text(g, '夜', ex + R * 0.62, ey + R * 0.3, { size: 22, bold: 1, c: '#fff', align: 'center' });
        /* 选中的纬度 */
        var s = Math.sin(CW.rad(st.lat)), c = Math.cos(CW.rad(st.lat)), mx = ex + nx * R * s, my = ey + ny * R * s, x1 = mx - tx * R * c, y1 = my - ty * R * c, x2 = mx + tx * R * c, y2 = my + ty * R * c;
        if (c > 0.01) { var k = CW.clamp((ex - x1) / ((x2 - x1) || 1), 0, 1), xm = x1 + (x2 - x1) * k, ym = y1 + (y2 - y1) * k; G.line(g, x1, y1, xm, ym, C.red, 5.5); G.line(g, xm, ym, x2, y2, '#7d2b25', 5.5); }
        else G.dot(g, mx, my, 6, C.red);
        var alt = 90 - Math.abs(st.lat - d), len = dayLen(st.lat, d);
        if (alt > 0.5 && len > 0 && c > 0.01) {
          var zx = (x1 - ex) / R, zy = (y1 - ey) / R, hx2 = -zy, hy2 = zx; if (hx2 > 0) { hx2 = -hx2; hy2 = -hy2; }
          G.line(g, x1 - hx2 * 54, y1 - hy2 * 54, x1 + hx2 * 54, y1 + hy2 * 54, '#171717', 2); G.arrow(g, x1 - 118, y1, x1 - 3, y1, { c: C.red, w: 2.5 });
          var a0 = Math.atan2(hy2, hx2), a1 = Math.PI; if (a0 < 0) a0 += 6.2832;
          g.save(); g.beginPath(); g.arc(x1, y1, 34, Math.min(a0, a1), Math.max(a0, a1)); g.strokeStyle = C.red; g.lineWidth = 2; g.stroke(); g.restore();
          G.text(g, '正午太阳高度 H = ' + CW.fx(alt, 1) + '°', x1 - 44, y1 + (a0 > a1 ? 30 : -14), { size: 15, bold: 1, c: C.red, align: 'right', halo: 1 });
        }
        G.text(g, latS(st.lat), x2 + 10, y2 - 12, { size: 16, bold: 1, c: C.red, halo: 1 });
        G.dot(g, ex - R, ey, 7, '#f0a82a', '#fff'); G.text(g, '直射点 ' + latS(d), ex - R - 12, ey + 28, { size: 15, bold: 1, c: '#c98510', align: 'right', halo: 1 });
      };
      function upd() {
        var d = decl(st.day), len = dayLen(st.lat, d), alt = 90 - Math.abs(st.lat - d);
        reads.set({ d: latS(d) + (Math.abs(d) < 0.05 ? '（赤道）' : ''), len: len >= 24 ? '24 时（极昼）' : len <= 0 ? '0 时（极夜）' : hm(len), rise: len >= 24 || len <= 0 ? '—' : hm(12 - len / 2).replace(' 时 ', ':').replace(' 分', ''), set: len >= 24 || len <= 0 ? '—' : hm(12 + len / 2).replace(' 时 ', ':').replace(' 分', ''), alt: alt <= 0 ? '太阳在地平线以下' : CW.fx(alt, 1) + '°' });
        var pts = []; for (var n = 1; n <= 365; n += 2) pts.push([n, dayLen(st.lat, decl(n))]);
        plot.set({ xr: [1, 365], yr: [0, 24], xl: '第几天', yl: '小时', series: [{ pts: pts, c: C.blue }], vl: [{ x: st.day, c: '#171717' }], hl: [{ y: 12, c: '#c9c9c6' }], dots: [{ x: st.day, y: len, c: C.blue }] });
        cv.paint();
      }
      CW.loop(env, function (dt) { if (!st.run) return; st.day += dt * 42; if (st.day > 365) st.day -= 365; sD.set(Math.max(1, Math.round(st.day)), true); upd(); }, true);
      upd();
    }
  });

  /* ---------- 等高线地形 ---------- */
  var TERR = {
    mix: { name: '综合地形', km: 4, base: 120,
      hills: [{ x: 0.37, y: 0.37, h: 600, rx: 0.17, ry: 0.17, ryn: 0.026 }, { x: 0.72, y: 0.58, h: 430, rx: 0.13, ry: 0.12 }, { x: 0.26, y: 0.61, h: 280, rx: 0.07, ry: 0.2, a: 0.48 }, { x: 0.555, y: 0.67, h: -60, rx: 0.05, ry: 0.12 }],
      river: [[0.56, 0.6], [0.552, 0.7], [0.565, 0.82], [0.545, 1]],
      marks: [{ x: 0.37, y: 0.37, n: '山峰' }, { x: 0.585, y: 0.495, n: '鞍部' }, { x: 0.215, y: 0.7, n: '山脊' }, { x: 0.556, y: 0.69, n: '山谷' }, { x: 0.5, y: 0.335, n: '陡崖' }], A: [0.12, 0.5], B: [0.93, 0.66] },
    slope: { name: '陡坡和缓坡', km: 3, base: 60, hills: [{ x: 0.4, y: 0.5, h: 430, rx: 0.1, ry: 0.15 }, { x: 0.56, y: 0.5, h: 300, rx: 0.27, ry: 0.22 }], river: [],
      marks: [{ x: 0.42, y: 0.5, n: '山峰' }, { x: 0.27, y: 0.5, n: '陡坡' }, { x: 0.74, y: 0.5, n: '缓坡' }], A: [0.12, 0.5], B: [0.94, 0.5] }
  };
  function hAt(T, x, y) {
    var h = T.base, i;
    /* ryn：北面那一半用另一个（很小的）宽度，北坡就成了几乎直上直下的陡崖 */
    for (i = 0; i < T.hills.length; i++) { var q = T.hills[i], dx = x - q.x, dy = y - q.y, a = q.a || 0, u = dx * Math.cos(a) + dy * Math.sin(a), v = -dx * Math.sin(a) + dy * Math.cos(a), ry = v < 0 && q.ryn ? q.ryn : q.ry; h += q.h * Math.exp(-(u / q.rx) * (u / q.rx) - (v / ry) * (v / ry)); }
    return Math.max(0, h);
  }
  var TINT = ['#b9dca4', '#d3e6a6', '#ece9a8', '#f2d58b', '#e6b56f', '#d3955c', '#bb7a52', '#a9694d', '#efe9e2'];
  function tint(h) { return TINT[Math.min(TINT.length - 1, Math.floor(h / 100))]; }
  CW.def('contour', {
    name: '等高线地形', sub: ['地理'], ico: '形', desc: '等高线图、立体地形、剖面图三张图连着看，认山峰、山脊、山谷、鞍部、陡崖',
    ai: '{"terrain":"mix（综合地形）或 slope（陡坡和缓坡）","gap":100,"qs":[{"q":"问题","a":"参考答案"}]}（gap 是等高距，50、100 或 200；地形是程序虚构的，用来练判读）',
    fields: [{ k: 'terrain', l: '地形', t: 'sel', opts: Object.keys(TERR).map(function (k) { return [k, TERR[k].name]; }) }, { k: 'gap', l: '等高距（米）', t: 'sel', opts: [['50', '50'], ['100', '100'], ['200', '200']] }, QF],
    presets: [
      { name: '等高线地形图的判读', desc: '山峰、山脊、山谷、鞍部、陡崖都在一张图上', title: '等高线地形图的判读', p: { terrain: 'mix', gap: 100, qs: [{ q: '山脊和山谷的等高线都是弯曲的，怎么区分？', a: '看等高线往哪边凸：向海拔低处凸出的是山脊，向海拔高处凸出的是山谷（「凸高为谷，凸低为脊」）。山谷里常有河流。' }, { q: '图上哪里是陡崖？是怎么看出来的？', a: '主峰北侧，几条等高线挤在一起、几乎重合的地方。等高线越密，坡度越陡；重合处就是陡崖。' }, { q: '拖动 A、B 两点，让剖面线同时穿过两座山峰和鞍部，剖面图是什么形状？', a: '两个峰中间夹一个凹下去的部位，像马鞍——这就是「鞍部」名字的由来。' }] } },
      { name: '陡坡和缓坡', desc: '等高线的疏密和坡度', title: '等高线的疏密与坡度', p: { terrain: 'slope', gap: 50, qs: [{ q: '从西侧和东侧登山，哪条路更省力？怎么从等高线上看出来？', a: '东侧。东侧等高线稀疏，坡度缓；西侧等高线密集，坡度陡。' }, { q: '把等高距从 50 米改成 200 米，图上的等高线有什么变化？能说坡度变缓了吗？', a: '等高线变少、变稀了，但地形并没有变。比较坡度陡缓，必须在等高距相同的同一幅图里比。' }] } }
    ],
    norm: function (p) { return { terrain: TERR[p.terrain] ? p.terrain : 'mix', gap: [50, 100, 200].indexOf(+p.gap) >= 0 ? +p.gap : 100, qs: CW.arr(p.qs).slice(0, 8) }; },
    mount: function (host, p, env) {
      var T = TERR[p.terrain], st = { gap: p.gap, tint: true, names: false, A: T.A.slice(), B: T.B.slice(), az: 0.55, pick: null }, GN = 84, M = 42, grid = [], i, j, hmax = 0;
      for (j = 0; j <= GN; j++) { grid[j] = []; for (i = 0; i <= GN; i++) { grid[j][i] = hAt(T, i / GN, j / GN); hmax = Math.max(hmax, grid[j][i]); } }
      var L = CW.lab(host, { left: 0, right: 540 }), pM = CW.panel(L.mid, ''); pM.parentNode.style.padding = '12px'; CW.qaBar(L.mid, p.qs);
      var bar = el('div', 'cw-row cw-simbar', '', pM.parentNode), W = pM.clientWidth || 900, H = pM.clientHeight || 600, cv = CW.canvas(pM, W, H, env), S = Math.min(H - 8, W - 300), ox = Math.round((W - S) / 2), oy = Math.round((H - S) / 2);
      var p3 = CW.panel(L.right, '立体地形<small>拖着转</small>'), c3 = CW.canvas(p3, p3.clientWidth || 496, 268, env), pP = CW.panel(L.right, '沿 A → B 的地形剖面图'), plot = CW.plot(pP, pP.clientWidth || 496, 184, env), pT = CW.panel(L.right, '', 'cw-fill'); pT.parentNode.style.padding = '12px 18px';
      var info = CW.tip(pT, '');
      var segs = null;
      function contours() {
        segs = [];
        for (var lv = st.gap; lv < hmax; lv += st.gap) {
          var out = [];
          for (var y = 0; y < GN; y++) for (var x = 0; x < GN; x++) {
            var a = grid[y][x], b = grid[y][x + 1], c = grid[y + 1][x + 1], d = grid[y + 1][x], k = (a > lv ? 8 : 0) | (b > lv ? 4 : 0) | (c > lv ? 2 : 0) | (d > lv ? 1 : 0);
            if (!k || k === 15) continue;
            var tp = [x + (lv - a) / (b - a), y], rt = [x + 1, y + (lv - b) / (c - b)], bt = [x + (lv - d) / (c - d), y + 1], lf = [x, y + (lv - a) / (d - a)];
            if (k === 1 || k === 14) out.push(lf, bt); else if (k === 2 || k === 13) out.push(bt, rt); else if (k === 3 || k === 12) out.push(lf, rt); else if (k === 4 || k === 11) out.push(tp, rt); else if (k === 6 || k === 9) out.push(tp, bt); else if (k === 7 || k === 8) out.push(lf, tp); else if (k === 5) out.push(lf, tp, bt, rt); else out.push(lf, bt, tp, rt);
          }
          segs.push({ lv: lv, pts: out });
        }
      }
      cv.draw = function (g) {
        var cs = S / GN, x, y, q;
        g.save(); g.translate(ox, oy);
        if (st.tint) for (y = 0; y < GN; y++) for (x = 0; x < GN; x++) { g.fillStyle = tint((grid[y][x] + grid[y + 1][x + 1]) / 2); g.fillRect(x * cs - 0.3, y * cs - 0.3, cs + 0.6, cs + 0.6); } else { g.fillStyle = '#fbfaf6'; g.fillRect(0, 0, S, S); }
        if (T.river.length) { g.strokeStyle = '#3d8fe0'; g.lineWidth = 3; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); T.river.forEach(function (r, n) { if (n) g.lineTo(r[0] * S, r[1] * S); else g.moveTo(r[0] * S, r[1] * S); }); g.stroke(); }
        segs.forEach(function (sg) {
          var bold = sg.lv % (st.gap * (st.gap === 200 ? 1 : st.gap === 100 ? 2 : 4)) === 0;
          g.strokeStyle = '#8a5a34'; g.lineWidth = bold ? 2.1 : 1.1; g.beginPath(); for (q = 0; q < sg.pts.length; q += 2) { g.moveTo(sg.pts[q][0] * cs, sg.pts[q][1] * cs); g.lineTo(sg.pts[q + 1][0] * cs, sg.pts[q + 1][1] * cs); } g.stroke();
        });
        /* 等高线上的数字：沿主峰往右下的一条线找 */
        var pk = T.marks[0], last = -1;
        for (q = 2; q < 60; q++) { var lx = pk.x + q * 0.011, ly = pk.y + q * 0.0045 + (p.terrain === 'mix' ? q * 0.006 : 0); if (lx > 0.97 || ly > 0.97) break; var hh = hAt(T, lx, ly), lvl = Math.round(hh / st.gap) * st.gap; if (Math.abs(hh - lvl) < st.gap * 0.07 && lvl !== last && lvl > 0) { last = lvl; G.text(g, String(lvl), lx * S, ly * S, { size: 13, c: '#6b4426', align: 'center', base: 'middle', bg: st.tint ? tint(lvl - 1) : '#fbfaf6' }); } }
        g.strokeStyle = '#171717'; g.lineWidth = 2; g.strokeRect(0, 0, S, S);
        T.marks.forEach(function (m, n) { var mx = m.x * S, my = m.y * S; if (m.n === '山峰') { g.fillStyle = '#171717'; g.beginPath(); g.moveTo(mx, my - 9); g.lineTo(mx + 8, my + 6); g.lineTo(mx - 8, my + 6); g.closePath(); g.fill(); G.text(g, Math.round(hAt(T, m.x, m.y)) + ' m', mx + 12, my + 5, { size: 14, bold: 1, halo: 1 }); } G.dot(g, mx + (m.n === '山峰' ? -22 : 0), my + (m.n === '山峰' ? -16 : 0), 13, '#171717', '#fff'); G.text(g, String(n + 1), mx + (m.n === '山峰' ? -22 : 0), my + (m.n === '山峰' ? -15 : 1), { size: 15, bold: 1, c: '#fff', align: 'center', base: 'middle' }); if (st.names) G.text(g, m.n, mx + (m.n === '山峰' ? -22 : 0), my + (m.n === '山峰' ? -40 : -24), { size: 16, bold: 1, c: '#171717', align: 'center', bg: '#fff' }); });
        var ax = st.A[0] * S, ay = st.A[1] * S, bx = st.B[0] * S, by = st.B[1] * S; G.line(g, ax, ay, bx, by, C.red, 2.5, [9, 6]);
        [['A', ax, ay], ['B', bx, by]].forEach(function (e) { G.dot(g, e[1], e[2], 14, C.red, '#fff'); G.text(g, e[0], e[1], e[2] + 1, { size: 15, bold: 1, c: '#fff', align: 'center', base: 'middle' }); });
        if (st.pick) { G.dot(g, st.pick[0] * S, st.pick[1] * S, 6, C.blue, '#fff'); G.text(g, '海拔约 ' + Math.round(hAt(T, st.pick[0], st.pick[1]) / 10) * 10 + ' m', st.pick[0] * S + 12, st.pick[1] * S - 10, { size: 15, bold: 1, c: '#1f63c7', bg: '#fff' }); }
        g.restore();
        var km = T.km, bl = S / km; G.text(g, '比例尺', 14, oy + 22, { size: 15, c: '#7a7a77' }); G.line(g, 14, oy + 44, 14 + bl, oy + 44, '#171717', 3); G.line(g, 14, oy + 36, 14, oy + 48, '#171717', 2); G.line(g, 14 + bl, oy + 36, 14 + bl, oy + 48, '#171717', 2); G.text(g, '0', 10, oy + 66, { size: 14 }); G.text(g, '1 km', 14 + bl + 4, oy + 66, { size: 14, align: 'right' });
        G.text(g, '等高距', 14, oy + 108, { size: 15, c: '#7a7a77' }); G.text(g, st.gap + ' 米', 14, oy + 134, { size: 21, bold: 1 });
        G.text(g, '▲ 山峰', 14, oy + 178, { size: 15 }); if (T.river.length) { G.line(g, 14, oy + 200, 44, oy + 200, '#3d8fe0', 3); G.text(g, '河流', 52, oy + 205, { size: 15 }); }
        G.text(g, '北', ox + S + 34, oy + 22, { size: 16, bold: 1, align: 'center' }); G.arrow(g, ox + S + 34, oy + 84, ox + S + 34, oy + 32, { c: '#171717', w: 3 });
      };
      c3.draw = function (g, w, h) {
        var ca = Math.cos(st.az), sa = Math.sin(st.az), sc = w * 0.56, zk = 150 / Math.max(500, hmax), quads = [], x, y;
        function pr(u, v, hh) { var X = u - 0.5, Y = v - 0.5, xr = X * ca - Y * sa, yr = X * sa + Y * ca; return [w / 2 + xr * sc, h * 0.6 + yr * sc * 0.5 - hh * zk, yr]; }
        for (y = 0; y < M; y++) for (x = 0; x < M; x++) { var u0 = x / M, v0 = y / M, u1 = (x + 1) / M, v1 = (y + 1) / M, h00 = grid[y * 2][x * 2], h10 = grid[y * 2][x * 2 + 2], h11 = grid[y * 2 + 2][x * 2 + 2], h01 = grid[y * 2 + 2][x * 2]; quads.push([pr(u0, v0, h00), pr(u1, v0, h10), pr(u1, v1, h11), pr(u0, v1, h01), (h00 + h11) / 2, (h10 - h00) - (h01 - h00)]); }
        quads.sort(function (a, b) { return (a[0][2] + a[2][2]) - (b[0][2] + b[2][2]); });
        quads.forEach(function (q) { var sh = CW.clamp(0.86 + q[5] / 160, 0.62, 1.08); g.beginPath(); g.moveTo(q[0][0], q[0][1]); g.lineTo(q[1][0], q[1][1]); g.lineTo(q[2][0], q[2][1]); g.lineTo(q[3][0], q[3][1]); g.closePath(); g.fillStyle = tint(q[4]); g.fill(); g.fillStyle = sh < 1 ? 'rgba(40,30,20,' + (1 - sh).toFixed(3) + ')' : 'rgba(255,255,255,' + (sh - 1).toFixed(3) + ')'; g.fill(); g.strokeStyle = 'rgba(90,60,30,.16)'; g.lineWidth = 0.6; g.stroke(); });
        g.strokeStyle = C.red; g.lineWidth = 3; g.lineJoin = 'round'; g.beginPath(); for (var n = 0; n <= 60; n++) { var u = st.A[0] + (st.B[0] - st.A[0]) * n / 60, v = st.A[1] + (st.B[1] - st.A[1]) * n / 60, q2 = pr(u, v, hAt(T, u, v) + 4); if (n) g.lineTo(q2[0], q2[1]); else g.moveTo(q2[0], q2[1]); } g.stroke();
        [['A', st.A], ['B', st.B]].forEach(function (e) { var q3 = pr(e[1][0], e[1][1], hAt(T, e[1][0], e[1][1]) + 4); G.dot(g, q3[0], q3[1], 11, C.red, '#fff'); G.text(g, e[0], q3[0], q3[1] + 1, { size: 13, bold: 1, c: '#fff', align: 'center', base: 'middle' }); });
      };
      function upd() {
        var pts = [], len = Math.hypot(st.B[0] - st.A[0], st.B[1] - st.A[1]) * T.km * 1000, hi = 0, lo = 1e9;
        for (var n = 0; n <= 120; n++) { var u = st.A[0] + (st.B[0] - st.A[0]) * n / 120, v = st.A[1] + (st.B[1] - st.A[1]) * n / 120, hh = hAt(T, u, v); pts.push([len * n / 120, hh]); hi = Math.max(hi, hh); lo = Math.min(lo, hh); }
        plot.set({ xr: [0, len], yr: [0, Math.ceil(hmax / 200) * 200], xl: 'A → B 的水平距离（米）', yl: '海拔（米）', series: [{ pts: pts, c: '#8a5a34', w: 3 }] });
        info.innerHTML = '拖动地图上的 <b style="color:#e5483b">A</b>、<b style="color:#e5483b">B</b> 两点换一条剖面线；点地图任意位置看海拔。<br>这条剖面线：最高约 <b>' + Math.round(hi / 10) * 10 + ' m</b>，最低约 <b>' + Math.round(lo / 10) * 10 + ' m</b>，相对高度约 <b>' + Math.round((hi - lo) / 10) * 10 + ' m</b>。';
        cv.paint(); c3.paint();
      }
      cv.drag({
        down: function (q) { var x = (q.x - ox) / S, y = (q.y - oy) / S; if (Math.hypot(x - st.A[0], y - st.A[1]) * S < 26) return 'A'; if (Math.hypot(x - st.B[0], y - st.B[1]) * S < 26) return 'B'; if (x >= 0 && x <= 1 && y >= 0 && y <= 1) { st.pick = [x, y]; cv.paint(); } return null; },
        move: function (t, q) { st[t] = [CW.clamp((q.x - ox) / S, 0.02, 0.98), CW.clamp((q.y - oy) / S, 0.02, 0.98)]; upd(); }
      });
      var d0 = null; c3.drag({ down: function (q) { d0 = { x: q.x, az: st.az }; return true; }, move: function (t, q) { st.az = d0.az + (q.x - d0.x) * 0.012; c3.paint(); } }); c3.el.style.cursor = 'grab';
      el('span', 'cw-geo-lab', '等高距', bar); CW.seg(bar, [['50', '50 米'], ['100', '100 米'], ['200', '200 米']], String(st.gap), function (v) { st.gap = +v; contours(); cv.paint(); });
      CW.check(bar, '分层设色', st.tint, function (v) { st.tint = v; cv.paint(); }); CW.check(bar, '显示地形部位的名称', st.names, function (v) { st.names = v; cv.paint(); });
      contours(); upd();
    }
  });

  /* ---------- 气温曲线和降水柱状图 ---------- */
  var CLI = [
    { n: '新加坡', k: '热带雨林气候', t: [26.5, 27, 27.5, 28, 28.3, 28.3, 28, 27.9, 27.6, 27.6, 27, 26.6], p: [235, 113, 170, 155, 171, 131, 155, 149, 157, 155, 259, 319], f: '全年高温多雨' },
    { n: '孟买', k: '热带季风气候', t: [24, 24.5, 27, 28.5, 30, 29, 27.5, 27, 27.5, 28.5, 27.5, 25.5], p: [1, 1, 0, 2, 15, 500, 820, 560, 320, 80, 20, 3], f: '全年高温，分旱、雨两季，雨季降水特别集中' },
    { n: '巴马科', k: '热带草原气候', t: [25, 28, 31, 33, 32, 29, 27, 26.5, 27, 28.5, 27, 25], p: [0, 0, 3, 15, 60, 140, 230, 300, 200, 60, 5, 0], f: '全年高温，分明显的干、湿两季' },
    { n: '开罗', k: '热带沙漠气候', t: [14, 15, 17.5, 21.5, 25, 27.5, 28, 28, 26.5, 23.5, 19, 15], p: [5, 4, 4, 1, 1, 0, 0, 0, 0, 1, 4, 6], f: '全年炎热干燥，降水极少' },
    { n: '上海', k: '亚热带季风气候', t: [4.8, 6.6, 10, 15.8, 20.7, 24.5, 28.6, 28.3, 24.9, 19.7, 13.7, 7.6], p: [75, 59, 94, 74, 84, 182, 146, 214, 87, 56, 52, 44], f: '夏季高温多雨，冬季温和少雨，雨热同期' },
    { n: '罗马', k: '地中海气候', t: [7.5, 8.2, 10.2, 12.6, 17.2, 21.1, 24.1, 24.5, 20.8, 16.4, 11.4, 8.4], p: [67, 73, 58, 81, 53, 34, 19, 37, 73, 113, 115, 81], f: '夏季炎热干燥，冬季温和多雨，雨热不同期' },
    { n: '北京', k: '温带季风气候', t: [-3.1, 0.3, 6.7, 14.8, 20.8, 24.9, 26.7, 25.5, 20.8, 13.7, 5, -0.9], p: [3, 5, 8, 21, 34, 78, 185, 160, 45, 22, 7, 3], f: '夏季高温多雨，冬季寒冷干燥，雨热同期' },
    { n: '伦敦', k: '温带海洋性气候', t: [5.2, 5.3, 7.6, 9.9, 13.3, 16.5, 18.7, 18.5, 15.7, 12, 8, 5.5], p: [55, 41, 42, 44, 49, 45, 45, 50, 49, 69, 59, 55], f: '冬暖夏凉，气温年较差小，全年降水均匀' },
    { n: '乌鲁木齐', k: '温带大陆性气候', t: [-12.6, -9.7, -0.2, 11.2, 18.8, 23.5, 25.6, 24, 17.6, 8.2, -1.9, -9.9], p: [10, 10, 18, 32, 35, 34, 28, 22, 25, 22, 19, 14], f: '冬冷夏热，气温年较差大，全年降水少' },
    { n: '雅库茨克', k: '亚寒带针叶林气候', t: [-38.6, -33.8, -20.1, -4.8, 7.5, 16.4, 19.5, 15.2, 6.1, -7.8, -27, -37.6], p: [9, 8, 7, 10, 20, 35, 39, 38, 30, 18, 16, 10], f: '冬季漫长严寒，夏季短促温暖，降水少、集中在夏季' },
    { n: '拉萨', k: '高原山地气候', t: [-0.3, 2.3, 6.1, 9.5, 13.5, 16.8, 16.6, 15.7, 14, 9.3, 3.7, 0.1], p: [1, 1, 3, 8, 28, 76, 130, 133, 62, 7, 1, 1], f: '海拔高，气温比同纬度的平原低得多，夏季凉爽' },
    { n: '悉尼', k: '亚热带季风性湿润气候（南半球）', t: [23, 23, 21.5, 19, 16, 13.5, 12.5, 13.5, 16, 18.5, 20, 22], p: [100, 115, 130, 125, 120, 130, 100, 80, 70, 75, 85, 80], f: '最热月在 1 月、最冷月在 7 月，说明在南半球' }
  ];
  function normSt(x) { x = x || {}; var t = CW.arr(x.t || x.temp).map(Number), pp = CW.arr(x.p || x.rain).map(Number); if (t.length !== 12 || pp.length !== 12 || t.concat(pp).some(isNaN)) return null; return { n: CW.str(x.n || x.name, 20), k: CW.str(x.k || x.type, 30), t: t, p: pp.map(function (v) { return Math.max(0, v); }), f: CW.str(x.f || x.note, 120) }; }
  function judge(s) {
    var hi = 0, lo = 0, sum = 0, i; for (i = 0; i < 12; i++) { if (s.t[i] > s.t[hi]) hi = i; if (s.t[i] < s.t[lo]) lo = i; sum += s.p[i]; }
    var range = s.t[hi] - s.t[lo], south = hi >= 10 || hi <= 2, warm = 0; (south ? [9, 10, 11, 0, 1, 2] : [3, 4, 5, 6, 7, 8]).forEach(function (m) { warm += s.p[m]; });
    var share = sum ? warm / sum : 0.5, cold = s.t[lo];
    var belt = cold >= 15 ? '最冷月气温在 15 ℃ 以上，属于**热带**' : cold >= 0 ? '最冷月气温在 0 ℃ 到 15 ℃ 之间，属于**亚热带**（或温带海洋性气候）' : cold > -25 ? '最冷月气温在 0 ℃ 以下，属于**温带**' : '最冷月气温低于 −25 ℃，冬季严寒，属于**亚寒带**';
    var rain = sum < 250 ? '全年降水很少（**少雨型**）' : share > 0.68 ? '降水集中在夏半年（**夏雨型**，雨热同期）' : share < 0.38 ? '降水集中在冬半年（**冬雨型**，雨热不同期）' : '各月降水比较均匀（**年雨型**）';
    return { hi: hi, lo: lo, sum: sum, range: range, south: south, hemi: range < 4 ? '各月气温变化很小，全年都热，在**赤道附近**' : (south ? '最热月是 ' + (hi + 1) + ' 月、最冷月是 ' + (lo + 1) + ' 月，在**南半球**' : '最热月是 ' + (hi + 1) + ' 月、最冷月是 ' + (lo + 1) + ' 月，在**北半球**'), belt: belt, rain: rain };
  }
  CW.def('climate', {
    name: '气候图判读', sub: ['地理'], ico: '候', desc: '气温曲线和降水柱状图：三步判读气候类型，还能「猜一猜」',
    ai: '{"pick":["北京","上海","罗马"],"qs":[{"q":"问题","a":"参考答案"}]}（pick 从内置站点里选，不写就是全部：' + CLI.map(function (x) { return x.n + '（' + x.k + '）'; }).join('、') + '。也可以自己加站点 "stations":[{"n":"站名","k":"气候类型","t":[12 个月的平均气温],"p":[12 个月的降水量],"f":"特征"}]，但数据必须来自教材或权威资料，不许编）',
    fields: [{ k: 'pick', l: '用哪些内置站点（一行一个，不写就是全部）', t: 'lines', hint: '内置：' + CLI.map(function (x) { return x.n; }).join('、') },
      { k: 'stations', l: '自己加的站点', t: 'list', row: 'n', add: '加一个站点', max: 12, of: [{ k: 'n', l: '站名', t: 'text' }, { k: 'k', l: '气候类型', t: 'text' }, { k: 't', l: '12 个月的平均气温（℃，空格隔开）', t: 'text' }, { k: 'p', l: '12 个月的降水量（毫米，空格隔开）', t: 'text' }, { k: 'f', l: '气候特征', t: 'text' }] }, QF],
    presets: [
      { name: '世界主要气候类型', desc: '12 个典型站点，三步判读', title: '气温曲线和降水柱状图的判读', p: { qs: [{ q: '判读气候类型一般分哪三步？', a: '一看气温曲线，判断南北半球；二看最冷月气温，判断温度带；三看降水柱状图，判断降水的季节分配。把三步合起来，就能确定气候类型。' }, { q: '上海和罗马都在亚热带，气候类型为什么不同？', a: '降水的季节分配不同：上海夏季多雨、冬季少雨（雨热同期），是亚热带季风气候；罗马夏季少雨、冬季多雨（雨热不同期），是地中海气候。' }] } },
      { name: '我国的三种气候', desc: '北京、上海、乌鲁木齐、拉萨对比', title: '我国的气候类型', p: { pick: ['北京', '上海', '乌鲁木齐', '拉萨'], qs: [{ q: '北京和上海都是季风气候，最大的不同在哪里？', a: '冬季气温：北京最冷月平均气温在 0 ℃ 以下，是温带季风气候；上海在 0 ℃ 以上，是亚热带季风气候。秦岭—淮河一线大致就是这条 0 ℃ 等温线。' }, { q: '乌鲁木齐的降水为什么这么少？', a: '深居内陆，距海遥远，又有山脉阻挡，海洋上的湿润气流很难到达。' }] } }
    ],
    norm: function (p) {
      var pick = CW.lines(p.pick), list = (pick.length ? CLI.filter(function (x) { return pick.some(function (n) { return x.n.indexOf(n) >= 0 || n.indexOf(x.n) >= 0; }); }) : CLI.slice()).concat(CW.arr(p.stations).map(function (x) { x = x || {}; var y = {}; Object.keys(x).forEach(function (k) { y[k] = x[k]; }); ['t', 'p'].forEach(function (k) { if (typeof y[k] === 'string') y[k] = y[k].trim().split(/[\s,，、]+/).map(Number); }); return normSt(y); }).filter(Boolean));
      if (!list.length) list = CLI.slice();
      return { list: list.slice(0, 16), qs: CW.arr(p.qs).slice(0, 8) };
    },
    mount: function (host, p, env) {
      var st = { i: 0, quiz: false, step: 3, ans: {}, opts: null, hov: -1 }, N = p.list.length;
      var L = CW.lab(host, { left: 250, right: 440 }), pL = CW.panel(L.left, '站点', 'cw-fill cw-scroll'), pM = CW.panel(L.mid, ''); pM.parentNode.style.padding = '12px'; CW.qaBar(L.mid, p.qs);
      var W = pM.clientWidth || 760, H = pM.clientHeight || 640, cv = CW.canvas(pM, W, H, env), top = el('div', 'cw-hs-top', '', L.right), pR = CW.panel(L.right, '读数'), pJ = CW.panel(L.right, '三步判读', 'cw-fill cw-scroll');
      CW.seg(top, [['0', '学判读'], ['1', '猜一猜']], '0', function (v) { st.quiz = v === '1'; st.ans = {}; st.step = st.quiz ? 0 : 3; mk(); draw(); }, 'dark');
      var reads = CW.read(pR, [{ k: 'hi', l: '最热月', c: C.red }, { k: 'lo', l: '最冷月', c: C.blue }, { k: 'rg', l: '气温年较差' }, { k: 'sum', l: '年降水量' }]);
      function mk() { var cur = p.list[st.i], ks = []; p.list.concat(CLI).forEach(function (x) { if (x.k !== cur.k && ks.indexOf(x.k) < 0) ks.push(x.k); }); ks.sort(function () { return Math.random() - 0.5; }); st.opts = ks.slice(0, 3).concat([cur.k]).sort(function () { return Math.random() - 0.5; }); }
      cv.draw = function (g) {
        var s = p.list[st.i], m = { l: 74, r: 78, t: 88, b: 66 }, pw = W - m.l - m.r, ph = H - m.t - m.b, i, tmin = Math.min.apply(null, s.t), tmax = Math.max.apply(null, s.t), pmax = Math.max.apply(null, s.p);
        var t0 = Math.min(-10, Math.floor(tmin / 10) * 10), t1 = Math.max(30, Math.ceil(tmax / 10) * 10), pm = pmax <= 300 ? 300 : pmax <= 600 ? 600 : Math.ceil(pmax / 300) * 300, bw = pw / 12;
        function Y(t) { return m.t + ph - (t - t0) / (t1 - t0) * ph; } function YP(v) { return m.t + ph - v / pm * ph; }
        for (i = t0; i <= t1; i += 10) { G.line(g, m.l, Y(i), m.l + pw, Y(i), i === 0 ? '#b9b8b2' : '#eeeeeb', i === 0 ? 1.6 : 1); G.text(g, String(i), m.l - 10, Y(i), { size: 16, c: C.red, align: 'right', base: 'middle' }); }
        for (i = 0; i <= 3; i++) G.text(g, String(Math.round(pm * i / 3)), m.l + pw + 10, YP(pm * i / 3), { size: 16, c: C.blue, base: 'middle' });
        G.text(g, '气温（℃）', m.l - 56, m.t - 16, { size: 15, c: C.red, bold: 1 }); G.text(g, '降水量（mm）', m.l + pw + 66, m.t - 16, { size: 15, c: C.blue, bold: 1, align: 'right' });
        for (i = 0; i < 12; i++) { var x = m.l + i * bw; g.fillStyle = i === st.hov ? '#1f63c7' : '#6aa7f3'; G.rr(g, x + bw * 0.2, YP(s.p[i]), bw * 0.6, Math.max(0.5, m.t + ph - YP(s.p[i])), 5); g.fill(); G.text(g, String(i + 1), x + bw / 2, m.t + ph + 24, { size: 16, c: i === st.hov ? '#171717' : '#7a7a77', bold: i === st.hov, align: 'center' }); }
        G.text(g, '月', m.l + pw + 10, m.t + ph + 24, { size: 15, c: '#7a7a77' });
        g.strokeStyle = C.red; g.lineWidth = 3.5; g.lineJoin = 'round'; g.beginPath(); for (i = 0; i < 12; i++) { var px = m.l + i * bw + bw / 2, py = Y(s.t[i]); if (i) g.lineTo(px, py); else g.moveTo(px, py); } g.stroke();
        for (i = 0; i < 12; i++) G.dot(g, m.l + i * bw + bw / 2, Y(s.t[i]), i === st.hov ? 7 : 5, C.red, '#fff');
        g.strokeStyle = '#b9b8b2'; g.lineWidth = 1.5; g.strokeRect(m.l, m.t, pw, ph);
        if (st.hov >= 0) { var hx = m.l + st.hov * bw + bw / 2, tx = hx + (st.hov > 8 ? -168 : 14), ty = Math.max(m.t + 8, Y(s.t[st.hov]) - 72); g.fillStyle = 'rgba(23,23,23,.9)'; G.rr(g, tx, ty, 154, 62, 12); g.fill(); G.text(g, (st.hov + 1) + ' 月　' + CW.trim0(s.t[st.hov], 1) + ' ℃', tx + 14, ty + 25, { size: 16, c: '#fff', bold: 1 }); G.text(g, '降水 ' + CW.trim0(s.p[st.hov], 1) + ' mm', tx + 14, ty + 48, { size: 15, c: '#cfe0f8' }); }
        var open = !st.quiz || st.ans[st.i] !== undefined;
        G.text(g, open ? s.n : '站点 ' + (st.i + 1), 20, 36, { size: 26, bold: 1 }); if (open) { g.font = '600 26px ' + CW.FONT; G.text(g, s.k, 34 + g.measureText(s.n).width, 36, { size: 19, c: '#2f7ff0', bold: 1 }); }
        G.text(g, '数据是多年平均的近似值，用来练判读', W - 18, H - 10, { size: 14, c: '#b0b0ad', align: 'right' });
      };
      function draw() {
        var s = p.list[st.i], J = judge(s), done = st.ans[st.i] !== undefined, open = !st.quiz || done; pR.parentNode.style.display = st.quiz ? 'none' : '';
        pL.innerHTML = '<div class="cw-cli-list">' + p.list.map(function (x, i) { var a = st.ans[i]; return '<button type="button" data-i="' + i + '" class="' + (i === st.i ? 'on' : '') + (a === undefined ? '' : a ? ' ok' : ' bad') + '"><b>' + (st.quiz && a === undefined ? '站点 ' + (i + 1) : E(x.n)) + '</b>' + (st.quiz && a === undefined ? '' : '<span>' + E(x.k) + '</span>') + '</button>'; }).join('') + '</div>';
        reads.set({ hi: (J.hi + 1) + ' 月　' + CW.trim0(s.t[J.hi], 1) + ' ℃', lo: (J.lo + 1) + ' 月　' + CW.trim0(s.t[J.lo], 1) + ' ℃', rg: CW.trim0(J.range, 1) + ' ℃', sum: Math.round(J.sum) + ' mm' });
        var steps = [['看气温曲线，判断半球', J.hemi], ['看最冷月气温，判断温度带', J.belt], ['看降水柱状图，判断降水类型', J.rain]];
        pJ.innerHTML = steps.map(function (x, i) { var on = i < st.step || open && !st.quiz; return '<button type="button" class="cw-cli-step' + (on ? ' on' : '') + '" data-s="' + i + '"><i>' + (i + 1) + '</i><div><b>' + x[0] + '</b>' + (on ? '<span>' + CW.rich(x[1]) + '</span>' : '<span class="h">点一下看结论</span>') + '</div></button>'; }).join('') +
          (st.quiz ? '<div class="cw-cli-q">这是哪种气候？</div><div class="cw-cli-opts">' + st.opts.map(function (k) { var c = !done ? '' : k === s.k ? ' ok' : st.pickK === k ? ' bad' : ' dim'; return '<button type="button" class="cw-opt' + c + '" data-k="' + E(k) + '"><span>' + E(k) + '</span></button>'; }).join('') + '</div>' : '') +
          (open ? '<div class="cw-tip ok" style="margin-top:10px"><b>' + E(s.k) + '</b>' + (s.f ? '<br>' + E(s.f) : '') + '</div>' : '');
        cv.paint();
      }
      CW.on(env, pL, 'click', function (e) { var b = e.target.closest('button'); if (!b) return; st.i = +b.getAttribute('data-i'); st.step = st.quiz ? 0 : 3; st.pickK = null; st.hov = -1; mk(); draw(); });
      CW.on(env, pJ, 'click', function (e) {
        var o = e.target.closest('[data-k]'); if (o && st.ans[st.i] === undefined) { st.pickK = o.getAttribute('data-k'); st.ans[st.i] = st.pickK === p.list[st.i].k ? 1 : 0; CW.beep(st.ans[st.i] ? 880 : 300, 0.18); draw(); return; }
        var b = e.target.closest('[data-s]'); if (b) { st.step = Math.max(st.step, +b.getAttribute('data-s') + 1); draw(); }
      });
      CW.on(env, cv.el, 'pointermove', function (e) { var q = cv.pos(e), i = Math.floor((q.x - 74) / ((W - 152) / 12)); i = q.y > 80 && i >= 0 && i < 12 ? i : -1; if (i !== st.hov) { st.hov = i; cv.paint(); } });
      CW.on(env, cv.el, 'pointerleave', function () { if (st.hov >= 0) { st.hov = -1; cv.paint(); } });
      mk(); draw();
    }
  });

  CW.css = CW.css.concat([
    '.cw-geo-q{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.cw-geo-lab{font-size:17px;color:#7a7a77;margin-right:-2px}',
    '.cw-cli-list{display:flex;flex-direction:column;gap:7px}.cw-stage .cw-cli-list button{text-align:left;background:#f6f6f5;border-radius:13px;padding:8px 13px;box-shadow:inset 4px 0 0 transparent}.cw-cli-list b{display:block;font-size:20px}.cw-cli-list span{font-size:14.5px;color:#7a7a77;display:block;line-height:1.35}',
    '.cw-stage .cw-cli-list button.on{background:#171717;color:#fff}.cw-cli-list button.on span{color:#c9c9c6}.cw-stage .cw-cli-list button.ok{box-shadow:inset 4px 0 0 #1d9a57}.cw-stage .cw-cli-list button.bad{box-shadow:inset 4px 0 0 #e5483b}',
    '.cw-stage .cw-cli-step{display:flex;gap:12px;align-items:flex-start;text-align:left;background:#f6f6f5;border-radius:14px;padding:10px 14px;width:100%;margin-bottom:8px}.cw-cli-step>i{flex:none;width:30px;height:30px;border-radius:50%;background:#c9c9c6;color:#fff;font-style:normal;font-weight:700;font-size:15px;display:grid;place-items:center;margin-top:1px}',
    '.cw-cli-step>div>b{display:block;font-size:19px}.cw-cli-step>div>span{display:block;font-size:18px;line-height:1.55;color:#333;margin-top:2px}.cw-cli-step>div>span.h{color:#2f7ff0;font-size:16px}.cw-cli-step.on>i{background:#171717}',
    '.cw-cli-q{font-size:19px;font-weight:700;margin:12px 0 8px}.cw-cli-opts{display:flex;flex-direction:column;gap:7px}.cw-stage .cw-cli-opts .cw-opt{min-height:50px;font-size:19px;padding:8px 16px;font-weight:600}'
  ]);
});
CW_PARTS.push(function (CW) {
  var E = CW.esc, el = CW.el;
  var QF = { k: 'qs', l: '引导问题', t: 'list', row: 'q', add: '加一个问题', of: [{ k: 'q', l: '问题', t: 'area', rows: 2 }, { k: 'a', l: '参考答案', t: 'area', rows: 2 }] };
  var BLUE = '#2f6fe0', RED = '#e5483b', PUR = '#7a5af5', XT = 0.62;
  function sm(x) { x = CW.clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function rng(seed) { var s = (seed | 0) % 2147483647; if (s <= 0) s += 2147483646; return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; }; }

  /* 三种锋。几个约定：
     s 是「锋线在地面上的位置 − 城镇的位置」，单位是画面宽度：s < 0 锋还没到，s > 0 已经过去了
     side：冷气团在锋线的哪一侧（-1 左，1 右）；L：锋面的坡有多缓（越大越缓）；rain：雨区相对锋线的范围 [左, 右]
     obs(s, u) 给出城镇的读数：气温 ℃、气压 hPa、风向、风力（级）、天气、雨下得多大（0–1） */
  var KIND = {
    cold: {
      name: '冷锋', col: BLUE, side: -1, L: 0.11, Hk: 0.86, rain: [-0.17, 0.03], move: '冷气团主动向暖气团推进',
      xf: function (u) { return XT + (u - 0.5) * 0.9; },
      stages: [[0, '过境前', '城镇还在**暖气团**里：气温较高，气压较低，天气晴朗。'], [0.3, '锋面接近', '冷气团主动向暖气团推进，暖空气被迫**抬升**，云越来越多，气压继续下降。'], [0.46, '冷锋过境', '锋面扫过城镇：风向突变、风力加大，出现**阴天、刮风、降温、降水**（雨雪）。冷锋的雨区窄，主要在**锋后**。'], [0.7, '过境后', '冷气团占了原来暖气团的位置：气温、湿度骤降，**气压升高**，雨渐渐停了。'], [0.86, '转晴', '受单一**冷气团**控制，天气转晴，气温低，气压高。']],
      obs: function (s) {
        var inr = s > -0.03 && s < 0.17;
        return { t: 19 - 12 * sm(s / 0.15), p: s < 0 ? 1008 - 5 * Math.exp(-(s / 0.16) * (s / 0.16)) : 1003 + 17 * (1 - Math.exp(-s / 0.13)),
          wd: s < -0.03 ? '西南风' : s < 0.26 ? '西北风' : '偏北风', wf: s < -0.2 ? 2 : s < -0.03 ? 3 : s < 0.1 ? 6 : s < 0.2 ? 5 : s < 0.3 ? 4 : 3,
          wx: s < -0.3 ? '晴' : s < -0.03 ? '多云，云越来越厚' : s < 0.08 ? '雷阵雨，大风，降温' : s < 0.17 ? '阴，雨渐渐变小' : s < 0.3 ? '多云转晴' : '晴，气温低', rain: inr ? (s < 0.1 ? 1 : 0.55) : 0 };
      }
    },
    warm: {
      name: '暖锋', col: RED, side: 1, L: 0.42, Hk: 0.8, rain: [0, 0.32], move: '暖气团主动向冷气团推进',
      xf: function (u) { return XT + u * 1.1 - 0.6; },
      stages: [[0, '过境前', '城镇还在**冷气团**里：气温较低，气压较高，天气晴朗，天边出现薄薄的卷云。'], [0.14, '锋面接近', '暖气团主动向冷气团推进，沿着锋面**缓缓爬升**：云层越来越厚、越来越低，气压不断下降。'], [0.26, '锋前降水', '暖锋的雨区在**锋前**，范围宽：下的多是**连续性降水**，时间比较长。'], [0.545, '暖锋过境', '锋面过去了：暖气团占了原来冷气团的位置，**气温上升，气压下降**，雨停了。'], [0.72, '转晴', '受单一**暖气团**控制，天气转晴，气温较高，气压较低。']],
      obs: function (s) {
        var inr = s > -0.32 && s < 0;
        return { t: 8 + 9 * sm((s + 0.03) / 0.13), p: s < 0 ? 1009 + 10 * (1 - Math.exp(s / 0.25)) : 1009 - 2 * (1 - Math.exp(-s / 0.2)),
          wd: s < 0 ? '东南风' : '西南风', wf: s < -0.4 ? 2 : 3,
          wx: s < -0.52 ? '晴，天边有卷云' : s < -0.32 ? '阴，云层变厚变低' : s < 0 ? '连续性降水' : s < 0.14 ? '雨停，多云' : '晴，气温较高', rain: inr ? 0.6 : 0 };
      }
    },
    still: {
      name: '准静止锋', col: PUR, side: -1, L: 0.5, Hk: 0.62, rain: [-0.42, -0.03], move: '冷暖气团势均力敌',
      xf: function (u) { return XT + 0.2 + 0.035 * Math.sin(u * 15.7); },
      stages: [[0, '第 1 天', '冷暖气团**势均力敌**，锋面来回摆动，几乎停在原地。暖空气沿着平缓的锋面爬升，冷气团一侧阴雨连绵。'], [0.2, '第 2 天', '雨区很宽，雨下得不大，但是**一直不停**。锋线另一侧的暖气团里，却是晴朗的好天气。'], [0.4, '第 3 天', '锋面只是来回摆动了一点，城镇仍然在雨区里：气温、气压都没有多大变化。'], [0.6, '第 4 天', '例子：夏初长江中下游地区的**梅雨**（江淮准静止锋）。'], [0.8, '第 5 天', '例子：冬半年贵阳多阴雨冷湿的天气，而锋线另一侧的昆明晴朗温暖（**昆明准静止锋**）。']],
      obs: function (s, u) {
        var w = Math.sin(u * 15.7);
        return { t: 9.6 + 0.9 * w, p: 1014 - 1.1 * w, wd: '东北风', wf: 2, wx: w > 0.3 ? '阴，间有小雨' : '小雨', rain: w > 0.3 ? 0.22 : 0.4 };
      }
    }
  };
  function rich(s) { return E(s).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>'); }

  CW.def('front', {
    name: '锋与天气', sub: ['地理'], ico: '锋', desc: '冷锋、暖锋、准静止锋的过境过程：剖面和俯视两张图连着动，拖时间轴看城镇的气温、气压、风和天气',
    ai: '{"kind":"cold","town":"城镇","qs":[{"q":"问题","a":"参考答案"}]}（kind 写 cold（冷锋）、warm（暖锋）或者 still（准静止锋）；模拟是内置的，只要选一种，再写 2–3 个引导问题）',
    fields: [{ k: 'kind', l: '一开始看哪一种锋', t: 'sel', opts: [['cold', '冷锋'], ['warm', '暖锋'], ['still', '准静止锋']] }, { k: 'town', l: '观测点叫什么', t: 'text', ph: '城镇' }, QF],
    presets: [
      { name: '冷锋过境', desc: '冷锋扫过城镇：阴天、刮风、降温、降水，过后气温降、气压升', title: '冷锋与天气', p: { kind: 'cold', qs: [{ q: '冷锋过境前、过境时、过境后，这座城镇的天气各是什么样？', a: '过境前：受暖气团控制，气温较高、气压较低，天气晴朗。过境时：阴天、刮风、降温、降雨（雪）。过境后：受冷气团控制，气温下降、气压升高，天气转晴。' }, { q: '我国冬季的寒潮、北方夏季的暴雨，和哪一种锋有关？', a: '都和冷锋有关。寒潮是强冷空气迅速南下，它的前缘就是一条冷锋；北方夏季的暴雨，也多是冷锋带来的。' }] } },
      { name: '暖锋过境', desc: '暖空气沿锋面缓缓爬升：锋前连续性降水，过后气温升、气压降', title: '暖锋与天气', p: { kind: 'warm', qs: [{ q: '暖锋的雨区在锋前还是锋后？降水有什么特点？', a: '在锋前。暖空气沿着锋面缓缓爬升，形成的云层范围宽，多是连续性降水，持续的时间比较长。' }, { q: '对比冷锋和暖锋：过境以后，气温和气压各怎么变？', a: '冷锋过境后气温下降、气压升高；暖锋过境后气温上升、气压下降。两种锋过境以后，天气都转晴。' }] } },
      { name: '准静止锋', desc: '冷暖气团势均力敌，锋面来回摆动：阴雨连绵好几天', title: '准静止锋与天气', p: { kind: 'still', qs: [{ q: '准静止锋为什么会带来连续多日的阴雨？', a: '冷暖气团势均力敌，锋面来回摆动、移动得很慢；暖空气沿着锋面不断爬升，同一个地方就连着下雨。' }, { q: '举两个我国受准静止锋影响的例子。', a: '夏初长江中下游地区的梅雨（江淮准静止锋）；冬半年贵阳多阴雨冷湿天气，而锋线另一侧的昆明晴朗温暖（昆明准静止锋）。' }] } }
    ],
    norm: function (p) { return { kind: KIND[p.kind] ? p.kind : 'cold', town: CW.str(p.town, 8).trim() || '城镇', qs: CW.arr(p.qs).slice(0, 8) }; },
    mount: function (host, p, env) {
      var st = { kind: p.kind, u: 0, view: 'side', play: false, flow: true, cloud: true, T: 0, stage: -1 };
      var L = CW.lab(host, { left: 0, right: 430 }), pM = CW.panel(L.mid, ''); pM.parentNode.style.padding = '12px'; CW.qaBar(L.mid, p.qs);
      var W = pM.clientWidth || 1040, HH = pM.clientHeight || 640, H = HH - 104, cv = CW.canvas(pM, W, H, env), K = KIND[st.kind];
      cv.el.style.borderRadius = '14px';
      var tl = el('div', 'cw-fr-tl', '<button type="button" class="cw-btn pri cw-fr-play"></button><div class="cw-fr-tr"><div class="cw-slider cw-fr-sl"><input type="range" min="0" max="1000" step="1" value="0" aria-label="时间"></div><div class="cw-fr-st"></div></div>', pM);
      var bPlay = tl.querySelector('.cw-fr-play'), rg = tl.querySelector('input'), stBox = tl.querySelector('.cw-fr-st');
      /* 右边：哪种锋、看哪张图、城镇观测、这一步在发生什么 */
      var top = el('div', 'cw-fr-top', '', L.right);
      var kSeg = CW.seg(top, [['cold', '冷锋'], ['warm', '暖锋'], ['still', '准静止锋']], st.kind, function (v) { st.kind = v; K = KIND[v]; st.u = 0; st.stage = -1; st.play = false; chart(); stages(); sync(); }, 'dark');
      var pO = CW.panel(L.right, E(p.town) + '的观测 <small>示意数据</small>');
      var rd = el('div', 'cw-fr-rd', '<div data-k="t"><span>气温</span><b></b><i></i></div><div data-k="p"><span>气压</span><b></b><i></i></div><div data-k="w"><span>风</span><b></b></div><div data-k="x" class="wide"><span>天气</span><b></b></div>', pO);
      var cvC = CW.canvas(pO, 386, 118, env); cvC.el.className += ' cw-fr-chart';
      var pS = CW.panel(L.right, '', 'cw-fill'), sT = el('div', 'cw-fr-now', '', pS);
      var opt = el('div', 'cw-fr-opt', '', L.right);
      CW.seg(opt, [['side', '剖面'], ['top', '俯视']], 'side', function (v) { st.view = v; cv.paint(); });
      CW.check(opt, '气流', true, function (v) { st.flow = v; cv.paint(); });
      CW.check(opt, '云和雨', true, function (v) { st.cloud = v; cv.paint(); });

      function xf() { return K.xf(st.u) * W; }
      function obs(u) { return K.obs(K.xf(u) - XT, u); }
      function stageAt(u) { var k = 0; K.stages.forEach(function (s, i) { if (u >= s[0] - 0.0005) k = i; }); return k; }
      function stages() { stBox.innerHTML = K.stages.map(function (s, i) { return '<button type="button" data-i="' + i + '" style="left:' + (s[0] * 100) + '%">' + E(s[1]) + '</button>'; }).join(''); }
      /* 气温、气压随时间变化的小图：两条线各按自己的高低画，只看趋势 */
      var series = null;
      function chart() {
        var a = [], i, o, t0 = 1e9, t1 = -1e9, p0 = 1e9, p1 = -1e9;
        for (i = 0; i <= 100; i++) { o = obs(i / 100); a.push(o); t0 = Math.min(t0, o.t); t1 = Math.max(t1, o.t); p0 = Math.min(p0, o.p); p1 = Math.max(p1, o.p); }
        if (t1 - t0 < 4) { var tm = (t0 + t1) / 2; t0 = tm - 2; t1 = tm + 2; } if (p1 - p0 < 6) { var pm = (p0 + p1) / 2; p0 = pm - 3; p1 = pm + 3; }
        series = { a: a, t0: t0, t1: t1, p0: p0, p1: p1 };
      }
      cvC.draw = function (g, w, h) {
        if (!series) return;
        var x0 = 8, x1 = w - 8, y0 = 26, y1 = h - 10, i;
        g.fillStyle = '#fafaf9'; CW.G.rr(g, 0, 0, w, h, 12); g.fill();
        g.font = '600 14px ' + CW.FONT; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = RED; g.fillText('— 气温', 12, 14); g.fillStyle = BLUE; g.fillText('— 气压', 78, 14);
        g.textAlign = 'right'; g.fillStyle = '#a3a3a0'; g.fillText('时间 →', w - 12, 14);
        function line(key, lo, hi, col) { g.beginPath(); for (i = 0; i <= 100; i++) { var x = x0 + (x1 - x0) * i / 100, y = y1 - (y1 - y0) * (series.a[i][key] - lo) / (hi - lo); if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.strokeStyle = col; g.lineWidth = 2.6; g.lineJoin = 'round'; g.stroke(); }
        line('p', series.p0, series.p1, BLUE); line('t', series.t0, series.t1, RED);
        var cx = x0 + (x1 - x0) * st.u, o = obs(st.u);
        g.strokeStyle = '#171717'; g.lineWidth = 1.5; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(cx, y0 - 4); g.lineTo(cx, y1 + 4); g.stroke(); g.setLineDash([]);
        [['t', series.t0, series.t1, RED], ['p', series.p0, series.p1, BLUE]].forEach(function (q) { var y = y1 - (y1 - y0) * (o[q[0]] - q[1]) / (q[2] - q[1]); g.beginPath(); g.arc(cx, y, 5, 0, 6.2832); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = q[3]; g.lineWidth = 2.6; g.stroke(); });
      };
      function arrow(o) { return o > 0.04 ? '<em class="up">↑</em>' : o < -0.04 ? '<em class="dn">↓</em>' : ''; }
      function sync() {
        var o = obs(st.u), o2 = obs(Math.min(1, st.u + 0.02)), o1 = obs(Math.max(0, st.u - 0.02)), k = stageAt(st.u);
        rd.querySelector('[data-k=t] b').innerHTML = o.t.toFixed(1) + '<small> ℃</small>'; rd.querySelector('[data-k=t] i').innerHTML = arrow(o2.t - o1.t);
        rd.querySelector('[data-k=p] b').innerHTML = Math.round(o.p) + '<small> hPa</small>'; rd.querySelector('[data-k=p] i').innerHTML = arrow((o2.p - o1.p) / 4);
        rd.querySelector('[data-k=w] b').innerHTML = E(o.wd) + '<small> ' + o.wf + ' 级</small>';
        rd.querySelector('[data-k=x] b').textContent = o.wx;
        if (k !== st.stage) { st.stage = k; sT.innerHTML = '<div class="cw-fr-n"><i>' + (k + 1) + '</i><b>' + E(K.stages[k][1]) + '</b><span>' + E(K.name) + ' · ' + E(K.move) + '</span></div><p>' + rich(K.stages[k][2]) + '</p>'; Array.prototype.forEach.call(stBox.children, function (b, i) { b.classList.toggle('on', i === k); b.classList.toggle('done', i < k); }); }
        rg.value = Math.round(st.u * 1000); rg.style.setProperty('--k', (st.u * 100) + '%');
        bPlay.innerHTML = (st.play ? CW.ICO.pause + '<span>暂停</span>' : CW.ICO.play + '<span>' + (st.u >= 0.999 ? '再放一遍' : '播放') + '</span>');
        cvC.paint(); cv.paint();
      }

      /* ---------- 画：剖面 ---------- */
      function surf(x, f, gy) { var d = (K.side < 0 ? f - x : x - f) / W; return d <= 0 ? 0 : (gy - 46) * K.Hk * (1 - Math.exp(-d / K.L)); }
      function cloud(g, x, y, w, h, dark, seed) {
        var R = rng(seed), n = Math.max(4, Math.round(w / 46)), i, gr = g.createLinearGradient(0, y - h, 0, y);
        gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, dark > 0.6 ? '#7f8a9d' : dark > 0.3 ? '#aab3c2' : '#dfe5ee');
        g.fillStyle = gr; g.beginPath();
        for (i = 0; i < n; i++) { var cx = x + w * (i + 0.5) / n, r = h * (0.42 + 0.3 * R()) * (0.75 + 0.5 * Math.sin((i + 0.5) / n * Math.PI)); g.moveTo(cx + r, y - r * 0.55); g.arc(cx, y - r * 0.55, r, 0, 6.2832); }
        g.rect(x + h * 0.2, y - h * 0.42, w - h * 0.4, h * 0.42); g.fill();
      }
      function rain(g, xa, xb, top, gy, amt, lean) {
        if (xb <= xa || amt <= 0) return;
        var n = Math.round((xb - xa) / 13 * (0.5 + amt)), R = rng(77), i;
        g.save(); g.beginPath(); g.rect(xa - 30, 0, xb - xa + 60, gy); g.clip(); g.strokeStyle = 'rgba(47,111,224,' + (0.34 + 0.3 * amt) + ')'; g.lineWidth = 1.6 + amt; g.lineCap = 'round'; g.beginPath();
        for (i = 0; i < n; i++) {
          var x = xa + (xb - xa) * R(), t0 = typeof top === 'function' ? top(x) : top, len = 13 + 12 * amt, span = Math.max(20, gy - t0), y = t0 + ((R() * span + st.T * (210 + 150 * amt)) % span);
          g.moveTo(x + lean * (y - t0) * 0.16, y); g.lineTo(x + lean * (y - t0 + len) * 0.16, Math.min(gy, y + len));
        }
        g.stroke(); g.restore();
      }
      function flow(g, pts, col, wide) {
        var i; g.save(); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = wide || 5; g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([16, 12]); g.lineDashOffset = -st.T * 46; g.globalAlpha = 0.9;
        g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (i = 1; i < pts.length - 1; i++) { var mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2; g.quadraticCurveTo(pts[i][0], pts[i][1], mx, my); } g.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]); g.stroke(); g.setLineDash([]);
        var a = pts[pts.length - 2], b = pts[pts.length - 1], an = Math.atan2(b[1] - a[1], b[0] - a[0]), s = (wide || 5) * 2.6;
        g.beginPath(); g.moveTo(b[0] + Math.cos(an) * s, b[1] + Math.sin(an) * s); g.lineTo(b[0] + Math.cos(an + 2.5) * s, b[1] + Math.sin(an + 2.5) * s); g.lineTo(b[0] + Math.cos(an - 2.5) * s, b[1] + Math.sin(an - 2.5) * s); g.closePath(); g.fill(); g.restore();
      }
      function pill(g, text, x, y, col, bg) { g.font = '700 17px ' + CW.FONT; var w = g.measureText(text).width + 22; x = CW.clamp(x, w / 2 + 6, W - w / 2 - 6); g.fillStyle = bg || '#fff'; CW.G.rr(g, x - w / 2, y - 15, w, 30, 15); g.fill(); g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y + 1); }
      function mass(g, text, x, y, col) { if (x < 70 || x > W - 70) return; g.font = '800 30px ' + CW.FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = col; g.globalAlpha = 0.78; g.fillText(text, x, y); g.globalAlpha = 1; }
      function town(g, x, gy) {
        g.fillStyle = '#3f4a5c'; [[-34, 22, 20], [-12, 30, 24], [14, 20, 18], [34, 26, 16]].forEach(function (b) { g.fillRect(x + b[0] - b[2] / 2, gy - b[1], b[2], b[1]); g.beginPath(); g.moveTo(x + b[0] - b[2] / 2 - 3, gy - b[1]); g.lineTo(x + b[0], gy - b[1] - 11); g.lineTo(x + b[0] + b[2] / 2 + 3, gy - b[1]); g.closePath(); g.fill(); });
        g.fillStyle = '#ffd97a'; [[-36, 14], [-14, 20], [-8, 12], [12, 12], [32, 16]].forEach(function (q) { g.fillRect(x + q[0], gy - q[1], 5, 5); });
        pill(g, p.town, x, gy + 26, '#171717');
      }
      function drawSide(g) {
        var gy = H - 58, f = xf(), x, i, cs = K.side, sky = g.createLinearGradient(0, 0, 0, gy);
        sky.addColorStop(0, '#d9e9ff'); sky.addColorStop(1, '#f5f9ff'); g.fillStyle = sky; g.fillRect(0, 0, W, gy);
        /* 暖气团：整片天先铺一层暖色；冷气团：锋面底下那一块盖成冷色 */
        var wm = g.createLinearGradient(0, 0, 0, gy); wm.addColorStop(0, 'rgba(255,196,150,.16)'); wm.addColorStop(1, 'rgba(255,150,110,.36)'); g.fillStyle = wm; g.fillRect(0, 0, W, gy);
        var a = cs < 0 ? -20 : f, b = cs < 0 ? f : W + 20, cd = g.createLinearGradient(0, 0, 0, gy); cd.addColorStop(0, '#e3eeff'); cd.addColorStop(1, '#c6dcff');
        g.beginPath(); g.moveTo(a, gy); for (x = a; x <= b; x += 8) g.lineTo(x, gy - surf(x, f, gy)); g.lineTo(b, gy - surf(b, f, gy)); g.lineTo(b, gy); g.closePath(); g.fillStyle = cd; g.fill();
        /* 锋面 */
        g.beginPath(); for (x = a, i = 0; x <= b; x += 8, i++) { var y = gy - surf(x, f, gy); if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.lineTo(b, gy - surf(b, f, gy));
        g.lineWidth = 6; g.lineJoin = 'round'; g.strokeStyle = st.kind === 'still' ? RED : K.col; g.stroke();
        if (st.kind === 'still') { g.setLineDash([22, 22]); g.strokeStyle = BLUE; g.stroke(); g.setLineDash([]); }
        mass(g, '冷气团', cs < 0 ? Math.min(f - W * 0.26, W * 0.44) : Math.max(f + W * 0.42, W * 0.6), gy - 82, '#1f55b8');
        mass(g, '暖气团', cs < 0 ? Math.max(f + W * 0.24, W * 0.34) : Math.min(f - W * 0.2, W * 0.46), gy - 104, '#c4442f');
        if (st.cloud) {
          if (st.kind === 'cold') {
            /* 积雨云：贴着陡峭的锋面往上长，越靠近锋线越高，顶上铺开成云砧 */
            var base = function (xx) { return Math.min(gy * 0.6, gy - surf(xx, f, gy) - 6); }, by = base(f - W * 0.085);
            cloud(g, f - W * 0.27, gy * 0.13, W * 0.34, gy * 0.07, 0.1, 17);
            cloud(g, f - W * 0.15, by - gy * 0.3, W * 0.15, gy * 0.16, 0.2, 13); cloud(g, f - W * 0.17, by - gy * 0.15, W * 0.19, gy * 0.18, 0.5, 9);
            for (i = 0; i < 4; i++) { var kx = f - W * (0.25 - 0.062 * i); cloud(g, kx, base(kx + W * 0.045), W * 0.105, gy * (0.12 + 0.025 * i), 0.9, 5 + i); }
            cloud(g, f + W * 0.2, gy * 0.24, W * 0.1, gy * 0.05, 0, 21); cloud(g, f + W * 0.42, gy * 0.33, W * 0.09, gy * 0.045, 0, 23);
            rain(g, f + K.rain[0] * W, f + K.rain[1] * W, base, gy, 1, -1);
          } else if (st.kind === 'warm') {
            var low = function (xx) { return Math.min(gy - 78, gy - surf(xx, f, gy) - 8); };
            for (i = 0; i < 4; i++) { var cx = f + W * (0.01 + 0.08 * i); cloud(g, cx, low(cx + W * 0.04), W * 0.1, gy * (0.2 - 0.02 * i), 0.8 - 0.12 * i, 31 + i); }
            for (i = 0; i < 3; i++) { var ax = f + W * (0.34 + 0.085 * i); cloud(g, ax, gy - surf(ax + W * 0.04, f, gy) - 14, W * 0.1, gy * 0.07, 0.25, 41 + i); }
            g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 3.5; g.lineCap = 'round'; for (i = 0; i < 5; i++) { var qx = f + W * (0.62 + 0.07 * i), qy = gy * (0.13 + 0.03 * (i % 2)); g.beginPath(); g.moveTo(qx, qy); g.quadraticCurveTo(qx + W * 0.03, qy - 12, qx + W * 0.06, qy - 4); g.stroke(); }
            rain(g, f + K.rain[0] * W, f + K.rain[1] * W, low, gy, 0.6, 0.4);
          } else {
            var lo2 = function (xx) { return Math.min(gy - 78, gy - surf(xx, f, gy) - 8); };
            for (i = 0; i < 6; i++) { var bx = f - W * (0.5 - 0.08 * i); cloud(g, bx, lo2(bx + W * 0.04), W * 0.1, gy * 0.11, 0.55, 51 + i); }
            cloud(g, f + W * 0.16, gy * 0.26, W * 0.08, gy * 0.04, 0, 61);
            rain(g, f + K.rain[0] * W, f + K.rain[1] * W, lo2, gy, obs(st.u).rain, -0.3);
          }
        }
        if (st.flow) {
          var hs = (gy - 46) * K.Hk;
          if (st.kind === 'cold') { flow(g, [[f - W * 0.34, gy - 24], [f - W * 0.2, gy - 24], [f - W * 0.06, gy - 24]], BLUE, 6); flow(g, [[f + W * 0.2, gy - 34], [f + W * 0.07, gy - 40], [f + W * 0.015, gy - hs * 0.42], [f - W * 0.03, gy - hs * 0.9]], RED, 6); }
          else if (st.kind === 'warm') { flow(g, [[f - W * 0.3, gy - 30], [f - W * 0.1, gy - 34], [f + W * 0.12, gy - surf(f + W * 0.12, f, gy) - 24], [f + W * 0.36, gy - surf(f + W * 0.36, f, gy) - 26]], RED, 6); flow(g, [[f + W * 0.12, gy - 20], [f + W * 0.24, gy - 20], [f + W * 0.36, gy - 20]], BLUE, 5); }
          else { flow(g, [[f + W * 0.22, gy - 30], [f + W * 0.06, gy - 34], [f - W * 0.14, gy - surf(f - W * 0.14, f, gy) - 22], [f - W * 0.36, gy - surf(f - W * 0.36, f, gy) - 24]], RED, 5); flow(g, [[f - W * 0.3, gy - 20], [f - W * 0.2, gy - 20], [f - W * 0.1, gy - 20]], BLUE, 4); }
        }
        /* 地面、城镇、锋在地面上的位置 */
        var gd = g.createLinearGradient(0, gy, 0, H); gd.addColorStop(0, '#b9d59a'); gd.addColorStop(1, '#a3c383'); g.fillStyle = gd; g.fillRect(0, gy, W, H - gy); g.fillStyle = '#8fb26f'; g.fillRect(0, gy, W, 4);
        g.fillStyle = '#5f8a4b'; [0.06, 0.13, 0.27, 0.4, 0.49, 0.78, 0.86, 0.95].forEach(function (q, k) { var tx = q * W, th = 12 + (k % 3) * 4; g.beginPath(); g.moveTo(tx - 7, gy); g.lineTo(tx, gy - th); g.lineTo(tx + 7, gy); g.closePath(); g.fill(); });
        town(g, XT * W, gy);
        if (f > -40 && f < W + 40) { g.fillStyle = st.kind === 'still' ? PUR : K.col; g.beginPath(); g.arc(f, gy, 7, 0, 6.2832); g.fill(); var near = Math.abs(f - XT * W) < 96; pill(g, K.name + (st.kind === 'still' ? ' ↔' : ' →'), near ? XT * W + (f < XT * W ? -96 : 96) : f, gy + 26, '#fff', st.kind === 'still' ? PUR : K.col); }
        g.font = '500 15px ' + CW.FONT; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillStyle = '#7d8a9c'; g.fillText('剖面示意图 · 水平和垂直方向不按比例', W - 14, 18);
      }
      /* ---------- 画：俯视 ---------- */
      function drawTop(g) {
        var f = xf(), y, i, j, cs = K.side;
        function fx(yy) { return f + (st.kind === 'still' ? 0.012 : 0.045) * W * Math.cos((yy / H - 0.5) * Math.PI) * (st.kind === 'still' ? Math.sin(st.u * 15.7) : 1); }
        function side(left, col) { g.beginPath(); g.moveTo(left ? 0 : W, 0); for (y = 0; y <= H; y += 10) g.lineTo(fx(y), y); g.lineTo(fx(H), H); g.lineTo(left ? 0 : W, H); g.closePath(); g.fillStyle = col; g.fill(); }
        g.fillStyle = '#f4f6f9'; g.fillRect(0, 0, W, H);
        side(cs < 0, '#d9e7ff'); side(cs > 0, '#ffe6d6');
        g.strokeStyle = 'rgba(0,0,0,.05)'; g.lineWidth = 1; g.beginPath(); for (i = 60; i < W; i += 60) { g.moveTo(i, 0); g.lineTo(i, H); } for (j = 60; j < H; j += 60) { g.moveTo(0, j); g.lineTo(W, j); } g.stroke();
        if (st.cloud) {
          var ra = K.rain[0] * W, rb = K.rain[1] * W, R = rng(91), amt = obs(st.u).rain || 0.5;
          g.beginPath(); for (y = 0; y <= H; y += 10) g.lineTo(fx(y) + ra, y); for (y = H; y >= 0; y -= 10) g.lineTo(fx(y) + rb, y); g.closePath(); g.fillStyle = 'rgba(47,111,224,.2)'; g.fill();
          g.save(); g.clip(); g.fillStyle = 'rgba(47,111,224,.5)'; for (i = 0; i < 150; i++) { var px = f + ra - 40 + (rb - ra + 80) * R(), py = (R() * H + st.T * 90) % H; g.fillRect(px, py, 2.2, 8); } g.restore();
          var lx = fx(H * 0.16) + (ra + rb) / 2; if (lx > 50 && lx < W - 50) pill(g, '雨区', lx, H * 0.16, BLUE);
        }
        if (st.flow) {
          /* 风：冷锋前西南风、锋后西北风；暖锋前东南风、锋后西南风；准静止锋两侧的风差不多顺着锋线、方向相反 */
          var wl = st.kind === 'cold' ? [0.6, 0.55, BLUE] : st.kind === 'warm' ? [0.7, -0.6, RED] : [-0.35, 0.85, BLUE], wr = st.kind === 'cold' ? [0.7, -0.6, RED] : st.kind === 'warm' ? [-0.6, -0.6, BLUE] : [0.4, -0.85, RED];
          for (i = 0; i < 9; i++) for (j = 0; j < 5; j++) {
            var ax = (i + 0.5) / 9 * W, ay = (j + 0.5) / 5 * H, left = ax < fx(ay), q = left ? wl : wr, ph = ((st.T * 0.5 + i * 0.13 + j * 0.21) % 1), len = 34;
            if (Math.abs(ax - fx(ay)) < 26 || (Math.abs(ax - XT * W) < 70 && Math.abs(ay - H * 0.55) < 44)) continue;
            var sx = ax + q[0] * len * (ph - 0.5), sy = ay + q[1] * len * (ph - 0.5), an = Math.atan2(q[1], q[0]);
            g.save(); g.globalAlpha = 0.25 + 0.55 * Math.sin(ph * Math.PI); g.strokeStyle = q[2]; g.fillStyle = q[2]; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(sx - Math.cos(an) * 13, sy - Math.sin(an) * 13); g.lineTo(sx + Math.cos(an) * 9, sy + Math.sin(an) * 9); g.stroke();
            g.beginPath(); g.moveTo(sx + Math.cos(an) * 17, sy + Math.sin(an) * 17); g.lineTo(sx + Math.cos(an + 2.5) * 9, sy + Math.sin(an + 2.5) * 9); g.lineTo(sx + Math.cos(an - 2.5) * 9, sy + Math.sin(an - 2.5) * 9); g.closePath(); g.fill(); g.restore();
          }
        }
        /* 锋线和它的符号：冷锋是蓝线加三角，暖锋是红线加半圆，都画在前进方向那一侧；准静止锋两种交替、分在两侧 */
        g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath(); for (y = -10; y <= H + 10; y += 10) { if (y > -10) g.lineTo(fx(y), y); else g.moveTo(fx(y), y); } g.strokeStyle = st.kind === 'still' ? PUR : K.col; g.stroke();
        for (y = 34, i = 0; y < H - 10; y += 62, i++) {
          var x0 = fx(y), tri = st.kind === 'cold' || (st.kind === 'still' && i % 2 === 0), dir = st.kind === 'still' ? (tri ? 1 : -1) : 1;
          g.fillStyle = tri ? BLUE : RED; g.beginPath();
          if (tri) { g.moveTo(x0, y - 13); g.lineTo(x0 + dir * 21, y); g.lineTo(x0, y + 13); g.closePath(); } else g.arc(x0, y, 13, dir > 0 ? -Math.PI / 2 : Math.PI / 2, dir > 0 ? Math.PI / 2 : -Math.PI / 2);
          g.fill();
        }
        mass(g, '冷气团', cs < 0 ? Math.min(f - W * 0.22, W * 0.46) : Math.max(f + W * 0.26, W * 0.6), H * 0.86, '#1f55b8'); mass(g, '暖气团', cs < 0 ? Math.max(f + W * 0.2, W * 0.3) : Math.min(f - W * 0.2, W * 0.5), H * 0.86, '#c4442f');
        /* 城镇，和「沿这条线切开」的剖面线 */
        var ty = H * 0.55, tx = XT * W;
        g.setLineDash([10, 8]); g.strokeStyle = 'rgba(23,23,23,.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(18, ty); g.lineTo(W - 18, ty); g.stroke(); g.setLineDash([]);
        g.font = '500 15px ' + CW.FONT; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#5c6470'; g.fillText('沿这条线切开，就是「剖面」那张图', 22, ty - 16);
        g.beginPath(); g.arc(tx, ty, 11, 0, 6.2832); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#171717'; g.stroke(); g.beginPath(); g.arc(tx, ty, 4, 0, 6.2832); g.fillStyle = '#171717'; g.fill(); pill(g, p.town, tx, ty + 32, '#171717');
        if (f > 40 && f < W - 40) pill(g, K.name + (st.kind === 'still' ? ' ↔ 来回摆动' : ' → 移动方向'), fx(H * 0.3) + (st.kind === 'still' ? 0 : 96), H * 0.3, '#fff', st.kind === 'still' ? PUR : K.col);
        g.font = '700 17px ' + CW.FONT; g.textAlign = 'center'; g.fillStyle = '#5c6470'; g.fillText('北', W - 34, 22); g.beginPath(); g.moveTo(W - 34, 34); g.lineTo(W - 41, 54); g.lineTo(W - 34, 49); g.lineTo(W - 27, 54); g.closePath(); g.fill();
        g.font = '500 15px ' + CW.FONT; g.textAlign = 'left'; g.fillStyle = '#7d8a9c'; g.fillText('俯视示意图 · 以北半球中纬度为例，不是地图', 16, 18);
      }
      cv.draw = function (g) { g.save(); CW.G.rr(g, 0, 0, W, H, 14); g.clip(); if (st.view === 'side') drawSide(g); else drawTop(g); g.restore(); };

      CW.on(env, rg, 'input', function () { st.play = false; st.u = +rg.value / 1000; sync(); });
      CW.on(env, tl, 'click', function (e) {
        if (e.target.closest('.cw-fr-play')) { if (st.u >= 0.999) st.u = 0; st.play = !st.play; sync(); return; }
        var b = e.target.closest('.cw-fr-st button'); if (b) { st.play = false; st.u = Math.min(1, K.stages[+b.getAttribute('data-i')][0] + 0.02); sync(); }
      });
      chart(); stages(); sync();
      if (env.thumb) { st.u = st.kind === 'still' ? 0.3 : st.kind === 'warm' ? 0.4 : 0.5; sync(); return; }
      CW.loop(env, function (dt) {
        st.T += dt;
        if (st.play) { st.u += dt / (st.kind === 'still' ? 26 : 20); if (st.u >= 1) { st.u = 1; st.play = false; } sync(); }
        else cv.paint();
      }, true);
    }
  });

  CW.css = CW.css.concat([
    '.cw-fr-tl{display:flex;gap:16px;align-items:flex-start;padding:14px 4px 0;height:104px}.cw-fr-tl .cw-fr-play{flex:none;min-width:132px;justify-content:center;margin-top:2px}.cw-fr-tr{flex:1;min-width:0;position:relative;padding:8px 6px 0}',
    '.cw-fr-sl{padding:0;margin:0}.cw-fr-sl input{width:100%;display:block}',
    '.cw-fr-st{position:relative;height:44px;margin-top:14px}.cw-stage .cw-fr-st button{position:absolute;top:0;transform:translateX(-10px);padding:5px 13px;border-radius:999px;background:#f1f1ef;font-size:16.5px;font-weight:600;color:#7a7a77;white-space:nowrap}',
    '.cw-fr-st button::before{content:"";position:absolute;left:9px;top:-9px;width:2px;height:8px;border-radius:1px;background:#c9c9c6}',
    '.cw-stage .cw-fr-st button.done{color:#171717}.cw-fr-st button.done::before,.cw-fr-st button.on::before{background:#171717}.cw-stage .cw-fr-st button.on{background:#171717;color:#fff}',
    '.cw-fr-top{display:flex}.cw-fr-top .cw-seg{flex:1}.cw-fr-top .cw-seg button{flex:1}',
    '.cw-ptitle small{font-weight:500;color:#a3a3a0;font-size:14px;margin-left:8px}',
    '.cw-fr-rd{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px}.cw-fr-rd>div{position:relative;background:#f6f6f5;border-radius:14px;padding:9px 12px 10px}.cw-fr-rd>div.wide{grid-column:1/-1;display:flex;align-items:baseline;gap:12px}',
    '.cw-fr-rd span{display:block;font-size:14.5px;color:#7a7a77}.cw-fr-rd b{display:block;font-size:25px;font-weight:800;line-height:1.25;font-variant-numeric:tabular-nums;white-space:nowrap}.cw-fr-rd b small{font-size:14px;font-weight:600;color:#7a7a77}.cw-fr-rd .wide b{font-size:21px;white-space:normal}',
    '.cw-fr-rd i{position:absolute;right:9px;top:7px;font-style:normal}.cw-fr-rd em{font-style:normal;font-weight:800;font-size:18px}.cw-fr-rd em.up{color:#e5483b}.cw-fr-rd em.dn{color:#2f6fe0}',
    '.cw-fr-chart{display:block;margin-top:10px}',
    '.cw-fr-n{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.cw-fr-n i{flex:none;width:30px;height:30px;border-radius:50%;background:#171717;color:#fff;font-style:normal;font-weight:700;font-size:16px;display:grid;place-items:center}.cw-fr-n b{font-size:24px}.cw-fr-n span{font-size:15px;color:#7a7a77;flex-basis:100%;margin-top:-2px}',
    '.cw-fr-now p{margin:8px 0 0;font-size:19.5px;line-height:1.65;color:#333}.cw-fr-now p b{color:#171717;background:linear-gradient(transparent 62%,#ffe9a8 62%)}',
    '.cw-fr-opt{display:flex;align-items:center;gap:14px;flex-wrap:wrap}'
  ]);
});
CW_PARTS.push(function (CW) {
  var E = CW.esc, el = CW.el, each = function (l, f) { Array.prototype.forEach.call(l, f); };
  var QF = { k: 'qs', l: '引导问题', t: 'list', row: 'q', add: '加一个问题', of: [{ k: 'q', l: '问题', t: 'area', rows: 2 }, { k: 'a', l: '参考答案', t: 'area', rows: 2 }] };

  /* ---------- 历史：时间轴 ---------- */
  function yearOf(s) { s = CW.str(s); var m = s.match(/(\d{1,4})/); if (!m) return null; var y = +m[1]; return /前|BC|bc|-\s*\d/.test(s.slice(0, m.index + 1)) ? -y : y; }
  CW.def('timeline', {
    name: '时间轴', sub: ['历史', '通用'], ico: '轴', desc: '大事按年代排在一条轴上，逐个讲；还能打乱了让学生「排一排」',
    imgStyle: '历史场景示意插画，厚涂风格，庄重，不要画地图、疆域和边界线，画面里不要出现任何文字', imgSize: '4:3',
    ai: '{"events":[{"y":"1840","t":"事件名称","d":"两三句话：起因、经过或影响","era":"所属时期（选填，如：晚清）","imgPrompt":"场景画面描述（选填；不要写地图、疆域图）"}],"qs":[{"q":"问题","a":"参考答案"}]}（6–14 个事件，按时间先后；公元前写成 "前221"；年代、史实必须和教材一致，拿不准的不写）',
    fields: [{ k: 'events', l: '事件', t: 'list', row: 't', add: '加一个事件', max: 30, of: [{ k: 'y', l: '时间', t: 'text', ph: '如 1840；公元前写 前221' }, { k: 't', l: '事件', t: 'text' }, { k: 'd', l: '说明', t: 'area', rows: 3 }, { k: 'era', l: '时期（选填）', t: 'text' }, { k: 'img', l: '图片（地图请上传教材上的图）', t: 'img', alt: function (o) { return o.t; } }, { k: 'imgPrompt', l: '画面描述（给图像模型；不能画地图）', t: 'area', rows: 2 }] }, QF],
    presets: [
      { name: '中国近代史大事', sub: ['历史'], desc: '1840—1949，十三件大事', title: '中国近代史大事年表', p: { events: [
        { y: '1840', t: '鸦片战争爆发', d: '英国以虎门销烟为借口发动侵略战争。1842 年清政府被迫签订中英《南京条约》，中国开始沦为半殖民地半封建社会。', era: '晚清' },
        { y: '1851', t: '金田起义', d: '洪秀全在广西桂平金田村发动起义，建号太平天国，太平天国运动开始。', era: '晚清' },
        { y: '1856', t: '第二次鸦片战争', d: '英法为进一步打开中国市场发动战争。1860 年英法联军攻入北京，火烧圆明园。', era: '晚清' },
        { y: '1861', t: '洋务运动开始', d: '19 世纪 60 年代到 90 年代，洋务派以「自强」「求富」为口号，创办近代军事工业和民用工业。', era: '晚清' },
        { y: '1894', t: '甲午中日战争', d: '1895 年清政府被迫签订《马关条约》，大大加深了中国的半殖民地化程度。', era: '晚清' },
        { y: '1898', t: '戊戌变法', d: '光绪帝颁布「明定国是」诏书，实行变法。变法历时 103 天，史称「百日维新」。', era: '晚清' },
        { y: '1900', t: '八国联军侵华', d: '1901 年清政府被迫签订《辛丑条约》，清政府完全成为帝国主义统治中国的工具。', era: '晚清' },
        { y: '1911', t: '辛亥革命', d: '武昌起义爆发。1912 年中华民国成立，结束了中国两千多年的君主专制制度。', era: '晚清' },
        { y: '1919', t: '五四运动', d: '一场彻底的反对帝国主义和封建主义的爱国运动，是中国新民主主义革命的开端。', era: '民国' },
        { y: '1921', t: '中国共产党成立', d: '中共一大在上海召开。中国共产党的成立，是开天辟地的大事变，中国革命的面貌从此焕然一新。', era: '民国' },
        { y: '1937', t: '全民族抗战开始', d: '七七事变（卢沟桥事变）爆发，全民族抗战开始。', era: '民国' },
        { y: '1945', t: '抗日战争胜利', d: '8 月 15 日，日本宣布无条件投降。抗日战争是近代以来中国人民反抗外来侵略取得的第一次完全胜利。', era: '民国' },
        { y: '1949', t: '中华人民共和国成立', d: '10 月 1 日，开国大典在北京举行，中国历史从此进入一个新的时代。', era: '民国' }],
        qs: [{ q: '中国近代史的开端是哪一件事？为什么？', a: '1840 年的鸦片战争。战后签订《南京条约》，中国的主权和领土完整遭到破坏，开始从封建社会逐步沦为半殖民地半封建社会。' }, { q: '从洋务运动、戊戌变法到辛亥革命，中国人向西方学习的内容有什么变化？', a: '从学习技术（器物），到学习制度（君主立宪、民主共和），一步步深入。' }] } },
      { name: '朝代顺序', sub: ['历史'], desc: '从夏到清，可以拿来「排一排」', title: '中国古代的朝代更替', p: { events: [
        { y: '约前2070', t: '夏朝建立', d: '禹建立夏朝，这是我国历史上第一个王朝。', era: '夏商周' }, { y: '约前1600', t: '商朝建立', d: '汤灭夏，建立商朝。', era: '夏商周' }, { y: '前1046', t: '西周建立', d: '周武王灭商，建立周朝，定都镐京，史称西周。', era: '夏商周' }, { y: '前770', t: '东周开始', d: '周平王东迁洛邑，史称东周。东周分为春秋和战国两个时期。', era: '夏商周' },
        { y: '前221', t: '秦统一六国', d: '秦王嬴政灭六国，建立起我国历史上第一个统一的多民族的封建国家。', era: '秦汉' }, { y: '前202', t: '西汉建立', d: '刘邦建立汉朝，定都长安，史称西汉。', era: '秦汉' }, { y: '25', t: '东汉建立', d: '刘秀称帝，定都洛阳，史称东汉。', era: '秦汉' },
        { y: '220', t: '三国开始', d: '曹丕称帝，国号魏，东汉灭亡；此后蜀、吴相继建立，三国鼎立。', era: '三国两晋南北朝' },
        { y: '581', t: '隋朝建立', d: '杨坚建立隋朝；589 年隋灭陈，统一全国。', era: '隋唐' }, { y: '618', t: '唐朝建立', d: '李渊称帝，建立唐朝，定都长安。', era: '隋唐' },
        { y: '960', t: '北宋建立', d: '赵匡胤在陈桥驿发动兵变，建立宋朝，定都东京，史称北宋。', era: '宋元' }, { y: '1271', t: '元朝建立', d: '忽必烈定国号为元；1279 年元朝统一全国。', era: '宋元' },
        { y: '1368', t: '明朝建立', d: '朱元璋称帝，建立明朝，定都应天。', era: '明清' }, { y: '1644', t: '清军入关', d: '清军进入山海关，定都北京，逐步建立起对全国的统治。', era: '明清' }] } },
      { name: '中国航天大事记', sub: ['通用'], desc: '时间轴的例子：从东方红一号到中国空间站，还能打乱了「排一排」', title: '中国航天大事记', p: { events: [
        { y: '1970', t: '东方红一号', d: '4 月 24 日，我国第一颗人造地球卫星「东方红一号」发射成功。后来这一天被定为「中国航天日」。', era: '20 世纪' },
        { y: '1999', t: '神舟一号', d: '11 月，我国第一艘无人试验飞船「神舟一号」发射并成功回收。', era: '20 世纪' },
        { y: '2003', t: '神舟五号', d: '10 月，杨利伟乘「神舟五号」进入太空，我国首次载人航天飞行取得成功。', era: '2000 年代' },
        { y: '2007', t: '嫦娥一号', d: '10 月，我国第一颗探月卫星「嫦娥一号」发射升空，开始绕月探测。', era: '2000 年代' },
        { y: '2008', t: '神舟七号', d: '9 月，航天员翟志刚走出飞船，完成我国首次太空出舱活动。', era: '2000 年代' },
        { y: '2011', t: '天宫一号', d: '9 月「天宫一号」发射；11 月，「神舟八号」和它完成我国首次空间交会对接。', era: '2010 年代' },
        { y: '2013', t: '嫦娥三号', d: '12 月，「嫦娥三号」在月球表面软着陆，「玉兔号」月球车开始巡视。', era: '2010 年代' },
        { y: '2019', t: '嫦娥四号', d: '1 月，「嫦娥四号」实现人类探测器首次在月球背面软着陆。', era: '2010 年代' },
        { y: '2020', t: '北斗三号 · 嫦娥五号', d: '7 月，北斗三号全球卫星导航系统建成开通；12 月，「嫦娥五号」带着月球样品返回地球。', era: '2020 年代' },
        { y: '2021', t: '天和核心舱 · 祝融号', d: '4 月，空间站「天和」核心舱发射；5 月，「天问一号」着陆火星，「祝融号」火星车开始巡视。', era: '2020 年代' },
        { y: '2022', t: '中国空间站建成', d: '年底，中国空间站全面建成，进入长期有人驻留的阶段。', era: '2020 年代' }],
        qs: [{ q: '从第一颗人造卫星，到建成自己的空间站，中国航天用了多少年？', a: '从 1970 年到 2022 年，52 年。' }] } }
    ],
    norm: function (p) {
      var ev = CW.arr(p.events).map(function (x) { x = x || {}; var y = CW.str(x.y !== undefined ? x.y : x.year, 24).replace(/年$/, ''); return { y: y, n: yearOf(y), t: CW.str(x.t || x.title, 40), d: CW.str(x.d || x.desc, 600), era: CW.str(x.era, 16), img: CW.str(x.img), ai: !!x.ai }; }).filter(function (x) { return x.t; }).slice(0, 30);
      ev.forEach(function (x, i) { if (x.n === null) x.n = i ? ev[i - 1].n + 1 : 0; });
      ev.sort(function (a, b) { return a.n - b.n; });
      return { events: ev, qs: CW.arr(p.qs).slice(0, 8) };
    },
    mount: function (host, p, env) {
      var ev = p.events, N = ev.length; if (!N) { host.innerHTML = '<div class="cw-empty">还没有事件</div>'; return; }
      var st = { i: 0, mode: 'tell', ord: [], k: 0, miss: 0, bad: -1 }, eras = [], pos = [], TW = 1456, PAD = 40;
      var w = el('div', 'cw-tl', '<div class="cw-panel cw-tl-top"><div class="cw-tl-track"></div></div><div class="cw-tl-main"></div>', host), track = w.querySelector('.cw-tl-track'), main = w.querySelector('.cw-tl-main');
      /* 位置：按年代比例排，再保证相邻两个不挤在一起 */
      var a = ev[0].n, b = ev[N - 1].n, gap = Math.min(92, (TW - PAD * 2) / Math.max(1, N - 1)), i;
      for (i = 0; i < N; i++) pos[i] = b > a ? (ev[i].n - a) / (b - a) * (TW - PAD * 2) : 0;
      for (i = 1; i < N; i++) if (pos[i] - pos[i - 1] < gap) pos[i] = pos[i - 1] + gap;
      var kx = pos[N - 1] > 0 ? (TW - PAD * 2) / pos[N - 1] : 1; for (i = 0; i < N; i++) pos[i] = PAD + pos[i] * kx;
      ev.forEach(function (x, q) { var last = eras[eras.length - 1]; if (x.era && last && last.n === x.era) last.b = q; else if (x.era) eras.push({ n: x.era, a: q, b: q }); });
      function ui() {
        var sort = st.mode === 'sort', h = '';
        eras.forEach(function (e, q) { var x1 = e.a ? (pos[e.a - 1] + pos[e.a]) / 2 : 0, x2 = e.b < N - 1 ? (pos[e.b] + pos[e.b + 1]) / 2 : TW; h += '<div class="cw-tl-era" style="left:' + x1.toFixed(0) + 'px;width:' + (x2 - x1 - 4).toFixed(0) + 'px;background:' + CW.PAL[q % CW.PAL.length] + '">' + E(e.n) + '</div>'; });
        h += '<div class="cw-tl-line"></div>';
        ev.forEach(function (x, q) { h += '<button type="button" class="cw-tl-dot' + (!sort && q === st.i ? ' on' : '') + (sort && q >= st.k ? ' hid' : '') + (q % 2 ? ' dn' : '') + '" data-i="' + q + '" style="left:' + pos[q].toFixed(0) + 'px"><i></i><b>' + (sort && q >= st.k ? '?' : E(x.y)) + '</b><span>' + (sort && q >= st.k ? '' : E(x.t)) + '</span></button>'; });
        track.innerHTML = h;
        if (!sort) {
          var x = ev[st.i], u = x.img ? env.asset(x.img) : '';
          main.innerHTML = '<div class="cw-panel cw-tl-card' + (u ? ' pic' : '') + '"><div class="cw-tl-txt"><div class="cw-tl-y">' + E(x.y) + (/^[\d\s]+$/.test(x.y) || /前\s*\d+$/.test(x.y) ? '<small>年</small>' : '') + (x.era ? '<em>' + E(x.era) + '</em>' : '') + '</div><h2>' + E(x.t) + '</h2><div class="cw-tl-d">' + CW.rich(x.d) + '</div></div>' + (u ? '<div class="cw-tl-img"><img src="' + E(u) + '" alt="" draggable="false">' + (x.ai ? '<span class="cw-ai">示意图 · AI 生成</span>' : '') + '</div>' : '') + '</div>' +
            '<div class="cw-row cw-tl-ctl"><button type="button" class="cw-btn" data-a="prev"' + (st.i ? '' : ' disabled') + '>' + CW.ICO.prev + '<span>上一件</span></button><button type="button" class="cw-btn pri" data-a="next"' + (st.i < N - 1 ? '' : ' disabled') + '><span>下一件</span>' + CW.ICO.next + '</button><span class="cw-tl-pg">' + (st.i + 1) + ' / ' + N + '</span><span style="flex:1"></span><button type="button" class="cw-btn dark" data-a="sort">排一排：打乱了让学生排</button></div>';
          var txt = main.querySelector('.cw-tl-d'); txt.style.fontSize = (x.d.length > 150 ? 24 : x.d.length > 80 ? 28 : 32) + 'px';
        } else {
          var fin = st.k >= N;
          main.innerHTML = '<div class="cw-panel cw-tl-sort"><div class="cw-tl-sh"><b>' + (fin ? '排完了！' + (st.miss ? '点错了 ' + st.miss + ' 次' : '一次都没错') : '按时间先后，依次点下面的事件') + '</b><span>已经排好 ' + st.k + ' / ' + N + '</span></div><div class="cw-tl-cards">' + st.ord.map(function (q) { var done = q < st.k; return '<button type="button" class="cw-tl-c' + (done ? ' done' : '') + (st.bad === q ? ' bad' : '') + '" data-q="' + q + '">' + (done ? '<i>' + E(ev[q].y) + '</i>' : '') + E(ev[q].t) + '</button>'; }).join('') + '</div></div>' +
            '<div class="cw-row cw-tl-ctl"><button type="button" class="cw-btn" data-a="again">' + CW.ICO.reset + '<span>重新打乱</span></button><span style="flex:1"></span><button type="button" class="cw-btn dark" data-a="tell">回到讲解</button></div>';
        }
      }
      function shuffle() { st.ord = ev.map(function (x, q) { return q; }).sort(function () { return Math.random() - 0.5; }); st.k = 0; st.miss = 0; st.bad = -1; }
      CW.on(env, w, 'click', function (e) {
        var c = e.target.closest('.cw-tl-c'); if (c && st.mode === 'sort') { var q = +c.getAttribute('data-q'); if (q < st.k) return; if (ev[q].n === ev[st.k].n) { if (q !== st.k) { var at = st.ord.indexOf(q), at2 = st.ord.indexOf(st.k); st.ord[at] = st.k; st.ord[at2] = q; } st.k++; st.bad = -1; CW.beep(st.k >= N ? 880 : 620, 0.14); } else { st.miss++; st.bad = q; } ui(); return; }
        var d = e.target.closest('.cw-tl-dot'); if (d && st.mode === 'tell') { st.i = +d.getAttribute('data-i'); ui(); return; }
        var bt = e.target.closest('[data-a]'); if (!bt) return; var act = bt.getAttribute('data-a');
        if (act === 'prev') st.i = Math.max(0, st.i - 1); else if (act === 'next') st.i = Math.min(N - 1, st.i + 1);
        else if (act === 'sort') { st.mode = 'sort'; shuffle(); } else if (act === 'again') shuffle(); else if (act === 'tell') st.mode = 'tell';
        ui();
      });
      ui();
    }
  });

  /* ---------- 道德与法治：情景讨论 ---------- */
  CW.def('case', {
    name: '情景讨论', sub: ['道法', '通用'], ico: '议', desc: '几格情景漫画 + 讨论题 + 现场表决，最后看「教材怎么说」',
    imgStyle: '校园生活题材的四格漫画风格插画，线条简洁，色彩明快，人物表情清楚，画面里不要出现任何文字和对话框', imgSize: '4:3',
    ai: '{"panels":[{"cap":"旁白：发生了什么","who":"说话的人","say":"他说的话","imgPrompt":"这一格的画面描述"}],"qs":[{"q":"讨论题"}],"votes":["选项 1","选项 2","选项 3"],"mins":3,"view":"","src":""}（2–4 格；情景要贴近学生生活，不出现真实的人名、校名；讨论题 2–3 个，要有思辨性；view 和 src 留空——「教材怎么说」必须由老师对照教材填写，不要代写观点）',
    fields: [{ k: 'panels', l: '情景（一格一格）', t: 'list', row: 'cap', add: '加一格', max: 6, of: [{ k: 'cap', l: '旁白', t: 'area', rows: 2 }, { k: 'who', l: '谁在说', t: 'text' }, { k: 'say', l: '说的话', t: 'area', rows: 2 }, { k: 'img', l: '画面', t: 'img', alt: function (o) { return o.cap + (o.say ? '，' + o.who + '说：' + o.say : ''); } }, { k: 'imgPrompt', l: '画面描述（给图像模型）', t: 'area', rows: 2 }] },
      { k: 'qs', l: '讨论题', t: 'list', row: 'q', add: '加一个讨论题', of: [{ k: 'q', l: '讨论题', t: 'area', rows: 2 }, { k: 'a', l: '引导要点（选填）', t: 'area', rows: 2 }] }, { k: 'votes', l: '表决的选项（一行一个）', t: 'lines' }, { k: 'mins', l: '讨论时间（分钟）', t: 'num', min: 1, max: 20, step: 1 },
      { k: 'view', l: '教材怎么说（请对照教材原文填写，AI 不代写）', t: 'area', rows: 4 }, { k: 'src', l: '出处', t: 'text', ph: '如：七年级上册 第二单元 第五课' }],
    presets: [
      { name: '朋友让我传答案', sub: ['道法', '通用'], desc: '友谊和原则：帮，还是不帮？', title: '好朋友让我考试传答案，帮不帮？', p: { panels: [{ cap: '期中考试前一天，小林找到好朋友小宇。', who: '小林', say: '明天数学考试，你把答案写在纸条上传给我吧。咱俩可是最好的朋友！' }, { cap: '小宇很为难，一晚上都没睡好。', who: '小宇', say: '不帮他，会不会连朋友都做不成了？可是帮了他，这算是真的对他好吗？' }, { cap: '第二天的考场上，小林不停地朝小宇使眼色……', who: '', say: '' }], qs: [{ q: '如果你是小宇，你会怎么做？为什么？' }, { q: '「讲义气」就是无条件地帮朋友做任何事吗？' }, { q: '怎样做，既守住了原则，又不伤害友谊？', a: '可以明确拒绝作弊，同时说出自己的担心；考完以后主动帮他补习、一起复习。' }], votes: ['传给他', '不传，考完帮他补习', '告诉老师'], mins: 3, view: '友谊不能没有原则。朋友之间要讲道义、守规矩，这不等于不分是非地为朋友做任何事。朋友做错事的时候不加规劝，甚至推波助澜，反而会伤害朋友，伤害友谊。', src: '示例文字——请对照所用教材的原文修改' } },
      { name: '未成年人打赏', sub: ['道法'], desc: '用法律条文说话', title: '13 岁的小刚打赏了 5000 元，能要回来吗？', p: { panels: [{ cap: '13 岁的小刚用妈妈的手机看直播，瞒着父母，给主播打赏了 5000 元。', who: '小刚', say: '就点了几下，没想到花了这么多……' }, { cap: '妈妈发现以后，找到平台要求退款。', who: '平台客服', say: '钱是从您的账户里自愿付出去的，不能退。' }], qs: [{ q: '小刚的打赏行为有效吗？依据是什么？' }, { q: '妈妈要想把钱要回来，需要证明什么？', a: '需要证明打赏是孩子操作的、事先没有经过监护人同意，事后监护人也不追认。' }, { q: '这件事里，小刚、父母、平台各有什么责任？' }], votes: ['应该全部退', '应该退一部分', '不应该退'], mins: 4, view: '八周岁以上的未成年人为限制民事行为能力人，实施民事法律行为由其法定代理人代理或者经其法定代理人同意、追认；但是，可以独立实施纯获利益的民事法律行为或者与其年龄、智力相适应的民事法律行为。', src: '《中华人民共和国民法典》第十九条' } },
      { name: '商鞅变法：新法该不该推行', sub: ['历史'], desc: '历史情境讨论：站在当时的人的角度想一想，再表决', title: '商鞅变法：新法该不该推行？', p: { panels: [{ cap: '战国时期，各国争相变法图强。公元前 356 年，秦孝公任用商鞅主持变法。', who: '秦孝公', say: '我想让秦国强大起来，先生有什么办法？' }, { cap: '商鞅提出：奖励耕战，生产粮食布帛多的人可以免除徭役；根据军功的大小授予爵位和田宅。', who: '商鞅', say: '只要立了军功，平民也能得到爵位。' }, { cap: '新法废除了旧贵族的世袭特权，朝堂上争论不休。', who: '旧贵族', say: '祖宗传下来的规矩怎么能改！' }], qs: [{ q: '旧贵族为什么反对新法？种地的农民、打仗的士兵会怎么看？' }, { q: '商鞅变法给秦国带来了什么变化？', a: '经过商鞅变法，秦国的经济得到发展，军队的战斗力不断加强，发展成为战国后期最富强的诸侯国。' }], votes: ['支持变法', '反对变法', '说不好'], mins: 3, view: '', src: '' } }
    ],
    norm: function (p) {
      return { panels: CW.arr(p.panels).map(function (x) { x = x || {}; return { cap: CW.str(x.cap, 200), who: CW.str(x.who, 16), say: CW.str(x.say, 240), img: CW.str(x.img), ai: !!x.ai }; }).filter(function (x) { return x.cap || x.say || x.img; }).slice(0, 6),
        qs: CW.arr(p.qs).map(function (x) { return typeof x === 'string' ? { q: x, a: '' } : { q: CW.str(x && x.q, 300), a: CW.str(x && x.a, 400) }; }).filter(function (x) { return x.q; }).slice(0, 6), votes: CW.lines(p.votes).slice(0, 5), mins: CW.num(p.mins, 3, 1, 20), view: CW.str(p.view, 1200), src: CW.str(p.src, 80) };
    },
    mount: function (host, p, env) {
      var st = { tab: 'talk', cnt: p.votes.map(function () { return 0; }), left: Math.round(p.mins * 60), run: false, open: false }, n = p.panels.length;
      var w = el('div', 'cw-case', '<div class="cw-case-strip n' + Math.min(4, Math.max(1, n)) + '"></div><div class="cw-col cw-case-side"><div class="cw-case-tabs"></div><div class="cw-panel cw-fill cw-scroll cw-case-body"></div></div>', host), strip = w.querySelector('.cw-case-strip'), body = w.querySelector('.cw-case-body');
      var whos = []; p.panels.forEach(function (x) { if (x.who && whos.indexOf(x.who) < 0) whos.push(x.who); });
      strip.innerHTML = n ? p.panels.map(function (x, i) { var u = x.img ? env.asset(x.img) : '', col = x.who ? CW.PAL[whos.indexOf(x.who) % CW.PAL.length] : '#9a9a97'; return '<div class="cw-panel cw-case-p"><div class="cw-case-pic"' + (u ? '' : ' style="background:linear-gradient(170deg,' + col + '26,' + col + '0a)"') + '>' + (u ? '<img src="' + E(u) + '" alt="" draggable="false">' + (x.ai ? '<span class="cw-ai">示意图 · AI 生成</span>' : '') : '<div class="cw-case-av"><i style="background:' + col + '">' + (x.who ? E(x.who.slice(-1)) : '…') + '</i><u style="background:' + col + '"></u></div>') + (x.say ? '<div class="cw-case-say"><i style="background:' + col + '">' + E(x.who || '旁白') + '</i>' + E(x.say) + '</div>' : '') + '</div>' + (x.cap ? '<div class="cw-case-cap"><em>' + (i + 1) + '</em>' + CW.rich(x.cap) + '</div>' : '') + '</div>'; }).join('') : '<div class="cw-empty">还没有情景</div>';
      var tabs = [['talk', '讨论'], ['view', '教材怎么说']]; if (p.votes.length) tabs.splice(1, 0, ['vote', '表决']);
      CW.seg(w.querySelector('.cw-case-tabs'), tabs, 'talk', function (v) { st.tab = v; draw(); }, 'dark');
      function mmss(s) { return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
      function draw() {
        if (st.tab === 'talk') body.innerHTML = '<div class="cw-case-t"><span class="cw-case-clock' + (st.left <= 10 ? ' low' : '') + '">' + mmss(st.left) + '</span><button type="button" class="cw-btn sm pri" data-a="run">' + (st.run ? CW.ICO.pause + '<span>暂停</span>' : CW.ICO.play + '<span>' + (st.left <= 0 ? '再来' : '开始讨论') + '</span>') + '</button><button type="button" class="cw-btn sm" data-a="rst">' + CW.ICO.reset + '</button></div>' + p.qs.map(function (x, i) { return '<div class="cw-q"><i>' + (i + 1) + '</i><div class="cw-q-b"><div class="cw-q-q">' + CW.rich(x.q) + '</div>' + (x.a ? '<div class="cw-q-a">' + CW.rich(x.a) + '</div><button type="button" data-qa="1">看引导要点</button>' : '') + '</div></div>'; }).join('');
        else if (st.tab === 'vote') { var tot = 0, mx = 1; st.cnt.forEach(function (c) { tot += c; mx = Math.max(mx, c); }); body.innerHTML = '<div class="cw-case-vh">举手表决：数一数，点「＋」记下来<span>共 ' + tot + ' 人</span></div>' + p.votes.map(function (v, i) { return '<div class="cw-case-v"><div class="cw-case-vt"><b>' + E(v) + '</b><span>' + st.cnt[i] + ' 人' + (tot ? '　' + Math.round(st.cnt[i] / tot * 100) + '%' : '') + '</span></div><div class="cw-case-vb"><u><s style="width:' + (st.cnt[i] / mx * 100).toFixed(0) + '%;background:' + CW.PAL[i % CW.PAL.length] + '"></s></u><button type="button" data-v="' + i + '" data-d="-1">−</button><button type="button" data-v="' + i + '" data-d="1">＋</button><button type="button" data-v="' + i + '" data-d="5">＋5</button></div></div>'; }).join('') + '<div class="cw-row" style="margin-top:14px"><button type="button" class="cw-btn sm" data-a="clr">' + CW.ICO.reset + '<span>清零</span></button></div>'; }
        else body.innerHTML = st.open ? (p.view ? '<div class="cw-case-view">' + CW.rich(p.view) + '</div>' + (p.src ? '<div class="cw-case-src">—— ' + E(p.src) + '</div>' : '') : '<div class="cw-tip warn">这里还没有填。<br>「教材怎么说」需要老师对照教材的原文填写，课件不会让 AI 代写观点。</div>') : '<div class="cw-case-lock"><p>先听听同学们怎么说，<br>再来看教材上是怎么讲的。</p><button type="button" class="cw-btn pri" data-a="open">揭晓：教材怎么说</button></div>';
      }
      CW.on(env, body, 'click', function (e) {
        var v = e.target.closest('[data-v]'); if (v) { var i = +v.getAttribute('data-v'); st.cnt[i] = Math.max(0, st.cnt[i] + (+v.getAttribute('data-d'))); draw(); return; }
        var qa = e.target.closest('[data-qa]'); if (qa) { var on = qa.closest('.cw-q').classList.toggle('open'); qa.textContent = on ? '收起' : '看引导要点'; return; }
        var b = e.target.closest('[data-a]'); if (!b) return; var a = b.getAttribute('data-a');
        if (a === 'run') { if (st.left <= 0) st.left = Math.round(p.mins * 60); st.run = !st.run; } else if (a === 'rst') { st.run = false; st.left = Math.round(p.mins * 60); } else if (a === 'clr') st.cnt = st.cnt.map(function () { return 0; }); else if (a === 'open') st.open = true;
        draw();
      });
      CW.every(env, 1000, function () { if (!st.run) return; st.left--; if (st.left <= 3 && st.left > 0) CW.beep(660, 0.16); if (st.left <= 0) { st.left = 0; st.run = false; CW.beep(880, 0.8); } if (st.tab === 'talk') { var c = body.querySelector('.cw-case-clock'); if (c && st.run) { c.textContent = mmss(st.left); c.classList.toggle('low', st.left <= 10); } else draw(); } });
      draw();
    }
  });

  CW.css = CW.css.concat([
    /* 时间轴 */
    '.cw-tl{display:flex;flex-direction:column;gap:16px;height:100%}.cw-tl-top{padding:12px 36px;flex:none}',
    '.cw-tl-track{position:relative;height:196px;width:1456px}',
    '.cw-tl-era{position:absolute;top:0;height:28px;border-radius:8px;color:#fff;font-size:15px;font-weight:700;line-height:28px;text-align:center;white-space:nowrap;overflow:hidden;opacity:.92}',
    '.cw-tl-line{position:absolute;left:0;right:0;top:112px;height:4px;border-radius:4px;background:#d6d6d3}',
    '.cw-stage .cw-tl-dot{position:absolute;top:36px;width:0;height:156px;overflow:visible}',
    '.cw-tl-dot i{position:absolute;left:-10px;top:68px;width:20px;height:20px;border-radius:50%;background:#fff;box-shadow:0 0 0 4px #9a9a97 inset;transition:transform .15s}',
    '.cw-tl-dot b{position:absolute;left:-60px;width:120px;top:36px;text-align:center;font-size:19px;font-weight:800;font-variant-numeric:tabular-nums;white-space:nowrap}.cw-tl-dot span{position:absolute;left:-70px;width:140px;top:8px;text-align:center;font-size:14.5px;color:#7a7a77;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.cw-tl-dot.dn b{top:96px}.cw-tl-dot.dn span{top:124px}',
    '.cw-tl-dot.on i{box-shadow:0 0 0 6px #2f7ff0 inset;transform:scale(1.5)}.cw-tl-dot.on b{color:#2f7ff0}.cw-tl-dot.on span{color:#171717;font-weight:700;overflow:visible}.cw-tl-dot.hid i{box-shadow:0 0 0 4px #d6d6d3 inset}.cw-tl-dot.hid b{color:#c9c9c6}',
    '.cw-tl-main{flex:1;min-height:0;display:flex;flex-direction:column;gap:14px}.cw-tl-card{flex:1;min-height:0;padding:30px 44px;display:grid;grid-template-columns:1fr;gap:34px;animation:cwPop .3s}.cw-tl-card.pic{grid-template-columns:1fr 480px}',
    '.cw-tl-y{font-size:86px;font-weight:800;line-height:1.05;color:#2f7ff0;letter-spacing:-1px;display:flex;align-items:baseline;gap:8px}.cw-tl-y small{font-size:32px;font-weight:700}.cw-tl-y em{font-style:normal;font-size:19px;font-weight:700;color:#5c5c5a;background:#f0f0ee;border-radius:999px;padding:5px 16px;margin-left:14px;letter-spacing:0;align-self:center}',
    '.cw-tl-card h2{margin:10px 0 12px;font-size:46px;line-height:1.25}.cw-tl-d{line-height:1.7;color:#333}',
    '.cw-tl-img{position:relative;border-radius:16px;overflow:hidden;background:#f1f1ef;min-height:0}.cw-tl-img img{width:100%;height:100%;object-fit:cover;display:block}',
    '.cw-tl-ctl{flex:none}.cw-tl-pg{font-size:18px;color:#7a7a77;margin-left:8px;font-variant-numeric:tabular-nums}',
    '.cw-tl-sort{flex:1;min-height:0;padding:22px 26px;overflow:auto}.cw-tl-sh{display:flex;align-items:baseline;justify-content:space-between;margin-bottom:16px}.cw-tl-sh b{font-size:26px}.cw-tl-sh span{font-size:18px;color:#7a7a77}',
    '.cw-tl-cards{display:flex;flex-wrap:wrap;gap:12px}.cw-stage .cw-tl-c{background:#f4f4f2;border-radius:14px;padding:13px 22px;font-size:24px;font-weight:700;box-shadow:0 0 0 1.5px #e2e2df inset;transition:transform .12s}.cw-stage .cw-tl-c:hover{transform:translateY(-2px);box-shadow:0 0 0 2px #2f7ff0 inset}',
    '.cw-stage .cw-tl-c.done{background:#e6f5ec;box-shadow:0 0 0 1.5px #9dd3b3 inset;color:#14633a;cursor:default}.cw-tl-c i{font-style:normal;font-size:17px;margin-right:10px;opacity:.75;font-variant-numeric:tabular-nums}.cw-stage .cw-tl-c.bad{background:#fdecea;box-shadow:0 0 0 2px #e5483b inset;animation:cwShake .4s}',
    /* 情景讨论 */
    '.cw-case{display:grid;grid-template-columns:1fr 500px;gap:18px;height:100%}',
    '.cw-case-strip{display:grid;gap:14px;min-height:0}.cw-case-strip.n1{grid-template-columns:1fr}.cw-case-strip.n2{grid-template-columns:1fr 1fr}.cw-case-strip.n3{grid-template-columns:1fr 1fr 1fr}.cw-case-strip.n4{grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr}',
    '.cw-case-p{padding:12px;display:flex;flex-direction:column;min-height:0;border:3px solid #171717;box-shadow:6px 6px 0 rgba(23,23,23,.12)}',
    '.cw-case-pic{position:relative;flex:1;min-height:0;border-radius:12px;overflow:hidden;display:flex;align-items:flex-end}.cw-case-pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.cw-case-av{position:absolute;left:0;right:0;top:12%;display:flex;flex-direction:column;align-items:center}.cw-case-av i{width:150px;height:150px;border-radius:50%;display:grid;place-items:center;color:#fff;font-style:normal;font-size:70px;font-weight:800;border:5px solid #171717;z-index:1}.cw-case-av u{width:230px;height:150px;border-radius:110px 110px 26px 26px;margin-top:-18px;border:5px solid #171717;opacity:.55}',
    '.cw-case-say{position:relative;margin:14px;background:#fff;border:2.5px solid #171717;border-radius:20px;padding:20px 18px 14px;font-size:23px;line-height:1.55;font-weight:600;box-shadow:4px 4px 0 rgba(23,23,23,.1)}.cw-case-say i{position:absolute;left:14px;top:-15px;font-style:normal;color:#fff;font-size:15px;font-weight:700;border-radius:999px;padding:2px 13px;white-space:nowrap}',
    '.cw-case-strip.n3 .cw-case-say,.cw-case-strip.n4 .cw-case-say{font-size:20px;margin:10px;padding:18px 14px 12px}',
    '.cw-case-cap{font-size:20px;line-height:1.5;padding:10px 4px 2px;display:flex;gap:10px;align-items:flex-start}.cw-case-cap em{flex:none;font-style:normal;width:28px;height:28px;border-radius:8px;background:#171717;color:#fff;font-weight:700;font-size:16px;display:grid;place-items:center;margin-top:2px}',
    '.cw-case-tabs{display:flex}.cw-case-body{display:flex;flex-direction:column;gap:10px}',
    '.cw-case-t{display:flex;align-items:center;gap:10px;margin-bottom:6px}.cw-case-clock{font-size:50px;font-weight:800;font-variant-numeric:tabular-nums;line-height:1;margin-right:auto}.cw-case-clock.low{color:#e5483b}',
    '.cw-case-vh{font-size:18px;color:#5c5c5a;display:flex;justify-content:space-between}.cw-case-vh span{font-weight:700;color:#171717}',
    '.cw-case-v{background:#f6f6f5;border-radius:14px;padding:10px 14px}.cw-case-vt{display:flex;justify-content:space-between;align-items:baseline;gap:10px}.cw-case-vt b{font-size:21px}.cw-case-vt span{font-size:18px;color:#5c5c5a;white-space:nowrap;font-variant-numeric:tabular-nums}',
    '.cw-case-vb{display:flex;align-items:center;gap:8px;margin-top:6px}.cw-case-vb u{flex:1;height:18px;border-radius:9px;background:#e4e4e1;overflow:hidden}.cw-case-vb s{display:block;height:100%;border-radius:9px;transition:width .25s}',
    '.cw-stage .cw-case-vb button{width:46px;height:40px;border-radius:12px;background:#fff;box-shadow:0 0 0 1.5px #dcdcd9 inset;font-size:20px;font-weight:700}.cw-stage .cw-case-vb button:last-child{width:54px;font-size:17px}',
    '.cw-case-lock{margin:auto;text-align:center}.cw-case-lock p{font-size:22px;line-height:1.7;color:#5c5c5a;margin:0 0 22px}',
    '.cw-case-view{font-size:25px;line-height:1.8;font-weight:600;border-left:6px solid #e5483b;padding:6px 0 6px 20px;animation:cwPop .35s}.cw-case-src{text-align:right;font-size:18px;color:#7a7a77;margin-top:8px}'
  ]);
});
CW_PARTS.push(function (CW) {
  var E = CW.esc, el = CW.el;
  var GAMES = {
    word: { name: '冰屋单词大作战', en: 'Igloo Word Battle', hook: '__igloo', key: 'igloo-word-battle-v1', poster: 'b:game-word', bg: 'linear-gradient(180deg,#2f7ff0 0,#8fc0ff 58%,#eef5ff 58%)', unit: '个词', min: '至少要 8 个' },
    yuwen: { name: '竹林语文大作战', en: 'Bamboo Hanzi Battle', hook: '__game', key: 'bamboo-hanzi-battle-v1', poster: 'b:game-yuwen', bg: 'linear-gradient(180deg,#2aa58f 0,#8fd3b6 58%,#b9e38a 58%)', unit: '条', min: '至少要 6 条' }
  };
  var POS = '(?:n|v|vt|vi|adj|adv|prep|conj|pron|num|art|int|phr|aux)\\.';
  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); }

  /* 词表整理成游戏认得的写法。英语：「单词 [词性] 中文」；老师写的序号、冒号、破折号、制表符都收拾掉 */
  function wordLines(v) {
    var rows = Array.isArray(v) ? v.map(function (x) { return x && typeof x === 'object' ? CW.str(x.w || x.en || x.word) + ' ' + CW.str(x.pos) + ' ' + CW.str(x.cn || x.zh) : String(x == null ? '' : x); }) : String(v == null ? '' : v).split(/\r?\n/);
    var out = [], seen = {}, re = new RegExp('^([A-Za-z][A-Za-z\' -]*?)[\\s\\-—–:：,，;；|/]*((?:' + POS + '\\s*)*)[\\s\\-—–:：,，;；|/]*([^A-Za-z\\s].*)$');
    rows.forEach(function (r) {
      r = String(r).replace(/\t/g, ' ').replace(/^\s*(?:\d+\s*[.、．)）]|[-•·*])\s*/, '').replace(/\/[^\/]{1,40}\/|\[[^\]]{1,40}\]/g, ' ').trim(); if (!r) return;
      var m = r.match(re); if (!m) return;
      /* 游戏里连字符是「手动分音节」的记号，带连字符的词（ice-cream）改成分开写，免得被拼成 icecream */
      var en = m[1].replace(/-/g, ' ').replace(/\s+/g, ' ').trim(), zh = m[3].replace(/^[\s\-—–:：,，;；|/（(]+/, '').replace(/[）)]\s*$/, '').trim();
      if (!en || !zh || en.length > 30 || seen[en.toLowerCase()]) return;
      seen[en.toLowerCase()] = 1; out.push(en + ' ' + (m[2] ? m[2].replace(/\s+/g, ' ').trim() + ' ' : '') + zh.slice(0, 16));
    });
    return out.slice(0, 60);
  }
  /* 语文：「词语 释义」（后面可以跟 ×错误写法），或者「《诗题》作者 诗句，诗句。」 */
  function hanLines(v) {
    var rows = Array.isArray(v) ? v.map(function (x) { return x && typeof x === 'object' ? CW.str(x.w || x.word) + ' ' + CW.str(x.m || x.mean || x.cn) : String(x == null ? '' : x); }) : String(v == null ? '' : v).split(/\r?\n/);
    var out = [], seen = {}, nw = 0, np = 0;
    rows.forEach(function (r) {
      r = String(r).replace(/\t/g, ' ').replace(/^\s*(?:\d+\s*[.、．)）]|[-•·*])\s*/, '').trim(); if (!r) return;
      if (/^《[^》]+》/.test(r)) { if (r.replace(/^《[^》]+》/, '').replace(/[^㐀-鿿]/g, '').length >= 8) { out.push(r); np++; } return; }
      var m = r.match(/^([㐀-鿿]{2,8})[\s,，:：—\-|]+(.+)$/); if (!m || seen[m[1]]) return;
      seen[m[1]] = 1; out.push(m[1] + ' ' + m[2].trim().slice(0, 60)); nw++;
    });
    return { lines: out.slice(0, 80), words: nw, poems: np };
  }
  function bankOf(kind, p) {
    if (kind === 'word') { var w = wordLines(p.words); return { text: w.join('\n'), n: w.length, ok: w.length >= 8 }; }
    var h = hanLines(p.items); return { text: h.lines.join('\n'), n: h.lines.length, ok: (h.words >= 6 || h.poems >= 3) && h.words + h.poems >= 6 };
  }

  /* ---- 下面这个函数不在课件里运行：它会被整段写进游戏页面的最前面，在游戏自己的窗口里跑 ----
     游戏本来就有一套「托管页面自带 AI」的写法（window.claude.use('sample')），这里照那个样子接上外面的 API：
     提示词用 postMessage 交给外面，外面拿自己配置好的接口去问，再把回答送回来 */
  function shim(H) {
    var seq = 0, wait = {}, root = document.documentElement;
    window.WB_AI_LABEL = H.label || '';
    root.className += H.ai ? ' wb-ai' : H.host ? ' wb-noai' : '';
    window.addEventListener('message', function (e) {
      if (e.source !== window.parent) return;
      var d = e.data; if (!d || d.wbr !== 1) return;
      var w = wait[d.id]; if (!w) return;
      if (d.part != null) { var t = String(d.part); if (w.on) { try { w.on({ text: t, delta: t.slice(w.n) }); } catch (x) { } } w.n = t.length; return; }
      delete wait[d.id];
      if (d.ok) w.res(String(d.text || '')); else w.rej({ code: d.code || 'http', message: d.msg || '' });
    });
    function toURL(file) {
      return new Promise(function (res, rej) {
        var fr = new FileReader();
        fr.onload = function () {
          var img = new Image();
          img.onload = function () { var s = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.86)); };
          img.onerror = function () { rej({ code: 'image_rejected' }); };
          img.src = fr.result;
        };
        fr.onerror = function () { rej({ code: 'image_rejected' }); };
        fr.readAsDataURL(file);
      });
    }
    function send(prompt, o, json) {
      o = o || {};
      var imgs = o.images && o.images.length ? Promise.all(Array.prototype.map.call(o.images, toURL)) : Promise.resolve([]);
      return imgs.then(function (urls) {
        return new Promise(function (res, rej) {
          var id = ++seq; wait[id] = { res: res, rej: rej, on: o.onText, n: 0 };
          if (o.signal) {
            if (o.signal.aborted) { delete wait[id]; rej({ code: 'cancelled' }); return; }
            o.signal.addEventListener('abort', function () { if (!wait[id]) return; delete wait[id]; try { window.parent.postMessage({ wb: 1, stop: id }, '*'); } catch (x) { } rej({ code: 'cancelled' }); });
          }
          window.parent.postMessage({ wb: 1, id: id, prompt: String(prompt), images: urls, json: !!json, quick: o.modelTier === 'quick' }, '*');
        });
      });
    }
    function parse(t) {
      t = String(t || '').trim();
      var f = t.match(/\x60{3}(?:json)?\s*([\s\S]*?)\x60{3}/i); if (f) t = f[1].trim();
      try { return JSON.parse(t); } catch (e) { }
      var a = t.search(/[\[{]/), b = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
      if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch (e2) { } }
      throw { code: 'invalid_json' };
    }
    function ask(prompt, o) { return send(prompt, o, false).then(function (t) { return { text: t, truncated: false }; }); }
    ask.json = function (prompt, o) { return send(prompt, o, true).then(parse); };
    ask.limits = function () { return Promise.resolve({ images: !!H.see }); };
    if (H.ai) window.claude = { use: function (n) { return Promise.resolve(n === 'sample' ? ask : null); } };

    /* 这一页带来的词表：放进游戏的词库列表里（和「AI 出词库」存的是同一个地方），并且选中它 */
    document.addEventListener('DOMContentLoaded', function () {
      var G = window[H.hook], B = H.bank;
      if (!G || !G.SAVE || !B || typeof window.parseCustom !== 'function') return;
      try {
        var r = window.parseCustom(B.text), it = { id: B.id, name: B.name, desc: B.desc, t: Date.now() };
        if (Array.isArray(r)) { if (r.length < 8) return; it.words = r; }
        else { if (!r || !((r.words.length >= 6 || r.poems.length >= 3) && r.words.length + r.poems.length >= 6)) return; it.words = r.words; it.poems = r.poems; }
        if (B.grade) it.grade = B.grade;
        var keep = 0, list = (G.SAVE.aiBanks || []).filter(function (b) { if (!b || b.id === it.id) return false; if (String(b.id).indexOf('wb') === 0) return ++keep <= 5; return true; });
        list.unshift(it); if (list.length > 30) list.length = 30;
        G.SAVE.aiBanks = list; G.SAVE.bank = it.id;
        try { window.localStorage.setItem(H.key, JSON.stringify(G.SAVE)); } catch (x) { }
        if (G.show) G.show('home');
      } catch (e) { }
    });
  }
  /* 给游戏页面加的几条样式：在工作台里，AI 设置以工作台的为准，游戏自己那张填 Key 的表单就不用了 */
  var TIP_ON = '用的是工作台「设置 → AI 设置」里的 API，这里不用再填。要换模型或者 Key，到工作台里改。';
  var TIP_OFF = '在工作台里：到「设置 → AI 设置」填好一个 API，小游戏里带 AI 的功能就都能用，不用在这里再填一遍。';
  function shimCSS() {
    var note = 'display:block;margin:10px 0 4px;padding:12px 14px;border:2.5px dashed rgba(42,37,64,.35);border-radius:14px;font-size:15px;line-height:1.6;color:#2a2540;background:rgba(255,255,255,.7)';
    return '.wb-ai .set-card,.wb-ai [data-act="aiSave"]{display:none!important}' +
      '.wb-ai .opts:has(.set-card)::after{content:"' + TIP_ON + '";' + note + '}' +
      '.wb-noai .opts:has(.set-card)::before{content:"' + TIP_OFF + '";' + note + '}';
  }
  /* 游戏页面：装上上面那段接线的代码，字体改成不挡页面（连不上字体服务器也照常打开） */
  function gameHTML(kind, p, env) {
    var g = GAMES[kind], html = env.game ? env.game(kind) : '';
    if (!html) return '';
    var bank = bankOf(kind, p), tag = '<' + 'script>', end = '<' + '/script>';
    var H = { hook: g.hook, key: g.key, host: !!env.host, ai: !!env.ai, see: !!env.aiSee, label: env.ai ? CW.str(env.aiLabel || '工作台的 API') : '',
      bank: bank.ok ? { id: 'wb' + hash(kind + bank.text), name: CW.str(env.title || '本课词表').slice(0, 14) || '本课词表', desc: '课件里带的' + (kind === 'word' ? '词表' : '题库'), grade: p.grade || '', text: bank.text } : null };
    html = html.replace(/<link rel="preconnect"[^>]*>\s*/g, '').replace(/<link rel="stylesheet" href="(https:\/\/fonts\.[^"]+)">/, '<link rel="stylesheet" href="$1" media="print" onload="this.media=\'all\'">');
    if (H.ai) html = html.replace('var DEMO = false; /*@DEMO@*/', 'var DEMO = true; /*@DEMO@*/').replace("function label() { return useHost() ? '' :", "function label() { return useHost() ? (window.WB_AI_LABEL || '') :");
    var head = tag + '(' + shim.toString() + ')(' + JSON.stringify(H).replace(/</g, '\\u003c') + ');' + end + '<style>' + shimCSS() + '</style>';
    return html.indexOf('<head>') >= 0 ? html.replace('<head>', function () { return '<head>' + head; }) : head + html;
  }
  /* 外面这一头：游戏问什么，就拿 env.ai 去问，回答（和写到一半的字数）送回去 */
  function bridge(fr, env) {
    var ctl = {};
    function back(m) { try { fr.contentWindow.postMessage(m, '*'); } catch (e) { } }
    function onMsg(e) {
      if (!fr.contentWindow || e.source !== fr.contentWindow) return;
      var d = e.data; if (!d || d.wb !== 1) return;
      if (d.stop) { if (ctl[d.stop]) { try { ctl[d.stop].abort(); } catch (x) { } delete ctl[d.stop]; } return; }
      var id = d.id;
      if (!env.ai) { back({ wbr: 1, id: id, ok: false, code: 'none' }); return; }
      var ac = typeof AbortController !== 'undefined' ? new AbortController() : null, t0 = 0; if (ac) ctl[id] = ac;
      var done = function (m) { delete ctl[id]; m.wbr = 1; m.id = id; back(m); };
      try {
        env.ai({ prompt: CW.str(d.prompt).slice(0, 24000), images: CW.arr(d.images).slice(0, 4), json: !!d.json, quick: !!d.quick, signal: ac ? ac.signal : null,
          onText: function (full) { var now = Date.now(); if (now - t0 < 180) return; t0 = now; back({ wbr: 1, id: id, part: String(full || '') }); } })
          .then(function (txt) { done({ ok: true, text: String(txt || '') }); }, function (er) { done({ ok: false, code: er && er.code || 'http', msg: er && (er.msg || er.message) || '' }); });
      } catch (x2) { done({ ok: false, code: 'http', msg: String(x2 && x2.message || x2) }); }
    }
    window.addEventListener('message', onMsg);
    env.kill.push(function () { window.removeEventListener('message', onMsg); Object.keys(ctl).forEach(function (k) { try { ctl[k].abort(); } catch (x) { } }); ctl = {}; });
  }
  function poster(host, kind, env) {
    var g = GAMES[kind], u = env.asset && env.asset(g.poster);
    var w = el('div', 'cw-game-po', u ? '<img src="' + E(u) + '" alt="" draggable="false">' : '<div class="cw-game-po0" style="background:' + g.bg + '"><b>' + E(g.name) + '</b><span>' + E(g.en) + '</span></div>', host);
    return w;
  }
  function mount(kind) {
    return function (host, p, env) {
      var g = GAMES[kind], wrap = el('div', 'cw-game', '', host), fr = null;
      function start() {
        var html = gameHTML(kind, p, env);
        if (!html) { wrap.innerHTML = ''; poster(wrap, kind, env); el('div', 'cw-game-tip', '<b>这个小游戏没有带上</b><span>在工作台里打开这份课件就能玩</span>', wrap); return; }
        wrap.innerHTML = '';
        fr = el('iframe', 'cw-game-fr', null, wrap);
        fr.setAttribute('title', g.name); fr.setAttribute('allow', 'fullscreen; autoplay');
        bridge(fr, env);
        fr.srcdoc = html;
      }
      env.kill.push(function () { if (!fr) return; try { fr.contentWindow.speechSynthesis.cancel(); } catch (e) { } try { fr.removeAttribute('srcdoc'); fr.src = 'about:blank'; } catch (e2) { } fr = null; });
      if (env.thumb) { poster(wrap, kind, env); return; }
      if (!env.edit) { start(); return; }
      /* 编辑的时候：先放一张封面，说清楚这一页带了什么，点一下再把游戏跑起来 */
      var b = bankOf(kind, p), raw = CW.str(kind === 'word' ? p.words : p.items).trim();
      poster(wrap, kind, env);
      var info = b.ok ? '这一页带了 <b>' + b.n + ' ' + g.unit + '</b>，打开游戏就是用它开战' : raw ? '<em>只认出 ' + b.n + ' ' + g.unit + '，' + g.min + '</em>：现在会先用游戏自带的' + (kind === 'word' ? '词库' : '题库') : '没填' + (kind === 'word' ? '词表' : '题库') + '：用游戏自带的，也可以进游戏用「AI 出' + (kind === 'word' ? '词库' : '题库') + '」';
      var ai = env.ai ? '带 AI 的功能用工作台的 API：' + E(CW.str(env.aiLabel)) : '工作台还没配置 API：对战、闯关照常玩，带 AI 的功能先用不了';
      el('div', 'cw-game-tip', '<button type="button" class="cw-game-go">' + CW.ICO.play + '<span>点这里试玩</span></button><p>' + info + '</p><p class="sub">' + ai + '</p>', wrap);
      CW.on(env, wrap, 'click', function (e) { if (e.target.closest('.cw-game-go')) start(); });
    };
  }

  CW.def('wordwar', {
    name: '单词大作战', sub: ['英语'], ico: '战', bare: true, desc: '企鹅队对海豹队的单词对战小游戏：双人同屏对战、单人闯关、错题复仇；这节课的单词可以直接带进去',
    ai: '{"words":"apple 苹果\\nbanana 香蕉\\nget up 起床","grade":"初中"}（把这节课的单词做成对战小游戏，一般放在最后当巩固：words 每行一个「单词 中文意思」，8–20 个，只写本课的词和短语；grade 写 小学 / 初中 / 高中）',
    fields: [
      { k: 'words', l: '本课词表（选填，至少 8 个）', t: 'area', rows: 12, ph: '每行一个：单词 中文\napple 苹果\nget up 起床\nfavourite adj. 最喜欢的', hint: '填了，打开游戏就是用这些词开战；不填，用游戏自带的词库（小学、初中、高中……），也可以进游戏点「AI 出词库」。' },
      { k: 'grade', l: '学段（AI 出故事、写记忆卡时按这个难度）', t: 'sel', opts: [['', '不指定'], ['小学', '小学'], ['初中', '初中'], ['高中', '高中']] }
    ],
    presets: [{ name: '冰屋单词大作战', desc: '双人对战、单人闯关、错题复仇；在这一页填上本课词表，打开就用它开战', title: '单词大作战', p: {} }],
    norm: function (p) { return { words: Array.isArray(p.words) ? wordLines(p.words).join('\n') : CW.str(p.words, 6000), grade: /^(小学|初中|高中)$/.test(p.grade) ? p.grade : '' }; },
    mount: mount('word')
  });
  CW.def('cnwar', {
    name: '语文大作战', sub: ['语文'], ico: '战', bare: true, desc: '熊猫队对老虎队的语文对战小游戏：成语、错别字、古诗接龙，双人同屏对战、单人闯关；本课的词语可以直接带进去',
    ai: '{"items":"画蛇添足 比喻做了多余的事\\n守株待兔 比喻死守经验不知变通","grade":"小学"}（把这节课的词语、成语做成对战小游戏，一般放在最后当巩固：items 每行一个「词语 释义」，词语 2–8 个字，释义 20 字以内，8–20 个；不要写古诗；grade 写 小学 / 初中 / 高中）',
    fields: [
      { k: 'items', l: '本课题库（选填，至少 6 条）', t: 'area', rows: 12, ph: '每行一条：词语 释义\n画蛇添足 比喻做了多余的事\n再接再厉 一次又一次地继续努力 ×再接再励\n《春晓》孟浩然 春眠不觉晓，处处闻啼鸟。夜来风雨声，花落知多少。', hint: '词语后面可以用 × 写一个常见的错误写法，游戏会拿它出「找错别字」；古诗照「《诗题》作者 全文」写，原文请对照教材。不填就用游戏自带的题库。' },
      { k: 'grade', l: '学段（AI 出故事、写记忆卡时按这个难度）', t: 'sel', opts: [['', '不指定'], ['小学', '小学'], ['初中', '初中'], ['高中', '高中']] }
    ],
    presets: [{ name: '竹林语文大作战', desc: '成语、错别字、古诗接龙；在这一页填上本课题库，打开就用它开战', title: '语文大作战', p: {} }],
    norm: function (p) { return { items: Array.isArray(p.items) ? hanLines(p.items).lines.join('\n') : CW.str(p.items, 8000), grade: /^(小学|初中|高中)$/.test(p.grade) ? p.grade : '' }; },
    mount: mount('yuwen')
  });

  CW.css = CW.css.concat([
    '.cw-game{position:absolute;inset:0;background:#10131c;overflow:hidden}',
    '.cw-game-fr{position:absolute;inset:0;width:100%;height:100%;border:0;display:block;background:#fff}',
    '.cw-game-po{position:absolute;inset:0}.cw-game-po img{width:100%;height:100%;object-fit:cover;display:block}',
    '.cw-game-po0{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;text-shadow:0 4px 0 rgba(0,0,0,.25)}.cw-game-po0 b{font-size:120px;font-weight:800;letter-spacing:6px}.cw-game-po0 span{font-size:38px;margin-top:10px;opacity:.92}',
    '.cw-game-tip{position:absolute;left:50%;bottom:54px;transform:translateX(-50%);min-width:640px;max-width:1100px;padding:26px 34px 22px;border-radius:26px;background:rgba(255,255,255,.95);box-shadow:0 20px 60px rgba(0,0,0,.28);text-align:center;font-size:22px;color:#333}',
    '.cw-game-tip p{margin:14px 0 0}.cw-game-tip p.sub{margin-top:6px;font-size:18px;color:#7a7a77}.cw-game-tip b{color:#171717}.cw-game-tip em{font-style:normal;color:#d93a2f;font-weight:700}.cw-game-tip>b{display:block;font-size:26px}.cw-game-tip>span{display:block;margin-top:6px;color:#7a7a77}',
    '.cw-stage .cw-game-go{display:inline-flex;align-items:center;gap:12px;height:68px;padding:0 38px;border-radius:34px;background:#171717;color:#fff;font-size:26px;font-weight:700;box-shadow:0 8px 22px rgba(0,0,0,.22)}.cw-game-go svg{width:26px;height:26px}'
  ]);
});

/* ---------- 组装 ---------- */
var CW = {}; CW_PARTS.forEach(function (f) { f(CW); });

/* 轻量公式：原版那套 TeX→MathML 没搬，这里把常用的写法换成好读的样子 */
CW.mx = function (s) {
  s = String(s == null ? '' : s);
  return s.split(/(\$[^$]+\$)/).map(function (seg) {
    if (!(seg.charAt(0) === '$' && seg.length > 2)) return CW.esc(seg).replace(/\n/g, '<br>');
    var h = CW.esc(seg.slice(1, -1));
    h = h.replace(/\\d?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '<span class="mx-f"><sup>$1</sup>/<sub>$2</sub></span>');
    h = h.replace(/\\sqrt\s*\{([^{}]*)\}/g, '√<span class="mx-r">$1</span>');
    h = h.replace(/\\(cdot|times)/g, '×').replace(/\\div/g, '÷').replace(/\\pm/g, '±')
      .replace(/\\le(q)?/g, '≤').replace(/\\ge(q)?/g, '≥').replace(/\\ne(q)?/g, '≠').replace(/\\approx/g, '≈')
      .replace(/\\pi/g, 'π').replace(/\\alpha/g, 'α').replace(/\\beta/g, 'β').replace(/\\gamma/g, 'γ')
      .replace(/\\theta/g, 'θ').replace(/\\angle/g, '∠').replace(/\\triangle/g, '△').replace(/\\perp/g, '⊥')
      .replace(/\\parallel/g, '∥').replace(/\\circ/g, '°').replace(/\\infty/g, '∞')
      .replace(/\\(to|rightarrow)/g, '→').replace(/\\Delta/g, 'Δ').replace(/\\sum/g, '∑')
      .replace(/\\Rightarrow/g, '⇒').replace(/\\Leftrightarrow/g, '⇔').replace(/\\Leftarrow/g, '⇐')
      .replace(/\\notin/g, '∉').replace(/\\cap/g, '∩').replace(/\\cup/g, '∪')
      .replace(/\\subseteq/g, '⊆').replace(/\\subset/g, '⊂').replace(/\\supseteq/g, '⊇').replace(/\\supset/g, '⊃')
      .replace(/\\in\b/g, '∈').replace(/\\(emptyset|varnothing)/g, '∅')
      .replace(/\\because/g, '∵').replace(/\\therefore/g, '∴')
      .replace(/\\uparrow/g, '↑').replace(/\\downarrow/g, '↓')
      .replace(/\\sim/g, '∼').replace(/\\cong/g, '≅').replace(/\\prime/g, '′').replace(/\\degree/g, '°');
    h = h.replace(/\\(text|mathrm|mathbf)\s*\{([^{}]*)\}/g, '$2');
    h = h.replace(/\\\{/g, '{').replace(/\\\}/g, '}').replace(/\\\|/g, '‖');
    h = h.replace(/\\left|\\right/g, '').replace(/\\[,;:!]/g, ' ').replace(/\\\\/g, ' ');
    h = h.replace(/\^\{([^{}]*)\}|\^(\w)/g, function (m, a, b) { return '<sup>' + (a || b) + '</sup>'; });
    h = h.replace(/_\{([^{}]*)\}|_(\w)/g, function (m, a, b) { return '<sub>' + (a || b) + '</sub>'; });
    return '<span class="mx">' + h + '</span>';
  }).join('').replace(/\*\*([^*<]+)\*\*/g, '<b>$1</b>');
};

CW.injectCSS();
window.CW = CW;
