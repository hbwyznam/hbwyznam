/* 荣誉展柜：点教室左边的相框打开，能传照片、删照片、点开看大图。 */
(function () {
  var host = null, R = null, busy = false;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function list() { return (R && R.honor) || []; }

  function paint() {
    if (!host) return;
    var items = list();
    var grid = items.length ? items.map(function (h) {
      return '<figure class="rhon-it">' +
        '<a class="rhon-pic" href="' + esc(h.u) + '" target="_blank" rel="noopener" title="点开看大图">' +
        '<img src="' + esc(h.u) + '" alt="' + esc(h.t || '荣誉照片') + '" loading="lazy"></a>' +
        '<button class="rhon-del" data-id="' + h.id + '" title="从展柜里撤下来">×</button>' +
        '<figcaption>' + (h.t ? '<b>' + esc(h.t) + '</b>' : '<b>未命名</b>') +
        (h.d ? '<span>' + esc(h.d) + '</span>' : '') + '</figcaption>' +
        '</figure>';
    }).join('') : '<div class="rhon-empty">展柜还是空的，先放一张照片试试 👇</div>';

    host.querySelector('.rhon-grid').innerHTML = grid;
    host.querySelector('.rhon-n').textContent = items.length ? '已经挂上 ' + items.length + ' 张' : '';
  }

  function after(listNew) {
    if (R) R.honor = listNew || [];
    paint();
    if (typeof window.__roomRefresh === 'function') window.__roomRefresh();
  }

  function toast(msg, bad) {
    if (!host) return;
    var t = host.querySelector('.rhon-toast');
    t.textContent = msg;
    t.className = 'rhon-toast on' + (bad ? ' bad' : '');
    clearTimeout(t._tm);
    t._tm = setTimeout(function () { t.className = 'rhon-toast'; }, 2400);
  }

  function upload(file, title) {
    if (busy) return;
    busy = true;
    var fd = new FormData();
    fd.append('f', file);
    fd.append('title', title || '');
    toast('正在保存…');
    fetch('/room/honor/add', { method: 'POST', body: fd })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        busy = false;
        if (!j.ok) { toast(j.msg || '没存上，换张图试试', 1); return; }
        after(j.list);
        host.querySelector('.rhon-title').value = '';
        toast('放好了，教室柜子里已经能看到');
      })
      .catch(function () { busy = false; toast('网络出问题，稍后再试', 1); });
  }

  function build() {
    var wrap = document.createElement('div');
    wrap.className = 'rhon-wrap';
    wrap.innerHTML =
      '<div class="rhon-card" role="dialog" aria-label="荣誉展柜">' +
        '<div class="rhon-h"><b>荣誉展柜</b><span class="rhon-n"></span>' +
          '<button class="rhon-x" title="关掉">×</button></div>' +
        '<p class="rhon-sub">这些照片会挂在教室左边的柜子里，课堂上点一下就能看。</p>' +
        '<div class="rhon-grid"></div>' +
        '<div class="rhon-add">' +
          '<input class="rhon-title" maxlength="20" placeholder="照片说明，比如「校运会 4×100 第一名」（可不填）">' +
          '<label class="rhon-pick">＋ 放一张照片<input type="file" accept="image/*" hidden></label>' +
        '</div>' +
        '<div class="rhon-toast"></div>' +
        '<div class="rhon-f"><button class="rhon-close">关掉</button></div>' +
      '</div>';
    document.body.appendChild(wrap);

    wrap.addEventListener('click', function (e) {
      if (e.target === wrap || e.target.classList.contains('rhon-x') ||
          e.target.classList.contains('rhon-close')) { close(); return; }
      var del = e.target.closest('.rhon-del');
      if (del) {
        var id = del.getAttribute('data-id');
        if (!id) return;
        del.disabled = true;
        var fd = new FormData();
        fd.append('hid', id);
        fetch('/room/honor/del', { method: 'POST', body: fd })
          .then(function (r) { return r.json(); })
          .then(function (j) { after(j.list); toast('撤下来了'); })
          .catch(function () { del.disabled = false; toast('没删掉，稍后再试', 1); });
      }
    });

    wrap.querySelector('.rhon-pick input').addEventListener('change', function () {
      var f = this.files && this.files[0];
      if (f) upload(f, wrap.querySelector('.rhon-title').value.trim());
      this.value = '';
    });

    wrap.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    return wrap;
  }

  function open(data) {
    R = data || R;
    if (!host) host = build();
    host.classList.add('on');
    paint();
  }

  function close() { if (host) host.classList.remove('on'); }

  window.RoomHonor = { open: open, close: close };
})();
