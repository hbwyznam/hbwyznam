# -*- coding: utf-8 -*-
"""手绘 SVG 图表，视觉与配色照抄原版 CH 模块（self-drawn, no JS deps）。

原版用的是前端 JS 生成 SVG；这里改成服务端生成同样结构的字符串，
所以页面不需要任何图表库、不联网也能画出图。
"""
from __future__ import annotations

from typing import Any, Iterable, Sequence

C = {
    "s1": "#2a78d6",
    "s2": "#eb6834",
    "s3": "#1baf7a",
    "base": "#a3a29b",
    "grid": "#ecebe6",
    "axis": "#cfcec7",
    "ink": "#171717",
    "muted": "#8b8a85",
    "crit": "#d03b3b",
    "surface": "#ffffff",
}

FONT_NUM = "ui-monospace,'SF Mono',Menlo,Consolas,monospace"


def r1(v: float) -> str:
    v = round(float(v) * 10) / 10
    return str(int(v)) if v == int(v) else str(v)


def esc(s: Any) -> str:
    return (
        str(s)
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def est_w(text: str, fs: float = 11.5) -> float:
    w = 0.0
    for ch in str(text):
        w += fs if ord(ch) > 255 else fs * 0.58
    return w


def _fmtfn(o: dict):
    """opts 里的 fmt 既可以是函数，也可以是 '%d' / '{:.0f}' 这样的格式串。"""
    f = o.get("fmt")
    if callable(f):
        return f
    if isinstance(f, str):
        if "%" in f:
            return lambda v: f % round(v)
        if "{" in f:
            return lambda v: f.format(round(v, 1))
    return lambda v: str(int(round(v))) if abs(v - round(v)) < 1e-9 else str(round(v, 1))


def _col_top(x: float, y: float, w: float, h: float, r: float) -> str:
    """顶部圆角、底部直角的柱子。"""
    if h <= 0:
        return ""
    r = min(r, h, w / 2)
    return (
        f"M{r1(x)} {r1(y + h)}V{r1(y + r)}"
        f"Q{r1(x)} {r1(y)} {r1(x + r)} {r1(y)}"
        f"H{r1(x + w - r)}Q{r1(x + w)} {r1(y)} {r1(x + w)} {r1(y + r)}"
        f"V{r1(y + h)}Z"
    )


def _open(W: float, H: float) -> str:
    return (
        f'<svg viewBox="0 0 {r1(W)} {r1(H)}" role="img" '
        f'preserveAspectRatio="xMinYMid meet" '
        f'style="display:block;width:100%;max-width:{r1(W)}px;height:auto">'
    )


def nice_max(v: float) -> float:
    if v <= 0:
        return 1
    import math

    p = 10 ** math.floor(math.log10(v))
    for m in (1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10):
        if v <= p * m:
            return p * m
    return p * 10


# ------------------------------------------------------------------ 柱状图
def bars(data: Sequence[dict], W: float = 720, opts: dict | None = None) -> str:
    """data: [{'label','value','color'?,'tip'?}]"""
    o = opts or {}
    H = o.get("h", 240)
    ml, mr, mt, mb = o.get("ml", 44), o.get("mr", 16), o.get("mt", 18), o.get("mb", 30)
    iw, ih = W - ml - mr, H - mt - mb
    data = list(data)
    if not data:
        return '<div class="empty" style="padding:24px 8px">还没有数据</div>'
    vals = [float(d.get("value") or 0) for d in data]
    top = o.get("max") or nice_max(max(vals) if vals else 1)
    if "ticks" in o:
        ticks = o["ticks"]
    elif top <= 10 and abs(top - round(top)) < 1e-9:
        ticks = int(round(top))          # 人数这种小整数，一档一人最好读
    else:
        ticks = 4
    fmt = _fmtfn(o)
    s = [_open(W, H)]
    for i in range(ticks + 1):
        v = top * i / ticks
        y = mt + ih - ih * i / ticks
        cls = "base" if i == 0 else "grid"
        s.append(f'<line class="{cls}" x1="{r1(ml)}" x2="{r1(W - mr)}" y1="{r1(y)}" y2="{r1(y)}"/>')
        s.append(
            f'<text class="ax" x="{r1(ml - 8)}" y="{r1(y + 3.5)}" text-anchor="end">{esc(fmt(v))}</text>'
        )
    band = iw / len(data)
    bw = o.get("bw") or min(46, band * 0.42)
    colors = o.get("colors") or [C["s1"]]
    for k, d in enumerate(data):
        cx = ml + band * k + band / 2
        v = float(d.get("value") or 0)
        h = ih * min(1, v / top) if top else 0
        y = mt + ih - h
        color = d.get("color") or colors[k % len(colors)]
        tip = d.get("tip") or "{}：{}".format(d.get("label", ""), fmt(v))
        s.append(
            f'<rect x="{r1(cx - band / 2)}" y="{r1(mt)}" width="{r1(band)}" height="{r1(ih)}" '
            f'fill="transparent"><title>{esc(tip)}</title></rect>'
        )
        s.append(f'<path d="{_col_top(cx - bw / 2, y, bw, h, 4)}" fill="{color}"/>')
        if o.get("valueLabels", True):
            s.append(
                f'<text class="lab" x="{r1(cx)}" y="{r1(y - 7)}" text-anchor="middle">{esc(fmt(v))}</text>'
            )
        s.append(
            f'<text class="ax-cn" x="{r1(cx)}" y="{r1(H - 9)}" text-anchor="middle">{esc(d.get("label", ""))}</text>'
        )
    if o.get("ref") is not None:
        ry = mt + ih - ih * float(o["ref"]) / top
        s.append(
            f'<line x1="{r1(ml)}" x2="{r1(W - mr)}" y1="{r1(ry)}" y2="{r1(ry)}" '
            f'stroke="{C["crit"]}" stroke-width="1" opacity=".7"/>'
        )
        s.append(
            f'<text class="ax-cn" x="{r1(ml - 8)}" y="{r1(ry + 4)}" text-anchor="end" '
            f'style="fill:{C["crit"]};font-size:10.5px">{esc(o.get("refLabel", ""))}</text>'
        )
    s.append("</svg>")
    return "".join(s)


# ------------------------------------------------------------------ 折线图
def lines(series: Sequence[dict], labels: Sequence[str], W: float = 720,
          opts: dict | None = None) -> str:
    """series: [{'name','color','values':[...],'width'?,'area'?,'dot'?}]"""
    o = opts or {}
    H = o.get("h", 240)
    ml, mr, mt, mb = o.get("ml", 44), o.get("mr", 18), o.get("mt", 18), o.get("mb", 34)
    iw, ih = W - ml - mr, H - mt - mb
    labels = list(labels)
    if not labels:
        return '<div class="empty" style="padding:24px 8px">还没有数据</div>'
    allv = [v for se in series for v in se.get("values", []) if v is not None]
    lo = o.get("min") if o.get("min") is not None else (min(allv) if allv else 0)
    hi = o.get("max") if o.get("max") is not None else (max(allv) if allv else 1)
    if hi == lo:
        hi = lo + 1
    fmt = _fmtfn(o)
    n = len(labels)

    def X(i: int) -> float:
        return ml + iw / 2 if n == 1 else ml + iw * i / (n - 1)

    def Y(v: float) -> float:
        return mt + ih - ih * (v - lo) / (hi - lo)

    s = [_open(W, H)]
    ticks = o.get("ticks", 4)
    for i in range(ticks + 1):
        v = lo + (hi - lo) * i / ticks
        y = Y(v)
        cls = "base" if i == 0 else "grid"
        s.append(f'<line class="{cls}" x1="{r1(ml)}" x2="{r1(W - mr)}" y1="{r1(y)}" y2="{r1(y)}"/>')
        s.append(
            f'<text class="ax" x="{r1(ml - 8)}" y="{r1(y + 3.5)}" text-anchor="end">{esc(fmt(v))}</text>'
        )
    for k, lb in enumerate(labels):
        # 首尾标签贴边对齐，中间居中，避免最后一个字被裁掉
        if n > 1 and k == 0:
            anchor, x = "start", ml
        elif n > 1 and k == n - 1:
            anchor, x = "end", W - mr
        else:
            tw = est_w(lb)
            anchor, x = "middle", max(tw / 2 + 2, min(W - tw / 2 - 2, X(k)))
        s.append(
            f'<text class="ax-cn" x="{r1(x)}" y="{r1(H - 10)}" text-anchor="{anchor}">{esc(lb)}</text>'
        )
    for se in series:
        vals = se.get("values", [])
        d, pen = "", False
        for k, v in enumerate(vals):
            if v is None:
                pen = False
                continue
            d += ("L" if pen else "M") + f"{r1(X(k))} {r1(Y(v))}"
            pen = True
        if se.get("area"):
            pts = [(X(k), Y(v)) for k, v in enumerate(vals) if v is not None]
            if len(pts) > 1:
                s.append(
                    f'<path d="M{r1(pts[0][0])} {r1(mt + ih)}'
                    + "".join(f"L{r1(p[0])} {r1(p[1])}" for p in pts)
                    + f'L{r1(pts[-1][0])} {r1(mt + ih)}Z" fill="{se["color"]}" opacity=".10"/>'
                )
        if d:
            s.append(
                f'<path d="{d}" fill="none" stroke="{se["color"]}" stroke-width="{se.get("width", 2)}" '
                f'stroke-linecap="round" stroke-linejoin="round"/>'
            )
    if not o.get("noDots"):
        for se in series:
            for k, v in enumerate(se.get("values", [])):
                if v is None:
                    continue
                s.append(
                    f'<circle cx="{r1(X(k))}" cy="{r1(Y(v))}" r="{se.get("dot", 4)}" '
                    f'fill="{se["color"]}" stroke="#fff" stroke-width="2"/>'
                )
    # 末端数值标签（只看主系列）
    if series and o.get("endLabel", True):
        se0 = series[0]
        lastk = -1
        for k, v in enumerate(se0.get("values", [])):
            if v is not None:
                lastk = k
        if lastk >= 0:
            v = se0["values"][lastk]
            anchor = "end" if (lastk == n - 1 and n > 1) else "middle"
            s.append(
                f'<text class="lab" x="{r1(X(lastk))}" y="{r1(Y(v) - 10)}" text-anchor="{anchor}">'
                f'{esc((o.get("tipFmt") or fmt)(v))}</text>'
            )
    s.append("</svg>")
    return "".join(s)


# ------------------------------------------------------------------ 雷达图
def radar(axes: Sequence[str], series: Sequence[dict], W: float = 340,
          opts: dict | None = None) -> str:
    import math

    o = opts or {}
    H = o.get("h", 300)
    cx, cy = W / 2, H / 2 + 4
    R = min(W / 2 - 54, H / 2 - 34)
    n = len(axes)
    if not n:
        return '<div class="empty" style="padding:24px 8px">还没有数据</div>'

    def P(i: int, v: float):
        a = -math.pi / 2 + i * 2 * math.pi / n
        return cx + math.cos(a) * R * v, cy + math.sin(a) * R * v

    s = [_open(W, H)]
    for lv in (0.2, 0.4, 0.6, 0.8, 1.0):
        pts = " ".join(f"{r1(P(i, lv)[0])},{r1(P(i, lv)[1])}" for i in range(n))
        s.append(f'<polygon points="{pts}" fill="none" class="grid"/>')
    for i, ax in enumerate(axes):
        p, q = P(i, 1), P(i, 1.17)
        s.append(
            f'<line class="grid" x1="{r1(cx)}" y1="{r1(cy)}" x2="{r1(p[0])}" y2="{r1(p[1])}"/>'
        )
        s.append(
            f'<text class="ax-cn" x="{r1(q[0])}" y="{r1(q[1] + 4)}" text-anchor="middle">{esc(ax)}</text>'
        )
    for se in series:
        pts = " ".join(
            f"{r1(P(i, max(0.0, min(1.0, v or 0)))[0])},{r1(P(i, max(0.0, min(1.0, v or 0)))[1])}"
            for i, v in enumerate(se["values"])
        )
        s.append(
            f'<polygon points="{pts}" fill="{se["color"]}" fill-opacity=".10" '
            f'stroke="{se["color"]}" stroke-width="2" stroke-linejoin="round"/>'
        )
    for se in series:
        for i, v in enumerate(se["values"]):
            p = P(i, max(0.0, min(1.0, v or 0)))
            s.append(
                f'<circle cx="{r1(p[0])}" cy="{r1(p[1])}" r="4" fill="{se["color"]}" '
                f'stroke="#fff" stroke-width="2"/>'
            )
    s.append("</svg>")
    return "".join(s)


# ------------------------------------------------------------------ 迷你走势
def spark(values: Iterable[float | None], W: float = 120, H: float = 34,
          color: str | None = None) -> str:
    vals = [v for v in values if v is not None]
    if len(vals) < 2:
        return ""
    lo, hi = min(vals), max(vals)
    if hi == lo:
        hi, lo = hi + 1, lo - 1
    vs = list(values)
    n = len(vs)
    pts = [
        (4 + (W - 8) * i / (n - 1), 4 + (H - 8) * (1 - (v - lo) / (hi - lo)))
        for i, v in enumerate(vs)
        if v is not None
    ]
    d = "".join(("L" if i else "M") + f"{r1(p[0])} {r1(p[1])}" for i, p in enumerate(pts))
    last = pts[-1]
    col = color or C["base"]
    return (
        f'<svg viewBox="0 0 {r1(W)} {r1(H)}" width="{r1(W)}" height="{r1(H)}" '
        f'style="display:block;overflow:visible">'
        f'<path d="{d}" fill="none" stroke="{col}" stroke-width="2" stroke-linecap="round" '
        f'stroke-linejoin="round"/>'
        f'<circle cx="{r1(last[0])}" cy="{r1(last[1])}" r="3.5" fill="{col}" stroke="#fff" '
        f'stroke-width="1.5"/></svg>'
    )
