/* 作业收纳架：点一格，弹出这一科交上来的作业（大屏 /room 与工作台首页共用）
 * 用法：RoomHW.open('语文', R)   —— R 是 /room 的数据包，用 R.hwslot 取每科份数
 */
(function () {
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  var wrap = null;

  function close() {
    if (!wrap) return;
    var w = wrap;
    wrap = null;
    w.classList.remove('on');
    setTimeout(function () { if (w.parentNode) w.parentNode.removeChild(w); }, 180);
  }

  function open(sub, R) {
    close();
    R = R || {};
    var all = R.hwslot || [], m = null;
    for (var i = 0; i < all.length; i++) if (all[i].s === sub) m = all[i];
    if (!m) {
      /* 后端还没给这个科目算份数时，退一步从待批作业里挑 */
      m = { s: sub, p: 0, c: 0, it: [] };
      (R.hw || []).forEach(function (o) {
        if (o.subject === sub) { m.p++; m.it.push({ id: 0, t: o.title || '', d: '', ck: 0 }); }
      });
    }
    var items = (m.it || []).slice(0, 6);
    var h = '<div class="rhw-mask"></div><div class="rhw-card">' +
      '<div class="rhw-h"><b>' + esc(sub) + ' · 作业收纳</b><span class="grow"></span>' +
      '<button type="button" class="rhw-x" data-act="x" aria-label="关闭">' +
      '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
      '</button></div>' +
      '<div class="rhw-sum">' +
      (m.p > 0 ? '<span class="p">待批 ' + m.p + ' 份</span>' : '<span class="z">没有待批</span>') +
      (m.c > 0 ? '<span class="c">已批 ' + m.c + ' 份</span>' : '') +
      '</div>';
    if (items.length) {
      h += '<div class="rhw-list">';
      items.forEach(function (o) {
        var inner = '<b class="' + (o.ck ? 'c' : 'p') + '">' + (o.ck ? '已批' : '待批') + '</b>' +
          '<span class="t">' + esc(o.t || '（无标题）') + '</span>' + (o.d ? '<i>' + esc(o.d) + '</i>' : '');
        h += o.id ? '<a class="rhw-it" href="/homework?hid=' + o.id + '">' + inner + '</a>'
                  : '<span class="rhw-it">' + inner + '</span>';
      });
      h += '</div>';
      if ((m.p + m.c) > items.length) {
        h += '<div class="rhw-empty">还有 ' + (m.p + m.c - items.length) + ' 份更早的，去作业页看全部。</div>';
      }
    } else {
      h += '<div class="rhw-empty">这一科还没布置作业。<br>要留作业就去「作业」页新建一份，下次点这里就有了。</div>';
    }
    h += '<div class="rhw-f"><button type="button" data-act="x">关掉</button>' +
      '<a class="dark" href="/homework">去作业页</a></div></div>';

    wrap = document.createElement('div');
    wrap.className = 'rhw-wrap';
    wrap.innerHTML = h;
    document.body.appendChild(wrap);
    requestAnimationFrame(function () { if (wrap) wrap.classList.add('on'); });
    var cs = wrap.querySelectorAll('[data-act="x"]');
    for (var c = 0; c < cs.length; c++) cs[c].addEventListener('click', close);
    wrap.querySelector('.rhw-mask').addEventListener('click', close);
  }

  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  window.RoomHW = { open: open, close: close };
})();
