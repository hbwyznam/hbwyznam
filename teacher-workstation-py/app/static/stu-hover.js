/* 悬停学生卡 + 学生档案（大屏 /room 与工作台首页 / 共用）
 * 用法：StuHover.init({ host: 含 svg 的容器, room: R, blocked: fn, addUrl })
 */
(function () {
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function sgn(n) { return (n > 0 ? '+' : '') + n; }
  function md(bd) {                       // 2009-09-18 → 9/18
    var m = /^\d{4}-(\d{2})-(\d{2})/.exec(bd || '');
    return m ? (+m[1]) + '/' + (+m[2]) : '—';
  }
  var AVA = function (size, s) {
    if (window.ART && ART.avatar && s && s.id != null) {
      return ART.avatar({ id: s.id, name: s.name, gender: (s.gender === 'F' || s.gender === '女') ? 'F' : 'M', group: s.group || 0 },
        size || 44, { bg: '#eaf2fd' });
    }
    return '<svg class="sh-ava" width="' + (size || 44) + '" height="' + (size || 44) + '" viewBox="0 0 44 44" aria-hidden="true">' +
      '<rect width="44" height="44" rx="12" fill="#eaf2fd"/>' +
      '<circle cx="22" cy="17.6" r="7.4" fill="#f6e3d3"/>' +
      '<path d="M14.3 15.6c.5-4.6 3.6-6.8 7.7-6.8s7.2 2.2 7.7 6.8c-1.6-2-4.2-3-7.7-3s-6.1 1-7.7 3z" fill="#2b3450"/>' +
      '<path d="M7 44c1.4-9.4 7.3-13 15-13s13.6 3.6 15 13z" fill="#3f5880"/>' +
      '<path d="M16.6 33.2h10.8l1.6 7.4H15z" fill="#eef3fa" opacity=".9"/></svg>';
  };

  function init(opt) {
    var host = opt.host;
    var R = opt.room || { students: [], att: {} };
    var byId = {};
    (R.students || []).forEach(function (s) { byId[s.id] = s; });

    var card = document.createElement('div');
    card.className = 'sh-card';
    document.body.appendChild(card);

    var curSid = null;
    var hideTimer = null;

    function cancelHide() {
      if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
    }
    function scheduleHide(ms) {
      cancelHide();
      hideTimer = setTimeout(function () { hideTimer = null; card.classList.remove('on'); curSid = null; }, ms == null ? 160 : ms);
    }

    function head(s) {
      var inSchool = (R.att && R.att[s.id]) || '出勤';
      return '<div class="sh-head">' + AVA(44, s) +
        '<div class="sh-who"><b>' + esc(s.name) + '</b>' +
        '<i>' + (s.no || '—') + ' · ' + (s.gender === 'F' ? '女生' : '男生') + '</i>' +
        '<span class="sh-st' + (inSchool === '出勤' ? '' : ' off') + '"><u></u>' +
        (inSchool === '出勤' ? '在校' : inSchool) + ' · ' + esc(R.cls || '班级') + '</span></div></div>';
    }

    function html(s) {
      var p = s.pts || {};
      var total = p.total || 0;
      var tags = s.tagsList && s.tagsList.length ? s.tagsList
        : (s.tags ? String(s.tags).split(/[、,，]/) : []);
      var h = head(s) + '<div class="sh-sep"></div>';
      if (s.brief) h += '<div class="sh-sec"><em>简介：</em><p>' + esc(s.brief) + '</p></div>';
      if (s.family) h += '<div class="sh-sec"><em>家庭：</em><p>' + esc(s.family) + '</p></div>';
      if (tags.length) {
        h += '<div class="sh-sec tags"><em>标签：</em><div class="sh-tags">' +
          tags.map(function (t) { return '<span>' + esc(t.trim()) + '</span>'; }).join('') + '</div></div>';
      }
      h += '<div class="sh-three">' +
        '<div><b>' + (s.bigRank ? '#' + s.bigRank : '—') +
        (s.bigDelta ? '<u class="' + (s.bigDelta > 0 ? 'up' : 'down') + '">' +
          (s.bigDelta > 0 ? '↑' : '↓') + Math.abs(s.bigDelta) + '</u>' : '') +
        '</b><span>最近名次</span></div>' +
        '<div><b class="' + (total > 0 ? 'pos' : (total < 0 ? 'neg' : '')) + '">' + total + '</b><span>积分</span></div>' +
        '<div><b>' + md(s.birthday) + '</b><span>生日</span></div>' +
        '</div>';
      h += '<div class="sh-btns">' +
        '<button type="button" class="sh-b" data-act="praise">+1 表扬</button>' +
        '<button type="button" class="sh-b dark" data-act="file">查看档案</button>' +
        '</div>';
      return h;
    }

    function paint(s) {
      var prev = card.getAttribute('data-total');
      card.innerHTML = html(s) +
        '<button type="button" class="sh-cardx" data-act="close" aria-label="收起">' +
        '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" ' +
        'stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
      card.setAttribute('data-total', (s.pts && s.pts.total) || 0);
      card.querySelector('[data-act="praise"]').addEventListener('click', function () { addPraise(s, this); });
      card.querySelector('[data-act="file"]').addEventListener('click', function () { openSheet(s); });
      card.querySelector('[data-act="close"]').addEventListener('click', function () { cancelHide(); hide(); });
      var tot = card.querySelector('.sh-three > div:nth-child(2) b');
      if (tot && prev != null && prev !== String((s.pts && s.pts.total) || 0)) {
        tot.classList.add('bump');
        setTimeout(function () { tot.classList.remove('bump'); }, 520);
      }
    }

    function addPraise(s, btn) {
      var fd = new FormData();
      fd.append('sid', s.id);
      fd.append('reason', '表扬');
      btn.disabled = true;
      fetch(opt.praiseUrl || '/room/praise', { method: 'POST', body: fd })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          if (!j || !j.ok) { btn.disabled = false; return; }
          s.pts = s.pts || {};
          s.pts.total = j.total; s.pts.week = j.week; s.pts.today = j.today;
          s.pts.rank = j.rank; s.pts.all = j.all || j.n;
          s.praise = j.n;
          paint(s);
        })
        .catch(function () { btn.disabled = false; });
    }

    /* ---------------- 学生档案弹层：把整张档案纸装进来（和 /students/{id} 同一套模板） ---------------- */
    var modal = null;
    function closeSheet() {
      if (!modal) return;
      modal.classList.remove('on');
      setTimeout(function () {
        if (modal && !modal.classList.contains('on')) modal.remove();
        modal = null;
      }, 180);
    }
    function runScripts(host) {
      var list = host.querySelectorAll('script');
      for (var i = 0; i < list.length; i++) {
        var old = list[i];
        var s = document.createElement('script');
        if (old.src) s.src = old.src;
        else s.textContent = old.textContent;
        old.parentNode.replaceChild(s, old);
      }
    }
    function openSheet(s) {
      if (!s) return;
      closeSheet();
      hide();
      var w = document.createElement('div');
      w.className = 'sh-sheetwrap';
      w.innerHTML =
        '<div class="sh-sheetmask" data-close></div>' +
        '<div class="sh-sheet" role="dialog" aria-label="' + esc(s.name) + ' 学生档案">' +
          '<div class="sh-sheeth"><b>' + esc(s.name) + ' · 学生档案</b>' +
            '<span>概览 / 档案 / 成绩 / 作业 / 评语都在里面，改完直接生效</span>' +
            '<a class="sh-sheetlink" href="/students/' + s.id + '" target="_blank" rel="noopener">新窗口打开</a>' +
            '<button type="button" class="sh-sheetx" data-close aria-label="关闭">' +
              '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" ' +
              'stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
          '</div>' +
          '<div class="sh-sheetbody"><div class="sh-sheetload">正在打开档案…</div></div>' +
        '</div>';
      document.body.appendChild(w);
      w.getBoundingClientRect();          // 先落一次布局，再加 on，过渡才会有动画
      w.classList.add('on');
      [].forEach.call(w.querySelectorAll('[data-close]'), function (b) {
        b.addEventListener('click', closeSheet);
      });
      modal = w;

      var body = w.querySelector('.sh-sheetbody');
      function loadBody() {
        return fetch('/students/' + s.id + '/embed', { credentials: 'same-origin' })
          .then(function (r) { return r.text(); })
          .then(function (html) {
            var doc = new DOMParser().parseFromString(html, 'text/html');
            body.innerHTML = doc.body.innerHTML;
            runScripts(body);
          });
      }
      // 弹层里的表单（保存档案 / 保存评语 / 记一笔 / 删记录）不要跳页，交完就地重画
      body.addEventListener('submit', function (e) {
        var f = e.target;
        if (!f || f.tagName !== 'FORM') return;
        e.preventDefault();
        var fd = new FormData(f);
        fetch(f.getAttribute('action'), { method: 'POST', body: fd, credentials: 'same-origin' })
          .then(function () { return loadBody(); })
          .catch(function () { location.href = f.getAttribute('action'); });
      }, true);
      window.__stuSheetReload = loadBody;
      window.__stuSheetClose = closeSheet;

      body.innerHTML = '<div class="sh-sheetload">正在打开档案…</div>';
      loadBody().catch(function () {
        body.innerHTML = '<div class="sh-sheetload">档案打不开，去 <a href="/students/' + s.id +
          '" target="_blank">档案页</a> 看看</div>';
      });
    }
    function openById(id) {
      var s = byId[id] || byId[String(id)];
      if (s) openSheet(s);
    }

    function place(e) {
      var w = card.offsetWidth || 340, h = card.offsetHeight || 300;
      var x = e.clientX + 18, y = e.clientY + 14;
      if (x + w > window.innerWidth - 12) x = e.clientX - w - 18;
      if (y + h > window.innerHeight - 12) y = Math.max(10, window.innerHeight - h - 12);
      card.style.left = Math.max(10, x) + 'px';
      card.style.top = Math.max(10, y) + 'px';
    }

    function hide() { card.classList.remove('on'); curSid = null; }

    function sidAt(target) {
      var t = target;
      while (t && t !== host) {
        if (t.getAttribute && t.getAttribute('data-sid')) return t.getAttribute('data-sid');
        t = t.parentNode;
      }
      return null;
    }

    host.addEventListener('mousemove', function (e) {
      if (opt.blocked && opt.blocked()) { hide(); return; }
      var sid = sidAt(e.target);
      if (!sid) {
        /* 指针停在卡片上（卡片是 body 的子节点，不在 host 里）时别收 */
        var r = card.getBoundingClientRect();
        if (card.classList.contains('on') &&
            e.clientX >= r.left - 6 && e.clientX <= r.right + 6 &&
            e.clientY >= r.top - 6 && e.clientY <= r.bottom + 6) { cancelHide(); return; }
        scheduleHide(170);                    /* 留一点时间，方便从学生身上把鼠标挪到卡片按钮 */
        return;
      }
      if (String(sid) !== curSid) {
        var s = byId[sid];
        if (!s) { scheduleHide(120); return; }
        cancelHide();
        curSid = String(sid);
        paint(s);
        card.classList.add('on');
      }
      place(e);
    });
    /* 移到卡片上不算"离开"：卡片里的两个按钮得能点 */
    host.addEventListener('mouseleave', function (e) {
      var to = e.relatedTarget;
      if (to && card.contains(to)) { cancelHide(); return; }
      scheduleHide(190);
    });
    card.addEventListener('mouseenter', cancelHide);
    card.addEventListener('mousemove', cancelHide);
    card.addEventListener('mouseleave', function () { scheduleHide(200); });
    window.addEventListener('scroll', hide, true);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });

    /* 课堂界面：直接点学生就打开整张档案纸（大屏上点学生是考勤，所以那边不开） */
    if (opt.clickSheet) {
      host.addEventListener('click', function (e) {
        if (opt.blocked && opt.blocked()) return;
        var sid = sidAt(e.target);
        if (!sid) return;
        openById(sid);
      });
    }

    return { hide: hide, card: card, openSheet: openSheet, openById: openById };
  }

  window.StuHover = { init: init };
})();
