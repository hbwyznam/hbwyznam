/* 互动课件编辑器：把 JSON 换成人人能改的表单
   —— 页面类型多、字段各不相同，所以按数据结构自动生成表单：
      字符串 → 输入框/多行框，数字 → 数字框，开关 → 拨动，数组 → 可增删的行，
      对象数组 → 一张张可折叠的卡片。认不出的结构退回到小 JSON 框，不会丢数据。 */
(function () {
  'use strict';

  var D = window.CWE_DATA || {};
  var CW = window.CW || {};
  var S = (D.scenes || []).slice();
  var WID = D.wid;
  var IDX = Math.max(0, Math.min(D.idx || 0, Math.max(0, S.length - 1)));
  var dirty = false, prevTimer = null, prevBusy = false;
  var autoPrev = true;

  /* ---------------- 中文标签 ---------------- */
  var LABEL = {
    sub: '副标题', by: '授课人', goals: '学习目标', body: '正文', cap: '说明文字',
    imgPrompt: '配图描述（不会画图可以不填）', videoPrompt: '视频画面描述（选填）',
    qs: '题目', stem: '题干', opts: '选项', ans: '正确答案', ana: '解析',
    problem: '题目', steps: '解题步骤', t: '内容', note: '为什么这样做', end: '小结',
    topic: '讨论的话题', mins: '倒计时（分钟）', tips: '讨论要求',
    ask: '想让 AI 写一个什么样的互动页', fns: '要画的函数', expr: '函数表达式',
    params: '可拖动的参数', n: '参数名', min: '最小值', max: '最大值', step: '每格变化', v: '初始值',
    x0: '横轴从', x1: '横轴到', y0: '纵轴从', y1: '纵轴到', pi: '横轴按 π 显示',
    kind: '演示类型', mode: '模式', set: '参数初值', task: '任务 / 题面',
    mols: '分子', eqs: '方程式', name: '名称', l: '反应物', r: '生成物', cond: '反应条件',
    exp: '实验', goal: '实验目的', scene: '容器', liquid: '液体颜色', phen: '实验现象', eq: '化学方程式',
    chars: '生字', c: '字', py: '拼音', rad: '部首', struct: '结构', words: '组词 / 单词',
    tip: '书写要点', outline: '提纲', w: '单词', ph: '音标', pos: '词性', cn: '中文',
    eg: '英文例句', egcn: '例句翻译', lang: '语言', roles: '角色', lines: '台词 / 诗句',
    items: '句子', author: '作者', dynasty: '朝代', tone: '意境', about: '背景 / 主旨',
    img: '图片', more: '附加页', pats: '句型', use: '用途', en: '英文 / 原句', tasks: '任务',
    a: 'A 方 / 参考答案', b: 'B 方 / 参考答案', q: '问题', title: '标题', label: '说明',
    cols: '列', rows: '行', seg: '切换项', on: '默认打开', opts2: '选项'
  };
  var HINT = {
    ans: '选择题填字母（如 B，多选写 AC）；判断题填「对」或「错」',
    body: '一行一个要点时，在行首加「- 」，放映时会排成条目',
    stem: '公式用 $ 包起来，例如 $a^2+b^2=c^2$',
    problem: '公式用 $ 包起来，例如 $2x+3=7$',
    t: '公式用 $ 包起来；一句话讲一件事',
    note: '一句话说清为什么，可不填',
    end: '这节课要落到的一句话，可不填',
    topic: '学生一看就知道要讨论什么',
    mins: '1–20 之间的整数',
    goals: '每条不超过 30 字，2–4 条',
    tips: '学生要做到的事，一条一句',
    cap: '放映时显示在图片 / 视频下面',
    imgPrompt: '只影响 AI 生成图片，改课件文字用不到',
    outline: '每缩进两个空格就是下一层，最多四层'
  };
  var ADD = {
    goals: '再加一条目标', qs: '再加一题', steps: '再加一步', tips: '再加一条要求',
    lines: '再加一句', chars: '再加一个字', words: '再加一个词', items: '再加一句',
    pats: '再加一个句型', tasks: '再加一个任务', phen: '再加一条现象', mols: '再加一个分子',
    eqs: '再加一个方程式', opts: '再加一个选项', roles: '再加一个角色', fns: '再加一条函数',
    params: '再加一个参数', more: '再加一页'
  };
  var ROW_KEYS = ['t', 'q', 'stem', 'en', 'c', 'w', 'name', 'title', 'use', 'ask', 'topic', 'n', 'label'];
  var ORDER = {
    cover: ['sub', 'goals', 'by'],
    imgtext: ['body', 'cap', 'imgPrompt'],
    quiz: ['qs'],
    steps: ['problem', 'steps', 'end'],
    timer: ['topic', 'mins', 'tips'],
    video: ['cap', 'videoPrompt'],
    dialog: ['scene', 'roles', 'lines'],
    shadow: ['lang', 'items'],
    words: ['words'],
    poetry: ['author', 'dynasty', 'tone', 'lines', 'about', 'qs'],
    zoom: ['mols', 'qs'],
    balance: ['eqs'],
    lab: ['name', 'goal', 'steps', 'phen', 'eq'],
    fgraph: ['fns', 'params', 'x0', 'x1', 'qs'],
    sim: ['kind', 'mode', 'set', 'task', 'qs'],
    geo: ['kind', 'qs'],
    outline: ['outline'],
    hanzi: ['chars'],
    scene: ['lang', 'scene', 'goals', 'qs', 'words', 'pats', 'tasks']
  };
  var TYPE_TIP = {
    cover: '封面页：课题写在这一页的标题里，下面写副标题和学习目标，学生一进门就知道这节课学什么。',
    imgtext: '图文页：左边一段讲解，右边一张图。要点用「- 」开头，放映时会变成一条条的。',
    quiz: '随堂练习页：每题填题干、选项和正确答案，点一下就能看解析。',
    steps: '分步讲解页：左边是题目，右边一步一步出解题过程。一步只做一件事，最不容易讲乱。',
    timer: '计时页：写清讨论什么、给几分钟、有什么要求，到点会响。',
    video: '视频页：放一段视频，下面可以配一句说明。',
    dialog: '情景对话页：先写场景，再写谁说哪句，放映时可以分角色读。',
    shadow: '跟读页：一句一句听、一句一句读，读得准不准会有提示。',
    words: '单词卡页：一个词一张卡，写单词、音标、词性、中文和例句。',
    poetry: '诗词页：诗题写在标题里，一句一行写诗和译文，最后可以写背景和赏析问题。',
    zoom: '分子模型页：写完要看的分子式，放映时可以转着看。',
    balance: '配平页：写上反应物和生成物（不带系数），学生自己调系数，两边原子个数实时对比。',
    lab: '虚拟实验页：写实验名、目的，然后一步一个选择，选错了会看到后果。',
    fgraph: '函数图像页：写函数表达式，再列出能拖的参数，学生拖动就能看图像怎么变。',
    sim: '仿真实验页：写清任务和要观察的现象，参数可以先给个初值。',
    outline: '结构图页：用缩进写提纲，两个空格一层，放映时自动排成结构图。',
    hanzi: '生字页：一个字一张卡，写拼音、部首、结构和组词，笔顺是自动的。',
    scene: '情景话题页：一张场景图带出话题，再配单词、句型和对话任务。'
  };
  var CN_NUM = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

  /* ---------------- 小工具 ---------------- */
  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }
  function isArr(v) { return Array.isArray(v); }
  function isObj(v) { return v && typeof v === 'object' && !isArr(v); }
  function typeName(t) { var d = CW.types && CW.types[t]; return d ? d.name : t; }
  function typeDesc(t) { var d = CW.types && CW.types[t]; return d ? (d.desc || '') : ''; }
  function labelOf(key) { return LABEL[key] || key; }
  function isLongStr(v) { return typeof v === 'string' && (v.length > 22 || v.indexOf('\n') > -1); }
  function summaryOf(o) {
    if (!isObj(o)) return String(o == null ? '' : o);
    for (var i = 0; i < ROW_KEYS.length; i++) {
      var k = ROW_KEYS[i], v = o[k];
      if (typeof v === 'string' && v.trim()) return v.replace(/\s+/g, ' ').slice(0, 46);
    }
    for (var k2 in o) {
      if (typeof o[k2] === 'string' && o[k2].trim()) return o[k2].replace(/\s+/g, ' ').slice(0, 46);
    }
    return '（未填写）';
  }

  /* ---------------- DOM ---------------- */
  var listEl = document.getElementById('pgList');
  var pgNEl = document.getElementById('pgN');
  var mainEl = document.getElementById('editor');
  var addSel = document.getElementById('addSel');
  var addBtn = document.getElementById('addBtn');
  var prevEl = document.getElementById('prev');
  var prevBox = document.getElementById('prevBox');
  var autoEl = document.getElementById('autoPrev');
  var dirtyEl = document.getElementById('dirtyTag');
  var formEl = document.getElementById('cwForm');
  var scenesInput = document.getElementById('scenesInput');

  function markDirty(on) {
    dirty = on !== false;
    if (dirtyEl) dirtyEl.classList.toggle('on', dirty);
  }
  function pageObj() { return S[IDX]; }

  /* ---------------- 页面列表 ---------------- */
  function renderList() {
    if (pgNEl) pgNEl.textContent = '· ' + S.length + ' 页';
    listEl.innerHTML = '';
    if (!S.length) {
      var li0 = el('li', 'muted');
      li0.style.cssText = 'font-size:12.5px;padding:8px';
      li0.textContent = '还没有页面，用下面的下拉框加一页';
      listEl.appendChild(li0);
      return;
    }
    S.forEach(function (s, i) {
      var li = el('li', 'cwe3-i' + (i === IDX ? ' on' : ''));
      li.setAttribute('data-i', i);
      li.appendChild(el('span', 'no', String(i + 1)));
      li.appendChild(el('span', 'nm', s.title || typeName(s.type) || '未命名'));
      li.appendChild(el('span', 'tp', typeName(s.type)));
      var ops = el('span', 'ops');
      var only = S.length < 2;              // 只有一页时上移/下移没意义，把位置让给标题
      [['up', '↑', '上移', only], ['down', '↓', '下移', only], ['del', '×', '删掉这一页', false]].forEach(function (o) {
        if (o[3]) return;
        var b = el('button', null, o[1]);
        b.type = 'button'; b.title = o[2]; b.setAttribute('data-op', o[0]);
        ops.appendChild(b);
      });
      li.appendChild(ops);
      listEl.appendChild(li);
    });
  }

  listEl.addEventListener('click', function (e) {
    var li = e.target.closest('.cwe3-i');
    if (!li) return;
    var i = +li.getAttribute('data-i');
    var b = e.target.closest('[data-op]');
    if (!b) { IDX = i; renderList(); renderMain(); pushPreview(); return; }
    var op = b.getAttribute('data-op');
    if (op === 'up' && i > 0) { var t = S[i - 1]; S[i - 1] = S[i]; S[i] = t; IDX = i - 1; }
    else if (op === 'down' && i < S.length - 1) { var t2 = S[i + 1]; S[i + 1] = S[i]; S[i] = t2; IDX = i + 1; }
    else if (op === 'del') {
      if (!confirm('删掉第 ' + (i + 1) + ' 页「' + (S[i].title || typeName(S[i].type)) + '」？删了就找不回来了。')) return;
      S.splice(i, 1); IDX = Math.max(0, Math.min(IDX, S.length - 1));
    }
    markDirty(); renderList(); renderMain(); pushPreview();
  });

  /* ---------------- 追加页（按类型分组） ---------------- */
  (function buildAdd() {
    var opts = [], html = '', cur = null, n = 0;
    (CW.order || []).forEach(function (t) {
      var d = CW.types && CW.types[t]; if (!d) return;
      var ps = (d.presets && d.presets.length) ? d.presets : [{ name: '空白页', p: {} }];
      var sub = (d.sub && d.sub.length) ? d.sub.join(' / ') : '通用';
      if (sub !== cur) {
        if (cur !== null) html += '</optgroup>';
        html += '<optgroup label="' + esc(sub) + '">';
        cur = sub;
      }
      ps.forEach(function (p) {
        opts.push({ t: t, pi: ps.indexOf(p) });
        html += '<option value="' + n + '">' + esc(typeName(t) + ' · ' + (p.name || '空白页')) + '</option>';
        n++;
      });
    });
    if (cur !== null) html += '</optgroup>';
    addSel.innerHTML = html;
    addBtn.addEventListener('click', function () {
      var o = opts[+addSel.value]; if (!o) return;
      var d = CW.types[o.t], p = ((d.presets && d.presets[o.pi]) || {});
      var pg = { type: o.t, title: p.title || typeName(o.t), p: JSON.parse(JSON.stringify(p.p || {})) };
      S.splice(IDX + 1, 0, pg);
      IDX = IDX + 1;
      markDirty(); renderList(); renderMain(); pushPreview();
      mainEl.scrollIntoView({ block: 'nearest' });
    });
  })();

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* ---------------- 主表单 ---------------- */
  function renderMain() {
    mainEl.innerHTML = '';
    var pg = pageObj();
    if (!pg) {
      mainEl.appendChild(el('div', 'cwe-empty', '左边还没有页面。用下面的下拉框挑一个模板加一页，再在这里填内容。'));
      return;
    }
    var tn = typeName(pg.type);

    /* 头部：标题 + 类型 + 复制/删除 */
    var head = el('div', 'cwe3-head');
    var g = el('div', 'grow');
    g.appendChild(el('div', 'cwe3-ttl', '第 ' + (IDX + 1) + ' 页 · ' + tn));
    g.appendChild(el('div', 'cwe3-sub', typeDesc(pg.type) || ''));
    head.appendChild(g);
    var dup = el('button', 'btn btn-light btn-sm', '复制这一页');
    dup.type = 'button';
    dup.addEventListener('click', function () {
      var cp = JSON.parse(JSON.stringify(pg));
      cp.title = (cp.title || tn) + '（副本）';
      S.splice(IDX + 1, 0, cp); IDX = IDX + 1;
      markDirty(); renderList(); renderMain(); pushPreview();
    });
    head.appendChild(dup);
    mainEl.appendChild(head);

    /* 页面标题 */
    var tipTxt = TYPE_TIP[pg.type];
    if (tipTxt) {
      var tip = el('div', 'cwe3-tip');
      tip.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8.2v.1"/></svg><div>' + esc(tipTxt) + '</div>';
      mainEl.appendChild(tip);
    }

    var fTitle = field('这一页的标题', 'title', 'stxt', pg, function (v) {
      pg.title = v; renderList();
    }, 0, keyHint('title'));
    mainEl.appendChild(fTitle);

    /* 内容字段 */
    var p = pg.p;
    if (!isObj(p)) {
      mainEl.appendChild(jsonBlock(pg, 'p', '这一页的内容'));
    } else {
      var keys = orderKeys(pg.type, Object.keys(p));
      keys.forEach(function (k) {
        if (k === 'title') return;
        var node = autoField(k, p, k, 0, pg.type);
        if (node) mainEl.appendChild(node);
      });
      if (!keys.length) {
        var empty = el('div', 'cwe3-hintline', '这一页还没有内容。点下面的「加一条」开始写，或者用高级模式直接填。');
        mainEl.appendChild(empty);
      }
    }

    /* 高级：原始 JSON */
    mainEl.appendChild(advBlock(pg));
    setTimeout(growAll, 0);
  }

  /* 插进文档之后再算一次高度，多行输入框才不会只露出一行 */
  function growAll() {
    var tas = mainEl.querySelectorAll('textarea');
    for (var i = 0; i < tas.length; i++) {
      if (tas[i].closest('.cwe3-json')) continue;
      grow(tas[i]);
    }
  }

  function orderKeys(type, keys) {
    var o = ORDER[type] || [];
    var head = o.filter(function (k) { return keys.indexOf(k) > -1; });
    return head.concat(keys.filter(function (k) { return head.indexOf(k) < 0; }));
  }

  function keyHint(k) {
    return '';
  }

  /* 通用字段：label + 控件 */
  function field(label, key, kind, holder, onChange, depth, hint) {
    var f = el('div', 'cwe3-f');
    if (label) {
      var lb = el('div', 'lb');
      lb.appendChild(el('span', null, label));
      if (key && !LABEL[key]) lb.appendChild(el('span', 'k', key));   // 认不出的字段才露原始字段名
      f.appendChild(lb);
    }
    var ctl;
    if (kind === 'stxt' || kind === 'num' || kind === 'area') {
      ctl = kind === 'area' ? document.createElement('textarea') : document.createElement('input');
      if (kind !== 'area') ctl.type = kind === 'num' ? 'number' : 'text';
      if (kind === 'num') ctl.step = 'any';
      ctl.value = holder[key] == null ? '' : holder[key];
      if (kind === 'area') grow(ctl);
      ctl.addEventListener('input', function () {
        var v = kind === 'num' ? (ctl.value === '' ? '' : Number(ctl.value)) : ctl.value;
        holder[key] = v;
        if (kind === 'area') grow(ctl);
        markDirty(); schedulePreview();
        if (onChange) onChange(v);
      });
      f.appendChild(ctl);
    }
    var h = hint || HINT[key];
    if (h) f.appendChild(el('div', 'hint', h));
    return f;
  }

  function grow(ta) {
    ta.style.height = 'auto';
    ta.style.height = Math.max(34, ta.scrollHeight + 2) + 'px';
  }

  /* 自动按值类型出控件 */
  function autoField(key, holder, path, depth, pageType, parentKey) {
    var v = holder[key];
    var lb = labelFor(key, parentKey);
    var hint = hintFor(key, parentKey);

    if (typeof v === 'boolean') {
      var f = el('div', 'cwe3-f');
      var l = el('label', 'cwe3-sw');
      var cb = document.createElement('input');
      cb.type = 'checkbox'; cb.checked = v;
      cb.addEventListener('change', function () { holder[key] = cb.checked; markDirty(); schedulePreview(); });
      l.appendChild(cb);
      l.appendChild(el('span', null, lb));
      f.appendChild(l);
      return f;
    }
    if (typeof v === 'number') return field(lb, key, 'num', holder, null, depth, hint);
    if (typeof v === 'string' || v == null) return field(lb, key, isLongStr(v) ? 'area' : 'stxt', holder, null, depth, hint);
    if (isArr(v)) return arrField(key, lb, holder, depth, pageType, hint);
    if (isObj(v)) return objField(key, lb, holder, depth, pageType);
    return field(lb, key, 'stxt', holder, null, depth, hint);
  }

  /* 上下文更贴切的说法 */
  function labelFor(key, parent) {
    if (parent === 'steps') {
      if (key === 't') return '这一步写什么';
      if (key === 'note') return '为什么要这样做';
    }
    if (parent === 'lines') {
      if (key === 't') return '这一句';
      if (key === 'note') return '这一句的意思';
      if (key === 'r') return '谁说的';
      if (key === 'en') return '台词';
      if (key === 'cn') return '中文';
    }
    if (parent === 'qs') {
      if (key === 'q') return '问题';
      if (key === 'a') return '参考答案';
      if (key === 'stem') return '题干';
      if (key === 'ana') return '解析';
    }
    if (parent === 'events') {
      if (key === 'y') return '时间';
      if (key === 'era') return '时期';
      if (key === 'd') return '这一件事';
      if (key === 't') return '事件名称';
    }
    if (parent === 'chars') {
      if (key === 'c') return '字';
      if (key === 'py') return '拼音';
      if (key === 'words') return '组词';
    }
    return LABEL[key] || key;
  }
  function hintFor(key, parent) {
    if (parent === 'steps' && key === 't') return '写这一步的式子或做法，公式用 $ 包起来';
    if (parent === 'steps' && key === 'note') return '一句话说清为什么，可以不填';
    if (parent === 'opts') return '一个选项一行，公式用 $ 包起来';
    return HINT[key] || '';
  }
  /* 对象里的字段顺序：把「主要那一格」提到最前面 */
  function objOrder(o) {
    var ks = Object.keys(o);
    var lead = null;
    if (ks.indexOf('t') > -1) lead = 't';
    else if (ks.indexOf('stem') > -1) lead = 'stem';
    else if (ks.indexOf('q') > -1) lead = 'q';
    else if (ks.indexOf('en') > -1) lead = 'en';
    else if (ks.indexOf('c') > -1) lead = 'c';
    else if (ks.indexOf('w') > -1) lead = 'w';
    if (!lead) return ks;
    return [lead].concat(ks.filter(function (k) { return k !== lead; }));
  }

  /* 数组：字符串一行一条；对象一张一张卡 */
  function arrField(key, lb, holder, depth, pageType, hint) {
    var arr = holder[key];
    var wrap = el('div', 'cwe3-f');
    var lbEl = el('div', 'lb');
    lbEl.appendChild(el('span', null, lb));
    lbEl.appendChild(el('span', 'k', String(arr.length) + ' 条'));
    wrap.appendChild(lbEl);
    if (hint) wrap.appendChild(el('div', 'hint', hint));

    if (depth >= 3) return jsonBlockArr(holder, key, lb);

    var objMode = arr.some(function (x) { return isObj(x); });
    var deepMode = arr.some(function (x) { return isArr(x); });
    if (deepMode) return jsonBlockArr(holder, key, lb);

    if (!objMode) {
      var rows = el('div', 'cwe3-rows');
      arr.forEach(function (val, i) {
        rows.appendChild(strRow(key, arr, i, pageType));
      });
      wrap.appendChild(rows);
      wrap.appendChild(addRow(ADD[key] || '再加一条', function () {
        arr.push(''); markDirty(); renderMain(); schedulePreview();
      }));
      return wrap;
    }

    var cards = el('div', 'cwe3-cards');
    arr.forEach(function (o, i) { cards.appendChild(objCard(key, arr, i, depth + 1, pageType)); });
    wrap.appendChild(cards);
    wrap.appendChild(addRow(ADD[key] || '再加一条', function () {
      arr.push(blankLike(arr[arr.length - 1]));
      markDirty(); renderMain(); schedulePreview();
    }));
    return wrap;
  }

  function blankLike(o) {
    if (!isObj(o)) return '';
    var n = {};
    Object.keys(o).forEach(function (k) {
      var v = o[k];
      n[k] = typeof v === 'number' ? 0 : typeof v === 'boolean' ? false : isArr(v) ? [] : isObj(v) ? {} : '';
    });
    return n;
  }

  function strRow(key, arr, i, pageType) {
    var r = el('div', 'cwe3-r');
    var letter = (key === 'opts' || key === 'qs') ? CN_NUM[i] || (i + 1) : String(i + 1);
    r.appendChild(el('span', 'bd', letter));
    var body = el('div', 'body');
    var ta = document.createElement('textarea');
    ta.value = arr[i] == null ? '' : arr[i];
    grow(ta);
    ta.addEventListener('input', function () { arr[i] = ta.value; grow(ta); markDirty(); schedulePreview(); });
    body.appendChild(ta);
    r.appendChild(body);
    var x = el('button', 'x', '×');
    x.type = 'button'; x.title = '删掉这一条';
    x.addEventListener('click', function () {
      arr.splice(i, 1); markDirty(); renderMain(); schedulePreview();
    });
    r.appendChild(x);
    return r;
  }

  function objCard(key, arr, i, depth, pageType) {
    var o = arr[i];
    var card = el('div', 'cwe3-card' + (i === 0 ? ' on' : ''));
    var h = el('div', 'cwe3-ch');
    h.appendChild(el('span', 'no', String(i + 1)));
    h.appendChild(el('span', 'sm', summaryOf(o)));
    var ops = el('span', 'ops');
    [['up', '↑', '上移'], ['down', '↓', '下移'], ['del', '×', '删掉']].forEach(function (d) {
      var b = el('button', null, d[1]);
      b.type = 'button'; b.title = d[2]; b.setAttribute('data-op', d[0]);
      b.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (d[0] === 'up' && i > 0) { var t = arr[i - 1]; arr[i - 1] = arr[i]; arr[i] = t; }
        else if (d[0] === 'down' && i < arr.length - 1) { var t2 = arr[i + 1]; arr[i + 1] = arr[i]; arr[i] = t2; }
        else if (d[0] === 'del') { arr.splice(i, 1); }
        markDirty(); renderMain(); schedulePreview();
      });
      ops.appendChild(b);
    });
    h.appendChild(ops);
    h.addEventListener('click', function () {
      var on = card.classList.contains('on');
      var all = card.parentNode.querySelectorAll('.cwe3-card');
      for (var j = 0; j < all.length; j++) all[j].classList.remove('on');
      card.classList.toggle('on', !on);
      if (!on) {                                   // 展开后再量一次高度，收起时是 0
        var tas = card.querySelectorAll('textarea');
        for (var m = 0; m < tas.length; m++) grow(tas[m]);
      }
    });
    card.appendChild(h);

    var b = el('div', 'cwe3-cb');
    objOrder(o).forEach(function (k) {
      var node = autoField(k, o, k, depth, pageType, key);
      if (node && node.classList.contains('cwe3-f')) {
        var l2 = node.querySelector('.lb span');
        if (l2) { l2.style.fontSize = '12px'; }
      }
      if (node) b.appendChild(node);
    });
    /* 行内小改：改完刷新卡片摘要 */
    b.addEventListener('input', function () {
      var sm = h.querySelector('.sm');
      if (sm) sm.textContent = summaryOf(o);
    });
    card.appendChild(b);
    return card;
  }

  /* 子对象 */
  function objField(key, lb, holder, depth, pageType) {
    if (depth >= 3) return jsonBlock(holder, key, lb);
    var box = el('div', 'cwe3-f');
    var lbEl = el('div', 'lb');
    lbEl.appendChild(el('span', null, lb));
    if (!LABEL[key]) lbEl.appendChild(el('span', 'k', key));
    box.appendChild(lbEl);

    var inner = el('div');
    inner.style.cssText = 'border:1px solid #e6e6e2;border-radius:11px;padding:12px 12px 2px;background:#fcfcfa';
    var o = holder[key] || (holder[key] = {});
    var ks = Object.keys(o);
    if (!ks.length) inner.appendChild(el('div', 'cwe3-hintline', '（空）'));
    ks.forEach(function (k) {
      var node = autoField(k, o, k, depth + 1, pageType, key);
      if (node) inner.appendChild(node);
    });
    box.appendChild(inner);
    return box;
  }

  function addRow(text, fn) {
    var w = el('div', 'cwe3-addrow');
    var b = el('button', null, '＋ ' + text);
    b.type = 'button';
    b.addEventListener('click', fn);
    w.appendChild(b);
    return w;
  }

  /* JSON 兜底块（认不出的结构，保底可改） */
  function jsonBlock(holder, key, label) {
    var f = el('div', 'cwe3-f cwe3-json');
    var lbEl = el('div', 'lb');
    lbEl.appendChild(el('span', null, label || key));
    lbEl.appendChild(el('span', 'k', '进阶'));
    f.appendChild(lbEl);
    var ta = document.createElement('textarea');
    ta.spellcheck = false;
    ta.value = JSON.stringify(holder[key], null, 2);
    f.appendChild(ta);
    var err = el('div', 'cwe3-err', '格式不对，先改回来（注意引号、逗号）');
    var apply = el('div', 'acts');
    var b = el('button', 'btn btn-light btn-sm', '应用这段内容');
    b.type = 'button';
    b.addEventListener('click', function () {
      try {
        holder[key] = JSON.parse(ta.value || 'null');
        err.style.display = 'none';
        markDirty(); renderMain(); schedulePreview();
      } catch (e) { err.style.display = 'block'; }
    });
    apply.appendChild(b);
    f.appendChild(apply);
    f.appendChild(err);
    return f;
  }
  function jsonBlockArr(holder, key, label) {
    return jsonBlock(holder, key, label + '（这一项是嵌套的，用进阶模式改）');
  }

  /* 整页 JSON 高级模式 */
  function advBlock(pg) {
    var d = el('details', 'cwe3-adv');
    d.appendChild(el('summary', null, '进阶：直接看 / 改这一页的原始数据（一般用不到）'));
    var f = el('div', 'cwe3-f cwe3-json');
    var ta = document.createElement('textarea');
    ta.spellcheck = false;
    ta.value = JSON.stringify(pg.p, null, 2);
    f.appendChild(ta);
    var err = el('div', 'cwe3-err', 'JSON 格式不对，检查一下引号和逗号');
    var acts = el('div', 'acts');
    var b = el('button', 'btn btn-light btn-sm', '应用这段 JSON');
    b.type = 'button';
    b.addEventListener('click', function () {
      try {
        var v = JSON.parse(ta.value || '{}');
        pg.p = v; err.style.display = 'none';
        markDirty(); renderMain(); schedulePreview();
      } catch (e) { err.style.display = 'block'; }
    });
    acts.appendChild(b);
    f.appendChild(acts);
    f.appendChild(err);
    d.appendChild(f);
    return d;
  }

  /* ---------------- 预览 ---------------- */
  function schedulePreview() {
    if (!autoPrev) return;
    clearTimeout(prevTimer);
    prevTimer = setTimeout(pushPreview, 850);
  }
  function pushPreview() {
    if (!prevEl || prevBusy) return;
    prevBusy = true;
    if (prevBox) prevBox.classList.add('loading');
    fetch('/cw/' + WID + '/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scenes: S, i: IDX, title: (document.querySelector('input[name=title]') || {}).value || '' })
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.token) prevEl.src = '/cw/preview/' + j.token + '?i=' + IDX;
      else prevEl.src = '/cw/' + WID + '/play?lean=1&i=' + IDX + '&t=' + Date.now();
    }).catch(function () {
      prevEl.src = '/cw/' + WID + '/play?lean=1&i=' + IDX + '&t=' + Date.now();
    }).then(function () {
      prevBusy = false;
      setTimeout(function () { if (prevBox) prevBox.classList.remove('loading'); }, 600);
    });
  }
  if (autoEl) {
    autoEl.checked = true;
    autoEl.addEventListener('change', function () {
      autoPrev = autoEl.checked;
      if (autoPrev) pushPreview();
    });
  }

  /* ---------------- 保存 ---------------- */
  formEl.addEventListener('submit', function () {
    scenesInput.value = JSON.stringify(S);
    dirty = false;
  });
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      scenesInput.value = JSON.stringify(S);
      formEl.submit();
    }
  });
  window.addEventListener('beforeunload', function (e) {
    if (!dirty) return;
    e.preventDefault();
    e.returnValue = '这一页的改动还没保存，确定离开？';
  });

  /* ---------------- 启动 ---------------- */
  renderList();
  renderMain();
  pushPreview();
})();
