/* 原版 v3.0 教室场景渲染器（cyberdaddyleo/workstation-teacher，ART 模块原样搬运，零依赖） */
var ART = (function () {
  var INK = '#171717';
  var GROUPS = [
    { name: '第一组', color: '#e5483b' },
    { name: '第二组', color: '#2f7ff0' },
    { name: '第三组', color: '#f2b01e' },
    { name: '第四组', color: '#14b0a6' },
    { name: '第五组', color: '#7a5af5' },
    { name: '第六组', color: '#3ea35c' }
  ];

  function r1(v) { return Math.round(v * 10) / 10; }
  function at(o) {
    var s = '';
    for (var k in o) {
      if (o[k] === undefined || o[k] === null || o[k] === false) continue;
      s += ' ' + k + '="' + o[k] + '"';
    }
    return s;
  }
  function T(name, o, inner) {
    return '<' + name + at(o) + (inner === undefined ? '/>' : '>' + inner + '</' + name + '>');
  }
  function rect(x, y, w, h, rx, fill, extra) {
    var o = { x: r1(x), y: r1(y), width: r1(w), height: r1(h) };
    if (rx) o.rx = rx;
    if (fill) o.fill = fill;
    if (extra) for (var k in extra) o[k] = extra[k];
    return T('rect', o);
  }
  function circ(cx, cy, r, fill, extra) {
    var o = { cx: r1(cx), cy: r1(cy), r: r }; if (fill) o.fill = fill;
    if (extra) for (var k in extra) o[k] = extra[k];
    return T('circle', o);
  }
  function ell(cx, cy, rx, ry, fill, extra) {
    var o = { cx: r1(cx), cy: r1(cy), rx: rx, ry: ry }; if (fill) o.fill = fill;
    if (extra) for (var k in extra) o[k] = extra[k];
    return T('ellipse', o);
  }
  function path(d, fill, extra) {
    var o = { d: d }; if (fill) o.fill = fill;
    if (extra) for (var k in extra) o[k] = extra[k];
    return T('path', o);
  }
  function poly(pts, fill, extra) {
    var o = { points: pts.map(function (p) { return r1(p[0]) + ',' + r1(p[1]); }).join(' ') };
    if (fill) o.fill = fill;
    if (extra) for (var k in extra) o[k] = extra[k];
    return T('polygon', o);
  }
  /* 老师视角时，房间整体转 180°；房间里的文字各自再转回来，保持正着读 */
  var FLIPTXT = false;
  function txt(x, y, s, extra) {
    var o = { x: r1(x), y: r1(y) };
    if (extra) for (var k in extra) o[k] = extra[k];
    if (FLIPTXT) o.transform = 'rotate(180 ' + r1(x) + ' ' + r1(y) + ')';
    return T('text', o, s);
  }
  function escx(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function hash(str) {
    var h = 2166136261;
    str = String(str);
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function groupColor(i) { return GROUPS[((i % GROUPS.length) + GROUPS.length) % GROUPS.length].color; }

  /* ---------- 布局 ---------- */
  /* extra：根据屏幕宽高比加宽教室两侧（放图书角、生物角等），避免左右大片留白 */
  /* flip：老师视角（讲台在下方，学生面朝镜头，上方是后黑板）。座位坐标统一由 L.pos 给出，调用方不用管视角 */
  function layout(rows, pairs, extra, per, side, flip) {
    per = per || 2;
    var sl = side ? side.l | 0 : 0, sr = side ? side.r | 0 : 0, ns = Math.max(sl, sr);
    var L = { rows: rows, pairs: pairs, per: per, side: { l: sl, r: sr }, flip: !!flip };
    extra = Math.max(0, Math.round(extra || 0));
    L.DW = 92; L.DD = 44; L.DF = 10; L.LEG = 18;
    L.PAIR = L.DW * per; L.AISLE = per === 1 ? 34 : 58; L.SIDE = 96; L.WT = 16;
    var ae = pairs > 1 ? Math.min(per === 1 ? 24 : 56, Math.floor(extra * (per === 1 ? 0.03 : 0.07))) : 0;
    L.AISLE += ae; extra -= ae * (pairs - 1);
    var half = Math.min(320, Math.floor(extra / 2));   // 两侧各最多加宽 320，再宽就留一点边距
    L.SIDEL = L.SIDE + half; L.SIDER = L.SIDE + half;
    L.FRONT = 214;            // 前墙立面高度
    L.PLAT = (ns ? 136 : 92) + (flip ? 70 : 0);   // 讲台地台进深（讲台两边放了课桌时加深；老师视角多留一块站老师的地方，免得被底部工具栏挡住）
    L.ROW = 112;              // 行距
    L.gridW = pairs * L.PAIR + (pairs - 1) * L.AISLE;
    // 讲台两边放课桌：讲台地台要够宽，教室不够宽就把两侧加宽
    var pNeed = ns ? 240 + 2 * (44 + ns * L.DW + 20) : 0;
    if (ns && pNeed + 2 * L.WT + 24 > L.gridW + L.SIDEL + L.SIDER + 2 * L.WT) { var addW = Math.ceil((pNeed + 24 - L.gridW - L.SIDEL - L.SIDER) / 2); L.SIDEL += addW; L.SIDER += addW; }
    L.W = L.gridW + L.SIDEL + L.SIDER + 2 * L.WT;
    L.pw = Math.max(Math.min(L.gridW + 60, 900), pNeed);
    L.gx0 = L.WT + L.SIDEL; L.gx1 = L.gx0 + L.gridW;
    L.row0 = L.FRONT + L.PLAT + 36;
    L.BACK = 96;
    L.H = L.row0 + rows * L.ROW + L.BACK + L.WT;
    L.seatX = function (c) {
      var p = Math.floor(c / per), s = c % per;
      return L.gx0 + p * (L.PAIR + L.AISLE) + s * L.DW;
    };
    L.seatY = function (r) { return L.row0 + r * L.ROW; };
    L.headX = function (c) { return L.seatX(c) + L.DW / 2; };
    L.headY = function (r) { return L.seatY(r) + L.DD + 2; };
    // 讲台两边的座位：L0 / R0 紧挨讲桌，往外依次是 L1 / R1
    var lecX = (L.W - 240) / 2;
    L.pos = function (key) {
      var x, y;
      if (key.charAt(0) === 'L' || key.charAt(0) === 'R') {
        var i = +key.slice(1); y = L.FRONT + 14;
        x = key.charAt(0) === 'L' ? lecX - 44 - (i + 1) * L.DW : lecX + 240 + 44 + i * L.DW;
      } else { var q = key.split('-'); x = L.seatX(+q[1]); y = L.seatY(+q[0]); }
      return { x: x, y: y, cx: x + L.DW / 2, cy: y + L.DD + 2 };
    };
    // 老师视角：整间教室绕地面中心转 180°。每个座位占一条 116 高的带子：上面椅背、中间学生、下面课桌
    L.C2 = L.FRONT + L.H - L.WT;
    if (flip) {
      var posN = L.pos;
      L.lecY = L.H - L.WT - L.PLAT + 10;
      L.pos = function (key) {
        var p = posN(key), x = L.W - p.x - L.DW, side = !/-/.test(key);
        var t = side ? L.lecY - 52 : L.C2 - p.y - 110;
        return { x: x, y: t + 56, cx: x + L.DW / 2, cy: t + 34, t: t };
      };
    }
    return L;
  }

  /* ---------- 公共 defs ---------- */
  function defs() {
    return '<defs>' +
      '<filter id="fxShadow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="9"/></filter>' +
      '<filter id="fxShadowS" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.2"/></filter>' +
      '<filter id="fxLight" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="7"/></filter>' +
      '<linearGradient id="gFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#efefed"/><stop offset="1" stop-color="#f3f3f1"/></linearGradient>' +
      '<linearGradient id="gWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f9f9f8"/><stop offset=".8" stop-color="#f1f1ef"/><stop offset="1" stop-color="#e9e9e7"/></linearGradient>' +
      '<linearGradient id="gDeskTop" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#f5f5f4"/></linearGradient>' +
      '<linearGradient id="gDeskFace" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9e9e8"/><stop offset="1" stop-color="#dededc"/></linearGradient>' +
      '<linearGradient id="gChair" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#eeeeed"/></linearGradient>' +
      '<linearGradient id="gChalk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2d3833"/><stop offset="1" stop-color="#222b27"/></linearGradient>' +
      '<linearGradient id="gScreen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4b9bff"/><stop offset="1" stop-color="#2a6fe0"/></linearGradient>' +
      '<linearGradient id="gPlat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7f7f6"/><stop offset="1" stop-color="#fbfbfa"/></linearGradient>' +
      '<linearGradient id="gLectFace" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f4f3"/><stop offset="1" stop-color="#e7e7e5"/></linearGradient>' +
      '<linearGradient id="gWallAO" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".07"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="gWallAOx" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".05"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="gWallAOxr" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".05"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="gGlass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9e9fb"/><stop offset="1" stop-color="#eef5fd"/></linearGradient>' +
      '<pattern id="pTiles" width="88" height="88" patternUnits="userSpaceOnUse"><path d="M88 0H0V88" fill="none" stroke="#000" stroke-opacity=".03"/></pattern>' +
      '</defs>';
  }

  /* ---------- 校服（运动款）：藏青色外套，袖子浅一档，中间一道白色滚边；白翻领、拉链，左胸一枚班级颜色的校徽 ----------
     整体是深色的，和黑色的小人是一个调子，不抢眼；班级的颜色只留在校徽这一个小点上。
     身体是左右对称的拱形：左下 → 头的正下方 → 右下，两段三次贝塞尔；往里收一圈就是躯干，外面那一圈是袖子 */
  var UNI_BODY = '#4d6fa8', UNI_ARM = '#6287bf', UNI_LINE = '#f3f7ff', UNI_COLOR = '#2f7ff0';
  /* 卡通化：皮肤 / 三档发色（每档配一道发丝高光） / 老师开衫 */
  var SKIN = '#fbddc0', SKIN_D = '#f0c3a0', CHEEK = '#ff9a92';
  var HAIRC = ['#3f3029', '#513a2c', '#2f3340'];
  var HAIRH = ['#6a5646', '#7b5c44', '#4c5266'];
  /* 女生的头发整体浅一档（偏栗色），远看也能一眼分出男女 */
  var GHAIRC = ['#6d4c34', '#7f583a', '#4a4352'];
  var GHAIRH = ['#9a6f4c', '#a87f58', '#6d6675'];
  var CARD = '#93a8d0', CARD_D = '#7d93bf', BLOUSE = '#fdfbf6';
  /* 男老师：深藏青西装 + 蓝领带；女老师：浅蓝开衫 + 白衬衫 */
  var JK = '#4a5c85', JK_D = '#3d4d71';
  var DOME = { stu: [[-22, 44], [-23, 24], [-14, 12], [0, 12]], ava: [[-26, 58], [-27, 32], [-16, 18], [0, 18]] };
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  function cut(p, t) { var a = mix(p[0], p[1], t), b = mix(p[1], p[2], t), c = mix(p[2], p[3], t), d = mix(a, b, t), e = mix(b, c, t), f = mix(d, e, t); return [[p[0], a, d, f], [f, e, c, p[3]]]; }
  function seg(p, t0, t1) { return cut(cut(p, t0)[1], (t1 - t0) / (1 - t0))[0]; }
  function P(a) { return r1(a[0]) + ' ' + r1(a[1]); }
  function PM(a) { return r1(-a[0]) + ' ' + r1(a[1]); }
  function domeD(p) { return 'M' + P(p[0]) + ' C' + P(p[1]) + ' ' + P(p[2]) + ' ' + P(p[3]) + ' C' + PM(p[2]) + ' ' + PM(p[1]) + ' ' + PM(p[0]) + ' Z'; }
  /* 拱形往里收一圈（底边不动） */
  function inset(p, k) { var bot = p[0][1]; return p.map(function (a) { return [a[0] * k, bot + (a[1] - bot) * k]; }); }
  /* 躯干和袖子之间的滚边：沿着收进去的拱形，从下摆画到肩膀，左右各一道 */
  function pipeD(p, t1) {
    var s = seg(p, 0, t1);
    return 'M' + P(s[0]) + ' C' + P(s[1]) + ' ' + P(s[2]) + ' ' + P(s[3]) + ' M' + PM(s[0]) + ' C' + PM(s[1]) + ' ' + PM(s[2]) + ' ' + PM(s[3]);
  }
  var UNI = {};
  /* 外套本体：p 是身体的拱形，w 是线条的粗细倍数（头像比教室里的小人大一号） */
  function uniBody(p, w) {
    var k = p === DOME.ava ? 'a' : 's';
    if (!UNI[k]) { var q = inset(p, .8); UNI[k] = { arm: domeD(p), body: domeD(q), pipe: pipeD(q, .7) }; }
    var u = UNI[k];
    return path(u.arm, UNI_ARM, { 'class': 'body' }) + path(u.body, UNI_BODY) + path(u.pipe, 'none', { stroke: UNI_LINE, 'stroke-width': r1(1.6 * w), 'stroke-linecap': 'round' });
  }
  /* 背面：后领是一弯白边 */
  function uniBack() {
    return '<g class="uni">' + uniBody(DOME.stu, 1) + path('M-11 14.6 Q0 20.4 11 14.6 L11.8 18.6 Q0 24.6 -11.8 18.6 Z', UNI_LINE) + '</g>';
  }
  /* 正面：top 是拱形最高点（领口在它下面一点）；uni 是校徽的颜色 */
  function uniFront(p, uni, top) {
    var w = p === DOME.ava ? 1.18 : 1, neck = r1(top + 8 * w), k = p === DOME.ava ? 'ca' : 'cs';
    if (!UNI[k]) {
      UNI[k] = {
        zip: 'M0 ' + neck + ' L0 ' + p[0][1],
        // 翻领：两片白色的小三角，领尖朝下
        collar: 'M' + r1(-10.6 * w) + ' ' + r1(top + 2.4 * w) + ' L' + r1(-.45 * w) + ' ' + neck + ' L' + r1(-6.8 * w) + ' ' + r1(top + 12.6 * w) + ' Z M' + r1(10.6 * w) + ' ' + r1(top + 2.4 * w) + ' L' + r1(.45 * w) + ' ' + neck + ' L' + r1(6.8 * w) + ' ' + r1(top + 12.6 * w) + ' Z'
      };
    }
    var u = UNI[k];
    return '<g class="uni">' + uniBody(p, w) + path(u.zip, 'none', { stroke: UNI_LINE, 'stroke-opacity': .5, 'stroke-width': r1(1.1 * w) }) + path(u.collar, UNI_LINE) +
      circ(r1(7.6 * w), r1(top + 19.5 * w), r1(2.2 * w), uni, { 'class': 'crest', stroke: UNI_LINE, 'stroke-width': r1(.8 * w) }) + '</g>';
  }
  /* 举起来的手：袖子 + 一道滚边 + 手。side = 1 画在右边（背面），-1 画在左边（正面） */
  function sleeveUp(side) {
    var k = side;
    return path('M' + 14 * k + ' 16 C ' + 20 * k + ' 4 ' + 23 * k + ' -10 ' + 22 * k + ' -27', 'none', { stroke: UNI_ARM, 'stroke-width': 8, 'stroke-linecap': 'round' }) +
      path('M' + 16 * k + ' 12 C ' + r1(20.8 * k) + ' 3 ' + r1(23.3 * k) + ' -10 ' + r1(22.6 * k) + ' -24', 'none', { stroke: UNI_LINE, 'stroke-width': 1.5, 'stroke-linecap': 'round' }) + circ(22 * k, -33, 5.6, SKIN, { stroke: SKIN_D, 'stroke-width': .9 });
  }

  /* ---------- 卡通头部：小配件 ---------- */
  function bow(x, y, color, k) {
    k = k || 1;
    return ell(x - 3.7 * k, y, 3.7 * k, 2.5 * k, color, { transform: 'rotate(-16 ' + r1(x) + ' ' + r1(y) + ')' }) +
      ell(x + 3.7 * k, y, 3.7 * k, 2.5 * k, color, { transform: 'rotate(16 ' + r1(x) + ' ' + r1(y) + ')' }) +
      circ(x, y, 1.8 * k, color);
  }
  /* 女生共用的一层长发：比头宽、垂到肩膀，是她和男生最直观的区别 */
  function girlHairMass(hc) {
    return path('M-18 0 C -21.2 10 -20.2 22.4 -13.8 27.6 C -6 31.8 6 31.8 13.8 27.6 C 20.2 22.4 21.2 10 18 0 C 13 -13 -13 -13 -18 0 Z', hc);
  }
  /* 女生正面：两束披在耳后外侧的长发（不贴脸，避免像络腮胡） */
  function girlSideLocks(hc, v) {
    var s = ell(-20, 7, 5.6, 15.6, hc, { transform: 'rotate(4 -20 7)' }) +
      ell(20, 7, 5.6, 15.6, hc, { transform: 'rotate(-4 20 7)' });
    if (v === 0) {   // 双马尾：垂在肩外，比披肩发更往外更往下
      s += ell(-24.4, 15.6, 4.8, 13.2, hc, { transform: 'rotate(12 -24.4 15.6)' }) +
        ell(24.4, 15.6, 4.8, 13.2, hc, { transform: 'rotate(-12 24.4 15.6)' });
    } else if (v === 2) {   // 高马尾：从头顶往右后方甩
      s += path('M5 -14.6 C 14 -20 21.6 -13 21.8 -3 C 22 6 19.4 13 15.6 16.6 C 17.6 8.6 15.4 0.4 9 -5.4 Z', hc);
    }
    return s;
  }
  /* 女生的刘海（盖住额头，边缘有点碎） */
  function girlFringe(hc, v) {
    if (v === 1) {   // 中长发：侧分，右边短一点
      return path('M-17 -2.2 C -18 -21.4 12 -23 17.4 -3.4 C 11 -9.4 3 -10.6 -3.6 -8.6 C -9 -6.8 -14 -5.2 -17 -2.2 Z', hc);
    }
    // 齐刘海：平一点，中间略短
    return path('M-17 -2.2 C -17.6 -21.4 17.6 -21.4 17 -2.2 C 14.6 -9 6.4 -9.8 0 -8.6 C -7 -9.8 -13.6 -7.4 -17 -2.2 Z', hc);
  }
  /* 耳前的碎发：只贴太阳穴，不能压到脸颊和下巴，否则像络腮胡 */
  function templeWisp(hc) {
    return path('M-16.6 -6.4 C -18.2 -1.4 -18 2.6 -17.4 5.6 C -16 4 -15.6 0 -15.8 -5.4 Z', hc) +
      path('M16.6 -6.4 C 18.2 -1.4 18 2.6 17.4 5.6 C 16 4 15.6 0 15.8 -5.4 Z', hc);
  }
  /* 五官：女生加睫毛、腮红重一点；男生加眉毛、腮红淡 */
  function faceCore(g, wrap) {
    var o = '';
    var eyes = ell(-6.4, -0.2, 4.6, 5.5, '#fff') + ell(6.4, -0.2, 4.6, 5.5, '#fff') +
      circ(-5.5, 0.7, 2.5, INK) + circ(7.3, 0.7, 2.5, INK) +
      circ(-6.5, -0.5, .95, '#fff') + circ(6.3, -0.5, .95, '#fff');
    o += wrap ? '<g class="eyes">' + eyes + '</g>' : eyes;
    if (g) {
      // 女生不画眉毛（刘海压着，画出来显凶），靠发型/蝴蝶结/耳钉区分
    } else {
      o += path('M-9.6 -4.6 L-4.4 -5.4', 'none', { stroke: INK, 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-opacity': .78 }) +
        path('M4.4 -5.4 L9.6 -4.6', 'none', { stroke: INK, 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-opacity': .78 });
    }
    o += path('M-3.2 8.4 Q0 11.8 3.2 8.4', 'none', { stroke: '#c8795f', 'stroke-width': 1.7, 'stroke-linecap': 'round' });
    o += ell(-10.8, 6.4, 3.2, 2, CHEEK, { opacity: g ? '.55' : '.34' }) + ell(10.8, 6.4, 3.2, 2, CHEEK, { opacity: g ? '.55' : '.34' });
    return o;
  }

  /* ---------- 卡通头部：背面（后脑勺是头发） ---------- */
  function headBack(g, v, color) {
    var hc = (g ? GHAIRC : HAIRC)[v], hh = (g ? GHAIRH : HAIRH)[v], s = '';
    if (g) {
      s += girlHairMass(hc);                                                     // 长发垂到肩
      if (v === 0) {   // 双马尾
        s += ell(-20.4, 14, 6, 12.4, hc, { transform: 'rotate(22 -20.4 14)' }) + ell(20.4, 14, 6, 12.4, hc, { transform: 'rotate(-22 20.4 14)' });
        s += bow(-16.2, 1.4, color) + bow(16.2, 1.4, color);
      } else if (v === 2) {   // 高马尾 + 蝴蝶结
        s += circ(0, -19.8, 9.4, hc);
        s += path('M10 -14 C 21 -8 24 8 19 20 C 16.6 11 13 3 7 -3 Z', hc);
        s += bow(16.4, -1.6, color);
      } else {                // 中长发：只在发尾加一道光
        s += path('M-13.4 27.4 C -9 31.4 9 31.4 13.4 27.4', 'none', { stroke: hh, 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-opacity': .55 });
      }
    }
    if (!g) s += rect(-5.4, 8, 10.8, 16, 4.8, SKIN_D);                            // 脖子（女生被长发挡住，不用画）
    s += circ(-16.9, 3.2, 3.5, SKIN_D) + circ(16.9, 3.2, 3.5, SKIN_D);          // 耳尖露出来一点
    s += circ(0, 0, 17, hc);
    // 发丝：一大块柔光 + 两缕收边 + 男生一撮翘起来的呆毛
    s += ell(-5.4, -8.6, 8.6, 5.8, hh, { opacity: '.38' });
    s += path('M-13.6 -3.4 C -12.4 7.6 -8.4 13.6 -3.4 16', 'none', { stroke: hh, 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-opacity': .5 }) +
      path('M13.6 -3.4 C 12.4 7.6 8.4 13.6 3.4 16', 'none', { stroke: hh, 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-opacity': .5 });
    // 男生头顶那撮翘起来的短发（实心，不能画成空心圆环，否则像发箍）
    if (!g && v === 0) s += path('M-5.6 -15.4 C -3.2 -23.4 3.2 -24 6.4 -16.4 C 3 -19.8 -1.6 -19.6 -5.6 -15.4 Z', hc);
    if (!g && v === 2) s += path('M-12.4 -13.2 C -7.4 -21.6 7.4 -21.6 12.4 -13.2 C 5.4 -17.4 -5.4 -17.4 -12.4 -13.2 Z', hc);
    // 回头时露出的正脸
    s += '<g class="face">' + ell(0, 2.6, 13.4, 12.6, SKIN) + faceCore(g) + '</g>';
    return s;
  }
  /* ---------- 卡通头部：正面（脸一直露着） ---------- */
  function headFront(g, v, color) {
    var hc = (g ? GHAIRC : HAIRC)[v], hh = (g ? GHAIRH : HAIRH)[v], s = '';
    if (g) s += girlSideLocks(hc, v);
    s += rect(-5.4, 8, 10.8, 16, 4.8, SKIN_D);                                   // 脖子（压在长发之上，脖子两侧才是头发）
    s += circ(-17.2, 2.4, 4.6, SKIN_D) + circ(17.2, 2.4, 4.6, SKIN_D);           // 耳朵
    s += circ(0, 0, 17, SKIN);                                                   // 脸
    if (g) {
      s += girlFringe(hc, v);                                                    // 刘海
      s += templeWisp(hc);                                                       // 耳前碎发
      if (v === 0) s += bow(-14.6, -6.4, color) + bow(14.6, -6.4, color);
      else if (v === 2) s += bow(13.4, -8.6, color, .9);
      else s += rect(9.2, -10.4, 7.6, 3.4, 1.7, color, { transform: 'rotate(-24 13 -8.6)' });
      // 小耳钉
      s += circ(-17.4, 6.8, 1.6, '#ffffff', { stroke: '#e3dccd', 'stroke-width': .7 }) + circ(17.4, 6.8, 1.6, '#ffffff', { stroke: '#e3dccd', 'stroke-width': .7 });
    } else {
      // 短发：碎刘海 + 两撮鬓角
      s += path('M-17.6 -2.6 C -16.6 -18.6 16.6 -18.6 17.6 -2.6 C 13 -8.8 9 -10 5.6 -8.6 C 2.4 -11.6 -4.4 -11.4 -7.4 -8.8 C -11.4 -10.2 -14.6 -8.2 -17.6 -2.6 Z', hc);
      s += path('M-17.4 -1.6 C -17.8 2.4 -17.4 5.6 -16.6 7.4 C -15.6 6 -15.6 2 -15.8 -1.6 Z', hc) +
        path('M17.4 -1.6 C 17.8 2.4 17.4 5.6 16.6 7.4 C 15.6 6 15.6 2 15.8 -1.6 Z', hc);
      if (v === 0) s += path('M-1.4 -16.2 C 1.4 -23.6 7 -23 8 -17.4 C 4.4 -21 -0.4 -20.6 -1.4 -16.2 Z', hc);   // 呆毛（实心）
      if (v === 2) s += path('M-12.4 -13.2 C -7.4 -21.6 7.4 -21.6 12.4 -13.2 C 5.4 -17.4 -5.4 -17.4 -12.4 -13.2 Z', hc);  // 蓬一点
    }
    s += ell(-4.6, -9.6, 6.6, 4.2, hh, { opacity: '.3' });
    s += path('M-11.6 -11.6 C -5 -16.4 4.6 -16.8 10.6 -12', 'none', { stroke: hh, 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-opacity': .5 });
    s += '<g class="face-f">' + faceCore(g, true) + '</g>';
    return s;
  }

  /* ---------- 角色：学生（背面坐姿，原点=头部中心） ---------- */
  function studentFigure(st, color, uni) {
    var g = st.gender === 'F';
    uni = uni || UNI_COLOR;
    var v = hash(st.id || st.name) % 3;
    var s = '';
    // 举手的手臂（默认隐藏）
    s += '<g class="arm">' + sleeveUp(1) + '</g>';
    // 身体：校服（背面）
    s += uniBack();
    s += '<g class="head">' + headBack(g, v, color) + '</g>';
    s += '<g class="zz">' + txt(16, -18, 'z', { 'font-size': 11, 'font-weight': 700, fill: '#9a9a9a' }) + txt(24, -28, 'z', { 'font-size': 8, 'font-weight': 700, fill: '#b5b5b5' }) + '</g>';
    return s;
  }

  /* ---------- 角色：学生（正面坐姿，老师视角用；原点=头部中心，脸一直露着） ---------- */
  function studentFront(st, color, uni) {
    var g = st.gender === 'F';
    uni = uni || UNI_COLOR;
    var v = hash(st.id || st.name) % 3;
    var s = '';
    // 举手：学生的右手在画面左边
    s += '<g class="arm">' + sleeveUp(-1) + '</g>';
    s += uniFront(DOME.stu, uni, 12);
    s += '<g class="head">' + headFront(g, v, color) + '</g>';
    s += '<g class="zz">' + txt(16, -18, 'z', { 'font-size': 11, 'font-weight': 700, fill: '#9a9a9a' }) + txt(24, -28, 'z', { 'font-size': 8, 'font-weight': 700, fill: '#b5b5b5' }) + '</g>';
    return s;
  }

  /* ---------- 角色：老师（背影，老师视角站在讲台后面） ---------- */
  function teacherBack(t) {
    var f = t.gender === 'F', s = '';
    var JC = f ? CARD : JK, JCD = f ? CARD_D : JK_D, hc = f ? HAIRC[1] : HAIRC[2];
    s += '<g class="t-arm">' + path('M30 44 C 42 26 46 8 48 -12', 'none', { stroke: JC, 'stroke-width': 11, 'stroke-linecap': 'round' }) +
      circ(48, -15, 6.5, SKIN, { stroke: SKIN_D, 'stroke-width': .9 }) + path('M49 -18 L 62 -72', 'none', { stroke: '#c9a46c', 'stroke-width': 3, 'stroke-linecap': 'round' }) + '</g>';
    // 身体：女老师浅蓝开衫 / 男老师深藏青西装
    s += path('M-44 92 C-46 52 -30 26 0 26 C30 26 46 52 44 92 Z', JC);
    s += path('M0 30 L0 92', 'none', { stroke: JCD, 'stroke-width': 2, 'stroke-opacity': .5 });
    // 衬衫领子（从后面看是一圈白边）
    s += path('M-12 23 Q0 30 12 23 L12.5 28.5 Q0 35.5 -12.5 28.5 Z', BLOUSE);
    var head = '';
    if (f) {
      // 女老师：披到上背的长发 + 丸子头 + 红发带
      head += path('M-20 0 C -23 12 -22.2 27 -15.6 33 C -8 37.6 8 37.6 15.6 33 C 22.2 27 23 12 20 0 C 15 -12 -15 -12 -20 0 Z', hc);
      head += circ(0, 0, 23, hc);
      head += circ(2, -28, 11.8, hc);
      head += rect(-6.8, -18.6, 17.6, 4.6, 2.3, '#ef5b4c', { transform: 'rotate(-6 2 -16)' });
      head += path('M-15 -10 C -8 -19 8 -20 15 -11', 'none', { stroke: HAIRH[1], 'stroke-width': 4.4, 'stroke-linecap': 'round', 'stroke-opacity': .8 });
    } else {
      head += rect(-6, 14, 12, 14, 5, SKIN_D);                                   // 脖子
      head += circ(-22.5, 3, 5.2, SKIN_D) + circ(22.5, 3, 5.2, SKIN_D);
      head += circ(0, 0, 23, hc);
      head += path('M-17 -9 C -9 -19 9 -20 17 -10', 'none', { stroke: HAIRH[2], 'stroke-width': 4.2, 'stroke-linecap': 'round', 'stroke-opacity': .8 });
      head += path('M-2 -21 C 6 -22 14 -17 18 -9', 'none', { stroke: HAIRH[2], 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-opacity': .6 });  // 侧分发缝
    }
    s += '<g class="t-head">' + head + '</g>';
    return s;
  }

  /* ---------- 角色：头像（正面，用于卡片） ---------- */
  function avatar(st, size, opts) {
    opts = opts || {};
    var color = opts.color || groupColor(st.group || 0);
    var g = st.gender === 'F';
    var v = hash(st.id || st.name) % 3;
    var s = '';
    s += uniFront(DOME.ava, opts.uni || UNI_COLOR, 18);
    s += headFront(g, v, color);
    var bg = opts.bg === false ? '' : circ(0, 8, 46, opts.bg || '#f3f3f2');
    return '<svg class="ava" viewBox="-46 -38 92 92" width="' + size + '" height="' + size + '" aria-hidden="true">' + bg + '<g transform="translate(0,6)">' + s + '</g></svg>';
  }

  /* ---------- 角色：老师（正面站立，原点=头部中心） ---------- */
  function teacherFigure(t) {
    var f = t.gender === 'F';
    var JC = f ? CARD : JK, JCD = f ? CARD_D : JK_D;
    var hc = f ? HAIRC[1] : HAIRC[2], hh = f ? HAIRH[1] : HAIRH[2];
    var s = '';
    // 指示棒手臂（默认隐藏，点名/讲课时抬起）
    s += '<g class="t-arm">' + path('M30 44 C 44 30 52 14 58 -4', 'none', { stroke: JC, 'stroke-width': 11, 'stroke-linecap': 'round' }) +
      circ(59, -7, 6.5, SKIN, { stroke: SKIN_D, 'stroke-width': .9 }) + path('M60 -8 L 92 -56', 'none', { stroke: '#c9a46c', 'stroke-width': 3, 'stroke-linecap': 'round' }) + '</g>';
    // 身体：女老师浅蓝开衫 / 男老师深藏青西装，里面都是白衬衫 V 领
    s += path('M-44 92 C-46 52 -30 26 0 26 C30 26 46 52 44 92 Z', JC);
    s += path('M-13.6 28.4 C -7 26.6 7 26.6 13.6 28.4 L 0 62 Z', BLOUSE);
    if (f) {
      s += path('M-44 74 C -26 80 26 80 44 74 L 44 92 L -44 92 Z', CARD_D, { 'fill-opacity': '.5' });
    } else {
      // 西装翻领
      s += path('M-16.6 28.4 L-4 66 L-17 82 Z', JK_D) + path('M16.6 28.4 L4 66 L17 82 Z', JK_D);
    }
    if (f) {
      // 白衬衫小圆领 + 红色挂绳工牌
      s += path('M0 29 C-5 26.5 -13 24.5 -17 27 C-17.5 34 -9 38.5 0 35 C9 38.5 17.5 34 17 27 C13 24.5 5 26.5 0 29 Z', '#fff');
      s += path('M-8.5 34 L0 60 L8.5 34', 'none', { stroke: '#ef5b4c', 'stroke-width': 2.2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
      s += rect(-7, 57, 14, 18, 2.2, '#fff') + rect(-7, 57, 14, 4.4, 2.2, '#ef5b4c') + rect(-4, 65, 8, 1.6, .8, '#d5d5d2') + rect(-4, 68.4, 5.5, 1.6, .8, '#d5d5d2');
    } else {
      // 尖领衬衫 + 蓝色领带
      s += path('M-13.4 27 C-9 25.6 -4 25.4 0 26.8 C4 25.4 9 25.6 13.4 27 L10.6 38 L0 33.4 L-10.6 38 Z', '#fff');
      s += path('M-4.4 32 L4.4 32 L6 63 L0 71 L-6 63 Z', '#2f7ff0');
      s += path('M0 26.4 L-2.4 33 L2.4 33 Z', '#2b6fd8');
    }
    var head = '';
    if (f) {
      // 女老师：披肩长发 + 丸子头 + 红发带 + 珍珠耳环
      head += path('M-23.4 -6 C -28 4 -28.4 20 -22.4 33 C -19.4 26 -19.2 8 -20.2 -5 Z', hc) +
        path('M23.4 -6 C 28 4 28.4 20 22.4 33 C 19.4 26 19.2 8 20.2 -5 Z', hc);      // 披在肩上的长发（发尾收细）
      head += rect(-6, 12, 12, 16, 5, SKIN_D);                                    // 脖子（压在长发之上）
      head += circ(0, -1, 23, hc);                                                // 后脑
      head += circ(2, -29, 10.8, hc);                                             // 发髻
      head += circ(0, 2.2, 21, SKIN);                                             // 脸
      head += path('M-20.4 -7.4 C -18 -21.4 -3 -26 9 -22.4 C 17.4 -20 21.4 -14 21.6 -6.4 C 12 -15.4 -7 -15.4 -20.4 -7.4 Z', hc);   // 刘海
      head += path('M-20.6 -8 C -22.6 -2 -22.4 3.6 -21.6 7.6 C -20 5.6 -19.6 0 -19.8 -7 Z', hc) +
        path('M20.6 -8 C 22.6 -2 22.4 3.6 21.6 7.6 C 20 5.6 19.6 0 19.8 -7 Z', hc);        // 耳前碎发
      head += rect(-5.6, -22.2, 13, 4.2, 2.1, '#ef5b4c', { transform: 'rotate(-5 1 -20)' });   // 红发带（绑在发髻根部）
      head += circ(-21.4, 9, 2.6, '#ffffff', { stroke: '#e3dccd', 'stroke-width': .7 });          // 珍珠耳环
      head += circ(21.4, 9, 2.6, '#ffffff', { stroke: '#e3dccd', 'stroke-width': .7 });
    } else {
      // 男老师：短背头 + 方框眼镜 + 粗眉毛
      head += rect(-6.4, 12, 12.8, 16, 5, SKIN_D);                                // 脖子
      head += circ(-22.4, 4, 5.2, SKIN_D) + circ(22.4, 4, 5.2, SKIN_D);           // 耳朵
      head += circ(0, -0.4, 23.6, hc);                                            // 头发
      head += ell(0, 3.6, 20, 19.4, SKIN);                                        // 脸（留出鬓发）
      head += path('M-22 -4 C -19.6 -22.6 4 -27 20.4 -8 C 14.6 -15 4.4 -16.6 -2 -12 C -9 -16.2 -17.6 -12.4 -22 -4 Z', hc);   // 短发（有刘海，不是秃）
      head += path('M-21.4 -1 C -21.8 3.4 -21.4 7.4 -20.4 9.4 C -19.4 7.8 -19.4 3 -19.6 -1 Z', hc) +
        path('M21.4 -1 C 21.8 3.4 21.4 7.4 20.4 9.4 C 19.4 7.8 19.4 3 19.6 -1 Z', hc);      // 鬓角
    }
    // 大眼睛 + 瞳孔高光
    head += ell(-8.2, 3.4, 4.9, 5.7, '#fff') + ell(8.2, 3.4, 4.9, 5.7, '#fff');
    head += '<g class="t-pupil">' + circ(-7.6, 4.6, 2.6, INK) + circ(8.8, 4.6, 2.6, INK) + '</g>';
    head += circ(-9, 2.8, .95, '#fff') + circ(7.4, 2.8, .95, '#fff');
    // 笑嘴 + 腮红
    head += path('M-4.2 13.4 Q0 17.8 4.2 13.4', 'none', { stroke: '#c8795f', 'stroke-width': 1.8, 'stroke-linecap': 'round' });
    head += ell(-14.4, 11.6, 3.6, 2.2, CHEEK, { opacity: f ? '.5' : '.26' }) + ell(14.4, 11.6, 3.6, 2.2, CHEEK, { opacity: f ? '.5' : '.26' });
    if (f) {
      // 女老师：只靠长发/发髻/发带/耳环区分，不画眉毛眼线（画了容易显凶）
    } else {
      // 男老师：方框眼镜 + 粗眉
      head += rect(-16.8, -3.2, 15.2, 13.8, 4.4, 'none', { stroke: '#4d4d4b', 'stroke-width': 1.7, 'fill': '#ffffff', 'fill-opacity': '.16' });
      head += rect(1.6, -3.2, 15.2, 13.8, 4.4, 'none', { stroke: '#4d4d4b', 'stroke-width': 1.7, 'fill': '#ffffff', 'fill-opacity': '.16' });
      head += path('M-1.4 1.6 L1.4 1.6', 'none', { stroke: '#4d4d4b', 'stroke-width': 1.9 });
      head += path('M-17.4 0.8 L-21.6 -1.4', 'none', { stroke: '#4d4d4b', 'stroke-width': 1.7 }) + path('M17.4 0.8 L21.6 -1.4', 'none', { stroke: '#4d4d4b', 'stroke-width': 1.7 });
      head += path('M-14 -7.2 L-3.8 -8', 'none', { stroke: INK, 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-opacity': .7 }) +
        path('M3.8 -8 L14 -7.2', 'none', { stroke: INK, 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-opacity': .7 });
    }
    s += '<g class="t-head">' + head + '</g>';
    return s;
  }
  function teacherAvatar(t, size, bg) {
    return '<svg class="ava" viewBox="-60 -50 120 120" width="' + size + '" height="' + size + '" aria-hidden="true">' +
      (bg === false ? '' : circ(0, 10, 60, bg || '#f3f3f2')) + '<g transform="translate(0,4)">' + teacherFigure(t) + '</g></svg>';
  }

  /* ---------- 课桌 ---------- */
  /* 举手：默认透明，随机点名选中时给座位加 .rk-hand 才显示（从袖口向上画出） */
  var ARM_UP = '<g class="arm-up">' +
    '<path class="sleeve" pathLength="1" d="M16 23 C 25 7 29 -8 28.4 -25" fill="none"' +
    ' stroke="#6287bf" stroke-width="9.8" stroke-linecap="round"/>' +
    '<path class="sheen" d="M18 20 C 25.6 5 28.6 -8 28.2 -22" fill="none"' +
    ' stroke="#f3f7ff" stroke-width="1.5" stroke-linecap="round" opacity=".85"/>' +
    '<circle class="palm" cx="28.4" cy="-33" r="6.8" fill="#f0c3a0"/>' +
    '<circle class="palm2" cx="28.4" cy="-33" r="4.2" fill="#fbddc0"/>' +
    '</g>';
  var BOOK = ['#efe4d1', '#dbe7f6', '#f2dada', '#dfeee1', '#ebe9e4', '#f6ecc9'];
  var SPINE = ['#cdb894', '#9fbde3', '#dfa9a9', '#a8cdb0', '#c9c6be', '#e2c66e'];
  function deskProps(x, y, W, seed) {
    var R = rng(seed), s = '';
    var leftKind = Math.floor(R() * 4), rightKind = Math.floor(R() * 4);
    function books(bx, by) {
      var n = 2 + Math.floor(R() * 2), out = '';
      for (var i = 0; i < n; i++) {
        var c = Math.floor(R() * BOOK.length);
        var ang = r1((R() - 0.5) * 14);
        var ox = bx + i * 1.6, oy = by - i * 2.2;
        out += '<g transform="rotate(' + ang + ' ' + r1(ox + 10) + ' ' + r1(oy + 13) + ')">' +
          rect(ox, oy, 21, 26, 1.5, BOOK[c], { stroke: SPINE[c], 'stroke-width': .8 }) + rect(ox, oy, 3, 26, 1, SPINE[c]) + '</g>';
      }
      return out;
    }
    function openBook(bx, by) {
      return '<g transform="rotate(' + r1((R() - 0.5) * 10) + ' ' + r1(bx + 13) + ' ' + r1(by + 10) + ')">' +
        rect(bx, by, 26, 19, 1.5, '#fff', { stroke: '#dcdcda', 'stroke-width': .8 }) +
        path('M' + r1(bx + 13) + ' ' + r1(by + 1) + 'V' + r1(by + 18), 'none', { stroke: '#d6d6d3', 'stroke-width': .8 }) +
        path('M' + r1(bx + 3) + ' ' + r1(by + 6) + 'h7M' + r1(bx + 3) + ' ' + r1(by + 10) + 'h7M' + r1(bx + 3) + ' ' + r1(by + 14) + 'h5M' + r1(bx + 16) + ' ' + r1(by + 6) + 'h7M' + r1(bx + 16) + ' ' + r1(by + 10) + 'h6', 'none', { stroke: '#cfcfcc', 'stroke-width': .9 }) + '</g>';
    }
    function bottle(bx, by) {
      var caps = ['#2f7ff0', '#e5483b', '#14b0a6', '#f2b01e', '#171717'];
      return circ(bx, by, 6.2, '#eaf3fc', { stroke: '#bcd5ee', 'stroke-width': .9 }) + circ(bx, by, 3.2, caps[Math.floor(R() * caps.length)]);
    }
    function pencil(bx, by) {
      var cs = ['#171717', '#e5483b', '#2f7ff0', '#7a5af5', '#f2b01e'];
      return '<g transform="rotate(' + r1((R() - 0.5) * 12) + ' ' + r1(bx + 11) + ' ' + r1(by + 4) + ')">' + rect(bx, by, 22, 7, 3.5, cs[Math.floor(R() * cs.length)]) + rect(bx + 3, by + 3, 10, 1.6, .8, '#fff', { opacity: '.6' }) + '</g>';
    }
    var L = [books, openBook, pencil, books];
    var Rr = [bottle, books, openBook, pencil];
    var lk = L[leftKind];
    if (lk === pencil) s += pencil(x + 5, y + 30); else if (lk === openBook) s += openBook(x + 3, y + 19); else s += lk(x + 5, y + 15);
    var rk = Rr[rightKind];
    if (rk === bottle) s += bottle(x + W - 13, y + 30);
    else if (rk === pencil) s += pencil(x + W - 27, y + 30);
    else if (rk === openBook) s += openBook(x + W - 29, y + 19);
    else s += rk(x + W - 29, y + 15);
    return s;
  }
  function desk(L, x, y) {
    var W = L.DW, D = L.DD, F = L.DF, G = L.LEG, s = '';
    s += rect(x + 4, y + D + F - 2, W - 8, G - 2, 2, '#000', { 'fill-opacity': '.045' });
    s += rect(x + 6, y + D + F - 3, 4, G, 1, '#d2d3d5') + rect(x + W - 10, y + D + F - 3, 4, G, 1, '#d2d3d5');
    s += rect(x + 0.5, y + D - 2, W - 1, F + 2, 2, 'url(#gDeskFace)');
    s += rect(x + 4, y + D + 1, W - 8, F - 4, 1, '#d4d4d2');
    s += rect(x, y, W, D, 3, 'url(#gDeskTop)', { stroke: '#e3e3e1', 'stroke-width': .8 });
    return s;
  }
  function chairSeat(cx, cy) {
    return rect(cx - 25, cy + 20, 50, 15, 5, '#f0f0ef', { stroke: '#e0e0de', 'stroke-width': .8 });
  }
  function chairBack(cx, cy) {
    return rect(cx - 20, cy + 50, 3.4, 14, 1, '#cfd0d2') + rect(cx + 16.6, cy + 50, 3.4, 14, 1, '#cfd0d2') +
      rect(cx - 24, cy + 32, 48, 20, 6, 'url(#gChair)', { stroke: '#dfdfdd', 'stroke-width': .8 }) +
      rect(cx - 18, cy + 35, 36, 2.4, 1.2, '#fff');
  }

  /* ---------- 阴影 ---------- */
  function deskShadow(L, x, y) {
    var W = L.DW, D = L.DD;
    return poly([[x + W - 2, y + 4], [x + W - 2, y + D], [x + 2, y + D], [x - 40, y + D + 50], [x + W - 46, y + D + 50], [x + W - 30, y + 30]], '#000', { 'fill-opacity': '.15' });
  }
  function seatShadow(cx, cy) {
    return poly([[cx + 24, cy + 34], [cx - 24, cy + 34], [cx - 58, cy + 76], [cx - 12, cy + 76]], '#000', { 'fill-opacity': '.12' }) +
      ell(cx - 8, cy + 22, 24, 10, '#000', { 'fill-opacity': '.07' });
  }

  /* ---------- 前墙：黑板 + 智慧屏 + 时钟 ---------- */
  /* back：老师视角时这面墙是后墙，黑板是一整块「后黑板」，中间的倒计时用粉笔写 */
  function chalkStar(x, y, r, c) {
    var pts = [];
    for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]); }
    return poly(pts, 'none', { stroke: c, 'stroke-width': 1.3, 'stroke-linejoin': 'round', opacity: '.75' });
  }
  function frontWall(L, b, back) {
    var s = '', W = L.W;
    s += rect(0, 0, W, L.FRONT, 0, 'url(#gWall)');
    s += rect(0, 0, W, 10, 0, '#ffffff');
    s += rect(0, 10, W, 1, 0, '#e4e4e2');
    s += rect(0, L.FRONT - 8, W, 8, 0, '#e6e6e4');
    s += rect(0, L.FRONT - 8, W, 1, 0, '#dcdcda');
    var BW = Math.min(800, L.gridW + 40), BH = 106, bx = (W - BW) / 2, by = 28;
    var SW = 292;
    var pw = (BW - SW - 16) / 2;
    // 黑板阴影
    s += rect(bx - 4, by + 4, BW + 8, BH + 10, 6, '#000', { 'fill-opacity': '.10', filter: 'url(#fxShadowS)' });
    s += rect(bx - 6, by - 6, BW + 12, BH + 12, 5, '#dcdddf');
    s += rect(bx - 6, by - 6, BW + 12, 2, 1, '#eeeeef');
    var sx = bx + pw + 8;
    if (back) {
      // 后黑板：一整块，用粉笔虚线分成三栏，角上画几笔板报装饰
      s += rect(bx, by, BW, BH, 2, 'url(#gChalk)');
      [bx + pw + 4, bx + BW - pw - 4].forEach(function (lx) { s += path('M' + r1(lx) + ' ' + (by + 12) + 'V' + (by + BH - 12), 'none', { stroke: '#f1f1ec', 'stroke-opacity': '.28', 'stroke-width': 1.2, 'stroke-dasharray': '3 6' }); });
      s += chalkStar(sx + 18, by + 20, 6, '#ffd76e') + chalkStar(sx + SW - 20, by + BH - 18, 5, '#9fd3ff');
      s += path('M' + r1(sx + SW - 40) + ' ' + (by + 16) + 'q6 -6 12 0 q6 6 12 0', 'none', { stroke: '#f6b8c8', 'stroke-width': 1.3, opacity: '.7', 'stroke-linecap': 'round' });
    } else {
      // 左板
      s += rect(bx, by, pw, BH, 2, 'url(#gChalk)');
      // 右板
      s += rect(bx + BW - pw, by, pw, BH, 2, 'url(#gChalk)');
      // 智慧屏
      s += rect(sx, by - 2, SW, BH + 4, 4, '#141414');
      s += rect(sx + 5, by + 3, SW - 10, BH - 6, 2, 'url(#gScreen)');
      s += rect(sx + 5, by + 3, SW - 10, (BH - 6) * 0.45, 2, '#fff', { opacity: '.06' });
    }
    // 黑板内容
    var chalk = 'font-family="Kaiti SC, STKaiti, KaiTi, 楷体, serif" fill="#f1f1ec"';
    s += '<g class="board-left' + (b.leftAct ? ' board-act' : '') + '" ' + chalk + (b.leftAct ? ' data-sact="' + b.leftAct + '"' : '') + '>';
    if (b.leftAct) s += rect(bx, by, pw, BH, 2, 'transparent', { 'class': 'board-hit' });
    s += txt(bx + 16, by + 24, escx(b.leftTitle || '今日课程'), { 'font-size': 14, opacity: '.95' });
    if (b.leftItems && b.leftItems.length) {
      // 今日课程：两列，按节次从上往下；上完的变淡打勾，正在上的用黄色粉笔
      if (b.leftProg) s += txt(bx + pw - 14, by + 24, escx(b.leftProg), { 'font-size': 11.5, opacity: '.6', 'text-anchor': 'end', 'font-family': 'inherit' });
      var items = b.leftItems.slice(0, 10), nr = items.length > 8 ? 5 : 4, lh = nr === 5 ? 14.2 : 17, fs = nr === 5 ? 11.5 : 12.5, colW = (pw - 30) / 2;
      items.forEach(function (it, i) {
        var col = Math.floor(i / nr), row = i % nr, x = bx + 16 + col * colW, y = by + (nr === 5 ? 43 : 47) + row * lh;
        var attr = { 'font-size': fs, 'class': 'lsn-' + it.st };
        if (it.st === 'past') attr.opacity = '.36';
        else if (it.st === 'now') { attr.fill = '#ffd76e'; attr['font-weight'] = 700; }
        else attr.opacity = '.86';
        if (it.mine && it.st !== 'now') attr.fill = '#bfe0ff';
        s += txt(x, y, escx(it.t) + (it.st === 'past' ? ' ✓' : ''), attr);
        if (it.st === 'now') s += rect(x - 9, y - 9, 4, 10, 2, '#ffd76e');
      });
    } else (b.leftLines || []).slice(0, 4).forEach(function (ln, i) {
      s += txt(bx + 16, by + 47 + i * 17, escx(ln), { 'font-size': 12.5, opacity: '.78' });
    });
    s += '</g>';
    var rx0 = bx + BW - pw + 16;
    s += '<g class="board-right' + (b.rightAct ? ' board-act' : '') + '" ' + chalk + (b.rightAct ? ' data-sact="' + b.rightAct + '"' : '') + '>';
    if (b.rightAct) s += rect(bx + BW - pw, by, pw, BH, 2, 'transparent', { 'class': 'board-hit' });
    s += txt(rx0, by + 24, escx(b.rightTitle || '值日'), { 'font-size': 14, opacity: '.95' });
    (b.rightLines || []).slice(0, 4).forEach(function (ln, i) {
      s += txt(rx0, by + 47 + i * 17, escx(ln), { 'font-size': 12.5, opacity: '.78' });
    });
    s += '</g>';
    // 智慧屏内容（后黑板上用粉笔字：数字是黄色粉笔）
    var cxs = sx + SW / 2;
    s += '<g class="screen' + (back ? ' chalk' : '') + '" ' + (back ? chalk : 'font-family="inherit" fill="#fff"') + ' text-anchor="middle">';
    s += txt(cxs, by + 26, escx(b.screenTop || ''), { 'font-size': back ? 12.5 : 12, opacity: '.85', 'class': 'scr-top', fill: back ? '#f6c3d0' : null });
    if (b.days !== undefined && b.days !== null) {
      s += txt(cxs - 26, by + 74, escx(b.countText !== undefined ? b.countText : '距' + (b.countLabel || '期末')), { 'font-size': 13, opacity: '.92', 'text-anchor': 'end', 'class': 'scr-lbl' });
      s += txt(cxs, by + 79, escx(String(b.days)), { 'font-size': 40, 'font-weight': 700, 'letter-spacing': '-1', 'class': 'scr-num', fill: back ? '#ffd76e' : null });
      s += txt(cxs + 30, by + 74, escx(b.unit || '天'), { 'font-size': 13, opacity: '.92', 'text-anchor': 'start', 'class': 'scr-unit' });
    }
    s += txt(cxs, by + 97, escx(b.screenBottom || ''), { 'font-size': 10.5, opacity: '.7', 'class': 'scr-bot' });
    s += '</g>';
    if (back) s += txt(W / 2, by + BH + 36, '后黑板', { 'class': 'zone-lbl', 'text-anchor': 'middle' });
    // 粉笔槽
    s += rect(bx - 4, by + BH + 6, BW + 8, 6, 2, '#d3d4d6');
    s += rect(bx + 40, by + BH + 6.8, 16, 3.4, 1.7, '#fbfbfb') + rect(bx + 62, by + BH + 6.8, 12, 3.4, 1.7, '#f6c9cf') + rect(bx + 80, by + BH + 6.8, 13, 3.4, 1.7, '#f4e3a1');
    s += rect(bx + BW - 80, by + BH + 4.5, 30, 6.5, 1.5, '#6b6f73') + rect(bx + BW - 80, by + BH + 4.5, 30, 2.4, 1, '#9a9ea2');
    // 两侧墙面：宽的时候放「本周之星」「本月寿星」展板，窄的时候只放公约纸和时钟
    var segL = bx - 6, segR = W - (bx + BW + 6);
    function paper(px, py) {
      return '<g transform="rotate(-3 ' + r1(px + 22) + ' ' + r1(py + 28) + ')">' +
        rect(px + 2, py + 3, 44, 58, 1, '#000', { 'fill-opacity': '.08', filter: 'url(#fxShadowS)' }) +
        rect(px, py, 44, 58, 1, '#fff') + rect(px + 8, py + 9, 28, 3, 1, '#e5483b', { opacity: '.85' }) +
        rect(px + 7, py + 19, 30, 1.6, .8, '#d5d5d3') + rect(px + 7, py + 25, 26, 1.6, .8, '#d5d5d3') + rect(px + 7, py + 31, 30, 1.6, .8, '#d5d5d3') +
        rect(px + 7, py + 37, 22, 1.6, .8, '#d5d5d3') + rect(px + 7, py + 43, 28, 1.6, .8, '#d5d5d3') + circ(px + 22, py + 2, 2.2, '#2f7ff0') + '</g>';
    }
    function clock(clx, cly) {
      var c = circ(clx + 2, cly + 4, 23, '#000', { 'fill-opacity': '.08', filter: 'url(#fxShadowS)' });
      c += circ(clx, cly, 23, '#fff', { stroke: '#dadad8', 'stroke-width': 2.5 });
      for (var i = 0; i < 12; i++) {
        var a = i * Math.PI / 6;
        c += T('line', { x1: r1(clx + Math.sin(a) * 17), y1: r1(cly - Math.cos(a) * 17), x2: r1(clx + Math.sin(a) * (i % 3 === 0 ? 13.5 : 15)), y2: r1(cly - Math.cos(a) * (i % 3 === 0 ? 13.5 : 15)), stroke: '#9a9a98', 'stroke-width': i % 3 === 0 ? 1.6 : 1 });
      }
      c += '<g class="clock" data-cx="' + r1(clx) + '" data-cy="' + r1(cly) + '">' +
        T('line', { 'class': 'clock-h', x1: r1(clx), y1: r1(cly), x2: r1(clx), y2: r1(cly - 9), stroke: INK, 'stroke-width': 2.4, 'stroke-linecap': 'round' }) +
        T('line', { 'class': 'clock-m', x1: r1(clx), y1: r1(cly), x2: r1(clx), y2: r1(cly - 14), stroke: INK, 'stroke-width': 1.6, 'stroke-linecap': 'round' }) +
        circ(clx, cly, 2, '#e5483b') + '</g>';
      return c;
    }
    // 展板：白底卡片 + 标题 + 最多 3 行名字
    function board(x, y, w, title, color, rows, act) {
      var h = 112, g = '<g class="wall-board"' + (act ? ' data-sact="' + act + '"' : '') + '>';
      g += rect(x + 3, y + 5, w, h, 6, '#000', { 'fill-opacity': '.09', filter: 'url(#fxShadowS)' });
      g += rect(x, y, w, h, 6, '#ffffff', { stroke: '#e3e3e1', 'stroke-width': .8 });
      g += rect(x, y, w, 4, 2, color);
      g += txt(x + 14, y + 26, escx(title), { 'font-size': 13, 'font-weight': 700, fill: '#2a2a29' });
      if (!rows.length) g += txt(x + 14, y + 56, '暂时还没有', { 'font-size': 11.5, fill: '#a8a8a5' });
      rows.slice(0, 3).forEach(function (r, i) {
        var yy = y + 40 + i * 23;
        g += rect(x + 10, yy, w - 20, 19, 9.5, '#f5f5f4');
        g += circ(x + 21, yy + 9.5, 5, i === 0 ? color : '#d9d9d6');
        g += txt(x + 32, yy + 13.5, escx(r[0]), { 'font-size': 11.5, 'font-weight': 600, fill: '#2a2a29' });
        if (r[1]) g += txt(x + w - 16, yy + 13.5, escx(r[1]), { 'font-size': 10.5, fill: '#8b8a85', 'text-anchor': 'end' });
      });
      return g + '</g>';
    }
    if (segL >= 260) {
      var bwL = Math.min(210, segL - 110);
      s += board(segL - 90 - bwL, 26, bwL, b.lTitle || '本周之星', '#f2b01e', (b.stars || []).map(function (x) { return [x.name, x.pts]; }), 'pt-board');
      s += paper(segL - 72, 40);
    } else if (segL > 70) s += paper(segL / 2 - 22, 46);
    if (segR >= 260) {
      var bwR = Math.min(210, segR - 110);
      s += clock(bx + BW + 6 + 52, 72);
      s += board(bx + BW + 6 + 96, 26, bwR, b.rTitle || '本月寿星', b.rColor || '#e5483b', (b.bdays || []).map(function (x) { return [x.name, x.date]; }), b.rAct || null);
    } else if (segR > 60) s += clock(bx + BW + 6 + segR / 2, 70);
    return s;
  }

  /* ---------- 讲台 ---------- */
  function podium(L, t) {
    var s = '', W = L.W;
    var pw = L.pw || Math.min(L.gridW + 60, 900), px = (W - pw) / 2, py = L.FRONT, ph = L.PLAT - 8;
    // 地台
    s += rect(px, py, pw, ph, 0, 'url(#gPlat)');
    s += rect(px, py, pw, 1, 0, '#e8e8e6');
    s += rect(px, py + ph, pw, 8, 0, '#e4e4e2');
    s += rect(px, py + ph, pw, 1, 0, '#d9d9d7');
    s += poly([[px + pw, py + ph + 8], [px, py + ph + 8], [px - 18, py + ph + 34], [px + pw - 18, py + ph + 34]], '#000', { 'fill-opacity': '.07', filter: 'url(#fxShadow)' });
    // 作业筐（讲台左边放了课桌就挪到最左，放不下就不画）
    var hx = px + 60, hy = py + 22, showB = true;
    if (L.side && L.side.l) { hx = px + 14; showB = (W - 240) / 2 - 44 - L.side.l * L.DW - px >= 92; }
    if (showB) {
    s += rect(hx - 8, hy + 10, 70, 46, 6, '#000', { 'fill-opacity': '.07', filter: 'url(#fxShadowS)' });
    s += rect(hx, hy, 70, 46, 5, '#ffffff', { stroke: '#dcdcda', 'stroke-width': .9 });
    s += rect(hx + 5, hy + 5, 60, 36, 3, '#f1f1ef');
    s += rect(hx + 9, hy + 9, 24, 28, 1.5, '#dbe7f6', { stroke: '#9fbde3', 'stroke-width': .7, transform: 'rotate(-6 ' + (hx + 21) + ' ' + (hy + 23) + ')' });
    s += rect(hx + 32, hy + 8, 24, 28, 1.5, '#f6ecc9', { stroke: '#e2c66e', 'stroke-width': .7, transform: 'rotate(5 ' + (hx + 44) + ' ' + (hy + 22) + ')' });
    s += rect(hx + 20, hy + 11, 24, 28, 1.5, '#ffffff', { stroke: '#d5d5d3', 'stroke-width': .7 });
    }
    // 讲桌
    var lw = 240, lx = (W - lw) / 2, ly = py + 12, ld = 46, lf = 30;
    var tx = W / 2 - 34, ty = ly - 52;
    s += '<g class="teacher" transform="translate(' + r1(tx) + ',' + r1(ty) + ') scale(1.2)">' +
      '<rect x="-60" y="-50" width="120" height="110" fill="transparent"/><g class="t-in">' + teacherFigure(t) + '</g></g>';
    s += poly([[lx + lw, ly + 6], [lx + lw, ly + ld + lf], [lx, ly + ld + lf], [lx - 40, ly + ld + lf + 34], [lx + lw - 40, ly + ld + lf + 34], [lx + lw - 26, ly + 40]], '#000', { 'fill-opacity': '.12', filter: 'url(#fxShadow)' });
    s += rect(lx, ly + ld - 2, lw, lf + 2, 2, 'url(#gLectFace)', { stroke: '#e1e1df', 'stroke-width': .8 });
    // 讲桌铭牌
    s += rect(lx + lw / 2 - 58, ly + ld + 6, 116, 18, 9, '#ffffff', { stroke: '#dcdcda', 'stroke-width': .8 });
    s += txt(lx + lw / 2, ly + ld + 19, escx(t.label || ''), { 'class': 'plate', 'text-anchor': 'middle' });
    s += rect(lx, ly, lw, ld, 3, 'url(#gDeskTop)', { stroke: '#e1e1df', 'stroke-width': .8 });
    // 桌面物件：笔记本电脑（看到的是屏幕背面）、作业本、马克杯、粉笔盒
    s += rect(lx + 156, ly + 7, 60, 33, 3, '#e4e5e7', { stroke: '#d1d2d4', 'stroke-width': .8 });
    s += circ(lx + 186, ly + 23, 4, '#cfd0d3');
    s += rect(lx + 16, ly + 12, 30, 26, 1.5, '#dbe7f6', { stroke: '#9fbde3', 'stroke-width': .8, transform: 'rotate(-4 ' + (lx + 31) + ' ' + (ly + 25) + ')' });
    s += rect(lx + 20, ly + 9, 30, 26, 1.5, '#efe4d1', { stroke: '#cdb894', 'stroke-width': .8 });
    s += rect(lx + 24, ly + 6, 30, 26, 1.5, '#f2dada', { stroke: '#dfa9a9', 'stroke-width': .8, transform: 'rotate(3 ' + (lx + 39) + ' ' + (ly + 19) + ')' });
    s += circ(lx + 132, ly + 26, 8.5, '#ffffff', { stroke: '#d7d7d5', 'stroke-width': 1 }) + circ(lx + 132, ly + 26, 6, '#8a5a3c') + circ(lx + 132, ly + 26, 6, 'none', { stroke: '#2f7ff0', 'stroke-width': 1.2 });
    s += rect(lx + 70, ly + 18, 22, 15, 1.5, '#fff', { stroke: '#d7d7d5', 'stroke-width': .8 }) + rect(lx + 73, ly + 21, 3, 9, 1, '#f1f1ec') + rect(lx + 78, ly + 21, 3, 9, 1, '#f6c9cf') + rect(lx + 83, ly + 21, 3, 9, 1, '#f4e3a1') + rect(lx + 88, ly + 21, 2, 9, 1, '#cfe3f7');
    return s;
  }

  /* ---------- 讲台（老师视角）：地台在最下面，讲桌朝向学生，老师背对镜头站在讲桌后 ---------- */
  function podiumFlip(L) {
    var s = '', W = L.W, pw = L.pw || Math.min(L.gridW + 60, 900), px = (W - pw) / 2, ph = L.PLAT - 8, py = L.H - L.WT - ph;
    s += rect(px, py, pw, ph, 0, 'url(#gPlat)');
    s += rect(px, py, pw, 2, 0, '#e4e4e2') + rect(px, py + 2, pw, 1, 0, '#efefed');
    var lw = 240, lx = (W - lw) / 2, ly = L.lecY, ld = 46, lf = 30;
    // 讲桌阴影（光从右上来，落在左下）
    s += poly([[lx + lw, ly + 6], [lx + lw, ly + ld + lf], [lx, ly + ld + lf], [lx - 34, ly + ld + lf + 26], [lx + lw - 34, ly + ld + lf + 26], [lx + lw - 20, ly + 40]], '#000', { 'fill-opacity': '.10', filter: 'url(#fxShadow)' });
    s += rect(lx, ly + ld - 2, lw, lf + 2, 2, 'url(#gLectFace)', { stroke: '#e1e1df', 'stroke-width': .8 });
    s += rect(lx + 14, ly + ld + 8, 64, 3, 1.5, '#d9d9d7') + rect(lx + lw - 78, ly + ld + 8, 64, 3, 1.5, '#d9d9d7');
    s += rect(lx, ly, lw, ld, 3, 'url(#gDeskTop)', { stroke: '#e1e1df', 'stroke-width': .8 });
    // 桌面：作业本、粉笔盒、马克杯、打开的笔记本电脑（屏幕朝老师）
    s += rect(lx + 16, ly + 10, 30, 26, 1.5, '#dbe7f6', { stroke: '#9fbde3', 'stroke-width': .8, transform: 'rotate(4 ' + (lx + 31) + ' ' + (ly + 23) + ')' });
    s += rect(lx + 20, ly + 8, 30, 26, 1.5, '#efe4d1', { stroke: '#cdb894', 'stroke-width': .8 });
    s += rect(lx + 70, ly + 16, 22, 15, 1.5, '#fff', { stroke: '#d7d7d5', 'stroke-width': .8 }) + rect(lx + 73, ly + 19, 3, 9, 1, '#f1f1ec') + rect(lx + 78, ly + 19, 3, 9, 1, '#f6c9cf') + rect(lx + 83, ly + 19, 3, 9, 1, '#f4e3a1');
    s += circ(lx + 112, ly + 24, 8.5, '#ffffff', { stroke: '#d7d7d5', 'stroke-width': 1 }) + circ(lx + 112, ly + 24, 6, '#8a5a3c');
    s += rect(lx + 150, ly + 4, 64, 30, 3, '#2b2f36') + rect(lx + 153, ly + 7, 58, 24, 1.5, 'url(#gScreen)') + rect(lx + 146, ly + 33, 72, 9, 2, '#e4e5e7', { stroke: '#d1d2d4', 'stroke-width': .8 });
    // 铭牌放在讲桌右侧（中间被老师挡住）
    s += rect(lx + lw - 118, ly + ld + 6, 112, 18, 9, '#ffffff', { stroke: '#dcdcda', 'stroke-width': .8 });
    return { base: s, plateX: lx + lw - 62, plateY: ly + ld + 19 };
  }
  function teacherFlip(L, t, pod) {
    var s = txt(pod.plateX, pod.plateY, escx(t.label || ''), { 'class': 'plate', 'text-anchor': 'middle' });
    var tx = L.W / 2 - 40, ty = L.H - 106;
    s += '<g clip-path="url(#clipRoom)"><g class="teacher back" transform="translate(' + r1(tx) + ',' + r1(ty) + ') scale(1.2)">' +
      '<rect x="-60" y="-60" width="120" height="110" fill="transparent"/><g class="t-in">' + teacherBack(t) + '</g></g></g>';
    return s;
  }

  /* ---------- 房间：地板、墙体、窗、门、后排陈设 ---------- */
  function room(L) {
    var s = '', W = L.W, H = L.H, WT = L.WT;
    s += rect(WT, L.FRONT, W - 2 * WT, H - L.FRONT - WT, 0, 'url(#gFloor)');
    s += rect(WT, L.FRONT, W - 2 * WT, H - L.FRONT - WT, 0, 'url(#pTiles)');
    // 窗户投下的光斑
    var nwin = Math.max(3, L.rows - 2), span = (H - L.FRONT - 160) / nwin;
    var lights = '';
    for (var i = 0; i < nwin; i++) {
      var y1 = L.FRONT + 120 + i * span, y2 = y1 + span * 0.62, xw = W - WT;
      lights += poly([[xw, y1], [xw, y2], [xw - 300, y2 + 120], [xw - 300, y1 + 120]], '#fff', { 'fill-opacity': '.75' });
    }
    s += '<g filter="url(#fxLight)">' + lights + '</g>';
    // 墙根暗角
    s += rect(WT, L.FRONT, W - 2 * WT, 26, 0, 'url(#gWallAO)');
    s += rect(WT, L.FRONT, 22, H - L.FRONT - WT, 0, 'url(#gWallAOx)');
    s += rect(W - WT - 22, L.FRONT, 22, H - L.FRONT - WT, 0, 'url(#gWallAOxr)');
    // 左右墙 + 后墙
    s += rect(0, L.FRONT - 2, WT, H - L.FRONT + 2, 0, '#fcfcfb') + rect(WT - 1, L.FRONT, 1, H - L.FRONT - WT, 0, '#e2e2e0');
    s += rect(W - WT, L.FRONT - 2, WT, H - L.FRONT + 2, 0, '#fcfcfb') + rect(W - WT, L.FRONT, 1, H - L.FRONT - WT, 0, '#e2e2e0');
    s += rect(0, H - WT, W, WT, 0, '#fcfcfb') + rect(WT, H - WT, W - 2 * WT, 1, 0, '#e2e2e0');
    // 右墙窗户
    for (var j = 0; j < nwin; j++) {
      var wy = L.FRONT + 120 + j * span;
      s += rect(W - WT + 3, wy, WT - 6, span * 0.62, 1, 'url(#gGlass)', { stroke: '#c9dcf1', 'stroke-width': .8 });
      s += rect(W - WT + 3, wy + span * 0.31 - 1, WT - 6, 2, 0, '#c9dcf1');
    }
    // 左墙前门、后门
    function door(y) {
      // 门洞 + 门垫（俯视）
      return rect(0, y, WT, 70, 0, '#f0f0ee') + rect(0, y, WT, 2, 0, '#d9d9d7') + rect(0, y + 68, WT, 2, 0, '#d9d9d7') +
        rect(WT + 6, y + 12, 26, 46, 4, '#e9e9e6', { stroke: '#dededb', 'stroke-width': .8 }) +
        rect(WT + 10, y + 16, 18, 38, 2, 'none', { stroke: '#dcdcd9', 'stroke-width': .8, 'stroke-dasharray': '2 2' });
    }
    s += door(L.FRONT + 6);
    s += door(H - WT - 150);
    // 后墙储物柜
    var lockN = Math.floor((W - 2 * WT - 360) / 58), lw = 54, lx0 = (W - lockN * 58) / 2 + 2, ly = H - WT - 40;
    s += poly([[lx0 + lockN * 58, ly], [lx0, ly], [lx0 - 30, ly + 30], [lx0 + lockN * 58 - 30, ly + 30]], '#000', { 'fill-opacity': '.05', filter: 'url(#fxShadow)' });
    for (var k = 0; k < lockN; k++) {
      var x = lx0 + k * 58;
      s += rect(x, ly, lw, 38, 3, '#ffffff', { stroke: '#e1e1df', 'stroke-width': .8 });
      s += rect(x + lw / 2 - 6, ly + 8, 12, 3, 1.5, '#d6d6d4');
      s += rect(x + 6, ly + 26, 10, 6, 1, ['#f3d9d6', '#dbe7f6', '#f6ecc9', '#dcefe9'][k % 4]);
    }
    // 绿植
    function plant(cx, cy, r) {
      return ell(cx - 8, cy + 10, r + 4, r * 0.5, '#000', { 'fill-opacity': '.08', filter: 'url(#fxShadowS)' }) +
        circ(cx, cy, r * 0.62, '#efe9df', { stroke: '#ddd4c5', 'stroke-width': 1 }) +
        ell(cx - r * 0.35, cy - r * 0.2, r * 0.55, r * 0.32, '#5fb276', { transform: 'rotate(-30 ' + r1(cx - r * 0.35) + ' ' + r1(cy - r * 0.2) + ')' }) +
        ell(cx + r * 0.38, cy - r * 0.1, r * 0.55, r * 0.3, '#3f9a5e', { transform: 'rotate(25 ' + r1(cx + r * 0.38) + ' ' + r1(cy - r * 0.1) + ')' }) +
        ell(cx, cy + r * 0.38, r * 0.5, r * 0.28, '#7cc48a', { transform: 'rotate(80 ' + r1(cx) + ' ' + r1(cy + r * 0.38) + ')' }) +
        ell(cx + r * 0.05, cy - r * 0.45, r * 0.42, r * 0.26, '#8fd09c', { transform: 'rotate(-80 ' + r1(cx + r * 0.05) + ' ' + r1(cy - r * 0.45) + ')' }) +
        circ(cx, cy, r * 0.14, '#2f7d4c');
    }
    function shade(x, y, w, h, rx, op) { return rect(x - 12, y + 12, w + 4, h + 2, rx || 6, '#000', { 'fill-opacity': op || '.08', filter: 'url(#fxShadow)' }); }
    function cabinet(x, y, w, h) { return shade(x, y, w, h, 4, '.08') + rect(x, y, w, h, 3, '#ffffff', { stroke: '#e1e1df', 'stroke-width': .8 }); }
    var BOOKC = ['#e5483b', '#2f7ff0', '#f2b01e', '#14b0a6', '#7a5af5', '#ebe9e4', '#dbe7f6', '#f2dada', '#dfeee1'];
    function shelfV(x, y, w, h) {
      var g = cabinet(x, y, w, h);
      for (var m = 0; m * 9 + 12 < h; m++) {
        var len = Math.min(w - 10, 16 + (hash('v' + x + y + m) % Math.max(4, w - 20)));
        g += rect(x + 5, y + 6 + m * 9, len, 6, 1, BOOKC[(m * 7 + Math.round(x)) % BOOKC.length], { opacity: m % 3 === 0 ? '.9' : '.55' });
      }
      return g;
    }
    function shelfH(x, y, w, h) {
      var g = cabinet(x, y, w, h);
      for (var m = 0; m * 9 + 12 < w; m++) {
        var len = Math.min(h - 10, 14 + (hash('h' + x + y + m) % Math.max(4, h - 18)));
        g += rect(x + 6 + m * 9, y + 5, 6, len, 1, BOOKC[(m * 5 + Math.round(y)) % BOOKC.length], { opacity: m % 3 === 1 ? '.9' : '.55' });
      }
      return g;
    }
    function rug(x, y, w, h, fill, line) {
      return rect(x, y, w, h, Math.min(28, h / 2), fill, { stroke: line, 'stroke-width': 1 }) +
        rect(x + 8, y + 8, w - 16, h - 16, Math.min(22, h / 2 - 8), 'none', { stroke: line, 'stroke-width': 1, 'stroke-dasharray': '3 5' });
    }
    function beanbag(bx, by, c, cs) {
      return ell(bx - 7, by + 9, 20, 16, '#000', { 'fill-opacity': '.08', filter: 'url(#fxShadowS)' }) +
        ell(bx, by, 19, 16, c, { stroke: cs, 'stroke-width': 1 }) + ell(bx - 3, by - 4, 9, 6, '#fff', { opacity: '.5' });
    }
    function roundTable(cx, cy, r) {
      return circ(cx - 9, cy + 11, r + 1, '#000', { 'fill-opacity': '.09', filter: 'url(#fxShadow)' }) + circ(cx, cy, r, '#ffffff', { stroke: '#e0e0de', 'stroke-width': .9 });
    }
    function zoneLabel(x, y, t) { return txt(x, y, t, { 'class': 'zone-lbl', 'text-anchor': 'middle' }); }
    // 卫生角的值日牌：今天值日的同学，点开是整周的值日表
    function dutyCard(x, y, w, du) {
      var names = du.names || [], two = w >= 128, per = two ? 2 : 1, max = two ? 6 : 3, shown = names.slice(0, names.length > max ? max - 1 : max);
      var rows = Math.max(1, Math.ceil((shown.length + (names.length > max ? 1 : 0)) / per)), h = 38 + rows * 21 + 6;
      var g = '<g class="wall-board duty-board" data-sact="duty-open">';
      g += rect(x + 3, y + 5, w, h, 6, '#000', { 'fill-opacity': '.09', filter: 'url(#fxShadowS)' });
      g += rect(x, y, w, h, 6, '#ffffff', { stroke: '#e3e3e1', 'stroke-width': .8 });
      g += rect(x, y, w, 4, 2, '#14b0a6');
      g += txt(x + (w < 84 ? w / 2 : 12), y + 24, '今日值日', { 'font-size': w < 84 ? 11.5 : 12.5, 'font-weight': 700, fill: '#2a2a29', 'text-anchor': w < 84 ? 'middle' : 'start' });
      if (w >= 112) g += txt(x + w - 10, y + 24, escx(du.day || ''), { 'font-size': 10.5, fill: '#8b8a85', 'text-anchor': 'end' });
      if (!names.length) g += txt(x + w / 2, y + 50, du.set ? '今天没安排' : '点这里排', { 'font-size': 10.5, fill: '#a8a8a5', 'text-anchor': 'middle' });
      var cw = (w - 20 - (per - 1) * 6) / per;
      shown.forEach(function (n, i) {
        var cx = x + 10 + (i % per) * (cw + 6), cy = y + 34 + Math.floor(i / per) * 21;
        g += rect(cx, cy, cw, 17, 8.5, i === 0 ? '#e3f5f2' : '#f5f5f4') + txt(cx + cw / 2, cy + 12.4, escx(n), { 'font-size': 10.5, 'font-weight': i === 0 ? 700 : 500, fill: '#2a2a29', 'text-anchor': 'middle' });
      });
      if (names.length > max) { var k = shown.length, mx = x + 10 + (k % per) * (cw + 6), my = y + 34 + Math.floor(k / per) * 21; g += rect(mx, my, cw, 17, 8.5, '#f5f5f4') + txt(mx + cw / 2, my + 12.4, '+' + (names.length - shown.length) + ' 人', { 'font-size': 10.5, fill: '#8b8a85', 'text-anchor': 'middle' }); }
      return g + '</g>';
    }
    var gx0 = L.gx0, gx1 = L.gx1;
    var lx0 = WT + 8, lx1 = gx0 - 70, zl = lx1 - lx0;
    var rx1 = W - WT - 8, rx0 = gx1 + 70, zr = rx1 - rx0;
    var y0 = L.row0 - 6, y1 = H - WT - 64, zh = y1 - y0;
    // 饮水机 + 前角绿植（右前）
    var wx = W - WT - 92, wy2 = L.FRONT + 22;
    s += rect(wx - 6, wy2 + 6, 34, 34, 4, '#000', { 'fill-opacity': '.08', filter: 'url(#fxShadowS)' });
    s += rect(wx, wy2, 32, 32, 4, '#ffffff', { stroke: '#dededc', 'stroke-width': .8 });
    s += circ(wx + 16, wy2 + 16, 11, '#cfe3f7', { stroke: '#a9c9ec', 'stroke-width': 1 }) + circ(wx + 16, wy2 + 16, 4.5, '#2f7ff0', { opacity: '.85' });
    s += plant(W - WT - 40, L.FRONT + 46, 20);
    if (zl < 130) {
      // 窄布局：书架缩在左后
      s += shelfV(WT + 18, H - WT - 132, 50, 120);
      var gx = WT + 34, gy = H - WT - 186;
      s += circ(gx + 3, gy + 4, 12, '#000', { 'fill-opacity': '.08', filter: 'url(#fxShadowS)' });
      s += circ(gx, gy, 12, '#e9e9e7', { stroke: '#d4d4d2', 'stroke-width': 1 }) + circ(gx, gy, 8.5, '#d9d9d7');
    } else {
      // —— 左侧上：图书角 ——
      var bandA = zh * 0.5, ay = y0;
      s += shelfV(lx0, ay, 42, bandA - 30);
      if (zl >= 220) s += shelfH(lx0 + 52, ay, Math.min(zl - 60, 220), 40);
      var rgW = Math.min(zl - 60, 290), rgH = Math.min(bandA - (zl >= 220 ? 92 : 44), 220);
      var rgX = lx0 + 56 + (zl - 60 - rgW) / 2, rgY = ay + (zl >= 220 ? 56 : 8) + (bandA - (zl >= 220 ? 92 : 44) - rgH) / 2;
      s += rug(rgX, rgY, rgW, rgH, '#f3f1ed', '#e6e1d8');
      var tcx = rgX + rgW / 2, tcy = rgY + rgH / 2, tr = Math.min(30, rgW * 0.16);
      function readTable() {
        return roundTable(tcx, tcy, tr) +
          '<g transform="rotate(-12 ' + r1(tcx - 4) + ' ' + r1(tcy) + ')">' + rect(tcx - 18, tcy - 9, 26, 18, 1.5, '#fff', { stroke: '#d8d8d5', 'stroke-width': .8 }) + T('line', { x1: r1(tcx - 5), y1: r1(tcy - 8), x2: r1(tcx - 5), y2: r1(tcy + 8), stroke: '#d6d6d3', 'stroke-width': .8 }) + '</g>' +
          circ(tcx + 13, tcy + 10, 5.5, '#fff', { stroke: '#d7d7d5', 'stroke-width': 1 }) + circ(tcx + 13, tcy + 10, 3.6, '#8a5a3c');
      }
      var bags = [[-1, -0.55, '#dbe7f6', '#b9cfec'], [1, -0.5, '#f6ecc9', '#e6d394'], [-0.85, 0.7, '#f3d9d6', '#e3b6b0'], [0.9, 0.65, '#dcefe9', '#a9d5c5']];
      var ox = Math.min(rgW / 2 - 28, tr + 40), oy = Math.min(rgH / 2 - 24, tr + 20);
      if (rgW >= 250 && rgH >= 180) {
        // 双人小沙发靠在地毯上沿
        var sfW = 120, sfX = tcx - sfW / 2, sfY = rgY + 14;
        s += rect(sfX - 8, sfY + 10, sfW + 4, 36, 10, '#000', { 'fill-opacity': '.08', filter: 'url(#fxShadowS)' });
        s += rect(sfX, sfY, sfW, 38, 10, '#ffffff', { stroke: '#dcdcda', 'stroke-width': .9 }) + rect(sfX + 6, sfY + 12, sfW / 2 - 9, 22, 6, '#f1f1ef') + rect(sfX + sfW / 2 + 3, sfY + 12, sfW / 2 - 9, 22, 6, '#f1f1ef');
        s += rect(sfX + 14, sfY + 15, 18, 12, 4, '#f6ecc9') + rect(sfX + sfW - 32, sfY + 15, 18, 12, 4, '#dbe7f6');
        tcy += 22;
        bags = [[-1, 0.75, '#dbe7f6', '#b9cfec'], [1, 0.75, '#f6ecc9', '#e6d394'], [-1.25, -0.1, '#f3d9d6', '#e3b6b0'], [1.25, -0.1, '#dcefe9', '#a9d5c5']];
      }
      s += readTable();
      bags.slice(0, rgW >= 170 ? 4 : 3).forEach(function (p) { s += beanbag(tcx + p[0] * ox, tcy + p[1] * oy * 1.4, p[2], p[3]); });
      if (rgW >= 200) { s += circ(rgX + rgW - 22, rgY + rgH - 22, 11, '#fff', { stroke: '#dcdcda', 'stroke-width': 1 }) + circ(rgX + rgW - 22, rgY + rgH - 22, 5, '#ffe7a3'); }
      s += zoneLabel(rgX + rgW / 2, rgY + rgH + 20, '图书角');
      // —— 左侧中：荣誉展柜 ——
      var by2 = ay + bandA + 8, bh2 = Math.min(150, zh * 0.24);
      s += cabinet(lx0, by2, 42, bh2);
      s += circ(lx0 + 21, by2 + 22, 11, '#cfe3f7', { stroke: '#8fb7e6', 'stroke-width': 1 }) + path('M' + (lx0 + 14) + ' ' + (by2 + 18) + 'q5 -4 9 1 q3 5 8 1', 'none', { stroke: '#5fb276', 'stroke-width': 2.2, 'stroke-linecap': 'round' });
      for (var tp = 0; tp < 3 && by2 + 52 + tp * 30 < by2 + bh2 - 6; tp++) {
        var ty = by2 + 52 + tp * 30;
        s += circ(lx0 + 21, ty, 9, '#f6d37a', { stroke: '#d9ad3c', 'stroke-width': 1 }) + circ(lx0 + 21, ty, 4, '#e9bd4f') + rect(lx0 + 9, ty - 2, 4, 5, 2, '#d9ad3c') + rect(lx0 + 29, ty - 2, 4, 5, 2, '#d9ad3c');
      }
      // 荣誉墙：真柜子 + 三个相框，照片是从「荣誉展柜」面板里传上来的
      var hon = (L.honor || []).slice(0, 3);
      var showW = Math.min(zl - 64, 168);
      if (showW >= 84) {
        var showX = lx0 + 54, showY = by2 + 8, showH = 62;
        var fw = Math.min(42, (showW - 14) / 3 - 7), fh = Math.round(fw * 0.82);
        var gap = (showW - 10 - fw * 3) / 2, fy = showY + 9, fcx = showX + showW / 2, fcy = showY + showH / 2;
        var gxm = function (x) { return FLIPTXT ? 2 * fcx - x : x; };
        var gym = function (y) { return FLIPTXT ? 2 * fcy - y : y; };
        var shelf = cabinet(showX, showY, showW, showH);            // 柜体
        shelf += rect(showX + 3, showY + showH - 8, showW - 6, 3, 1, '#000', { 'fill-opacity': '.07' }); // 台面阴影
        var hitW = [];
        for (var hi = 0; hi < 3; hi++) {
          var fx = showX + 6 + hi * (fw + gap), hh = hon[hi];
          hitW.push([fx - 3, fy - 3, fw + 6, fh + 6]);
          shelf += rect(fx - 3, fy - 2.5, fw + 6, fh + 6, 2.5, '#fffdf8',
            { stroke: '#e0d6c6', 'stroke-width': 1 });
          if (hh) {
            shelf += '<image href="' + escx(hh.u) + '" x="' + r1(fx) + '" y="' + r1(fy) +
              '" width="' + r1(fw) + '" height="' + r1(fh) + '" preserveAspectRatio="xMidYMid slice"/>';
            shelf += rect(fx, fy, fw, fh, 1, '#fff', { 'fill-opacity': '.10' });     // 玻璃反光
          } else {
            shelf += rect(fx, fy, fw, fh, 1.5, '#f7f5f0',
              { stroke: '#d9d4ca', 'stroke-width': .9, 'stroke-dasharray': '3 2.4' });
            shelf += circ(fx + fw / 2, fy + fh / 2 - 2, 5.5, '#e9e3d8');
            shelf += path('M' + r1(fx + fw / 2 - 2.6) + ' ' + r1(fy + fh / 2 - 2) + 'h5.2M' +
              r1(fx + fw / 2) + ' ' + r1(fy + fh / 2 - 4.6) + 'v5.2', 'none',
              { stroke: '#b8b0a1', 'stroke-width': 1.3, 'stroke-linecap': 'round' });
          }
        }
        s += '<g class="honorshow">' + '<g transform="' + (FLIPTXT ? 'rotate(180 ' + r1(fcx) + ' ' + r1(fcy) + ')' : '') + '">' +
          shelf + '</g>';
        hitW.forEach(function (b, bi) {
          s += '<rect class="hon-hit" data-hi="' + bi + '" x="' + r1(gxm(b[0] + b[2])) + '" y="' + r1(gym(b[1] + b[3])) +
            '" width="' + r1(b[2]) + '" height="' + r1(b[3]) + '" fill="transparent"/>';
        });
        s += '</g>';
        s += zoneLabel(fcx, by2 + 88, hon.length ? '荣誉展柜 · 点相框换照片' : '荣誉展柜 · 点相框放照片');
      }
      // —— 左侧下：卫生角 ——
      var gyy = Math.max(by2 + bh2 + 40, y1 - 120), gxx = lx0 + 18;
      if (gyy + 40 < H - WT - 150 || gyy < y1) {
        s += circ(gxx + 3, gyy + 4, 13, '#000', { 'fill-opacity': '.08', filter: 'url(#fxShadowS)' }) + circ(gxx, gyy, 13, '#e9e9e7', { stroke: '#d4d4d2', 'stroke-width': 1 }) + circ(gxx, gyy, 9, '#d9d9d7');
        s += circ(gxx + 31, gyy + 4, 13, '#000', { 'fill-opacity': '.08', filter: 'url(#fxShadowS)' }) + circ(gxx + 28, gyy, 13, '#dbe7f6', { stroke: '#a9c3e6', 'stroke-width': 1 }) + circ(gxx + 28, gyy, 9, '#c6d9f2');
        s += T('line', { x1: gxx + 52, y1: gyy - 20, x2: gxx + 60, y2: gyy + 38, stroke: '#c9a46c', 'stroke-width': 3, 'stroke-linecap': 'round' });
        s += path('M' + (gxx + 52) + ' ' + (gyy + 36) + 'l15 -2 l4 17 l-21 3 z', '#e8d6a8', { stroke: '#d6bf86', 'stroke-width': .8 });
        s += T('line', { x1: gxx + 74, y1: gyy - 18, x2: gxx + 78, y2: gyy + 34, stroke: '#9fb4c9', 'stroke-width': 3, 'stroke-linecap': 'round' }) + ell(gxx + 78, gyy + 38, 10, 6, '#e6ecf2', { stroke: '#c5d2df', 'stroke-width': 1 });
        s += zoneLabel(gxx + 40, gyy + 64, '卫生角');
        var dw = Math.min(156, zl - 112);
        if (L.duty && dw >= 58) {
          if (L.flip) {   // 房间转了 180°，值日牌整张转回来，保持正着读
            FLIPTXT = false;
            var dcy = gyy - 34 + (38 + Math.max(1, Math.ceil(Math.min((L.duty.names || []).length, dw >= 128 ? 6 : 3) / (dw >= 128 ? 2 : 1))) * 21 + 6) / 2;
            s += '<g transform="rotate(180 ' + r1(gxx + 100 + dw / 2) + ' ' + r1(dcy) + ')">' + dutyCard(gxx + 100, gyy - 34, dw, L.duty) + '</g>';
            FLIPTXT = true;
          } else s += dutyCard(gxx + 100, gyy - 34, dw, L.duty);
        }
        else if (zl >= 200) s += plant(lx1 - 30, gyy + 4, 24);
      }
    }
    if (zr >= 130) {
      // —— 右侧上：作业收纳架（一格一科：纸摞的高度 = 还没批的份数，点一格看这一科） ——
      var slots = (L.hwslot && L.hwslot.length ? L.hwslot.map(function (x) { return x.s; })
        : (L.subjects || ['语文', '数学', '英语', '物理', '道法', '历史'])).slice(0, 6);
      var hwMeta = {};
      (L.hwslot || []).forEach(function (x) { hwMeta[x.s] = x; });
      var PAPER = ['#f4ecd8', '#eef3fa', '#f7eeee', '#eef6ef', '#f5f0fa'];
      var LIP = [['#cfe0f4', '#9dbede'], ['#f6e7bd', '#dcc07a'], ['#f6dcd9', '#dcaeaa'],
                 ['#d9eee0', '#a5cdb2'], ['#e3dcf7', '#b9abdd'], ['#ececea', '#c3c3bd']];
      var hwY = y0, zoneW = zr - 56, flS = !!FLIPTXT;
      var hwW = Math.min(zoneW, 44 + slots.length * 40);
      var cellW = slots.length ? (hwW - 12) / slots.length : 0;
      if (cellW >= 26) {
        /* —— 常规：横排六格，一格一科 —— */
        var cell = (hwW - 12) / slots.length, hwX = rx0 + Math.max(0, (zoneW - hwW) / 2);
        s += cabinet(hwX, hwY, hwW, 60);
        slots.forEach(function (nm, i) {
          var cx2 = hwX + 6 + i * cell, cw = cell - 4, cy = hwY + 5;
          var m = hwMeta[nm] || { p: 0, c: 0, it: [] };
          var lip = LIP[i % LIP.length], n = Math.min(m.p, 5);
          var cxm = cx2 + cw / 2, cym = cy + 24;
          var gx = function (x) { return flS ? 2 * cxm - x : x; };
          var gy = function (y) { return flS ? 2 * cym - y : y; };
          var body = '';
          body += rect(cx2, cy, cw, 33, 2, '#f3f2ef', { stroke: '#dededa', 'stroke-width': .8 });
          body += rect(cx2 + 1, cy + 1, cw - 2, 8, 2, '#000', { 'fill-opacity': '.05' });
          body += rect(cx2, cy + 1, 1.6, 32, 0, '#000', { 'fill-opacity': '.03' });
          body += rect(cx2 + cw - 1.6, cy + 1, 1.6, 32, 0, '#000', { 'fill-opacity': '.03' });
          for (var q = 0; q < 1 + n; q++) {
            var py = cy + 19 - q * 2.8, px = cx2 + 4 + (q % 2 ? .5 : 0);
            body += rect(px, py, cw - 8, 12, 1.5, PAPER[(i + q) % PAPER.length], { stroke: '#d3d3ce', 'stroke-width': .5 });
            if (q === n) {
              body += rect(px + 3, py + 3.4, cw - 14, 1.1, .6, '#b9b9b3');
              body += rect(px + 3, py + 6.6, cw - 18, 1.1, .6, '#c9c9c3');
            }
          }
          body += rect(cx2, cy + 32, cw, 16, 2, lip[1], { stroke: '#000', 'stroke-opacity': '.07', 'stroke-width': .6 });
          body += rect(cx2 + 1, cy + 32.5, cw - 2, 3, 1.5, '#fff', { 'fill-opacity': '.5' });
          body += rect(cx2 + cw / 2 - 5, cy + 40.5, 10, 2, 1, '#000', { 'fill-opacity': '.12' });
          var g = '<g class="hwslot" data-hw="' + escx(nm) + '">' +
            '<g transform="' + (flS ? 'rotate(180 ' + r1(cxm) + ' ' + r1(cym) + ')' : '') + '">' + body + '</g>';
          g += txt(gx(cx2 + cw / 2), gy(cy + 37), escx(nm.slice(0, 2)),
            { 'font-size': 8.6, fill: '#fff', 'font-weight': 700, 'text-anchor': 'middle' });
          if (m.p > 0) {
            g += circ(cx2 + cw - 6.5, gy(cy + 7), 6, '#e5483b', { stroke: '#fff', 'stroke-width': 1 });
            g += txt(cx2 + cw - 6.5, gy(cy + 9.6), m.p > 9 ? '9+' : String(m.p),
              { 'font-size': 7.5, fill: '#fff', 'font-weight': 700, 'text-anchor': 'middle' });
          } else if (m.c > 0) {
            g += circ(cx2 + cw - 6.5, gy(cy + 7), 5.5, '#14b0a6', { stroke: '#fff', 'stroke-width': .9 });
            g += txt(cx2 + cw - 6.5, gy(cy + 9.5), '✓',
              { 'font-size': 7.5, fill: '#fff', 'font-weight': 700, 'text-anchor': 'middle' });
          }
          g += rect(cx2 - 1, cy - 2, cw + 2, 50, 3, 'transparent', { 'class': 'hw-hit' });
          s += g + '</g>';
        });
        if (cellW >= 32) s += zoneLabel(hwX + hwW / 2, hwY + 78, '作业收纳 · 点一格看这一科');
      } else if (zoneW >= 78) {
        /* —— 侧区窄（工作台首页）：竖着码，一行一科 —— */
        var rows = Math.min(slots.length, 4), rw = Math.min(zoneW, 150), rh = 21;
        var rx2 = rx0 + Math.max(0, (zoneW - rw) / 2), rH = rows * rh + 9;
        s += cabinet(rx2, hwY, rw, rH);
        slots.slice(0, rows).forEach(function (nm, i) {
          var m = hwMeta[nm] || { p: 0, c: 0, it: [] };
          var lip = LIP[i % LIP.length], n = Math.min(m.p, 4);
          var x = rx2 + 5, y = hwY + 5 + i * rh, w = rw - 10, h = rh - 3;
          var cym2 = y + h / 2, cxm2 = x + w / 2;
          var gy2 = function (yy) { return flS ? 2 * cym2 - yy : yy; };
          var g = '<g class="hwslot" data-hw="' + escx(nm) + '"><g transform="' +
            (flS ? 'rotate(180 ' + r1(cxm2) + ' ' + r1(cym2) + ')' : '') + '">' +
            rect(x, y, w, h, 2.5, '#f3f2ef', { stroke: '#dededa', 'stroke-width': .7 }) +
            rect(x + 3, y + 3, 11, h - 6, 1, PAPER[(i + 1) % PAPER.length], { stroke: '#d3d3ce', 'stroke-width': .5 });
          for (var q2 = 0; q2 < n; q2++) g += rect(x + 5 + q2 * 1.4, y + 3.5 + q2 * 1.4, 10, h - 7, 1, PAPER[(i + q2) % PAPER.length], { stroke: '#d3d3ce', 'stroke-width': .4 });
          g += rect(x, y + h - 5, w, 5, 2, lip[1], { 'fill-opacity': '.9' }) + '</g>';
          g += txt(x + 18, gy2(y + h / 2 + 3.2), escx(nm.slice(0, 2)),
            { 'font-size': 8.8, fill: '#4a4a45', 'font-weight': 600 });
          if (m.p > 0) {
            g += circ(x + w - 8, gy2(y + h / 2), 5.6, '#e5483b', { stroke: '#fff', 'stroke-width': .9 });
            g += txt(x + w - 8, gy2(y + h / 2 + 2.4), m.p > 9 ? '9+' : String(m.p),
              { 'font-size': 7, fill: '#fff', 'font-weight': 700, 'text-anchor': 'middle' });
          }
          g += rect(x, y, w, h, 2.5, 'transparent', { 'class': 'hw-hit' });
          s += g + '</g>';
        });
        s += zoneLabel(rx2 + rw / 2, hwY + rH + 14, '作业收纳');
      }
      // —— 右侧中：生物角（窗下矮柜：鱼缸 + 多肉） ——
      var cbW = 46, cbX = rx1 - cbW, cbY = y0 + 8, cbH = Math.min(zh * 0.56, 330);
      s += cabinet(cbX, cbY, cbW, cbH);
      var tkY = cbY + 92, tkH = Math.min(96, cbH * 0.34);
      // 柜子上方：观察记录板 + 小盆栽
      s += rect(cbX + 8, cbY + 10, 30, 38, 2, '#fff', { stroke: '#d8d8d5', 'stroke-width': .8 }) + rect(cbX + 17, cbY + 7, 12, 5, 2, '#9a9ea2') +
        rect(cbX + 12, cbY + 19, 22, 1.6, .8, '#d5d5d3') + rect(cbX + 12, cbY + 25, 18, 1.6, .8, '#d5d5d3') + rect(cbX + 12, cbY + 31, 22, 1.6, .8, '#d5d5d3') + path('M' + (cbX + 13) + ' ' + (cbY + 40) + 'l4 3 l7 -7', 'none', { stroke: '#5fb276', 'stroke-width': 1.6, 'stroke-linecap': 'round' });
      s += circ(cbX + cbW / 2, cbY + 68, 11, '#efe9df', { stroke: '#ddd4c5', 'stroke-width': .9 }) + ell(cbX + cbW / 2 - 4, cbY + 66, 6, 3.5, '#5fb276', { transform: 'rotate(-30 ' + (cbX + cbW / 2 - 4) + ' ' + (cbY + 66) + ')' }) + ell(cbX + cbW / 2 + 4, cbY + 67, 6, 3.5, '#7cc48a', { transform: 'rotate(30 ' + (cbX + cbW / 2 + 4) + ' ' + (cbY + 67) + ')' });
      s += rect(cbX + 5, tkY, cbW - 10, tkH, 3, '#d7ebfb', { stroke: '#9cc6ec', 'stroke-width': 1.2 });
      s += rect(cbX + 8, tkY + 3, cbW - 16, tkH - 6, 2, '#bfe0f8', { opacity: '.8' });
      s += path('M' + (cbX + 13) + ' ' + (tkY + tkH - 4) + 'q3 -16 -1 -26 M' + (cbX + 31) + ' ' + (tkY + tkH - 4) + 'q-3 -12 2 -20', 'none', { stroke: '#4fa968', 'stroke-width': 2, 'stroke-linecap': 'round' });
      [[0.35, 0.3, '#f28c38'], [0.62, 0.58, '#e5483b'], [0.4, 0.78, '#f2b01e']].forEach(function (f) {
        var fx = cbX + 6 + (cbW - 12) * f[0], fy = tkY + tkH * f[1];
        s += '<g class="fish">' + ell(fx, fy, 4.5, 2.6, f[2]) + path('M' + r1(fx + 4) + ' ' + r1(fy) + 'l4 -3 v6 z', f[2]) + circ(fx - 2.2, fy - .6, .7, '#171717') + '</g>';
      });
      for (var pz = 0; pz < 4; pz++) {
        var py = tkY + tkH + 24 + pz * 32;
        if (py + 12 > cbY + cbH) break;
        s += circ(cbX + cbW / 2, py, 11, '#efe9df', { stroke: '#ddd4c5', 'stroke-width': .9 });
        s += path('M' + (cbX + cbW / 2) + ' ' + (py - 8) + 'l3 6 l6 -1 l-4 5 l3 6 l-8 -3 l-8 3 l3 -6 l-4 -5 l6 1 z', ['#7cc48a', '#5fb276', '#8fd09c', '#4fa968'][pz]);
      }
      if (zr >= 170) {
        s += plant(cbX - 40, tkY + tkH / 2, 30);
        s += ell(cbX - 30, tkY + tkH + 40, 9, 6, '#cfe3f7', { stroke: '#8fb7e6', 'stroke-width': 1 }) + T('line', { x1: r1(cbX - 22), y1: r1(tkY + tkH + 38), x2: r1(cbX - 12), y2: r1(tkY + tkH + 30), stroke: '#8fb7e6', 'stroke-width': 2.2, 'stroke-linecap': 'round' });
      }
      s += zoneLabel(cbX - (zr >= 170 ? 40 : 6), tkY + tkH + 78, '生物角');
      // —— 右侧：体育器材筐 ——
      var tBand = y1 - (cbY + cbH) - 20;
      if (tBand >= 250) {
        var eqX = rx1 - 76, eqY = cbY + cbH + 30;
        s += cabinet(eqX, eqY, 70, 52);
        s += rect(eqX + 4, eqY + 4, 62, 44, 3, '#f1f1ef');
        s += circ(eqX + 20, eqY + 22, 12, '#f08a3c', { stroke: '#c96a24', 'stroke-width': 1 }) + path('M' + (eqX + 8) + ' ' + (eqY + 22) + 'h24M' + (eqX + 20) + ' ' + (eqY + 10) + 'v24', 'none', { stroke: '#a85618', 'stroke-width': 1 });
        s += circ(eqX + 47, eqY + 26, 11, '#ffffff', { stroke: '#cfcfcc', 'stroke-width': 1 }) + path('M' + (eqX + 47) + ' ' + (eqY + 21) + 'l4.5 3.2 l-1.7 5.3 h-5.6 l-1.7 -5.3 z', '#2a2a29');
        s += ell(eqX + 38, eqY + 40, 9, 4, 'none', { stroke: '#2f7ff0', 'stroke-width': 2 });
        s += zoneLabel(eqX + 35, eqY + 72, '器材筐');
      }
      // —— 右侧下：谈心角 ——
      if (zr >= 170 && tBand >= 120) {
        var tw = Math.min(zr - 20, 230), th = Math.min(tBand >= 250 ? tBand - 120 : tBand - 20, 170), tx0 = rx0 + (zr - tw) / 2 + 6, ty0 = y1 - th;
        s += rug(tx0, ty0, tw, th, '#f1f4f8', '#dfe5ee');
        var tcx2 = tx0 + tw / 2, tcy2 = ty0 + th / 2;
        s += roundTable(tcx2, tcy2, 22);
        s += circ(tcx2 - 7, tcy2 - 4, 4.5, '#fff', { stroke: '#d7d7d5', 'stroke-width': 1 }) + circ(tcx2 + 8, tcy2 + 4, 4.5, '#fff', { stroke: '#d7d7d5', 'stroke-width': 1 }) + rect(tcx2 - 5, tcy2 + 8, 10, 6, 1.5, '#dbe7f6');
        [-1, 1].forEach(function (dx) {
          var chx = tcx2 + dx * 46;
          s += rect(chx - 20, tcy2 - 6, 30, 30, 8, '#000', { 'fill-opacity': '.07', filter: 'url(#fxShadowS)' });
          s += rect(chx - 15, tcy2 - 15, 30, 30, 8, '#ffffff', { stroke: '#dcdcda', 'stroke-width': .9 });
          s += rect(chx + (dx > 0 ? 9 : -15), tcy2 - 15, 6, 30, 3, '#ececea');
        });
        if (tw >= 200) s += plant(tx0 + tw - 22, ty0 + 24, 16);
        s += zoneLabel(tcx2, ty0 + th - 14, '谈心角');
      } else s += plant(W - WT - 44, H - WT - 70, 26);
    } else {
      s += plant(W - WT - 44, H - WT - 70, 26);
    }
    return s;
  }

  /* ---------- 整个场景 ---------- */
  /* data: { rows, pairs(组数), per(每桌人数), side:{l,r}(讲台两边的座位数), seats: {"r-c" | "L0" | "R1": student}, teacher, board, views, seatNos, emptyCls } */
  function seatG(L, key, data) {
    var p = L.pos(key), st = data.seats[key], x = p.x, y = p.y, cx = p.cx, cy = p.cy, s = '';
    var v = (st && data.views && data.views[st.id]) || {}, side = !/-/.test(key);
    var cls = 'seat' + (st ? ' has' : ' empty') + (side ? ' side' : '') + (v.cls ? ' ' + v.cls : '') + (!st && data.emptyCls ? ' ' + data.emptyCls : '');
    s += '<g class="' + cls + '" data-seat="' + key + '"' + (st ? ' data-sid="' + st.id + '"' : '') + '>';
    s += rect(x + 2, y - 6, L.DW - 4, L.ROW - 4, 10, 'transparent', { 'class': 'hit' });
    s += '<g class="desk-g">' + desk(L, x, y);
    if (v.tint) s += rect(x, y, L.DW, L.DD, 3, v.tint, { 'class': 'tint' });
    s += deskProps(x, y, L.DW, hash(key + (st ? st.id : '')));
    s += '</g>';
    if (st) s += txt(cx, y + 12.5, escx(st.name) + (v.tag ? '<tspan class="dtag" dx="2">' + escx(v.tag) + '</tspan>' : ''), { 'class': 'lbl', 'text-anchor': 'middle' });
    s += chairSeat(cx, cy);
    if (st) {
      var color = v.color || groupColor(st.group || 0);
      s += '<g class="stu" transform="translate(' + r1(cx) + ',' + r1(cy) + ')"><g class="stu-in">' + studentFigure(st, color, v.uni || data.uni) + '</g>' + ARM_UP + '</g>';
    }
    s += chairBack(cx, cy);
    if (!st) {
      s += '<g class="add" transform="translate(' + r1(cx) + ',' + r1(cy) + ')">' +
        circ(0, 2, 16, '#fff', { stroke: '#c9c9c7', 'stroke-width': 1.2, 'stroke-dasharray': '3 3' }) +
        path('M-6 2H6M0 -4V8', 'none', { stroke: '#9a9a98', 'stroke-width': 1.6, 'stroke-linecap': 'round' }) + '</g>';
    }
    if (v.badge) {
      var bw = Math.max(26, v.badge.length * 7 + 12);
      s += '<g class="badge ' + (v.badgeTone || '') + '" transform="translate(' + r1(x + L.DW - bw - 2) + ',' + r1(y - 15) + ')">' +
        rect(0, 0, bw, 17, 8.5, null, { 'class': 'badge-bg' }) + txt(bw / 2, 12.2, escx(v.badge), { 'text-anchor': 'middle', 'class': 'badge-tx' }) + '</g>';
    }
    if (v.chip) {
      s += '<g class="chip ' + (v.chipTone || '') + '" transform="translate(' + r1(cx) + ',' + r1(cy - 2) + ')">' +
        rect(-17, -10, 34, 20, 10, null, { 'class': 'chip-bg' }) + txt(0, 4.4, escx(v.chip), { 'text-anchor': 'middle', 'class': 'chip-tx' }) + '</g>';
    }
    if (data.seatNos) {
      var no = side ? (key.charAt(0) === 'L' ? '讲台左' : '讲台右') : (+key.split('-')[0] + 1) + '-' + (+key.split('-')[1] + 1);
      s += txt(x + 6, y + L.DD - 5, no, { 'class': 'seatno' });
    }
    return s + '</g>';
  }
  /* 老师视角的一个座位：椅背在上，学生正脸，课桌在下（挡住学生的下半身） */
  function seatGF(L, key, data) {
    var p = L.pos(key), st = data.seats[key], x = p.x, y = p.y, cx = p.cx, cy = p.cy, t = p.t, s = '';
    var v = (st && data.views && data.views[st.id]) || {}, side = !/-/.test(key);
    var cls = 'seat' + (st ? ' has' : ' empty') + (side ? ' side' : '') + (v.cls ? ' ' + v.cls : '') + (!st && data.emptyCls ? ' ' + data.emptyCls : '');
    s += '<g class="' + cls + '" data-seat="' + key + '"' + (st ? ' data-sid="' + st.id + '"' : '') + '>';
    s += rect(x + 2, t - 2, L.DW - 4, L.ROW - 4, 10, 'transparent', { 'class': 'hit' });
    s += rect(cx - 24, t + 14, 48, 24, 7, 'url(#gChair)', { stroke: '#dfdfdd', 'stroke-width': .8 }) + rect(cx - 18, t + 17, 36, 2.4, 1.2, '#fff');
    if (st) {
      var color = v.color || groupColor(st.group || 0);
      s += '<g class="stu" transform="translate(' + r1(cx) + ',' + r1(cy) + ')"><g class="stu-in">' + studentFront(st, color, v.uni || data.uni) + '</g>' + ARM_UP + '</g>';
    }
    s += '<g class="desk-g">' + desk(L, x, y);
    if (v.tint) s += rect(x, y, L.DW, L.DD, 3, v.tint, { 'class': 'tint' });
    s += deskProps(x, y, L.DW, hash(key + (st ? st.id : '')));
    s += '</g>';
    if (!st) {
      s += '<g class="add" transform="translate(' + r1(cx) + ',' + r1(cy) + ')">' +
        circ(0, 2, 16, '#fff', { stroke: '#c9c9c7', 'stroke-width': 1.2, 'stroke-dasharray': '3 3' }) +
        path('M-6 2H6M0 -4V8', 'none', { stroke: '#9a9a98', 'stroke-width': 1.6, 'stroke-linecap': 'round' }) + '</g>';
    }
    if (st) s += txt(cx, y + 26, escx(st.name) + (v.tag ? '<tspan class="dtag" dx="2">' + escx(v.tag) + '</tspan>' : ''), { 'class': 'lbl', 'text-anchor': 'middle' });
    if (v.badge) {
      var bw = Math.max(26, v.badge.length * 7 + 12);
      s += '<g class="badge ' + (v.badgeTone || '') + '" transform="translate(' + r1(x + L.DW - bw - 2) + ',' + r1(y + L.DD - 4) + ')">' +
        rect(0, 0, bw, 17, 8.5, null, { 'class': 'badge-bg' }) + txt(bw / 2, 12.2, escx(v.badge), { 'text-anchor': 'middle', 'class': 'badge-tx' }) + '</g>';
    }
    if (v.chip) {
      s += '<g class="chip ' + (v.chipTone || '') + '" transform="translate(' + r1(cx) + ',' + r1(cy - 2) + ')">' +
        rect(-17, -10, 34, 20, 10, null, { 'class': 'chip-bg' }) + txt(0, 4.4, escx(v.chip), { 'text-anchor': 'middle', 'class': 'chip-tx' }) + '</g>';
    }
    if (data.seatNos) {
      var no = side ? (key.charAt(0) === 'L' ? '讲台左' : '讲台右') : (+key.split('-')[0] + 1) + '-' + (+key.split('-')[1] + 1);
      s += txt(x + 6, y + L.DD - 5, no, { 'class': 'seatno' });
    }
    return s + '</g>';
  }
  function scene(data) {
    var L = layout(data.rows, data.pairs, data.extra, data.per, data.side, data.flip);
    L.subjects = data.subjects; L.duty = data.duty || null; L.hwslot = data.hwslot || null;
    L.honor = data.honor || null;
    var cols = data.pairs * (data.per || 2), sideKeys = [], gridKeys = [], k, r;
    for (k = 0; k < L.side.l; k++) sideKeys.push('L' + k);
    for (k = 0; k < L.side.r; k++) sideKeys.push('R' + k);
    for (r = 0; r < data.rows; r++) for (k = 0; k < cols; k++) gridKeys.push(r + '-' + k);
    var out = '<svg class="scene-svg' + (L.flip ? ' flip' : '') + '" viewBox="0 0 ' + L.W + ' ' + L.H + '" width="' + L.W + '" height="' + L.H + '" xmlns="http://www.w3.org/2000/svg">' + defs();
    if (L.flip) {
      // 老师视角：房间转 180°（窗户、门、图书角都跟着换到对面），上方换成后黑板，讲台和老师在最下面
      out += '<defs><clipPath id="clipRoom"><rect x="0" y="0" width="' + L.W + '" height="' + L.H + '"/></clipPath></defs>';
      FLIPTXT = true;
      try { out += '<g class="room-r" transform="rotate(180 ' + r1(L.W / 2) + ' ' + r1(L.C2 / 2) + ')">' + room(L) + '</g>'; } finally { FLIPTXT = false; }
      out += rect(0, L.H - L.WT, L.W, L.WT, 0, '#fcfcfb') + rect(L.WT, L.H - L.WT, L.W - 2 * L.WT, 1, 0, '#e2e2e0');
      out += frontWall(L, data.board || {}, true);
      var pod = podiumFlip(L);
      out += pod.base;
      var shF = '';
      sideKeys.concat(gridKeys).forEach(function (key) { var p = L.pos(key); shF += deskShadow(L, p.x, p.y); });
      out += '<g filter="url(#fxShadow)">' + shF + '</g>';
      for (r = data.rows - 1; r >= 0; r--) {
        var rowF = '';
        for (k = cols - 1; k >= 0; k--) rowF += seatGF(L, r + '-' + k, data);
        out += '<g class="row">' + rowF + '</g>';
      }
      if (sideKeys.length) out += '<g class="row side-row">' + sideKeys.map(function (key) { return seatGF(L, key, data); }).join('') + '</g>';
      out += teacherFlip(L, data.teacher || {}, pod);
      out += txt(L.W - L.WT - 10, L.H - 4.5, 'Developed by @赛博老爸', { 'class': 'wm', 'text-anchor': 'end' });
      out += '<g class="fx-layer"></g></svg>';
      return { svg: out, L: L };
    }
    out += room(L);
    out += frontWall(L, data.board || {});
    out += podium(L, data.teacher || {});
    // 阴影层
    var sh = '';
    sideKeys.concat(gridKeys).forEach(function (key) { var p = L.pos(key); sh += deskShadow(L, p.x, p.y) + seatShadow(p.cx, p.cy); });
    out += '<g filter="url(#fxShadow)">' + sh + '</g>';
    // 讲台两边的座位先画（离镜头最远），再逐行画课桌 + 学生
    if (sideKeys.length) out += '<g class="row side-row">' + sideKeys.map(function (key) { return seatG(L, key, data); }).join('') + '</g>';
    for (r = 0; r < data.rows; r++) {
      var rowS = '';
      for (k = 0; k < cols; k++) rowS += seatG(L, r + '-' + k, data);
      out += '<g class="row">' + rowS + '</g>';
    }
    out += txt(L.W - L.WT - 10, L.H - 4.5, 'Developed by @赛博老爸', { 'class': 'wm', 'text-anchor': 'end' });
    out += '<g class="fx-layer"></g>';
    out += '</svg>';
    return { svg: out, L: L };
  }

  return {
    INK: INK, GROUPS: GROUPS, groupColor: groupColor, layout: layout, scene: scene,
    avatar: avatar, teacherAvatar: teacherAvatar, hash: hash, rng: rng,
    fig: { back: studentFigure, front: studentFront, teacher: teacherFigure, teacherBack: teacherBack }
  };
})();

window.ART = ART;
