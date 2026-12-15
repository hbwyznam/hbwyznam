"""班主任工作台 · Python 版（FastAPI + Jinja2 + SQLite）

页面结构与交互尽量沿用原版单文件应用，样式直接复用它的设计系统（app.css）。
"""
from __future__ import annotations

import io
import json
import os
import shutil
import sqlite3
import uuid
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta
import urllib.error
import urllib.request
from urllib.parse import quote

from fastapi import FastAPI, File, Form, Request, UploadFile
from fastapi.responses import (FileResponse, HTMLResponse, JSONResponse, RedirectResponse,
                               Response, StreamingResponse)
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

from . import charts, db, kbgen
from .icons import ICONS

BASE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(BASE)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    db.init(seed_demo=True)
    yield


app = FastAPI(title="班主任工作台 · Python 版", lifespan=lifespan)
app.mount("/static", StaticFiles(directory=os.path.join(BASE, "static")), name="static")
HDIR = os.path.join(ROOT, "data", "honors")          # 荣誉展柜里的照片
os.makedirs(HDIR, exist_ok=True)
app.mount("/honor-img", StaticFiles(directory=HDIR), name="honor-img")
tpl = Jinja2Templates(directory=os.path.join(BASE, "templates"))
tpl.env.globals["ICON"] = ICONS
tpl.env.globals["chart"] = charts


@app.middleware("http")
async def _no_store_html(request: Request, call_next):
    """页面和前端脚本都不做缓存，改完刷新即生效（避免看到旧版界面/旧动效）。"""
    resp = await call_next(request)
    ct = resp.headers.get("content-type", "")
    path = request.url.path
    if "text/html" in ct or path.startswith("/static/") and (
            path.endswith(".js") or path.endswith(".css")):
        resp.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
        resp.headers["Pragma"] = "no-cache"
    return resp

DAYS = [(1, "周一"), (2, "周二"), (3, "周三"), (4, "周四"), (5, "周五")]
PERIODS = list(range(1, 9))
WEEKDAY_CN = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"]


# ---------------------------------------------------------------- 通用助手

def ctx(request: Request, nav: str, **kw):
    cfg = db.get_settings()
    classes = db.q("SELECT * FROM classes ORDER BY sort, id")
    try:
        cid = int(request.query_params.get("cid") or 0)
    except ValueError:
        cid = 0
    if not cid:
        hr = next((c for c in classes if c["is_hr"]), None)
        cid = hr["id"] if hr else (classes[0]["id"] if classes else 0)
    data = {
        "request": request,
        "nav": nav,
        "cfg": cfg,
        "classes": classes,
        "cid": cid,
        "cur_class": next((c for c in classes if c["id"] == cid), None),
        "today": date.today(),
        "today_cn": WEEKDAY_CN[date.today().weekday()],
        "weekday": date.today().isoweekday(),
        "days": DAYS,
        "periods": PERIODS,
        "stu_total": db.one("SELECT COUNT(*) n FROM students")["n"] or 0,
    }
    data.update(kw)
    return data


def back(url: str) -> RedirectResponse:
    return RedirectResponse(url, status_code=303)


def students_of(cid: int) -> list[dict]:
    return db.q("SELECT * FROM students WHERE cid=? ORDER BY no, id", (cid,))


def today_str() -> str:
    return date.today().isoformat()


def short_exam(name: str, n: int = 7) -> str:
    name = (name or "").strip()
    name = name.replace("第一次", "一模").replace("第二次", "二模").replace("第三次", "三模")
    return name if len(name) <= n else name[: n - 1] + "…"


def exam_trend(cid: int, limit: int = 10) -> dict:
    """本班历次考试的平均得分率（%），按时间升序。"""
    exams = db.q("SELECT id, name, date, full FROM exams WHERE cid=? ORDER BY date, id", (cid,))
    labels, rates = [], []
    for e in exams[-limit:]:
        r = db.one("SELECT AVG(score) a FROM scores WHERE exam_id=?", (e["id"],))
        if r and r["a"]:
            labels.append(short_exam(e["name"]))
            rates.append(round(r["a"] / (e["full"] or 100) * 100, 1))
    series = []
    if rates:
        series.append({"name": "班级平均得分率", "color": "#2a78d6",
                       "values": rates, "area": True, "width": 2.2})
    lo, hi = _band(rates)
    opts = {"h": 216, "min": lo, "max": hi, "ticks": _ticks_for(lo, hi),
            "fmt": lambda v: "%d%%" % round(v)}
    return {"labels": labels, "series": series, "rates": rates, "opts": opts}


def _band(*groups) -> tuple[int, int]:
    """折线图的纵轴范围：贴着数据放大差异，刻度落在整十上。"""
    import math

    vals = [v for g in groups for v in g if v is not None]
    if not vals:
        return 0, 100
    lo = int(min(vals) // 10 * 10)
    hi = int(math.ceil(max(vals) / 10) * 10)
    if hi - lo < 20:
        hi = min(100, lo + 20)
    if hi - lo > 60:
        lo = max(0, hi - 60)
    return lo, hi


def _ticks_for(lo: int, hi: int) -> int:
    """让刻度格数取整：20→4 格（每格 5）。"""
    span = hi - lo
    for step in (5, 10, 20, 25):
        if span % step == 0 and span // step <= 5:
            return span // step
    return 4


def student_trend(sid: int, cid: int, limit: int = 10) -> dict:
    """某个学生的历次得分率 + 同期班平均，按时间升序。"""
    exams = db.q("SELECT id, name, date, full FROM exams WHERE cid=? ORDER BY date, id", (cid,))
    labels, mine, avg = [], [], []
    for e in exams[-limit:]:
        me = db.one("SELECT score FROM scores WHERE exam_id=? AND sid=?", (e["id"], sid))
        cl = db.one("SELECT AVG(score) a FROM scores WHERE exam_id=?", (e["id"],))
        if me is None and (not cl or cl["a"] is None):
            continue
        full = e["full"] or 100
        labels.append(short_exam(e["name"]))
        mine.append(round(me["score"] / full * 100, 1) if me and me["score"] is not None else None)
        avg.append(round(cl["a"] / full * 100, 1) if cl and cl["a"] is not None else None)
    series = [
        {"name": "本人得分率", "color": "#2a78d6", "values": mine, "width": 2.4, "dot": 4},
        {"name": "本班平均", "color": "#a3a29b", "values": avg, "width": 1.6, "dot": 3},
    ]
    lo, hi = _band(mine, avg)
    opts = {"h": 236, "min": lo, "max": hi, "ticks": _ticks_for(lo, hi),
            "fmt": lambda v: "%d%%" % round(v)}
    return {"labels": labels, "series": series, "opts": opts}


BUCKET_COLORS = ["#d03b3b", "#eb6834", "#e0a92c", "#2a78d6", "#1baf7a"]


# ---------------------------------------------------------------- 首页

def _min_of(t: str) -> int:
    try:
        h, m = str(t).split(":")
        return int(h) * 60 + int(m)
    except Exception:
        return 0


def term_week(d: date) -> int:
    """学期周次：以 9 月 1 日（或上一年 9 月 1 日）为第 1 周。"""
    start = date(d.year, 9, 1) if d.month >= 8 else date(d.year - 1, 9, 1)
    return max(1, (d - start).days // 7 + 1)


def _bdays(rows: list[dict], days: int = 45) -> list[dict]:
    """把生日换算成「还有几天」，只留最近 N 天。"""
    out, today = [], date.today()
    for r in rows:
        b = (r.get("birthday") or "").strip()
        if len(b) < 10:
            continue
        try:
            m, dd = int(b[5:7]), int(b[8:10])
            nxt = date(today.year, m, dd)
        except Exception:
            continue
        if nxt < today:
            try:
                nxt = date(today.year + 1, m, dd)
            except Exception:
                continue
        left = (nxt - today).days
        if left <= days:
            out.append({"name": r["name"], "left": left, "md": "%d月%d日" % (nxt.month, nxt.day),
                        "today": left == 0})
    out.sort(key=lambda x: x["left"])
    return out


@app.get("/", response_class=HTMLResponse)
def dashboard(request: Request):
    c = ctx(request, "class")
    cid, cfg = c["cid"], c["cfg"]
    cls = c["cur_class"] or {"id": cid, "name": "还没有班级", "grade": "", "is_hr": 0}
    payload = room_payload(cid, cfg, cls)
    today = date.today()
    dow = today.isoweekday()
    bell = get_bell()
    nowm = datetime.now().hour * 60 + datetime.now().minute

    # 今日课程（本班）
    tt_today = db.q("SELECT period, subject, room FROM tt WHERE cid=? AND day=? ORDER BY period", (cid, dow))
    for t in tt_today:
        t["s"] = bell[t["period"] - 1]["s"] if t["period"] - 1 < len(bell) else ""
        cur = bool(t["s"]) and _min_of(t["s"]) <= nowm < _min_of(bell[t["period"] - 1]["e"])
        t["now"] = cur
        t["past"] = bool(t["s"]) and _min_of(bell[t["period"] - 1]["e"]) <= nowm
    # 下次上课：今天后面还有课就取最近的一节，否则明天的第 1 节
    nxt = None
    for i, t in enumerate(tt_today):
        if _min_of(t["s"]) > nowm:
            nxt = {"day": "今天", "period": t["period"], "subject": t["subject"] or "", "s": t["s"]}
            break
    if not nxt:
        tmr = dow % 7 + 1
        r = db.one("SELECT period, subject FROM tt WHERE cid=? AND day=? ORDER BY period LIMIT 1", (cid, tmr))
        if r:
            nxt = {"day": "明天", "period": r["period"], "subject": r["subject"] or "",
                   "s": bell[r["period"] - 1]["s"] if r["period"] - 1 < len(bell) else ""}

    # 今日出勤
    att_rows = db.q("SELECT a.sid, a.status, s.name FROM att a JOIN students s ON s.id=a.sid "
                    "WHERE a.cid=? AND a.d=?", (cid, today_str()))
    n_stu = len(payload["students"])
    leave = [r for r in att_rows if r["status"] in ("请假", "缺勤")]
    late = [r for r in att_rows if r["status"] in ("迟到", "早退")]
    att_ok = max(0, n_stu - len(leave))

    # 生日
    bd = _bdays(db.q("SELECT name, birthday FROM students WHERE cid=? AND birthday IS NOT NULL", (cid,)))

    # 作业
    hw_open = db.one("SELECT * FROM homework WHERE cid=? AND checked=0 ORDER BY date DESC, id DESC LIMIT 1", (cid,))
    hw_miss = db.q("SELECT s.name, COUNT(*) n FROM hw_st h JOIN students s ON s.id=h.sid "
                   "WHERE h.st IN ('未交','需订正') GROUP BY h.sid ORDER BY n DESC LIMIT 6")

    # 各班教学进度
    prog = []
    for cc in c["classes"]:
        tot = db.one("SELECT COUNT(*) n FROM units WHERE cid=?", (cc["id"],))["n"] or 0
        dn = db.one("SELECT COUNT(*) n FROM units WHERE cid=? AND done=1", (cc["id"],))["n"] or 0
        prog.append({"id": cc["id"], "name": cc["name"], "done": dn, "total": tot,
                     "pct": round(dn * 100 / tot) if tot else 0})

    k_week = db.one("SELECT COUNT(*) n FROM tt WHERE cid=?", (cid,))["n"] or 0
    hw_open_n = db.one("SELECT COUNT(*) n FROM homework WHERE cid=? AND checked=0", (cid,))["n"] or 0
    week_no = term_week(today)

    return tpl.TemplateResponse(request, "dashboard.html", ctx(
        request, "class", cls=cls, room_json=json.dumps(payload, ensure_ascii=False),
        payload_duty=payload["duty"],
        tt_today=tt_today, next_cls=nxt, att_ok=att_ok, n_stu=n_stu,
        leave=leave, late=late, bday=bd, hw_open=hw_open, hw_miss=hw_miss,
        prog=prog, k_today=len(tt_today), k_week=k_week, k_hw=hw_open_n,
        today=today, week_no=week_no, dow=dow,
    ))


# ---------------------------------------------------------------- 班级

@app.get("/classes", response_class=HTMLResponse)
def classes_page(request: Request):
    rows = db.q("SELECT * FROM classes ORDER BY sort, id")
    for c in rows:
        c["n"] = db.one("SELECT COUNT(*) n FROM students WHERE cid=?", (c["id"],))["n"]
        c["hours"] = db.one("SELECT COUNT(*) n FROM tt WHERE cid=?", (c["id"],))["n"]
    return tpl.TemplateResponse(request, "classes.html", ctx(request, "classes", rows=rows))


@app.post("/classes/new")
def class_new(name: str = Form(...), grade: str = Form(""), term: str = Form(""),
              is_hr: str = Form(""), note: str = Form("")):
    cid = db.x("INSERT INTO classes(name, grade, term, is_hr, note, sort) VALUES(?,?,?,?,?,?)",
               (name.strip(), grade, term, 1 if is_hr else 0, note, 99))
    return back(f"/students?cid={cid}")


@app.post("/classes/{cid}/edit")
def class_edit(cid: int, name: str = Form(...), grade: str = Form(""), term: str = Form(""),
               is_hr: str = Form(""), note: str = Form("")):
    db.x("UPDATE classes SET name=?, grade=?, term=?, is_hr=?, note=? WHERE id=?",
         (name.strip(), grade, term, 1 if is_hr else 0, note, cid))
    return back(f"/classes")


@app.post("/classes/{cid}/delete")
def class_delete(cid: int):
    db.x("DELETE FROM classes WHERE id=?", (cid,))
    return back("/classes")


# ---------------------------------------------------------------- 学生

@app.get("/students", response_class=HTMLResponse)
def students_page(request: Request):
    c = ctx(request, "students")
    q = (request.query_params.get("q") or "").strip()
    if q:
        like = f"%{q}%"
        rows = db.q("""SELECT s.*, cl.name cname FROM students s LEFT JOIN classes cl ON cl.id=s.cid
                       WHERE s.name LIKE ? OR CAST(IFNULL(s.no,'') AS TEXT) LIKE ?
                       ORDER BY s.cid, s.no, s.id""", (like, like))
        last = None
    else:
        rows = students_of(c["cid"])
        exams = db.q("SELECT * FROM exams WHERE cid=? ORDER BY date DESC, id DESC LIMIT 1", (c["cid"],))
        last = exams[0] if exams else None
        if last:
            for s in rows:
                r = db.one("SELECT score FROM scores WHERE exam_id=? AND sid=?", (last["id"], s["id"]))
                s["last"] = r["score"] if r else None
            ranked = sorted([s for s in rows if s.get("last") is not None], key=lambda s: -s["last"])
            for i, s in enumerate(ranked, 1):
                s["rank"] = i
    return tpl.TemplateResponse(request, "students.html", ctx(
        request, "students", rows=rows, last_exam=last, q=q))


@app.post("/students/new")
def student_new(cid: int = Form(...), no: str = Form(""), name: str = Form(...),
                gender: str = Form("男"), role: str = Form(""), tags: str = Form(""),
                phone: str = Form(""), note: str = Form(""), family: str = Form("")):
    no_i = int(no) if no.strip().isdigit() else None
    db.x("INSERT INTO students(cid, no, name, gender, role, tags, phone, note, family) "
         "VALUES(?,?,?,?,?,?,?,?,?)",
         (cid, no_i, name.strip(), gender, role, tags, phone, note, family))
    return back(f"/students?cid={cid}")


@app.post("/students/{sid}/edit")
def student_edit(sid: int, no: str = Form(""), name: str = Form(...), gender: str = Form("男"),
                 role: str = Form(""), tags: str = Form(""), phone: str = Form(""),
                 note: str = Form(""), family: str = Form(""), birthday: str = Form(""),
                 embed: str = Form("")):
    s = db.one("SELECT cid FROM students WHERE id=?", (sid,))
    no_i = int(no) if no.strip().isdigit() else None
    db.x("UPDATE students SET no=?, name=?, gender=?, role=?, tags=?, phone=?, note=?, family=?,"
         " birthday=? WHERE id=?",
         (no_i, name.strip(), gender, role, tags, phone, note, family, birthday.strip() or None, sid))
    return back(f"/students/{sid}/embed" if embed else f"/students/{sid}")


@app.post("/students/{sid}/delete")
def student_delete(sid: int):
    s = db.one("SELECT cid FROM students WHERE id=?", (sid,))
    db.x("DELETE FROM students WHERE id=?", (sid,))
    return back(f"/students?cid={s['cid'] if s else 0}")


@app.get("/students/{sid}/profile")
def student_profile_json(sid: int):
    """悬停卡「查看档案」用的档案数据。"""
    s = db.one("SELECT * FROM students WHERE id=?", (sid,))
    if not s:
        return {"ok": False}
    cls = db.one("SELECT * FROM classes WHERE id=?", (s["cid"],)) or {}
    today = today_str()
    att_today = db.one("SELECT status FROM att WHERE sid=? AND d=?", (sid, today))
    p = points_map(s["cid"]).get(sid, {})
    rk = _pt_rank(points_map(s["cid"]), len(students_of(s["cid"])))
    flows = []
    for r in db.q("SELECT delta, reason, tag, ts FROM points WHERE sid=? ORDER BY id DESC LIMIT 12", (sid,)):
        flows.append({"d": r["delta"], "r": r["reason"] or "", "tag": r["tag"] or "",
                      "t": (r["ts"] or "")[5:16].replace("T", " ")})
    ats = {r["status"]: r["n"] for r in db.q(
        "SELECT status, COUNT(*) n FROM att WHERE sid=? GROUP BY status", (sid,))}
    scores = []
    rows = db.q("SELECT e.name, e.date, e.full, sc.score FROM scores sc JOIN exams e ON e.id=sc.exam_id "
                "WHERE sc.sid=? ORDER BY e.date DESC, e.id DESC LIMIT 4", (sid,))
    for r in rows:
        scores.append({"name": r["name"], "date": r["date"],
                       "score": r["score"], "full": r["full"],
                       "rate": round(r["score"] / r["full"] * 100, 1) if r["score"] is not None and r["full"] else None})
    praise_n = db.one("SELECT SUM(n) n FROM praise WHERE sid=?", (sid,))
    return {
        "ok": True, "id": sid, "name": s["name"], "no": s["no"] or "",
        "gender": s["gender"] or "", "role": s["role"] or "",
        "cls": cls.get("name") or "", "cid": s["cid"],
        "brief": s.get("note") or "", "family": s.get("family") or "",
        "tags": [t.strip() for t in (s.get("tags") or "").replace("，", "、").split("、") if t.strip()],
        "birthday": s.get("birthday") or "", "phone": s.get("phone") or "",
        "attToday": (att_today or {}).get("status") or "出勤",
        "att": ats, "praise": (praise_n or {}).get("n") or 0,
        "pts": {"total": p.get("total", 0), "week": p.get("week", 0), "month": p.get("month", 0),
                "today": p.get("today", 0), "rank": rk.get(sid, 0),
                "all": len(students_of(s["cid"]))},
        "flows": flows, "scores": scores,
    }


@app.post("/students/{sid}/texts")
def student_texts(sid: int, study: str = Form(""), character: str = Form(""),
                  comment: str = Form(""), embed: str = Form("")):
    """档案页里三段自由文字：学习情况 / 性格特长 / 评语。"""
    db.x("UPDATE students SET study=?, character=?, comment=? WHERE id=?",
         (study.strip(), character.strip(), comment.strip(), sid))
    return back(f"/students/{sid}/embed" if embed else f"/students/{sid}")


@app.get("/students/{sid}", response_class=HTMLResponse)
def student_detail(request: Request, sid: int):
    d = _stu_data(request, sid, embed=False)
    if not d:
        return back("/students")
    return tpl.TemplateResponse(request, "student_detail.html", d)


@app.get("/students/{sid}/embed", response_class=HTMLResponse)
def student_embed(request: Request, sid: int):
    """教室大屏 / 工作台首页点学生时，弹层 iframe 里装的就是这一页。"""
    d = _stu_data(request, sid, embed=True)
    if not d:
        return HTMLResponse("<p style='font:14px/1.6 system-ui;padding:24px'>没有这个学生</p>")
    return tpl.TemplateResponse(request, "stu_embed.html", d)


@app.post("/students/{sid}/log")
def stu_log_add(sid: int, kind: str = Form("谈话"), text: str = Form(""),
                embed: str = Form("")):
    """谈话 / 家长沟通 / 家访，记一笔挂在档案的「最近记录」里。"""
    if text.strip():
        db.x("INSERT INTO stu_log(sid, at, kind, text, created_at) VALUES(?,?,?,?,?)",
             (sid, today_str(), (kind or "谈话").strip(), text.strip(),
              datetime.now().strftime("%Y-%m-%d %H:%M")))
    return back(f"/students/{sid}/embed" if embed else f"/students/{sid}")


@app.post("/students/{sid}/log/{lid}/del")
def stu_log_del(sid: int, lid: int, embed: str = Form("")):
    db.x("DELETE FROM stu_log WHERE id=? AND sid=?", (lid, sid))
    return back(f"/students/{sid}/embed" if embed else f"/students/{sid}")


# ---------------------------------------------------------------- AI：评语 / 家长沟通

_SYS_COMMENT = ("你是一位带班多年的初中班主任，写评语时只输出评语正文，"
                "不要加标题、不要写解释、不要用 markdown、不要用 emoji。")
_SYS_PARENT = ("你是一位带班多年的初中班主任，正在给家长发微信。"
               "只输出可以整段直接发送的消息正文，不要加标题、不要用 markdown、不要用 emoji。")


def _ai_text(system: str, user: str, timeout: int = 60) -> tuple[str, str]:
    """调 OpenAI 兼容接口，返回 (文本, 错误说明)。"""
    cfg = db.get_settings()
    base = (cfg.get("ai_base") or "").strip().rstrip("/")
    model = (cfg.get("ai_model") or "").strip()
    if not base or not model:
        return "", "还没配 AI 模型：去「设置 → AI 模型」填接口地址（要带 /v1）和模型名，再回来点一次"
    url = base if base.endswith("/chat/completions") else base + "/chat/completions"
    body = {
        "model": model,
        "messages": [{"role": "system", "content": system},
                     {"role": "user", "content": user}],
        "temperature": 0.6, "max_tokens": 900,
    }
    headers = {"Content-Type": "application/json"}
    key = (cfg.get("ai_key") or "").strip()
    if key:
        headers["Authorization"] = "Bearer " + key
    req = urllib.request.Request(url, data=json.dumps(body, ensure_ascii=False).encode("utf-8"),
                                 headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            data = json.loads(r.read().decode("utf-8", "replace"))
        txt = ((data.get("choices") or [{}])[0].get("message") or {}).get("content") or ""
        txt = txt.strip().strip("`").strip()
        if not txt:
            return "", "模型没返回内容，再点一次试试"
        return txt, ""
    except urllib.error.HTTPError as e:
        tip = "地址要写到 /v1 这一级、模型名要和接口一致"
        return "", f"接口报错 {e.code}：{tip}"
    except Exception:
        return "", "连不上这个接口：检查网络、接口地址和 key"


def _stu_facts(d: dict) -> str:
    """把档案里真正有的数据压成几行，喂给模型，避免它编。"""
    s = d["s"]
    rows = []
    rows.append(f"学生：{s['name']}，{d['cls'].get('name') or '本班'}，"
                f"{s['gender'] or '—'}，学号 {s['no'] or '—'}"
                + (f"，职务 {s['role']}" if s["role"] else ""))
    if d["tags"]:
        rows.append("标签：" + "、".join(d["tags"]))
    ex = [r for r in d["ex_rows"]][:4]
    if ex:
        rows.append("成绩：" + "；".join(
            f'{r["name"]} {r["score"]}分/{r["full"]}（{r["rate"]}%，班内第{r["rank"] or "—"}，班均{r["avg"]}%）'
            if r["score"] is not None else f'{r["name"]} 未录入'
            for r in ex))
    rows.append(f"本月考勤：{d['att_word']}（请假 {d['att_m'].get('请假', 0)}，缺勤 "
                f"{d['att_m'].get('缺勤', 0)}，迟到 {d['late_m']}）")
    if d["hw_rate"] is not None:
        rows.append(f"作业：应交 {d['hw_total']} 份，完成 {d['hw_done']} 份，完成率 {d['hw_rate']}%")
    rows.append(f"课堂积分 {d['p'].get('total', 0)}，班内第 {d['pr_rank'] or '—'} 名"
                f"（共 {d['n_all']} 人），累计表扬 {d['praise_n']} 次")
    if s["study"]:
        rows.append("老师填的学习情况：" + s["study"])
    if s["character"]:
        rows.append("老师填的性格特长：" + s["character"])
    if s["family"]:
        rows.append("家庭情况：" + s["family"])
    if d["logs"]:
        rows.append("最近的记录：" + "；".join(f'{g["at"]} {g["kind"]}：{g["text"]}' for g in d["logs"][:2]))
    return "\n".join(rows)


@app.post("/students/{sid}/ai/comment")
def stu_ai_comment(sid: int):
    """AI 写评语：只返回文本，老师看着改，点「用这段」才落库。"""
    d = _stu_data(_plain_request(), sid)
    if not d:
        return {"ok": False, "msg": "没有这个学生"}
    ask = (
        "请根据下面的真实数据，给这位学生写一段期末评语。\n"
        "要求：180—240 字；分三层——先肯定具体进步（带数据），再指出一个需要改进的点（要具体、不说空话），"
        "最后给一条可执行的小建议；用第二人称「你」对学生说话；不要出现「作为AI」「根据数据」这类话；"
        "不要编造上面没有的事实；语气温和但不油腻。\n\n" + _stu_facts(d)
    )
    txt, err = _ai_text(_SYS_COMMENT, ask)
    if err:
        return {"ok": False, "msg": err}
    return {"ok": True, "text": txt}


@app.post("/students/{sid}/ai/parent")
def stu_ai_parent(sid: int):
    """家长沟通：生成一条可以直接发微信的消息。"""
    d = _stu_data(_plain_request(), sid)
    if not d:
        return {"ok": False, "msg": "没有这个学生"}
    ask = (
        "请写一条发给家长的微信消息，聊这位学生最近的情况。\n"
        "要求：150—200 字；开头一句问候 + 肯定（带一个具体数据）；中间说一件需要家里配合的事，"
        "说清是什么、为什么、家里能怎么做（给 1—2 条具体做法）；结尾一句请家长回复或约个时间；"
        "称呼用「家长您好」；不要指责孩子、不要制造焦虑、不要出现「作为AI」；不要编造上面没有的事实。\n\n"
        + _stu_facts(d)
    )
    txt, err = _ai_text(_SYS_PARENT, ask)
    if err:
        return {"ok": False, "msg": err}
    return {"ok": True, "text": txt}


def _plain_request() -> Request:
    """_stu_data 里 ctx() 只用到 query_params，给后台接口造一个空壳请求。"""
    return Request({"type": "http", "method": "POST", "path": "/", "headers": [], "query_string": b""})


def _stu_data(request: Request, sid: int, embed: bool = False):
    s = db.one("SELECT * FROM students WHERE id=?", (sid,))
    if not s:
        return None
    cid = s["cid"]
    cls = db.one("SELECT * FROM classes WHERE id=?", (cid,)) or {}
    n_all = len(students_of(cid))

    # —— 考试：本科目每次的成绩、班均、班内名次
    exams = db.q("SELECT * FROM exams WHERE cid=? ORDER BY date, id", (cid,))
    trend, ex_rows = {"labels": [], "mine": [], "avg": [], "tips": []}, []
    for e in exams:
        full = e["full"] or 100
        rec = db.one("SELECT score FROM scores WHERE exam_id=? AND sid=?", (e["id"], sid))
        avg = db.one("SELECT AVG(score) a FROM scores WHERE exam_id=?", (e["id"],))
        mine = rec["score"] if rec else None
        rk = None
        if mine is not None:
            rk = db.one("SELECT COUNT(*)+1 n FROM scores WHERE exam_id=? AND score>?",
                        (e["id"], mine))["n"]
        ex_rows.append({"name": e["name"], "date": e["date"], "full": full, "kind": e["kind"],
                        "subject": e["subject"] or "", "score": mine, "rank": rk,
                        "rate": round(mine / full * 100, 1) if mine is not None else None,
                        "avg": round(avg["a"] / full * 100, 1) if avg and avg["a"] is not None else None})
        trend["labels"].append(short_exam(e["name"]))
        trend["mine"].append(round(mine / full * 100, 1) if mine is not None else None)
        trend["avg"].append(round(avg["a"] / full * 100, 1) if avg and avg["a"] is not None else None)
        trend["tips"].append(f'{e["name"]} {round(mine / full * 100, 1) if mine is not None else "—"}%')

    last_ex = next((r for r in reversed(ex_rows) if r["score"] is not None), None)
    mid_ex = next((r for r in reversed(ex_rows)
                   if r["score"] is not None and "期中" in (r["kind"] or "")), None)

    # —— 考勤（本月）
    m0 = date.today().replace(day=1).isoformat()
    att_m = {r["status"]: r["n"] for r in db.q(
        "SELECT status, COUNT(*) n FROM att WHERE sid=? AND d>=? GROUP BY status", (sid, m0))}
    att_all = {r["status"]: r["n"] for r in db.q(
        "SELECT status, COUNT(*) n FROM att WHERE sid=? GROUP BY status", (sid,))}
    ask_m = att_m.get("请假", 0) + att_m.get("缺勤", 0)
    late_m = att_m.get("迟到", 0)
    att_word = "全勤" if not ask_m and not late_m else ("请假 %d 次" % ask_m if ask_m else "迟到 %d 次" % late_m)

    # —— 作业：按科统计完成率 + 明细
    hw_rows = db.q("""SELECT h.id, h.subject, h.title, h.date, h.kind, st.st FROM hw_st st
                      JOIN homework h ON h.id=st.hid WHERE st.sid=? ORDER BY h.date DESC, h.id DESC""",
                   (sid,))
    done_word = ("已交", "优秀", "需订正")
    hw_done = sum(1 for r in hw_rows if (r["st"] or "") in done_word)
    hw_rate = round(hw_done / len(hw_rows) * 100) if hw_rows else None
    sub_stat: dict = {}
    for r in hw_rows:
        sub = (r["subject"] or "作业").strip()
        rec = sub_stat.setdefault(sub, {"s": sub, "n": 0, "ok": 0})
        rec["n"] += 1
        if (r["st"] or "") in done_word:
            rec["ok"] += 1
    sub_list = [{"s": k, "rate": round(v["ok"] / v["n"] * 100, 1), "n": v["n"]}
                for k, v in sub_stat.items() if v["n"]]
    sub_list.sort(key=lambda x: -x["rate"])

    # —— 积分 / 表扬
    p = points_map(cid).get(sid, {})
    pr_rank = _pt_rank(points_map(cid), n_all).get(sid, 0)
    flows = [{"d": r["delta"], "r": r["reason"] or "", "tag": r["tag"] or "",
              "t": (r["ts"] or "")[5:16].replace("T", " ")}
             for r in db.q("SELECT delta, reason, tag, ts FROM points WHERE sid=? "
                           "ORDER BY ts DESC, id DESC LIMIT 20", (sid,))]
    praise_n = (db.one("SELECT SUM(n) n FROM praise WHERE sid=?", (sid,)) or {}).get("n") or 0
    praises = [{"d": r["d"], "n": r["n"], "note": r["note"] or ""} for r in db.q(
        "SELECT d, n, note FROM praise WHERE sid=? ORDER BY d DESC LIMIT 8", (sid,))]

    # —— 座位 / 生日
    seat = db.one("SELECT pos FROM seats WHERE cid=? AND sid=?", (cid, sid))
    seat_txt = "未排座"
    if seat and seat["pos"]:
        try:
            r0, c0 = [int(x) for x in str(seat["pos"]).split("-")]
            seat_txt = f"第 {r0 + 1} 排 · 第 {c0 + 1} 个"
        except ValueError:
            seat_txt = "未排座"
    bday, bdays = "", None
    if s["birthday"]:
        try:
            b = date.fromisoformat(str(s["birthday"])[:10])
            bday = f"{b.month} 月 {b.day} 日"
            nx = b.replace(year=date.today().year)
            if nx < date.today():
                nx = nx.replace(year=date.today().year + 1)
            bdays = (nx - date.today()).days
        except ValueError:
            pass

    age = ""
    if s["birthday"]:
        try:
            b = date.fromisoformat(str(s["birthday"])[:10])
            age = str(date.today().year - b.year - ((date.today().month, date.today().day) < (b.month, b.day)))
        except ValueError:
            age = ""

    tags = [t.strip() for t in (s["tags"] or "").replace("，", "、").replace(",", "、").split("、")
            if t.strip()]
    logs = db.q("SELECT id, at, kind, text FROM stu_log WHERE sid=? ORDER BY id DESC LIMIT 8", (sid,))
    return ctx(request, "students", embed=embed, s=s, cls=cls, cid=cid, n_all=n_all,
               ex_rows=list(reversed(ex_rows)), trend=trend, last_ex=last_ex, mid_ex=mid_ex,
               att_m=att_m, att_all=att_all, att_word=att_word, ask_m=ask_m, late_m=late_m,
               hw_rows=hw_rows[:12], hw_rate=hw_rate, hw_done=hw_done, hw_total=len(hw_rows),
               sub_list=sub_list, radar_vals=[round(x["rate"] / 100, 3) for x in sub_list],
               p=p, pr_rank=pr_rank, flows=flows, logs=logs,
               praise_n=praise_n, praises=praises, seat_txt=seat_txt,
               bday=bday, bdays=bdays, age=age, tags=tags)


# ---------------------------------------------------------------- 课表

@app.get("/timetable", response_class=HTMLResponse)
def timetable(request: Request):
    c = ctx(request, "timetable")
    cid = c["cid"]
    rows = db.q("SELECT * FROM tt WHERE cid=?", (cid,))
    grid = {(r["day"], r["period"]): r for r in rows}
    total = sum(int(r["period"] and 1) for r in rows)
    per_subject: dict[str, int] = {}
    for r in rows:
        if r["subject"]:
            per_subject[r["subject"]] = per_subject.get(r["subject"], 0) + 1

    # 周视图：所有班的课落在同一张表上（"我的课表"视角）
    bell = get_bell()
    today = date.today()
    mon = today - timedelta(days=today.weekday())
    dates = [mon + timedelta(days=i) for i in range(5)]
    TONE = ["blue", "red", "teal", "amber", "violet"]
    tone = {cc["id"]: TONE[i % len(TONE)] for i, cc in enumerate(c["classes"])}
    cells: dict[tuple[int, int], list] = {}
    cls_hours: dict[int, int] = {}
    for r in db.q("SELECT t.day, t.period, t.subject, t.room, t.cid, c.name cls "
                  "FROM tt t JOIN classes c ON c.id=t.cid WHERE t.day BETWEEN 1 AND 5", ()):
        cells.setdefault((r["day"], r["period"]), []).append({
            "cls": r["cls"], "subject": r["subject"] or "", "room": r["room"] or "",
            "cid": r["cid"], "tone": tone.get(r["cid"], "blue"),
        })
        cls_hours[r["cid"]] = cls_hours.get(r["cid"], 0) + 1
    hours = [{"cid": cc["id"], "name": cc["name"], "n": cls_hours.get(cc["id"], 0),
              "tone": tone.get(cc["id"], "blue")} for cc in c["classes"]]
    periods = []
    for i, b in enumerate(bell, start=1):
        periods.append({"p": i, "s": b["s"], "e": b["e"],
                        "name": ("课后服务" if i == len(bell) and i > 8 else "第 %d 节" % i)})

    return tpl.TemplateResponse(request, "timetable.html", ctx(
        request, "timetable", grid=grid, rows=rows, total=total, per_subject=per_subject,
        cells=cells, hours=hours, periods=periods, dates=dates,
        week_no=term_week(mon), sum_hours=sum(h["n"] for h in hours)))


@app.post("/timetable")
async def timetable_save(request: Request):
    form = await request.form()
    cid = int(form.get("cid") or 0)
    n = max(len(get_bell()), len(PERIODS))
    with db.connect() as conn:
        for d, _ in DAYS:
            for p in range(1, n + 1):
                key = f"c{d}_{p}"
                if key not in form:          # 表里没有这一格就不动它，避免半张表单把课表清空
                    continue
                subject = (form.get(key) or "").strip()
                if subject:
                    conn.execute("""INSERT INTO tt(cid, day, period, subject) VALUES(?,?,?,?)
                                    ON CONFLICT(cid, day, period) DO UPDATE SET subject=excluded.subject""",
                                 (cid, d, p, subject))
                else:
                    conn.execute("DELETE FROM tt WHERE cid=? AND day=? AND period=?", (cid, d, p))
        conn.commit()
    return back(f"/timetable?cid={cid}")


# ---------------------------------------------------------------- 教学进度

@app.get("/progress", response_class=HTMLResponse)
def progress(request: Request):
    c = ctx(request, "progress")
    cid = c["cid"]
    classes = c["classes"]
    units = db.q("SELECT * FROM units WHERE cid=? ORDER BY week, id", (cid,))
    # 基准清单：当前班没有就用第一个有课题的班
    base = units
    if not base:
        for cc in classes:
            base = db.q("SELECT * FROM units WHERE cid=? ORDER BY week, id", (cc["id"],))
            if base:
                break
    per = {cc["id"]: {u["title"]: u for u in
                      db.q("SELECT * FROM units WHERE cid=?", (cc["id"],))} for cc in classes}

    table = []
    for i, u in enumerate(base):
        row_cells = []
        for cc in classes:
            x = per[cc["id"]].get(u["title"])
            row_cells.append({"uid": x["id"] if x else None,
                              "done": bool(x and x["done"]),
                              "week": x["week"] if x else None})
        table.append({"no": i + 1, "title": u["title"], "hours": u["hours"] or 1,
                      "subject": u["subject"] or "", "cells": row_cells})

    cards = []
    for cc in classes:
        us = db.q("SELECT * FROM units WHERE cid=? ORDER BY week, id", (cc["id"],))
        tot = len(us)
        dn = sum(1 for u in us if u["done"])
        nxt = next((u for u in us if not u["done"]), None)
        cards.append({"id": cc["id"], "name": cc["name"], "total": tot, "done": dn,
                      "pct": round(dn * 100 / tot) if tot else 0,
                      "next": nxt["title"] if nxt else "",
                      "state": "已全部完成" if tot and dn == tot else ("进行中" if dn else "未开始"),
                      "lag": max(0, tot - dn)})

    by_subject: dict[str, list] = {}
    for u in units:
        by_subject.setdefault(u["subject"] or "未分科", []).append(u)
    stats = []
    for sub, arr in by_subject.items():
        total = sum(u["hours"] or 1 for u in arr)
        done = sum(u["hours"] or 1 for u in arr if u["done"])
        stats.append({"subject": sub, "total": total, "done": done,
                      "pct": round(done / total * 100) if total else 0})
    return tpl.TemplateResponse(request, "progress.html", ctx(
        request, "progress", units=units, by_subject=by_subject, stats=stats,
        table=table, cards=cards, head_cls=classes))


@app.post("/progress/new")
def unit_new(cid: int = Form(...), subject: str = Form(""), title: str = Form(...),
             hours: str = Form("1"), week: str = Form(""), note: str = Form("")):
    db.x("INSERT INTO units(cid, subject, title, hours, week, note) VALUES(?,?,?,?,?,?)",
         (cid, subject, title.strip(), int(hours) if hours.isdigit() else 1,
          int(week) if week.isdigit() else None, note))
    return back(f"/progress?cid={cid}")


@app.post("/progress/{uid}/toggle")
def unit_toggle(uid: int):
    u = db.one("SELECT * FROM units WHERE id=?", (uid,))
    db.x("UPDATE units SET done=? WHERE id=?", (0 if u["done"] else 1, uid))
    return back(f"/progress?cid={u['cid']}")


@app.post("/progress/{uid}/delete")
def unit_delete(uid: int):
    u = db.one("SELECT cid FROM units WHERE id=?", (uid,))
    db.x("DELETE FROM units WHERE id=?", (uid,))
    return back(f"/progress?cid={u['cid'] if u else 0}")


# ---------------------------------------------------------------- 作业

@app.get("/homework", response_class=HTMLResponse)
def homework(request: Request):
    c = ctx(request, "homework")
    cid = c["cid"]
    rows = db.q("SELECT * FROM homework WHERE cid=? ORDER BY date DESC, id DESC", (cid,))
    unchecked = sum(1 for h in rows if not h["checked"])
    # 当前选中的作业
    hid = request.query_params.get("hid")
    cur = None
    if hid and hid.isdigit():
        cur = db.one("SELECT * FROM homework WHERE id=? AND cid=?", (int(hid), cid))
    if not cur and rows:
        cur = next((h for h in rows if not h["checked"]), rows[0])

    studs, cells, stat = [], [], {"已交": 0, "优秀": 0, "需订正": 0, "未交": 0}
    if cur:
        studs = students_of(cid)
        st_map = {r["sid"]: r["st"] for r in db.q("SELECT sid, st FROM hw_st WHERE hid=?", (cur["id"],))}
        for s in studs:
            st = st_map.get(s["id"], "未交")
            st_map.setdefault(s["id"], "未交")
            stat[st] = stat.get(st, 0) + 1
            cells.append({"id": s["id"], "name": s["name"], "st": st})
        # 补齐没记录的
        for s in studs:
            if s["id"] not in st_map:
                db.x("INSERT INTO hw_st(hid, sid, st) VALUES(?,?,?) ON CONFLICT(hid,sid) DO NOTHING",
                     (cur["id"], s["id"], "未交"))

    # 上交率（最近 10 次）
    n_stu = max(1, len(students_of(cid)))
    rate_rows = db.q("SELECT h.id, h.title, h.date, "
                     "SUM(CASE WHEN s.st IN ('已交','优秀') THEN 1 ELSE 0 END) ok, COUNT(s.id) tot "
                     "FROM homework h LEFT JOIN hw_st s ON s.hid=h.id WHERE h.cid=? "
                     "GROUP BY h.id ORDER BY h.date DESC, h.id DESC LIMIT 10", (cid,))
    rate_rows.reverse()
    rates = [{"t": (r["date"] or "")[5:], "v": round((r["ok"] or 0) * 100 / (r["tot"] or n_stu))} for r in rate_rows]
    chart_svg = ""
    if rates:
        chart_svg = charts.bars([{"label": r["t"], "value": r["v"]} for r in rates], 640,
                                {"h": 210, "ml": 34, "mr": 10, "mt": 12, "mb": 26,
                                 "max": 100, "ticks": 3, "fmt": "%d%%", "colors": ["#2a78d6"]})

    # 经常未交
    miss = db.q("SELECT s.name, s.id, COUNT(*) n FROM hw_st h JOIN students s ON s.id=h.sid "
                "WHERE s.cid=? AND h.st='未交' GROUP BY h.sid HAVING n>=2 ORDER BY n DESC LIMIT 8", (cid,))

    DAYS_CN = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"]
    for h in rows:
        h["wd"] = ""
        if h["date"]:
            try:
                h["wd"] = DAYS_CN[date.fromisoformat(h["date"]).weekday()]
            except Exception:
                pass
        if cur:
            stt = db.one("SELECT SUM(CASE WHEN st IN ('已交','优秀') THEN 1 ELSE 0 END) ok, COUNT(*) n "
                         "FROM hw_st WHERE hid=?", (h["id"],))
            h["ok"] = stt["ok"] or 0
            h["tot"] = stt["n"] or 0

    return tpl.TemplateResponse(request, "homework.html", ctx(
        request, "homework", rows=rows, unchecked=unchecked, cur=cur, cells=cells,
        stat=stat, rates=rates, chart=chart_svg, miss=miss, n_stu=n_stu))


@app.post("/homework/{hid}/st")
def hw_st(hid: int, sid: str = Form(""), st: str = Form("cycle")):
    """点学生：空/未交→已交→优秀→需订正→未交 循环。"""
    h = db.one("SELECT cid FROM homework WHERE id=?", (hid,))
    if not h:
        return back("/homework")
    if sid:
        sids = [int(sid)]
    else:
        sids = [r["id"] for r in students_of(h["cid"])]
    ORDER = ["未交", "已交", "优秀", "需订正"]
    for s in sids:
        cur = db.one("SELECT st FROM hw_st WHERE hid=? AND sid=?", (hid, s))
        now = cur["st"] if cur else "未交"
        nxt = st if st in ORDER else ORDER[(ORDER.index(now) + 1) % 4] if now in ORDER else "已交"
        db.x("INSERT INTO hw_st(hid, sid, st) VALUES(?,?,?) "
             "ON CONFLICT(hid, sid) DO UPDATE SET st=excluded.st", (hid, s, nxt))
    return back(f"/homework?cid={h['cid']}&hid={hid}")


@app.post("/homework/{hid}/bulk")
def hw_bulk(hid: int, to: str = Form("已交")):
    h = db.one("SELECT cid FROM homework WHERE id=?", (hid,))
    if not h:
        return back("/homework")
    if to == "全部已交":
        st = "已交"
    elif to == "全部优秀":
        st = "优秀"
    elif to == "全部未交":
        st = "未交"
    else:
        st = to
    for s in students_of(h["cid"]):
        db.x("INSERT INTO hw_st(hid, sid, st) VALUES(?,?,?) "
             "ON CONFLICT(hid, sid) DO UPDATE SET st=excluded.st", (hid, s["id"], st))
    db.x("UPDATE homework SET checked=1 WHERE id=?", (hid,))
    return back(f"/homework?cid={h['cid']}&hid={hid}")


@app.post("/homework/new")
def hw_new(cid: int = Form(...), subject: str = Form(""), title: str = Form(...),
           kind: str = Form("作业"), date_: str = Form("", alias="date"), due: str = Form(""),
           note: str = Form("")):
    db.x("INSERT INTO homework(cid, subject, title, kind, date, due, note) VALUES(?,?,?,?,?,?,?)",
         (cid, subject, title.strip(), kind, date_ or today_str(), due, note))
    return back(f"/homework?cid={cid}")


@app.post("/homework/{hid}/check")
def hw_check(hid: int):
    h = db.one("SELECT * FROM homework WHERE id=?", (hid,))
    db.x("UPDATE homework SET checked=? WHERE id=?", (0 if h["checked"] else 1, hid))
    return back(f"/homework?cid={h['cid']}")


@app.post("/homework/{hid}/delete")
def hw_delete(hid: int):
    h = db.one("SELECT cid FROM homework WHERE id=?", (hid,))
    db.x("DELETE FROM homework WHERE id=?", (hid,))
    return back(f"/homework?cid={h['cid'] if h else 0}")


# ---------------------------------------------------------------- 成绩录入

@app.get("/scores", response_class=HTMLResponse)
def scores_page(request: Request):
    c = ctx(request, "scores")
    exams = db.q("SELECT * FROM exams WHERE cid=? ORDER BY date DESC, id DESC", (c["cid"],))
    exam_id = request.query_params.get("exam")
    exam = None
    if exam_id and exam_id.isdigit():
        exam = db.one("SELECT * FROM exams WHERE id=?", (int(exam_id),))
    if not exam and exams:
        exam = exams[0]
    rows = students_of(c["cid"])
    if exam:
        got = {r["sid"]: r["score"] for r in db.q("SELECT sid, score FROM scores WHERE exam_id=?", (exam["id"],))}
        for s in rows:
            s["score"] = got.get(s["id"])
    else:
        for s in rows:
            s["score"] = None
    return tpl.TemplateResponse(request, "scores.html", ctx(
        request, "scores", exams=exams, exam=exam, rows=rows))


@app.post("/exams/new")
def exam_new(cid: int = Form(...), name: str = Form(...), subject: str = Form(""),
             date_: str = Form("", alias="date"), full: str = Form("100"), kind: str = Form("平时测验")):
    try:
        full_f = float(full)
    except ValueError:
        full_f = 100.0
    eid = db.x("INSERT INTO exams(cid, name, subject, date, full, kind) VALUES(?,?,?,?,?,?)",
               (cid, name.strip(), subject, date_ or today_str(), full_f, kind))
    return back(f"/scores?cid={cid}&exam={eid}")


@app.post("/scores/save")
async def scores_save(request: Request):
    form = await request.form()
    exam_id = int(form.get("exam_id") or form.get("exam") or 0)
    exam = db.one("SELECT * FROM exams WHERE id=?", (exam_id,))
    if not exam:
        return back("/scores")
    with db.connect() as conn:
        for key, val in form.items():
            if not key.startswith("s") or not key[1:].isdigit():
                continue
            sid = int(key[1:])
            raw = (val or "").strip()
            if raw == "":
                conn.execute("DELETE FROM scores WHERE exam_id=? AND sid=?", (exam_id, sid))
                continue
            try:
                score = float(raw)
            except ValueError:
                continue
            conn.execute("""INSERT INTO scores(exam_id, sid, score) VALUES(?,?,?)
                            ON CONFLICT(exam_id, sid) DO UPDATE SET score=excluded.score""",
                         (exam_id, sid, score))
        conn.commit()
    return back(f"/scores?cid={exam['cid'] if exam else 0}&exam={exam_id}")


# ---------------------------------------------------------------- 成绩分析

@app.get("/analysis", response_class=HTMLResponse)
def analysis(request: Request):
    c = ctx(request, "analysis")
    exams = db.q("SELECT * FROM exams WHERE cid=? ORDER BY date DESC, id DESC", (c["cid"],))
    exam_id = request.query_params.get("exam")
    exam = db.one("SELECT * FROM exams WHERE id=?", (int(exam_id),)) if exam_id and exam_id.isdigit() else None
    if not exam and exams:
        exam = exams[0]

    data = {}
    if exam:
        rows = db.q("""SELECT s.id, s.no, s.name, sc.score FROM scores sc JOIN students s ON s.id=sc.sid
                       WHERE sc.exam_id=? ORDER BY sc.score DESC""", (exam["id"],))
        vals = [r["score"] for r in rows if r["score"] is not None]
        full = exam["full"] or 100
        if vals:
            avg = sum(vals) / len(vals)
            buckets = [(0, 0.6), (0.6, 0.7), (0.7, 0.8), (0.8, 0.9), (0.9, 1.01)]
            labels = ["不及格", "60-70%", "70-80%", "80-90%", "90%以上"]
            dist = []
            for (lo, hi), lb in zip(buckets, labels):
                n = sum(1 for v in vals if lo <= v / full < hi)
                dist.append({"label": lb, "n": n, "pct": round(n / len(vals) * 100)})
            data = {
                "n": len(vals), "avg": round(avg, 1), "max": max(vals), "min": min(vals),
                "pass": sum(1 for v in vals if v >= full * 0.6),
                "excellent": sum(1 for v in vals if v >= full * 0.85),
                "std": round((sum((v - avg) ** 2 for v in vals) / len(vals)) ** 0.5, 1),
                "dist": dist, "rows": rows,
                "pass_rate": round(sum(1 for v in vals if v >= full * 0.6) / len(vals) * 100, 1),
                "ex_rate": round(sum(1 for v in vals if v >= full * 0.85) / len(vals) * 100, 1),
            }
    trend = exam_trend(c["cid"])
    dist_chart = []
    if data:
        for b in data["dist"]:
            col = BUCKET_COLORS[data["dist"].index(b)]
            dist_chart.append({"label": b["label"], "value": b["n"], "color": col,
                               "tip": "{}：{} 人（占 {}%）".format(b["label"], b["n"], b["pct"])})
    return tpl.TemplateResponse(request, "analysis.html", ctx(
        request, "analysis", exams=exams, exam=exam, data=data,
        trend=trend, dist_chart=dist_chart))


# ---------------------------------------------------------------- 备课 · 教案

@app.get("/prep", response_class=HTMLResponse)
def prep_list(request: Request):
    c = ctx(request, "prep")
    cid = c["cid"]
    rows = db.q("""SELECT p.*, cl.name cname,
                     (SELECT COUNT(*) FROM prep_steps s WHERE s.prep_id=p.id) steps,
                     (SELECT IFNULL(SUM(minutes),0) FROM prep_steps s WHERE s.prep_id=p.id) mins
                   FROM preps p LEFT JOIN classes cl ON cl.id=p.cid
                   WHERE p.cid=? OR p.cid IS NULL
                   ORDER BY p.date DESC, p.id DESC""", (cid,))
    for p in rows:
        p["state"] = p.get("status") or ("备好了" if p["steps"] >= 3 else "草稿")

    # 下一节待备：今天后面最近的一节课（没有就明天的第一节），配上第一个没讲的课题
    bell = get_bell()
    now = datetime.now()
    nowm = now.hour * 60 + now.minute
    dow = date.today().isoweekday()
    nxt = None
    for day_off in range(0, 7):
        d = dow + day_off
        day = d if d <= 5 else d - 7 + 1
        if d > 7:
            break
        for r in db.q("SELECT period, subject FROM tt WHERE cid=? AND day=? ORDER BY period", (cid, day)):
            s = _min_of(bell[r["period"] - 1]["s"]) if r["period"] - 1 < len(bell) else 0
            if day_off > 0 or s > nowm:
                nxt = {"day": "今天" if day_off == 0 else ("明天" if day_off == 1 else "周" + "一二三四五"[day - 1]),
                       "period": r["period"], "subject": r["subject"] or "",
                       "s": bell[r["period"] - 1]["s"] if r["period"] - 1 < len(bell) else "",
                       "date": (date.today() + timedelta(days=day_off)).isoformat()}
                break
        if nxt:
            break
    unit = db.one("SELECT * FROM units WHERE cid=? AND done=0 ORDER BY id LIMIT 1", (cid,))
    if unit:
        unit["left"] = db.one("SELECT COUNT(*) n FROM units WHERE cid=? AND done=0", (cid,))["n"] or 0
    cls = c["cur_class"] or {}

    return tpl.TemplateResponse(request, "prep.html", ctx(
        request, "prep", rows=rows, next_cls=nxt, unit=unit, cls_name=cls.get("name") or "班级"))


@app.post("/prep/new")
def prep_new(cid: int = Form(...), subject: str = Form(""), title: str = Form(...),
             date_: str = Form("", alias="date"), kind: str = Form("新授课"), goal: str = Form("")):
    pid = db.x("INSERT INTO preps(cid, subject, title, date, kind, goal, created_at) VALUES(?,?,?,?,?,?,?)",
               (cid, subject, title.strip(), date_ or today_str(), kind, goal,
                datetime.now().strftime("%Y-%m-%d %H:%M")))
    for i, (nm, mi) in enumerate([("导入", 5), ("新授", 20), ("练习", 12), ("小结", 5)]):
        db.x("INSERT INTO prep_steps(prep_id, name, minutes, content, sort) VALUES(?,?,?,?,?)",
             (pid, nm, mi, "", i))
    return back(f"/prep/{pid}")


@app.get("/prep/{pid}", response_class=HTMLResponse)
def prep_detail(request: Request, pid: int):
    p = db.one("""SELECT p.*, cl.name cname FROM preps p LEFT JOIN classes cl ON cl.id=p.cid WHERE p.id=?""", (pid,))
    if not p:
        return back("/prep")
    steps = db.q("SELECT * FROM prep_steps WHERE prep_id=? ORDER BY sort, id", (pid,))
    total = sum(s["minutes"] or 0 for s in steps)
    return tpl.TemplateResponse(request, "prep_detail.html", ctx(
        request, "prep", p=p, steps=steps, total=total, steps_json=json.dumps(steps, ensure_ascii=False)))


@app.post("/prep/{pid}/save")
async def prep_save(request: Request, pid: int):
    form = await request.form()
    cur = db.one("SELECT * FROM preps WHERE id=?", (pid,))
    if not cur:
        return back("/prep")

    def keep(key: str) -> str:
        v = form.get(key)
        if v is None:
            return cur[key] or ""
        return v.strip() if key in ("title", "goal") else v

    db.x("UPDATE preps SET title=?, subject=?, kind=?, goal=?, date=? WHERE id=?",
         (keep("title"), keep("subject"), keep("kind"), keep("goal"), keep("date"), pid))
    with db.connect() as conn:
        for s in db.q("SELECT id FROM prep_steps WHERE prep_id=?", (pid,)):
            sid = s["id"]
            if f"n{sid}" in form:
                conn.execute("UPDATE prep_steps SET name=?, minutes=?, content=? WHERE id=?",
                             ((form.get(f"n{sid}") or "").strip(),
                              int(form.get(f"m{sid}") or 0) if (form.get(f"m{sid}") or "0").isdigit() else 0,
                              form.get(f"c{sid}") or "", sid))
        conn.commit()
    return back(f"/prep/{pid}")


@app.post("/prep/{pid}/step/new")
def step_new(pid: int, name: str = Form("新环节"), minutes: str = Form("5"), content: str = Form("")):
    n = db.one("SELECT IFNULL(MAX(sort),0) s FROM prep_steps WHERE prep_id=?", (pid,))["s"] + 1
    db.x("INSERT INTO prep_steps(prep_id, name, minutes, content, sort) VALUES(?,?,?,?,?)",
         (pid, name.strip(), int(minutes) if minutes.isdigit() else 5, content, n))
    return back(f"/prep/{pid}")


@app.post("/prep/{pid}/step/{sid}/delete")
def step_delete(pid: int, sid: int):
    db.x("DELETE FROM prep_steps WHERE id=? AND prep_id=?", (sid, pid))
    return back(f"/prep/{pid}")


@app.post("/prep/{pid}/delete")
def prep_delete(pid: int):
    db.x("DELETE FROM preps WHERE id=?", (pid,))
    return back("/prep")


# ---------------------------------------------------------------- 值日

@app.get("/duty", response_class=HTMLResponse)
def duty_page(request: Request):
    c = ctx(request, "duty")
    rows = db.q("SELECT * FROM duty WHERE cid=? ORDER BY day, sort, id", (c["cid"],))
    by_day: dict[int, list] = {d: [] for d, _ in DAYS}
    for r in rows:
        by_day.setdefault(r["day"], []).append(r)
    return tpl.TemplateResponse(request, "duty.html", ctx(request, "duty", by_day=by_day, rows=rows))


@app.post("/duty/new")
def duty_new(cid: int = Form(...), day: str = Form("1"), task: str = Form(...), people: str = Form("")):
    n = db.one("SELECT IFNULL(MAX(sort),0) s FROM duty WHERE cid=? AND day=?", (cid, int(day) if day.isdigit() else 1))["s"] + 1
    db.x("INSERT INTO duty(cid, day, task, people, sort) VALUES(?,?,?,?,?)",
         (cid, int(day) if day.isdigit() else 1, task.strip(), people, n))
    return back(f"/duty?cid={cid}")


@app.post("/duty/{did}/delete")
def duty_delete(did: int):
    d = db.one("SELECT cid FROM duty WHERE id=?", (did,))
    db.x("DELETE FROM duty WHERE id=?", (did,))
    return back(f"/duty?cid={d['cid'] if d else 0}")


# ---------------------------------------------------------------- 互动课件

def cw_rows() -> list[dict]:
    rows = db.q("SELECT * FROM cw ORDER BY updated_at DESC, id DESC")
    for r in rows:
        try:
            r["scenes"] = json.loads(r["scenes"] or "[]")
        except Exception:
            r["scenes"] = []
        r["n"] = len(r["scenes"])
    return rows


def cw_one(wid: int) -> dict | None:
    r = db.one("SELECT * FROM cw WHERE id=?", (wid,))
    if not r:
        return None
    try:
        r["scenes"] = json.loads(r["scenes"] or "[]")
    except Exception:
        r["scenes"] = []
    return r


@app.get("/cw", response_class=HTMLResponse)
def cw_page(request: Request):
    return tpl.TemplateResponse(request, "cw.html", ctx(request, "cw", rows=cw_rows()))


@app.post("/cw/new")
def cw_new(title: str = Form("未命名课件"), sub: str = Form(""), scenes: str = Form("[]")):
    try:
        data = json.loads(scenes or "[]")
        if not isinstance(data, list):
            data = []
    except Exception:
        data = []
    now = datetime.now().strftime("%Y-%m-%d %H:%M")
    wid = db.x("INSERT INTO cw(cid, title, sub, scenes, created_at, updated_at) VALUES(?,?,?,?,?,?)",
               (0, title.strip() or "未命名课件", sub.strip(),
                json.dumps(data, ensure_ascii=False), now, now))
    return back(f"/cw/{wid}")


@app.get("/cw/{wid}", response_class=HTMLResponse)
def cw_edit(request: Request, wid: int):
    cw = cw_one(wid)
    if not cw:
        return back("/cw")
    i = request.query_params.get("i") or "0"
    idx = int(i) if i.isdigit() else 0
    idx = max(0, min(idx, max(0, len(cw["scenes"]) - 1)))
    return tpl.TemplateResponse(request, "cw_edit.html",
                               ctx(request, "cw", cw=cw, idx=idx, cur=cw["scenes"][idx] if cw["scenes"] else None))


@app.post("/cw/{wid}/save")
def cw_save(wid: int, title: str = Form(...), sub: str = Form(""), scenes: str = Form("[]")):
    try:
        data = json.loads(scenes or "[]")
        if not isinstance(data, list):
            data = []
    except Exception:
        data = None
    row = db.one("SELECT scenes FROM cw WHERE id=?", (wid,))
    if not row:
        return back("/cw")
    payload = json.dumps(data, ensure_ascii=False) if data is not None else row["scenes"]
    db.x("UPDATE cw SET title=?, sub=?, scenes=?, updated_at=? WHERE id=?",
         (title.strip() or "未命名课件", sub.strip(), payload,
          datetime.now().strftime("%Y-%m-%d %H:%M"), wid))
    return back(f"/cw/{wid}")


@app.post("/cw/{wid}/delete")
def cw_delete(wid: int):
    db.x("DELETE FROM cw WHERE id=?", (wid,))
    return back("/cw")


@app.get("/cw/{wid}/play", response_class=HTMLResponse)
def cw_play(request: Request, wid: int):
    cw = cw_one(wid)
    if not cw:
        return back("/cw")
    lean = request.query_params.get("lean") == "1"
    auto = request.query_params.get("auto") or ("0" if lean else "0")
    auto_n = int(auto) if str(auto).isdigit() else 0
    start = request.query_params.get("i") or "0"
    start_n = int(start) if start.isdigit() else 0
    data = {"title": cw["title"], "sub": cw["sub"], "scenes": cw["scenes"],
            "lean": lean, "auto": auto_n, "start": start_n}
    return tpl.TemplateResponse(request, "cw_play.html",
                               {"request": request, "cw": cw, "data": json.dumps(data, ensure_ascii=False),
                                "lean": lean, "auto": auto_n})


# 编辑器里的「边改边看」：把还没保存的页面临时存一份，给预览用
_CW_PREVIEW: dict[str, dict] = {}


@app.post("/cw/{wid}/preview")
async def cw_preview_push(request: Request, wid: int):
    try:
        body = await request.json()
    except Exception:
        body = {}
    scenes = body.get("scenes")
    if not isinstance(scenes, list):
        scenes = []
    token = uuid.uuid4().hex[:12]
    _CW_PREVIEW[token] = {
        "title": (body.get("title") or "").strip() or "预览",
        "scenes": scenes,
        "i": int(body.get("i") or 0),
    }
    while len(_CW_PREVIEW) > 40:            # 只留最近几十份，别把内存撑爆
        _CW_PREVIEW.pop(next(iter(_CW_PREVIEW)))
    return JSONResponse({"token": token})


@app.get("/cw/preview/{token}", response_class=HTMLResponse)
def cw_preview_page(request: Request, token: str):
    item = _CW_PREVIEW.get(token)
    if not item:
        return back("/cw")
    data = {"title": item["title"], "sub": "", "scenes": item["scenes"],
            "lean": True, "auto": 0, "start": item["i"]}
    return tpl.TemplateResponse(request, "cw_play.html",
                               {"request": request, "cw": {"id": 0, "title": item["title"]},
                                "data": json.dumps(data, ensure_ascii=False), "lean": True, "auto": 0})


# ---------------------------------------------------------------- 考勤

@app.get("/attendance", response_class=HTMLResponse)
def attendance(request: Request):
    import datetime as _dt
    d = request.query_params.get("d") or today_str()
    try:
        dd = _dt.date.fromisoformat(d)
    except ValueError:
        dd = date.today()
    c = ctx(request, "attendance")
    rows = students_of(c["cid"])
    got = {r["sid"]: r for r in db.q("SELECT * FROM att WHERE cid=? AND d=?", (c["cid"], dd.isoformat()))}
    for s in rows:
        r = got.get(s["id"])
        s["status"] = r["status"] if r else "出勤"
        s["note"] = r["note"] if r else ""
    summary = {}
    for s in rows:
        summary[s["status"]] = summary.get(s["status"], 0) + 1
    prev_d = (dd - _dt.timedelta(days=1)).isoformat()
    next_d = (dd + _dt.timedelta(days=1)).isoformat()
    return tpl.TemplateResponse(request, "attendance.html", ctx(
        request, "attendance", rows=rows, d=dd.isoformat(), dd=dd,
        wd=WEEKDAY_CN[dd.weekday()], summary=summary, prev_d=prev_d, next_d=next_d))


@app.post("/attendance/save")
async def attendance_save(request: Request):
    form = await request.form()
    cid = int(form.get("cid") or 0)
    d = form.get("d") or today_str()
    with db.connect() as conn:
        for key, val in form.items():
            if not key.startswith("s") or not key[1:].isdigit():
                continue
            sid = int(key[1:])
            conn.execute("""INSERT INTO att(cid, d, sid, status, note) VALUES(?,?,?,?,?)
                            ON CONFLICT(cid, d, sid) DO UPDATE SET status=excluded.status""",
                         (cid, d, sid, val or "出勤", ""))
        conn.commit()
    return back(f"/attendance?cid={cid}&d={d}")


# ---------------------------------------------------------------- 课堂积分

POINT_RULES = db.POINT_REASONS          # [(原因, 分值, 分类)]
POINT_TAGS = ["课堂", "作业", "纪律", "品德", "劳动", "成长"]


def points_map(cid: int) -> dict:
    """sid -> {total, week, month, today, last}"""
    today = date.today()
    d0 = today.isoformat()
    w0 = (today - timedelta(days=today.weekday())).isoformat()
    m0 = today.replace(day=1).isoformat()
    out: dict = {}
    for r in db.q("SELECT sid, delta, reason, ts FROM points WHERE cid=? ORDER BY ts", (cid,)):
        rec = out.setdefault(r["sid"], {"total": 0, "week": 0, "month": 0,
                                        "today": 0, "last": None})
        n = int(r["delta"] or 0)
        ts = r["ts"] or ""
        rec["total"] += n
        if ts[:10] >= w0:
            rec["week"] += n
        if ts[:10] >= m0:
            rec["month"] += n
        if ts[:10] == d0:
            rec["today"] += n
        if ts and (not rec["last"] or ts > rec["last"]["ts"]):
            rec["last"] = {"d": n, "r": r["reason"] or "", "ts": ts}
    return out


def _pt_rank(pm: dict, n_all: int) -> dict:
    order = sorted(pm.items(), key=lambda kv: (-kv[1]["total"], kv[0]))
    return {sid: i + 1 for i, (sid, _) in enumerate(order)} if n_all else {}


def _pt_parse_delta(raw: str) -> int:
    s = str(raw or "").strip().replace("＋", "+").replace("－", "-").replace("—", "-")
    if s in ("+", "-", ""):
        return 0
    try:
        return int(round(float(s)))
    except ValueError:
        return 0


def points_add(sid: int, delta: int, reason: str = "", tag: str = "") -> dict:
    st = db.one("SELECT id, cid, name FROM students WHERE id=?", (sid,))
    if not st or not delta:
        return {"ok": False, "msg": "没有这名学生或分值为 0", "total": 0}
    db.x("INSERT INTO points(sid, cid, delta, reason, tag, ts) VALUES(?,?,?,?,?,?)",
         (sid, st["cid"], delta, (reason or "").strip()[:40], (tag or "").strip()[:8],
          datetime.now().isoformat(timespec="seconds")))
    pm = points_map(st["cid"])
    n_all = (db.one("SELECT COUNT(*) n FROM students WHERE cid=?", (st["cid"],)) or {}).get("n") or 0
    rec = pm.get(sid, {"total": 0, "week": 0, "today": 0})
    return {"ok": True, "msg": f"{st['name']} {'+' if delta > 0 else ''}{delta}",
            "total": rec["total"], "week": rec["week"], "today": rec["today"],
            "rank": _pt_rank(pm, n_all).get(sid, n_all), "n": n_all}


@app.get("/points", response_class=HTMLResponse)
def points_page(request: Request):
    c = ctx(request, "points")
    cid = c["cid"]
    cls = c["cur_class"] or {"id": cid, "name": "班级"}
    view = request.query_params.get("v") or "week"      # today / week / month / all
    win = {"today": 1, "week": 7, "month": 31, "all": 0}.get(view, 7)
    d0 = date.today()
    since = (d0 - timedelta(days=win - 1)).isoformat() if win else ""
    studs = students_of(cid)
    pm = points_map(cid)
    n_all = len(studs)
    ranks = _pt_rank(pm, n_all)

    rows = []
    wins = {r["sid"]: (r["n"] or 0) for r in db.q(
        "SELECT sid, SUM(delta) n FROM points WHERE cid=?" + (" AND ts>=?" if since else "") +
        " GROUP BY sid", ((cid, since) if since else (cid,)))}
    for s in studs:
        rec = pm.get(s["id"], {})
        last = rec.get("last") or {}
        v = wins.get(s["id"], 0) if win else rec.get("total", 0)
        rows.append({
            **s,
            "total": rec.get("total", 0), "week": rec.get("week", 0),
            "month": rec.get("month", 0), "today": rec.get("today", 0),
            "val": v, "rank": ranks.get(s["id"], n_all or 1),
            "last_d": last.get("d", 0), "last_r": last.get("r", ""),
            "last_t": (last.get("ts") or "")[5:16].replace("T", " "),
        })
    rows.sort(key=lambda r: (-r["val"], r["no"] or 0))
    for i, r in enumerate(rows):
        r["rk_all"] = r.pop("rank")     # 累计名次
        r["rank"] = i + 1               # 当前视图名次

    recs = db.q("SELECT p.*, s.name, s.no FROM points p JOIN students s ON s.id=p.sid "
                "WHERE p.cid=? ORDER BY p.ts DESC, p.id DESC LIMIT 60", (cid,))
    for r in recs:
        r["t"] = (r["ts"] or "")[5:16].replace("T", " ")

    tot_pos = sum(r["delta"] for r in db.q(
        "SELECT delta FROM points WHERE cid=? AND delta>0" + (" AND ts>=?" if since else ""),
        ((cid, since) if since else (cid,))))
    tot_neg = sum(r["delta"] for r in db.q(
        "SELECT delta FROM points WHERE cid=? AND delta<0" + (" AND ts>=?" if since else ""),
        ((cid, since) if since else (cid,))))
    joined = len({r["sid"] for r in db.q(
        "SELECT DISTINCT sid FROM points WHERE cid=?" + (" AND ts>=?" if since else ""),
        ((cid, since) if since else (cid,)))})
    stat = {
        "pos": tot_pos or 0, "neg": tot_neg or 0, "net": (tot_pos or 0) + (tot_neg or 0),
        "avg": round(((tot_pos or 0) + (tot_neg or 0)) / n_all, 1) if n_all else 0,
        "joined": joined, "n": n_all,
        "sum_total": sum(r.get("total", 0) for r in pm.values()),
    }
    return tpl.TemplateResponse(request, "points.html", ctx(
        request, "points", cls=cls, rows=rows, recs=recs, stat=stat, view=view,
        rules=POINT_RULES, tags=POINT_TAGS, n_stu=n_all))


@app.post("/points/add")
def points_add_form(sid: int = Form(...), delta: str = Form("1"), reason: str = Form(""),
                    tag: str = Form(""), fmt: str = Form(""), back_url: str = Form("")):
    n = _pt_parse_delta(delta)
    res = points_add(sid, n, reason, tag)
    if fmt == "json":
        return res
    return back(back_url or "/points")


@app.post("/points/quick")
def points_quick(sid: int = Form(...), delta: str = Form("1")):
    """悬停卡片上的 +1 / -1，返回最新积分，便于原地刷新。"""
    return points_add(sid, _pt_parse_delta(delta), "课堂表现" if delta != "-1" else "待改进", "课堂")


@app.post("/points/bulk")
def points_bulk(sids: str = Form(""), delta: str = Form("1"), reason: str = Form(""),
                tag: str = Form(""), back_url: str = Form("")):
    n = _pt_parse_delta(delta)
    ids = [int(x) for x in str(sids).replace("，", ",").split(",") if x.strip().isdigit()]
    done = 0
    for sid in ids:
        if points_add(sid, n, reason, tag).get("ok"):
            done += 1
    return back(back_url or "/points")


@app.post("/points/undo")
def points_undo(pid: int = Form(...), back_url: str = Form("")):
    row = db.one("SELECT cid FROM points WHERE id=?", (pid,))
    if row:
        db.x("DELETE FROM points WHERE id=?", (pid,))
    return back(back_url or f"/points?cid={row['cid'] if row else ''}")


# ---------------------------------------------------------------- 班级大屏

@app.get("/honor", response_class=HTMLResponse)
def honor(request: Request):
    c = ctx(request, "honor")
    cid = c["cid"]
    cls = c["cur_class"] or {"name": "班级", "id": cid}
    studs = students_of(cid)
    today = date.today()

    # —— 成绩 ——
    exam = db.one("SELECT * FROM exams WHERE cid=? ORDER BY date DESC, id DESC LIMIT 1", (cid,))
    top, stats, dist = [], None, []
    if exam:
        rows = db.q("""SELECT s.id, s.name, sc.score FROM scores sc JOIN students s ON s.id=sc.sid
                       WHERE sc.exam_id=? ORDER BY sc.score DESC, s.no""", (exam["id"],))
        top = rows[:5]
        vals = [r["score"] for r in rows if r["score"] is not None]
        full = exam["full"] or 100
        if vals:
            avg = sum(vals) / len(vals)
            stats = {
                "n": len(vals), "avg": round(avg, 1), "max": round(max(vals), 1),
                "min": round(min(vals), 1), "full": full,
                "pass_rate": round(sum(1 for v in vals if v >= full * 0.6) / len(vals) * 100, 1),
                "ex_rate": round(sum(1 for v in vals if v >= full * 0.85) / len(vals) * 100, 1),
            }
            buckets = [(0, .6), (.6, .7), (.7, .8), (.8, .9), (.9, 1.01)]
            labels = ["不及格", "60-70", "70-80", "80-90", "90+"]
            for (lo, hi), lb, col in zip(buckets, labels, BUCKET_COLORS):
                dist.append({"label": lb, "color": col,
                             "value": sum(1 for v in vals if lo <= v / full < hi)})
    trend = exam_trend(cid, limit=6)
    trend_big = dict(trend.get("opts") or {})
    trend_big.update({"h": 330, "mb": 48, "mt": 22})
    _rates = trend.get("rates") or []
    if _rates:
        _lo = int(min(_rates) // 2 * 2) - 2
        _hi = int(-(-max(_rates) // 2 * 2)) + 2
        _hi = max(_hi, _lo + 6)
        trend_big.update({"min": _lo, "max": _hi, "ticks": max(3, int((_hi - _lo) // 2))})

    # —— 事务 ——
    dow = today.isoweekday()
    tt = db.q("SELECT * FROM tt WHERE cid=? AND day=? ORDER BY period", (cid, dow))
    duty = db.q("SELECT * FROM duty WHERE cid=? AND day=? ORDER BY sort", (cid, dow))
    duty_week = []
    for d, name in [(1, "周一"), (2, "周二"), (3, "周三"), (4, "周四"), (5, "周五")]:
        rs = db.q("SELECT task, people FROM duty WHERE cid=? AND day=? ORDER BY sort", (cid, d))
        duty_week.append({"day": name, "n": len(rs),
                          "people": "、".join([r["people"] for r in rs if r["people"]][:3])})
    hw_pending = db.q("SELECT * FROM homework WHERE cid=? AND checked=0 "
                      "ORDER BY date DESC, id DESC LIMIT 6", (cid,))
    att_g = {r["status"]: r["n"] for r in db.q(
        "SELECT status, COUNT(*) n FROM att WHERE cid=? AND d=? GROUP BY status",
        (cid, today.isoformat()))}

    # —— 工作 ——
    week_hours = (db.one("SELECT COUNT(*) n FROM tt WHERE cid=?", (cid,)) or {"n": 0})["n"] or 0
    units_total = (db.one("SELECT COUNT(*) n FROM units WHERE cid=?", (cid,)) or {"n": 0})["n"] or 0
    units_done = (db.one("SELECT COUNT(*) n FROM units WHERE cid=? AND done=1", (cid,)) or {"n": 0})["n"] or 0
    hw_total = (db.one("SELECT COUNT(*) n FROM homework WHERE cid=?", (cid,)) or {"n": 0})["n"] or 0
    hw_checked = (db.one("SELECT COUNT(*) n FROM homework WHERE cid=? AND checked=1", (cid,)) or {"n": 0})["n"] or 0
    monday = (today - timedelta(days=dow - 1)).isoformat()
    prep_n = (db.one("SELECT COUNT(*) n FROM preps WHERE cid=? AND date>=?", (cid, monday)) or {"n": 0})["n"] or 0
    week_att = db.q("SELECT status, COUNT(*) n FROM att WHERE cid=? AND d>=? GROUP BY status",
                    (cid, monday))
    week_all = sum(r["n"] for r in week_att) or 0
    week_ok = sum(r["n"] for r in week_att if r["status"] == "出勤")
    att_rate = round(week_ok / week_all * 100) if week_all else None
    day_n = {r["day"]: r["n"] for r in db.q(
        "SELECT day, COUNT(*) n FROM tt WHERE cid=? GROUP BY day", (cid,))}
    week_bars = [
        {"label": "教学进度", "value": round(units_done / units_total * 100) if units_total else 0,
         "color": "#2a78d6"},
        {"label": "作业批改", "value": round(hw_checked / hw_total * 100) if hw_total else 0,
         "color": "#1baf7a"},
        {"label": "本周出勤", "value": att_rate or 0, "color": "#eb6834"},
    ]

    slides = []
    if top:
        slides.append({"kind": "honor", "cat": "班级荣誉"})
    if stats:
        slides.append({"kind": "score", "cat": "成绩汇报"})
        if len(trend["labels"]) > 1:
            slides.append({"kind": "trend", "cat": "成绩汇报"})
    slides.append({"kind": "daily", "cat": "班级事务"})
    if hw_pending or att_g:
        slides.append({"kind": "todo", "cat": "班级事务"})
    slides.append({"kind": "work", "cat": "工作汇报"})
    cw_latest = db.one("SELECT id, title, sub, scenes FROM cw ORDER BY updated_at DESC, id DESC LIMIT 1")
    if cw_latest:
        try:
            _n = len(json.loads(cw_latest["scenes"] or "[]"))
        except Exception:
            _n = 0
        if _n:
            slides.append({"kind": "cw", "cat": "课件放映"})
        else:
            cw_latest = None
    return tpl.TemplateResponse(request, "honor.html", {
        "request": request, "cls": cls, "stu_n": len(studs), "exam": exam, "top": top,
        "stats": stats, "dist": dist, "trend": trend, "slides": slides,
        "trend_big": trend_big,
        "tt": tt, "duty": duty, "duty_week": duty_week, "hw_pending": hw_pending, "att_g": att_g,
        "week_hours": week_hours, "units_total": units_total, "units_done": units_done,
        "hw_total": hw_total, "hw_checked": hw_checked, "prep_n": prep_n,
        "att_rate": att_rate, "week_all": week_all, "week_ok": week_ok,
        "week_bars": week_bars, "cw": cw_latest,
        "cfg": c["cfg"], "today": today,
        "weekday": WEEKDAY_CN[today.weekday()],
    })


# ---------------------------------------------------------------- 教室大屏（座位视图）

# 作息默认值：8 节正课 + 课后服务（可在「设置」里改，存 settings.bell）
BELL_DEFAULT = [
    ("08:00", "08:40"), ("08:50", "09:30"), ("09:40", "10:20"), ("10:30", "11:10"),
    ("11:20", "12:00"), ("14:00", "14:40"), ("14:50", "15:30"), ("15:40", "16:20"),
    ("16:30", "18:00"),
]


def get_bell() -> list[dict]:
    raw = (db.get_settings().get("bell") or "").strip()
    if raw:
        try:
            arr = json.loads(raw)
            out = [{"s": str(x.get("s", ""))[:5], "e": str(x.get("e", ""))[:5]}
                   for x in arr if x.get("s") and x.get("e")]
            if out:
                return out
        except Exception:
            pass
    return [{"s": a, "e": b} for a, b in BELL_DEFAULT]


def _lay_key(cid: int) -> str:
    return f"seat_layout_{cid}"


def default_layout(n: int) -> dict:
    rows = 1 if n <= 8 else 2 if n <= 16 else 3 if n <= 24 else 4
    pairs = min(4, max(2, -(-n // (2 * rows))))
    while rows * 2 * pairs < n:
        rows += 1
    return {"rows": rows, "pairs": pairs, "per": 2, "l": 0, "r": 0}


def get_layout(cid: int, n: int) -> dict:
    row = db.one("SELECT v FROM settings WHERE k=?", (_lay_key(cid),))
    if row and (row["v"] or "").strip():
        try:
            d = json.loads(row["v"])
            return {
                "rows": max(1, min(8, int(d.get("rows", 2)))),
                "pairs": max(1, min(8, int(d.get("pairs", 3)))),
                "per": 1 if int(d.get("per", 2)) == 1 else 2,
                "l": max(0, min(4, int(d.get("l", 0)))),
                "r": max(0, min(4, int(d.get("r", 0)))),
            }
        except Exception:
            pass
    return default_layout(n)


def save_layout(cid: int, lay: dict) -> None:
    db.set_settings({_lay_key(cid): json.dumps(lay)})


def seat_slots(lay: dict) -> list[str]:
    out, cols = [], lay["pairs"] * lay["per"]
    for r in range(lay["rows"]):
        for c in range(cols):
            out.append(f"{r}-{c}")
    for i in range(lay["l"]):
        out.append(f"L{i}")
    for i in range(lay["r"]):
        out.append(f"R{i}")
    return out


def seat_map(cid: int, studs: list[dict]) -> tuple[dict, dict, list[dict], dict]:
    """返回 (pos→sid, sid→pos, 未入座学生, 布局)。首次自动按学号落格，之后以库里为准。"""
    lay = get_layout(cid, len(studs))
    valid = set(seat_slots(lay))
    alive = {s["id"] for s in studs}
    rows = db.q("SELECT pos, sid FROM seats WHERE cid=?", (cid,))
    cur, off = {}, set()
    for r in rows:
        p, sid = r["pos"], r["sid"]
        if sid not in alive:
            db.x("DELETE FROM seats WHERE cid=? AND pos=?", (cid, p))
            continue
        if p.startswith("x"):
            off.add(sid)
        elif p in valid:
            cur[p] = sid
        else:
            db.x("DELETE FROM seats WHERE cid=? AND pos=?", (cid, p))  # 布局变小后越界的座位
    seated = set(cur.values()) | off
    free = [p for p in seat_slots(lay) if p not in cur]
    for s in studs:
        if s["id"] in seated:
            continue
        if not free:
            break
        p = free.pop(0)
        cur[p] = s["id"]
        db.x("INSERT INTO seats(cid, sid, pos) VALUES(?,?,?) "
             "ON CONFLICT(cid, sid) DO UPDATE SET pos=excluded.pos", (cid, s["id"], p))
        seated.add(s["id"])
    sid2pos = {sid: p for p, sid in cur.items()}
    unseated = [s for s in studs if s["id"] not in sid2pos]
    return cur, sid2pos, unseated, lay


def seat_group(pos: str, per: int) -> int:
    if "-" not in pos:
        return 0
    c = int(pos.split("-")[1])
    return (c // per) % 6


def room_payload(cid: int, cfg: dict, cls: dict) -> dict:
    """教室场景（大屏 / 工作台首页）共用的数据包。"""
    studs = students_of(cid)
    d = today_str()
    att = {r["sid"]: r["status"] for r in db.q(
        "SELECT sid, status FROM att WHERE cid=? AND d=?", (cid, d))}
    dow = date.today().isoweekday()
    tt = {r["period"]: (r["subject"] or "") for r in db.q(
        "SELECT period, subject FROM tt WHERE cid=? AND day=?", (cid, dow))}
    duty = db.q("SELECT task, people FROM duty WHERE cid=? AND day=? ORDER BY sort", (cid, dow))
    duty_names, duty_tasks = [], []
    for r in duty:
        ppl = [x.strip() for x in (r["people"] or "").replace("、", ",").replace("，", ",").split(",") if x.strip()]
        duty_names += ppl
        if r["task"]:
            duty_tasks.append(r["task"])
    hw = db.q("SELECT subject, title FROM homework WHERE cid=? AND checked=0 ORDER BY id", (cid,))
    unit = db.one("SELECT subject, title FROM units WHERE cid=? AND done=0 ORDER BY id LIMIT 1", (cid,))
    exam = db.one("SELECT * FROM exams WHERE cid=? ORDER BY date DESC, id DESC LIMIT 1", (cid,))
    stars = []
    if exam:
        for r in db.q("SELECT s.name, sc.score FROM scores sc JOIN students s ON s.id=sc.sid "
                      "WHERE sc.exam_id=? AND sc.score IS NOT NULL ORDER BY sc.score DESC LIMIT 3",
                      (exam["id"],)):
            stars.append({"name": r["name"], "pts": f"{r['score']:g}"})
    subs = []
    for p in sorted(tt):
        if tt[p] and tt[p] not in subs:
            subs.append(tt[p])
    # 作业收纳架：一格一科，摞起来的厚度 = 这门课还没批的份数
    hw_all = db.q("SELECT id, subject, title, checked, date FROM homework WHERE cid=? "
                  "ORDER BY date DESC, id DESC", (cid,))
    hw_by = {}
    for r in hw_all:
        sub = (r["subject"] or "作业").strip()[:6]
        it = hw_by.setdefault(sub, {"s": sub, "p": 0, "c": 0, "it": []})
        if r["checked"]:
            it["c"] += 1
        else:
            it["p"] += 1
        if len(it["it"]) < 4:
            it["it"].append({"id": r["id"], "t": (r["title"] or "（无标题）")[:22],
                             "d": (r["date"] or "")[5:], "ck": 1 if r["checked"] else 0})
    hw_slots, hw_used = [], set()
    # 1) 有作业交上来的科目先上架：待批多的排前面，待批一样多时先放今天有课的
    order_p = sorted([s for s in hw_by if hw_by[s]["p"] > 0],
                     key=lambda s: (-hw_by[s]["p"], 0 if s in subs else 1, s))
    for s in order_p:
        if len(hw_slots) >= 6:
            break
        hw_slots.append(hw_by[s])
        hw_used.add(s)
    for s in subs:                             # 2) 今天的课表补齐空位
        if len(hw_slots) >= 6:
            break
        if s in hw_used:
            continue
        hw_slots.append(hw_by.get(s) or {"s": s, "p": 0, "c": 0, "it": []})
        hw_used.add(s)
    for s in sorted(hw_by):                    # 3) 课表之外、只批完还没撤的科目
        if len(hw_slots) >= 6:
            break
        if s in hw_used:
            continue
        hw_slots.append(hw_by[s])
    hw_slots = hw_slots[:6]
    # 最近一次考试的名次
    srank, sexam, sn = {}, None, 0
    if exam:
        ex_rows = db.q("SELECT sc.sid, sc.score FROM scores sc WHERE sc.exam_id=? AND sc.score IS NOT NULL "
                       "ORDER BY sc.score DESC, sc.sid", (exam["id"],))
        sn = len(ex_rows)
        for i, r in enumerate(ex_rows):
            srank[r["sid"]] = {"rank": i + 1, "score": r["score"]}
        sexam = exam["name"]
    # 出勤累计
    at_stats = {}
    for r in db.q("SELECT sid, status, COUNT(*) n FROM att WHERE cid=? GROUP BY sid, status", (cid,)):
        at_stats.setdefault(r["sid"], {})[r["status"]] = r["n"]
    AT_KEYS = ["出勤", "迟到", "请假", "早退", "缺勤"]
    pos_map, sid2pos, unseated, lay = seat_map(cid, studs)
    praise = {r["sid"]: r["n"] for r in db.q(
        "SELECT sid, n FROM praise WHERE cid=? AND d=?", (cid, d))}
    # 最近一场大考的名次 + 与上一场比的变化（悬停卡「#35 ↑3」那一格）
    ex_all = db.q("SELECT id, name FROM exams WHERE cid=? ORDER BY date, id", (cid,))
    big_rank, big_delta, big_name = {}, {}, None
    if ex_all:
        def _rk(eid):
            rows = db.q("SELECT sid FROM scores WHERE exam_id=? AND score IS NOT NULL "
                        "ORDER BY score DESC, sid", (eid,))
            return {r["sid"]: i + 1 for i, r in enumerate(rows)}
        m1 = _rk(ex_all[-1]["id"])
        m0 = _rk(ex_all[-2]["id"]) if len(ex_all) > 1 else {}
        for sid, r1 in m1.items():
            big_rank[sid] = r1
            if sid in m0:
                big_delta[sid] = m0[sid] - r1
        big_name = ex_all[-1]["name"]
    pm = points_map(cid)
    pt_rank = _pt_rank(pm, len(studs))
    stu_out = []
    for s in studs:
        rk = srank.get(s["id"])
        at = at_stats.get(s["id"], {})
        p = pm.get(s["id"], {})
        last = p.get("last") or {}
        stu_out.append({
            "id": s["id"], "name": s["name"], "no": s["no"] or "",
            "gender": "F" if (s["gender"] or "") == "女" else "M",
            "role": s.get("role") or "", "tags": s.get("tags") or "",
            "tagsList": [t.strip() for t in (s.get("tags") or "").replace("，", "、").split("、") if t.strip()],
            "brief": s.get("note") or "", "family": s.get("family") or "",
            "birthday": s.get("birthday") or "",
            "bigRank": big_rank.get(s["id"]), "bigDelta": big_delta.get(s["id"], 0),
            "bigName": big_name,
            "score": round(rk["score"], 1) if rk else None,
            "rank": rk["rank"] if rk else None, "rankAll": sn,
            "examName": sexam,
            "days": sum(at.values()), "at": [at.get(k, 0) for k in AT_KEYS],
            "praise": praise.get(s["id"], 0),
            "pos": sid2pos.get(s["id"], ""),
            "group": seat_group(sid2pos.get(s["id"], ""), lay["per"]),
            "pts": {
                "total": p.get("total", 0), "week": p.get("week", 0),
                "month": p.get("month", 0), "today": p.get("today", 0),
                "rank": pt_rank.get(s["id"], len(studs)),
                "all": len(studs),
                "last": ({"d": last.get("d", 0), "r": last.get("r", ""),
                          "t": (last.get("ts") or "")[5:16].replace("T", " ")} if last else None),
            },
        })
    return {
        "cls": cls.get("name") or "班级",
        "isHr": bool(cls.get("is_hr")),
        "teacher": cfg.get("teacher") or "老师",
        "subject": cfg.get("subject") or "",
        "view": "teacher" if (cfg.get("view") or "student") == "teacher" else "student",
        "bell": get_bell(),
        "layout": lay,
        "unseated": len(unseated),
        "tt": {str(k): v for k, v in tt.items()},
        "students": stu_out,
        "att": {str(k): v for k, v in att.items()},
        "duty": duty_names,
        "dutyTask": " / ".join(duty_tasks[:2]),
        "hw": [{"subject": r["subject"] or "作业", "title": r["title"] or ""} for r in hw],
        "unit": {"subject": unit["subject"] or "教学", "title": unit["title"] or ""} if unit else None,
        "stars": stars,
        "subjects": subs[:6],
        "hwslot": hw_slots,
        "honor": [{"id": r["id"], "u": "/honor-img/" + (r["path"] or ""),
                   "t": r["title"] or "", "n": r["note"] or ""}
                  for r in db.q("SELECT id, path, title, note FROM honor WHERE cid=? "
                                "ORDER BY id DESC LIMIT 9", (cid,))],
        "now": int(datetime.now().timestamp() * 1000),
        "weekday": WEEKDAY_CN[date.today().weekday()],
    }


@app.get("/room", response_class=HTMLResponse)
def room(request: Request):
    c = ctx(request, "room")
    cid, cfg = c["cid"], c["cfg"]
    cls = c["cur_class"] or {"id": cid, "name": "班级", "is_hr": 0}
    payload = room_payload(cid, cfg, cls)
    # 临时预览用：/room?v=teacher 只改这一页的视角，不写回设置
    qv = (request.query_params.get("v") or "").strip()
    if qv in ("student", "teacher"):
        payload["view"] = qv
        cfg = dict(cfg); cfg["view"] = qv
    return tpl.TemplateResponse(request, "room.html", {
        "request": request, "cls": cls, "cid": cid, "classes": c["classes"],
        "cfg": cfg,
        "cls_name": payload["cls"], "room_json": json.dumps(payload, ensure_ascii=False),
    })


def _honor_list(cid: int):
    return [{"id": r["id"], "u": "/honor-img/" + (r["path"] or ""),
             "t": r["title"] or "", "n": r["note"] or "",
             "d": (r["created_at"] or "")[:10]}
            for r in db.q("SELECT id, path, title, note, created_at FROM honor WHERE cid=? "
                          "ORDER BY id DESC LIMIT 9", (cid,))]


def _cur_cid() -> int:
    hr = db.one("SELECT id FROM classes WHERE is_hr=1 ORDER BY sort, id LIMIT 1")
    if hr:
        return int(hr["id"])
    r = db.one("SELECT id FROM classes ORDER BY sort, id LIMIT 1")
    return int(r["id"]) if r else 1


@app.post("/room/honor/add")
def room_honor_add(f: UploadFile = File(...), title: str = Form(""), note: str = Form(""),
                   cid: int = Form(0)):
    """往荣誉展柜里放一张照片/奖状。"""
    cid = int(cid) or _cur_cid()
    raw = (f.filename or "").replace("\\", "/").split("/")[-1].strip()
    head = f.file.read(12) or b""
    f.file.seek(0)
    ext = (os.path.splitext(raw)[1] or "").lower()
    if ext not in (".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp"):   # 名字没扩展名就嗅一下文件头
        if head[:8] == b"\x89PNG\r\n\x1a\n":
            ext = ".png"
        elif head[:3] == b"\xff\xd8\xff":
            ext = ".jpg"
        elif head[:6] in (b"GIF87a", b"GIF89a"):
            ext = ".gif"
        elif head[:4] == b"RIFF" and head[8:12] == b"WEBP":
            ext = ".webp"
        elif head[:2] == b"BM":
            ext = ".bmp"
        else:
            ext = ""
    if not ext:
        return {"ok": False, "msg": "只支持 jpg / png / webp 图片"}
    os.makedirs(HDIR, exist_ok=True)
    save = datetime.now().strftime("%Y%m%d%H%M%S%f") + ext
    with open(os.path.join(HDIR, save), "wb") as fh:
        shutil.copyfileobj(f.file, fh)
    db.x("INSERT INTO honor(cid, path, title, note, created_at) VALUES(?,?,?,?,?)",
         (cid, save, (title or "").strip()[:20], (note or "").strip()[:60],
          datetime.now().strftime("%Y-%m-%d %H:%M")))
    return {"ok": True, "list": _honor_list(cid)}


@app.post("/room/honor/del")
def room_honor_del(hid: int = Form(...)):
    r = db.one("SELECT path FROM honor WHERE id=?", (hid,))
    if r:
        try:
            os.remove(os.path.join(HDIR, r["path"] or ""))
        except OSError:
            pass
        db.x("DELETE FROM honor WHERE id=?", (hid,))
    cid = _cur_cid()
    return {"ok": True, "list": _honor_list(cid)}


@app.post("/room/praise")
def room_praise(sid: int = Form(...), reason: str = Form("回答问题")):
    """大屏点名后「回答很棒 +1」、悬停卡「+1 表扬」：当天累计次数 + 课堂积分。"""
    st = db.one("SELECT cid FROM students WHERE id=?", (sid,))
    if not st:
        return {"ok": False, "n": 0}
    d = today_str()
    db.x("INSERT INTO praise(sid, cid, d, n) VALUES(?,?,?,1) "
         "ON CONFLICT(sid, d) DO UPDATE SET n=n+1", (sid, st["cid"], d))
    rec = points_add(sid, 1, (reason or "回答问题").strip()[:40], "课堂")   # 大屏表扬同样记进课堂积分
    row = db.one("SELECT n FROM praise WHERE sid=? AND d=?", (sid, d))
    out = {"ok": True, "n": (row["n"] if row else 0)}
    for k in ("total", "week", "today", "rank", "n_all"):
        if k in rec:
            out[k] = rec[k]
    out["all"] = rec.get("n")
    return out


@app.post("/room/att")
def room_att(sid: int = Form(...), status: str = Form("出勤")):
    st = db.one("SELECT cid FROM students WHERE id=?", (sid,))
    if not st:
        return back("/room")
    cid, d = st["cid"], today_str()
    if status == "清除":
        db.x("DELETE FROM att WHERE cid=? AND d=? AND sid=?", (cid, d, sid))
    else:
        db.x("INSERT INTO att(cid, d, sid, status) VALUES(?,?,?,?) "
             "ON CONFLICT(cid, d, sid) DO UPDATE SET status=excluded.status", (cid, d, sid, status))
    return back(f"/room?cid={cid}")


# ---------------------------------------------------------------- 排座

@app.get("/seats", response_class=HTMLResponse)
def seats_page(request: Request):
    c = ctx(request, "seats")
    cid, cfg = c["cid"], c["cfg"]
    cls = c["cur_class"] or {"id": cid, "name": "班级", "is_hr": 0}
    studs = students_of(cid)
    pos_map, sid2pos, unseated, lay = seat_map(cid, studs)
    data = {
        "cls": cls.get("name") or "班级",
        "teacher": cfg.get("teacher") or "老师",
        "isHr": bool(cls.get("is_hr")),
        "layout": lay,
        "students": [{
            "id": s["id"], "name": s["name"], "no": s["no"] or "",
            "gender": "F" if (s["gender"] or "") == "女" else "M",
            "role": s.get("role") or "",
            "pos": sid2pos.get(s["id"], ""),
            "group": seat_group(sid2pos.get(s["id"], ""), lay["per"]),
        } for s in studs],
        "subjects": [],
    }
    return tpl.TemplateResponse(request, "seats.html", {
        "request": request, "cid": cid, "cls": cls, "classes": c["classes"],
        "cls_name": data["cls"], "lay": lay, "stu_n": len(studs),
        "seats_json": json.dumps(data, ensure_ascii=False),
        "unseated": [{"id": s["id"], "name": s["name"], "no": s["no"] or ""} for s in unseated],
    })


@app.post("/seats/layout")
def seats_layout(cid: int = Form(...), rows: int = Form(2), pairs: int = Form(3),
                 per: int = Form(2), sl: int = Form(0), sr: int = Form(0)):
    lay = {"rows": max(1, min(8, rows)), "pairs": max(1, min(8, pairs)),
           "per": 1 if per == 1 else 2,
           "l": max(0, min(4, sl)), "r": max(0, min(4, sr))}
    save_layout(cid, lay)
    return back(f"/seats?cid={cid}")


@app.post("/seats/move")
def seats_move(cid: int = Form(...), src: str = Form(""), dst: str = Form("")):
    if src and dst and src != dst:
        a = db.one("SELECT sid FROM seats WHERE cid=? AND pos=?", (cid, src))
        b = db.one("SELECT sid FROM seats WHERE cid=? AND pos=?", (cid, dst))
        if a and b:
            db.x("UPDATE seats SET pos=? WHERE cid=? AND pos=?", ("_tmp", cid, src))
            db.x("UPDATE seats SET pos=? WHERE cid=? AND pos=?", (src, cid, dst))
            db.x("UPDATE seats SET pos=? WHERE cid=? AND pos=?", (dst, cid, "_tmp"))
        elif a:
            db.x("UPDATE seats SET pos=? WHERE cid=? AND pos=?", (dst, cid, src))
        elif b:
            db.x("UPDATE seats SET pos=? WHERE cid=? AND pos=?", (src, cid, dst))
    return back(f"/seats?cid={cid}")


@app.post("/seats/unseat")
def seats_unseat(cid: int = Form(...), sid: int = Form(...)):
    # pos 以 x 开头表示"暂不入座"，避免下次自动补位又塞回去
    db.x("UPDATE seats SET pos=? WHERE cid=? AND sid=?", (f"x{sid}", cid, sid))
    return back(f"/seats?cid={cid}")


@app.post("/seats/auto")
def seats_auto(cid: int = Form(...)):
    db.x("DELETE FROM seats WHERE cid=?", (cid,))
    return back(f"/seats?cid={cid}")


# ---------------------------------------------------------------- 设置与备份

@app.get("/settings", response_class=HTMLResponse)
def settings(request: Request):
    return tpl.TemplateResponse(request, "settings.html",
                                ctx(request, "settings", bell=get_bell()))


@app.post("/settings/bell")
async def settings_bell(request: Request):
    form = await request.form()
    ss, ee = form.getlist("bs"), form.getlist("be")
    arr = []
    for a, b in zip(ss, ee):
        a, b = str(a or "").strip()[:5], str(b or "").strip()[:5]
        if a and b and a < b:
            arr.append({"s": a, "e": b})
    arr.sort(key=lambda x: x["s"])
    db.set_settings({"bell": json.dumps(arr) if arr else ""})
    return back("/settings")


@app.post("/settings/save")
def settings_save(teacher: str = Form(""), subject: str = Form(""), school: str = Form(""),
                  term: str = Form(""), grade: str = Form(""),
                  ai_base: str = Form(""), ai_key: str = Form(""), ai_model: str = Form(""),
                  view: str = Form("")):
    data = {"teacher": teacher, "subject": subject, "school": school,
            "term": term, "grade": grade,
            "ai_base": (ai_base or "").strip(), "ai_key": (ai_key or "").strip(),
            "ai_model": (ai_model or "").strip()}
    if view in ("student", "teacher"):
        data["view"] = view
    db.set_settings(data)
    return back("/settings")


@app.get("/view/toggle")
def view_toggle(request: Request, to: str = "", cid: int = 0):
    """教室视角：student 讲台在上方（学生视角）/ teacher 讲台在下方（老师视角）。"""
    cur = db.get_settings().get("view") or "student"
    nxt = to if to in ("student", "teacher") else ("teacher" if cur == "student" else "student")
    db.set_settings({"view": nxt})
    dest = request.query_params.get("back") or "/"
    if not dest.startswith("/") or dest.startswith("//"):
        dest = "/"
    if cid and "?" not in dest:
        dest += "?cid=%d" % cid
    return back(dest)


@app.get("/export")
def export_all():
    data = {"app": "teacher-workstation-py", "v": 1,
            "exported_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"), "tables": {}}
    for t in ("classes", "students", "tt", "units", "homework", "exams", "scores",
              "preps", "prep_steps", "duty", "att", "settings"):
        data["tables"][t] = db.q(f"SELECT * FROM {t}")
    body = json.dumps(data, ensure_ascii=False, indent=2)
    name = "工作台数据_%s.json" % datetime.now().strftime("%Y%m%d_%H%M")
    return Response(content=body, media_type="application/json",
                    headers={"Content-Disposition":
                             "attachment; filename=workstation_export.json; filename*=UTF-8''%s" % quote(name)})


@app.get("/health")
def health():
    return JSONResponse({"ok": True, "app": "teacher-workstation-py", "classes":
                         len(db.q("SELECT id FROM classes"))})


# ---------------------------------------------------------------- 知识库
KB_KINDS = ["概念", "公式定理", "方法", "例题", "易错", "口诀", "考法", "拓展", "教学建议"]
KB_TAGS = ["重点", "难点", "考点"]
KB_REQS = ["了解", "理解", "掌握", "运用"]
KB_KCOLOR = {
    "概念": "#3b82f6", "公式定理": "#8b5cf6", "方法": "#0f9d8c", "例题": "#2f6fd0",
    "易错": "#e5483b", "口诀": "#c47a10", "考法": "#7a5af5", "拓展": "#0b8a6a",
    "教学建议": "#6b7280",
}


def _kb_index(bid: int = 0):
    """教材 / 章 / 节 三层树，带每章的知识点与卡片计数。"""
    books = db.q("SELECT * FROM kb_books ORDER BY sort, id")
    if books and not any(b["id"] == bid for b in books):
        bid = books[0]["id"]
    units = db.q("SELECT * FROM kb_units WHERE bid=? ORDER BY sort, id", (bid,)) if bid else []
    tree = []
    for u in units:
        nodes = db.q("""SELECT n.*,
                          (SELECT COUNT(*) FROM kb_points p WHERE p.nid=n.id) points,
                          (SELECT COUNT(*) FROM kb_cards c WHERE c.nid=n.id) cards
                        FROM kb_nodes n WHERE n.uid=? ORDER BY n.sort, n.id""", (u["id"],))
        tree.append({
            "u": u, "nodes": nodes,
            "points": db.one("SELECT COUNT(*) n FROM kb_points p JOIN kb_nodes n ON n.id=p.nid WHERE n.uid=?",
                             (u["id"],))["n"] or 0,
            "cards": db.one("SELECT COUNT(*) n FROM kb_cards WHERE uid=?", (u["id"],))["n"] or 0,
        })
    return books, bid, tree


def _kb_mastery(bid: int, mcid: int = 0, days: int = 0) -> dict:
    """全册知识点的掌握情况：题靠知识点名字从题库对上，作答来自在线批改。"""
    pts = db.q("""SELECT p.*, n.no nno, n.title ntitle, n.id npk, n.uid,
                         u.no uno, u.title utitle, u.sort usort
                  FROM kb_points p JOIN kb_nodes n ON n.id=p.nid
                  JOIN kb_units u ON u.id=n.uid
                  WHERE u.bid=? ORDER BY u.sort, u.id, n.sort, n.id, p.sort, p.id""", (bid,))
    qkps = db.q("SELECT id, kps FROM qbank")
    since = ""
    if days == -1:                       # 本学期：从 9 月 1 日算
        td = date.today()
        since = date(td.year if td.month >= 9 else td.year - 1, 9, 1).isoformat()
    elif days:
        since = (date.today() - timedelta(days=days)).isoformat()
    by_q = {}
    for s in db.q("""SELECT pq.qid qid, s.ans ans, s.at at, st.cid cid
                     FROM paper_sub s JOIN paper_q pq ON pq.pid=s.pid
                     JOIN students st ON st.id=s.sid WHERE s.graded=1"""):
        if mcid and s["cid"] != mcid:
            continue
        if since and (s["at"] or "") < since:
            continue
        try:
            mm = json.loads(s["ans"] or "{}")
        except Exception:
            mm = {}
        for k, v in mm.items():
            try:
                by_q.setdefault(int(k), []).append((int(v), s["cid"]))
            except ValueError:
                pass

    rows, chap, nod = [], {}, {}
    for p in pts:
        qids = [q["id"] for q in qkps if (p["title"] or "") and p["title"] in (q["kps"] or "")]
        vals, per = [], {}
        for qid in qids:
            for v, cid_ in by_q.get(qid, []):
                vals.append(v)
                per.setdefault(cid_, []).append(v)
        rate = round(sum(vals) * 100.0 / len(vals)) if vals else None
        rows.append({"p": p, "nq": len(qids), "nans": len(vals), "rate": rate,
                     "per": {k: round(sum(v) * 100.0 / len(v)) for k, v in per.items()},
                     "vals": vals})
        c = chap.setdefault(p["uid"], {"no": p["uno"], "title": p["utitle"], "vals": [],
                                       "sort": p["usort"] or 0})
        c["vals"] += vals
        d = nod.setdefault(p["npk"], {"id": p["npk"], "no": p["nno"], "title": p["ntitle"],
                                      "uid": p["uid"], "vals": []})
        d["vals"] += vals

    def _rate(vs):
        return round(sum(vs) * 100.0 / len(vs)) if vs else None

    for c in chap.values():
        c["rate"] = _rate(c["vals"])
    for d in nod.values():
        d["rate"] = _rate(d["vals"])

    withq = [r for r in rows if r["nq"]]
    withans = [r for r in rows if r["nans"]]
    weak = [r for r in rows if r["rate"] is not None and r["rate"] < 60]
    weak.sort(key=lambda r: r["rate"])
    titles = {p["title"] for p in pts if p["title"]}
    n_qhit = sum(1 for q in qkps if any(t in (q["kps"] or "") for t in titles))
    return {
        "rows": rows,
        "rows_sorted": sorted(rows, key=lambda r: (r["rate"] is None, r["rate"] or 0)),
        "chapters": sorted(chap.values(), key=lambda c: (c["sort"], c["no"] or "")),
        "nodes": list(nod.values()),
        "n_point": len(rows),
        "n_withq": len(withq),
        "n_withans": len(withans),
        "n_weak": len(weak),
        "n_ans": sum(r["nans"] for r in rows),
        "n_qhit": n_qhit,
        "weak": weak[:5],
        "noq": [r["p"]["title"] for r in rows if not r["nq"]],
    }


@app.get("/kb", response_class=HTMLResponse)
def kb_page(request: Request, tab: str = "sys", bid: int = 0, uid: int = 0, nid: int = 0,
            q: str = "", kind: str = "", tag: str = "", mcid: int = 0, days: int = 0,
            group: str = "node", fav: int = 0, openall: int = 0):
    q = (q or "").strip()
    cfg = db.get_settings()
    books, bid, tree = _kb_index(bid)
    if not books:
        return tpl.TemplateResponse(request, "kb.html", ctx(
            request, "kb", books=books, tree=[], tab=tab, empty=True,
            kinds=KB_KINDS, tags=KB_TAGS, total_p=0, total_c=0, stat={}, mast=[],
            cgroups=[], mstat={"rows": [], "chapters": [], "nodes": [], "weak": [], "noq": [],
                               "n_point": 0, "n_withq": 0, "n_withans": 0, "n_weak": 0,
                               "n_ans": 0, "n_qhit": 0},
            ai_on=kbgen.model_ready(cfg), ai_model=cfg.get("ai_model") or "", volname=None,
            reqs=KB_REQS, kbcolor=KB_KCOLOR, mcid=0, days=0, group="node", fav=0, openall=0,
            rawuid=0,
            q="", kind="", tag="", uid=0, nid=0, cur={"u": {}, "nodes": [], "points": 0,
                                                      "cards": 0}, nodes=[], groups=[],
            loose=[], book_cards=[], tag_cnt={}, hit_points=[]))

    unit_ids = [t["u"]["id"] for t in tree] or [0]
    raw_uid = uid                      # 卡片页要区分「没选章节」和「默认落到第一章」
    if uid and uid not in unit_ids:
        uid = 0
    if not uid:
        uid = unit_ids[0]
    cur = next((t for t in tree if t["u"]["id"] == uid), {"u": {}, "nodes": [], "points": 0, "cards": 0})
    nodes = cur["nodes"]
    if nid and not any(n["id"] == nid for n in nodes):
        nid = 0

    # 卡片：本册全部（tab=cards 用），本册按章（sys 用）
    book_cards = db.q("""SELECT c.*, n.no nno, n.title ntitle, u.no uno, u.title utitle
                         FROM kb_cards c LEFT JOIN kb_nodes n ON n.id=c.nid
                         JOIN kb_units u ON u.id=c.uid
                         WHERE c.uid IN (%s) ORDER BY c.uid, c.nid, c.id""" % ",".join("?" * len(unit_ids)),
                      tuple(unit_ids))
    if fav:
        book_cards = [c for c in book_cards if c["fav"]]
    if tag:
        book_cards = [c for c in book_cards if tag in (c["tags"] or "")]
    unit_cards = [c for c in book_cards if c["uid"] == uid]
    if nid:
        unit_cards = [c for c in unit_cards if c["nid"] == nid]
    if kind:
        unit_cards = [c for c in unit_cards if (c["kind"] or "") == kind]
    if tag:
        unit_cards = [c for c in unit_cards if tag in (c["tags"] or "")]
    if q:
        book_cards = [c for c in book_cards
                      if q in (c["title"] or "") or q in (c["body"] or "") or q in (c["ntitle"] or "")]
    if tab == "cards" and raw_uid:
        book_cards = [c for c in book_cards if c["uid"] == uid]

    groups, seen = [], set()
    for n in nodes:
        cs = [c for c in unit_cards if c["nid"] == n["id"]]
        if cs:
            groups.append({"node": n, "cards": cs})
            seen.add(n["id"])
    loose = [c for c in unit_cards if not c["nid"] or c["nid"] not in seen]

    # 章节统计
    stat = {
        "nodes": len(nodes),
        "points": cur["points"],
        "cards": len([c for c in db.q("SELECT * FROM kb_cards WHERE uid=?", (uid,))]),
        "concept": len(db.q("SELECT id FROM kb_cards WHERE uid=? AND kind='概念'", (uid,))),
        "formula": len(db.q("SELECT id FROM kb_cards WHERE uid=? AND kind='公式定理'", (uid,))),
        "kinds": {k: len(db.q("SELECT id FROM kb_cards WHERE uid=? AND kind=?", (uid, k))) for k in KB_KINDS},
    }
    # 知识点 → 题库里的题 → 批改正确率（靠知识点名字对上）
    prow = db.q("""SELECT p.id, p.title, n.id nid FROM kb_points p
                   JOIN kb_nodes n ON n.id=p.nid WHERE n.uid=?""", (uid,))
    ansmap = {}
    for r in db.q("""SELECT pq.qid qid, s.ans ans FROM paper_sub s
                     JOIN paper_q pq ON pq.pid=s.pid WHERE s.graded=1"""):
        try:
            marks = json.loads(r["ans"] or "{}")
        except Exception:
            marks = {}
        v = marks.get(str(r["qid"]))
        if v is not None:
            ansmap.setdefault(r["qid"], []).append(int(v))
    pt_q, pt_ans = {}, {}
    for p in prow:
        qids = [r["id"] for r in db.q("SELECT id FROM qbank WHERE kps LIKE ?",
                                      ("%" + (p["title"] or "") + "%",))]
        pt_q[p["id"]] = qids
        pt_ans[p["id"]] = [v for qid in qids for v in ansmap.get(qid, [])]
    chapter_q = {q for qs in pt_q.values() for q in qs}
    chapter_ans = [v for p in prow for v in pt_ans[p["id"]]]
    stat["qn"] = len(chapter_q)
    stat["mastery"] = (round(sum(chapter_ans) * 100.0 / len(chapter_ans))
                       if chapter_ans else None)
    mast = []
    for n in nodes:
        qids, vals = set(), []
        for p in prow:
            if p["nid"] == n["id"]:
                qids |= set(pt_q[p["id"]])
                vals += pt_ans[p["id"]]
        rate = round(sum(vals) * 100.0 / len(vals)) if vals else None
        mast.append({"n": n, "nq": len(qids), "rate": rate,
                     "state": ("掌握较好" if rate is not None and rate >= 80 else
                               ("需要巩固" if rate is not None and rate >= 60 else
                                ("重点回讲" if rate is not None else "还没有学情")))})

    total_p = db.one("SELECT COUNT(*) n FROM kb_points p JOIN kb_nodes n ON n.id=p.nid "
                     "JOIN kb_units u ON u.id=n.uid WHERE u.bid=?", (bid,))["n"] or 0
    total_c = db.one("SELECT COUNT(*) n FROM kb_cards c JOIN kb_units u ON u.id=c.uid WHERE u.bid=?",
                     (bid,))["n"] or 0
    tag_cnt = {t: db.one("SELECT COUNT(*) n FROM kb_cards WHERE uid IN (%s) AND tags LIKE ?"
                         % ",".join("?" * len(unit_ids)), tuple(unit_ids) + ("%" + t + "%",))["n"] or 0
               for t in KB_TAGS}
    kinds_cnt = {k: db.one("SELECT COUNT(*) n FROM kb_cards WHERE uid IN (%s) AND kind=?"
                           % ",".join("?" * len(unit_ids)), tuple(unit_ids) + (k,))["n"] or 0
                 for k in KB_KINDS}
    hit_points = []
    if q:
        hit_points = [r for r in db.q("""SELECT p.*, n.no nno, n.title ntitle FROM kb_points p
                                          JOIN kb_nodes n ON n.id=p.nid
                                          JOIN kb_units u ON u.id=n.uid WHERE u.bid=?""", (bid,))
                      if q in (r["title"] or "")]
    for c in book_cards:
        c["color"] = KB_KCOLOR.get(c["kind"] or "", "#8a8a86")

    # 知识卡片 tab：按章节 / 按类型 分组
    cgroups = []
    if tab == "cards":
        if group == "kind":
            for k in KB_KINDS:
                cs = [c for c in book_cards if (c["kind"] or "") == k]
                if cs:
                    cgroups.append({"name": k, "cnt": len(cs), "cards": cs,
                                    "color": KB_KCOLOR.get(k, "#8a8a86")})
        else:
            for t in tree:
                for n in [{"id": 0, "no": t["u"]["no"], "title": "整章（没挂到节）"}] + t["nodes"]:
                    cs = [c for c in book_cards if c["nid"] == (n["id"] or None)
                          and c["uid"] == t["u"]["id"]]
                    if n["id"] == 0 and not cs:
                        continue
                    if cs:
                        cgroups.append({"name": ("%s %s" % (n["no"], n["title"])).strip(),
                                        "cnt": len(cs), "cards": cs, "unit": t["u"]})

    mstat = _kb_mastery(bid, mcid, days)
    bnow = db.one("SELECT * FROM kb_books WHERE id=?", (bid,)) or {}
    ai_on = kbgen.model_ready(cfg)

    return tpl.TemplateResponse(request, "kb.html", ctx(
        request, "kb", books=books, bid=bid, tree=tree, uid=uid, nid=nid, tab=tab,
        cur=cur, nodes=nodes, groups=groups, loose=loose, stat=stat, mast=mast,
        book_cards=book_cards, total_p=total_p, total_c=total_c, tag_cnt=tag_cnt,
        kinds_cnt=kinds_cnt, ai_on=ai_on, ai_model=cfg.get("ai_model") or "",
        volname=kbgen.pick_volume(bnow.get("name") or "", bnow.get("subject") or cfg.get("subject") or ""),
        q=q, kind=kind, tag=tag, kinds=KB_KINDS, tags=KB_TAGS, hit_points=hit_points,
        mstat=mstat, mcid=mcid, days=days, group=group, fav=fav, cgroups=cgroups,
        reqs=KB_REQS, kbcolor=KB_KCOLOR, openall=openall, rawuid=raw_uid, empty=False))


@app.post("/kb/book/new")
def kb_book_new(name: str = Form(...), subject: str = Form(""), grade: str = Form(""),
                term: str = Form("")):
    db.x("INSERT INTO kb_books(name, subject, grade, term, sort) VALUES(?,?,?,?,?)",
         (name.strip(), subject, grade, term, 99))
    return back("/kb")


@app.post("/kb/unit/new")
def kb_unit_new(bid: int = Form(...), no: str = Form(""), title: str = Form(...),
                hours: int = Form(0), goal: str = Form("")):
    if not db.one("SELECT id FROM kb_books WHERE id=?", (bid,)):
        return back("/kb")
    uid = db.x("INSERT INTO kb_units(bid, no, title, hours, goal, sort) VALUES(?,?,?,?,?,?)",
               (bid, no.strip(), title.strip(), hours, goal, 99))
    return back(f"/kb?bid={bid}&uid={uid}")


@app.post("/kb/unit/{uid}/save")
def kb_unit_save(uid: int, no: str = Form(""), title: str = Form(""), hours: int = Form(0),
                 goal: str = Form("")):
    u = db.one("SELECT bid FROM kb_units WHERE id=?", (uid,))
    if not u:
        return back("/kb")
    db.x("UPDATE kb_units SET no=?, title=?, hours=?, goal=? WHERE id=?",
         (no.strip(), (title or "").strip(), hours, goal, uid))
    return back(f"/kb?bid={u['bid']}&uid={uid}")


@app.post("/kb/node/new")
def kb_node_new(uid: int = Form(...), no: str = Form(""), title: str = Form(...)):
    if not db.one("SELECT id FROM kb_units WHERE id=?", (uid,)):
        return back("/kb")
    nid = db.x("INSERT INTO kb_nodes(uid, no, title, sort) VALUES(?,?,?,?)",
               (uid, no.strip(), title.strip(), 99))
    u = db.one("SELECT bid FROM kb_units WHERE id=?", (uid,)) or {"bid": 0}
    return back(f"/kb?bid={u['bid']}&uid={uid}&nid={nid}")


@app.post("/kb/point/new")
def kb_point_new(nid: int = Form(...), title: str = Form(...), tags: str = Form("")):
    if not db.one("SELECT id FROM kb_nodes WHERE id=?", (nid,)):
        return back("/kb")
    db.x("INSERT INTO kb_points(nid, title, tags, sort) VALUES(?,?,?,?)",
         (nid, title.strip(), tags, 99))
    r = db.one("""SELECT u.bid, n.uid FROM kb_nodes n JOIN kb_units u ON u.id=n.uid WHERE n.id=?""", (nid,))
    return back(f"/kb?bid={r['bid']}&uid={r['uid']}&nid={nid}")


@app.post("/kb/card/new")
def kb_card_new(uid: int = Form(...), nid: int = Form(0), kind: str = Form("概念"),
                title: str = Form(...), body: str = Form(""), tags: str = Form(""),
                note: str = Form(""), src: str = Form(""), again: str = Form("")):
    if not db.one("SELECT id FROM kb_units WHERE id=?", (uid,)):
        return back("/kb")
    now = datetime.now().strftime("%Y-%m-%d %H:%M")
    db.x("""INSERT INTO kb_cards(uid, nid, kind, title, body, tags, src, note, created_at, updated_at)
            VALUES(?,?,?,?,?,?,?,?,?,?)""",
         (uid, nid or None, kind, title.strip(), body, tags, src, note, now, now))
    u = db.one("SELECT bid FROM kb_units WHERE id=?", (uid,)) or {"bid": 0}
    more = "&new=1" if again else ""
    return back(f"/kb?bid={u['bid']}&uid={uid}&nid={nid}{more}")


@app.post("/kb/fav/{cid}")
def kb_fav(cid: int):
    c = db.one("SELECT uid, fav FROM kb_cards WHERE id=?", (cid,))
    if not c:
        return back("/kb")
    db.x("UPDATE kb_cards SET fav=? WHERE id=?", (0 if c["fav"] else 1, cid))
    u = db.one("SELECT bid FROM kb_units WHERE id=?", (c["uid"],)) or {"bid": 0}
    return back(f"/kb?bid={u['bid']}&tab=cards")


@app.post("/kb/point/{pid}/req")
def kb_point_req(pid: int, req: str = Form("理解")):
    db.x("UPDATE kb_points SET req=? WHERE id=?", (req if req in KB_REQS else "理解", pid))
    r = db.one("""SELECT u.bid FROM kb_points p JOIN kb_nodes n ON n.id=p.nid
                  JOIN kb_units u ON u.id=n.uid WHERE p.id=?""", (pid,))
    return back(f"/kb?bid={r['bid']}&tab=mastery" if r else "/kb")


@app.get("/kb/pack")
def kb_pack(bid: int = 0):
    """导出整个知识库为知识包（json）。"""
    book = db.one("SELECT * FROM kb_books WHERE id=?", (bid,))
    if not book:
        return back("/kb")
    units = []
    for u in db.q("SELECT * FROM kb_units WHERE bid=? ORDER BY sort, id", (bid,)):
        nodes = []
        for n in db.q("SELECT * FROM kb_nodes WHERE uid=? ORDER BY sort, id", (u["id"],)):
            pts = [{"title": p["title"], "tags": p["tags"], "req": p["req"]}
                   for p in db.q("SELECT * FROM kb_points WHERE nid=? ORDER BY sort, id", (n["id"],))]
            nodes.append({"no": n["no"], "title": n["title"], "points": pts})
        cards = [{"kind": c["kind"], "title": c["title"], "body": c["body"], "tags": c["tags"],
                  "src": c["src"], "note": c["note"], "nid": c["nid"]}
                 for c in db.q("SELECT * FROM kb_cards WHERE uid=?", (u["id"],))]
        units.append({"no": u["no"], "title": u["title"], "hours": u["hours"], "goal": u["goal"],
                      "nodes": nodes, "cards": cards})
    data = {"format": "teacher-kb/1", "book": {"name": book["name"], "subject": book["subject"],
            "grade": book["grade"], "term": book["term"]}, "units": units}
    fn = quote((book["name"] or "知识库") + ".json")
    return JSONResponse(data, headers={
        "Content-Disposition": f"attachment; filename*=UTF-8''{fn}"})


@app.post("/kb/pack/import")
async def kb_pack_import(bid: int = Form(...), file: UploadFile = File(...)):
    if not db.one("SELECT id FROM kb_books WHERE id=?", (bid,)):
        return back("/kb")
    try:
        data = json.loads((await file.read()).decode("utf-8-sig"))
    except Exception:
        return back(f"/kb?bid={bid}&msg=badjson")
    cnt = 0
    for u in data.get("units") or []:
        uid = db.x("INSERT INTO kb_units(bid,no,title,hours,goal,sort) VALUES(?,?,?,?,?,?)",
                   (bid, u.get("no") or "", u.get("title") or "未命名章节",
                    int(u.get("hours") or 0), u.get("goal") or "", 99))
        cnt += 1
        nid_map = {}
        for n in u.get("nodes") or []:
            nid = db.x("INSERT INTO kb_nodes(uid,no,title,sort) VALUES(?,?,?,?)",
                       (uid, n.get("no") or "", n.get("title") or "", 99))
            nid_map[id(n)] = nid
            for p in n.get("points") or []:
                db.x("INSERT INTO kb_points(nid,title,tags,sort,req) VALUES(?,?,?,?,?)",
                     (nid, (p.get("title") or "").strip(), p.get("tags") or "", 99,
                      p.get("req") if p.get("req") in KB_REQS else "理解"))
        now = datetime.now().strftime("%Y-%m-%d %H:%M")
        for c in u.get("cards") or []:
            db.x("""INSERT INTO kb_cards(uid,nid,kind,title,body,tags,src,note,created_at,updated_at)
                    VALUES(?,?,?,?,?,?,?,?,?,?)""",
                 (uid, None, c.get("kind") or "概念", c.get("title") or "", c.get("body") or "",
                  c.get("tags") or "", c.get("src") or "", c.get("note") or "", now, now))
    return back(f"/kb?bid={bid}&msg=imported{cnt}")


@app.post("/kb/outline")
def kb_outline(bid: int = Form(...), text: str = Form("")):
    """粘贴目录大纲：'第十一章 三角形' 建章，'11.1 xxx' 建节，其余建知识点。"""
    if not db.one("SELECT id FROM kb_books WHERE id=?", (bid,)):
        return back("/kb")
    import re
    unit = node = None
    n_u = n_n = n_p = 0
    for raw in (text or "").splitlines():
        line = raw.strip().lstrip("-·•*　 ")
        if not line:
            continue
        m_ch = re.match(r"^(第[一二三四五六七八九十百]+[章单元]|Chapter\s*\d+)\s*(.*)$", line)
        m_nd = re.match(r"^(\d+[\.\-]\d+)\s*(.+)$", line)
        if m_ch:
            unit = db.x("INSERT INTO kb_units(bid,no,title,hours,goal,sort) VALUES(?,?,?,?,?,?)",
                        (bid, m_ch.group(1), m_ch.group(2) or m_ch.group(1), 0, "", 99))
            node = None
            n_u += 1
        elif m_nd:
            if not unit:
                unit = db.x("INSERT INTO kb_units(bid,no,title,hours,goal,sort) VALUES(?,?,?,?,?,?)",
                            (bid, "", "未分章", 0, "", 99))
                n_u += 1
            node = db.x("INSERT INTO kb_nodes(uid,no,title,sort) VALUES(?,?,?,?)",
                        (unit, m_nd.group(1), m_nd.group(2), 99))
            n_n += 1
        else:
            if not unit:
                unit = db.x("INSERT INTO kb_units(bid,no,title,hours,goal,sort) VALUES(?,?,?,?,?,?)",
                            (bid, "", "未分章", 0, "", 99))
                n_u += 1
            if not node:
                node = db.x("INSERT INTO kb_nodes(uid,no,title,sort) VALUES(?,?,?,?)",
                            (unit, "", "未分节", 99))
                n_n += 1
            db.x("INSERT INTO kb_points(nid,title,tags,sort,req) VALUES(?,?,?,?,?)",
                 (node, line, "", 99, "理解"))
            n_p += 1
    return back(f"/kb?bid={bid}&msg=outline{n_u},{n_n},{n_p}")


@app.post("/kb/fromq")
def kb_fromq(bid: int = Form(...)):
    """把题库里出现、知识库里还没有的知识点名，补成一节挂到最后一章。"""
    unit = db.one("SELECT id FROM kb_units WHERE bid=? ORDER BY sort, id DESC LIMIT 1", (bid,))
    if not unit:
        return back("/kb")
    have = {r["title"] for r in db.q("""SELECT p.title FROM kb_points p
              JOIN kb_nodes n ON n.id=p.nid JOIN kb_units u ON u.id=n.uid WHERE u.bid=?""", (bid,))}
    want = []
    for r in db.q("SELECT kps FROM qbank"):
        for k in (r["kps"] or "").split(","):
            k = k.strip()
            if k and k not in have and k not in want:
                want.append(k)
    if not want:
        return back(f"/kb?bid={bid}&msg=fromq0")
    node = db.one("""
        SELECT n.id FROM kb_nodes n WHERE n.uid=? AND n.title='补充 · 题库知识点'""", (unit["id"],))
    nid = node["id"] if node else db.x(
        "INSERT INTO kb_nodes(uid,no,title,sort) VALUES(?,?,?,?)",
        (unit["id"], "", "补充 · 题库知识点", 99))
    for k in want:
        db.x("INSERT INTO kb_points(nid,title,tags,sort,req) VALUES(?,?,?,?,?)",
             (nid, k, "", 99, "理解"))
    return back(f"/kb?bid={bid}&uid={unit['id']}&msg=fromq{len(want)}")


@app.get("/kb/sample")
def kb_sample(bid: int = 0):
    if db.one("SELECT id FROM kb_books WHERE id=?", (bid,)) is None:
        return back("/kb")
    if db.one("SELECT COUNT(*) n FROM kb_units WHERE bid=?", (bid,))["n"]:
        return back(f"/kb?bid={bid}&msg=hassample")
    db.seed_kb(bid)
    return back(f"/kb?bid={bid}&msg=sample")


@app.post("/kb/ai")
def kb_ai(bid: int = Form(0)):
    """旧入口：直接跳到知识库并打开 AI 生成面板。"""
    return back(f"/kb?bid={bid}&ai=1" if bid else "/kb?ai=1")


@app.post("/kb/ai/gen")
def kb_ai_gen(bid: int = Form(...), use: str = Form("auto")):
    """AI 生成体系：配了模型走模型，没配就用内置教材模板；已存在的都跳过。"""
    book = db.one("SELECT * FROM kb_books WHERE id=?", (bid,))
    if not book:
        return back("/kb")
    cfg = db.get_settings()
    stat = kbgen.generate(cfg, bid, book["name"] or "", book["subject"] or cfg.get("subject") or "", use)
    if stat["src"] == "none":
        return back(f"/kb?bid={bid}&msg=aigen_none")
    tag = {"model": "m", "template": "t", "fallback": "f", "nocfg": "n"}.get(stat["src"], "t")
    return back(f"/kb?bid={bid}&msg=aigen{tag}{stat['units']},{stat['nodes']},{stat['points']},{stat['cards']},{stat['skip']}")


@app.post("/kb/ai/test")
def kb_ai_test():
    """设置页的「测一下」：用一句话试探接口是否通。"""
    cfg = db.get_settings()
    if not kbgen.model_ready(cfg):
        return JSONResponse({"ok": False, "msg": "还没填接口地址和模型名"})
    got = kbgen.call_model(cfg, '只输出这个 JSON：{"chapters":[]}', timeout=30)
    if got is None:
        return JSONResponse({"ok": False, "msg": "连不上，或者返回的不是 JSON。检查地址要带 /v1，模型名要和接口一致"})
    return JSONResponse({"ok": True, "msg": "通了，模型已经能返回结构化内容"})


@app.get("/kb/card/{cid}", response_class=HTMLResponse)
def kb_card_edit(request: Request, cid: int):
    card = db.one("""SELECT c.*, u.bid, u.id uid, n.title ntitle FROM kb_cards c
                     JOIN kb_units u ON u.id=c.uid
                     LEFT JOIN kb_nodes n ON n.id=c.nid WHERE c.id=?""", (cid,))
    if not card:
        return back("/kb")
    nodes = db.q("SELECT * FROM kb_nodes WHERE uid=? ORDER BY sort, id", (card["uid"],))
    card["color"] = KB_KCOLOR.get(card["kind"] or "", "#8a8a86")
    return tpl.TemplateResponse(request, "kb_card.html", ctx(
        request, "kb", card=card, nodes=nodes, kinds=KB_KINDS, tags=KB_TAGS,
        kbcolor=KB_KCOLOR))


@app.post("/kb/card/{cid}")
async def kb_card_save(request: Request, cid: int):
    form = await request.form()
    nid = int(form.get("nid") or 0)
    db.x("""UPDATE kb_cards SET nid=?, kind=?, title=?, body=?, tags=?, note=?, src=?,
            updated_at=? WHERE id=?""",
         (nid or None, form.get("kind") or "概念", (form.get("title") or "").strip(),
          form.get("body") or "", form.get("tags") or "", form.get("note") or "",
          form.get("src") or "", datetime.now().strftime("%Y-%m-%d %H:%M"), cid))
    card = db.one("SELECT uid FROM kb_cards WHERE id=?", (cid,)) or {"uid": 0}
    u = db.one("SELECT bid FROM kb_units WHERE id=?", (card["uid"],)) or {"bid": 0}
    return back(f"/kb?bid={u['bid']}&uid={card['uid']}")


@app.post("/kb/card/{cid}/delete")
def kb_card_delete(cid: int):
    card = db.one("SELECT uid FROM kb_cards WHERE id=?", (cid,)) or {"uid": 0}
    u = db.one("SELECT bid FROM kb_units WHERE id=?", (card["uid"],)) or {"bid": 0}
    db.x("DELETE FROM kb_cards WHERE id=?", (cid,))
    return back(f"/kb?bid={u['bid']}&uid={card['uid']}")


@app.post("/kb/unit/{uid}/delete")
def kb_unit_delete(uid: int):
    u = db.one("SELECT bid FROM kb_units WHERE id=?", (uid,)) or {"bid": 0}
    db.x("DELETE FROM kb_units WHERE id=?", (uid,))
    return back(f"/kb?bid={u['bid']}")


@app.post("/kb/node/{nid}/delete")
def kb_node_delete(nid: int):
    r = db.one("""SELECT u.bid, n.uid FROM kb_nodes n JOIN kb_units u ON u.id=n.uid WHERE n.id=?""", (nid,))
    db.x("DELETE FROM kb_nodes WHERE id=?", (nid,))
    if not r:
        return back("/kb")
    return back(f"/kb?bid={r['bid']}&uid={r['uid']}")


@app.post("/kb/point/{pid}/delete")
def kb_point_delete(pid: int):
    r = db.one("""SELECT u.bid, n.uid, n.id nid FROM kb_points p
                  JOIN kb_nodes n ON n.id=p.nid JOIN kb_units u ON u.id=n.uid WHERE p.id=?""", (pid,))
    db.x("DELETE FROM kb_points WHERE id=?", (pid,))
    if not r:
        return back("/kb")
    return back(f"/kb?bid={r['bid']}&uid={r['uid']}&nid={r['nid']}")


# ---------------------------------------------------------------- 题库
Q_KINDS = ["单选题", "多选题", "填空题", "判断题", "解答题"]


def _qload(rows):
    for r in rows:
        try:
            r["opts"] = json.loads(r["opts"] or "[]")
        except Exception:
            r["opts"] = []
    return rows


@app.get("/qbank", response_class=HTMLResponse)
def qbank_list(request: Request, q: str = "", kind: str = "", diff: int = 0, kp: str = ""):
    q, kind, kp = (q or "").strip(), (kind or "").strip(), (kp or "").strip()
    where, args = ["1=1"], []
    if q:
        where.append("(stem LIKE ? OR answer LIKE ? OR kps LIKE ?)")
        args += ["%{0}%".format(q)] * 3
    if kind:
        where.append("kind=?")
        args.append(kind)
    if diff:
        where.append("difficulty=?")
        args.append(diff)
    if kp:
        where.append("kps LIKE ?")
        args.append("%" + kp + "%")
    rows = _qload(db.q("SELECT * FROM qbank WHERE " + " AND ".join(where) + " ORDER BY id DESC", tuple(args)))
    allq = db.q("SELECT kind, difficulty, kps FROM qbank")
    stat = {
        "total": len(allq),
        "kinds": {k: len([a for a in allq if a["kind"] == k]) for k in Q_KINDS},
        "kps": sorted({a["kps"] for a in allq if a["kps"]}),
    }
    used = {r["qid"]: r["n"] for r in db.q(
        "SELECT qid, COUNT(*) n FROM paper_q GROUP BY qid")}
    for r in rows:
        r["papers"] = used.get(r["id"], 0)
    return tpl.TemplateResponse(request, "qbank.html", ctx(
        request, "qbank", rows=rows, stat=stat, q=q, kind=kind, diff=diff, kp=kp,
        kinds=Q_KINDS))


@app.get("/qbank/new", response_class=HTMLResponse)
def qbank_new_form(request: Request):
    return tpl.TemplateResponse(request, "q_edit.html", ctx(
        request, "qbank", item=None, kinds=Q_KINDS))


@app.get("/qbank/{qid}", response_class=HTMLResponse)
def qbank_edit_form(request: Request, qid: int):
    item = db.one("SELECT * FROM qbank WHERE id=?", (qid,))
    if not item:
        return back("/qbank")
    _qload([item])
    return tpl.TemplateResponse(request, "q_edit.html", ctx(
        request, "qbank", item=item, kinds=Q_KINDS))


@app.post("/qbank/save")
async def qbank_save(request: Request):
    form = await request.form()
    qid = int(form.get("id") or 0)
    kind = form.get("kind") or "单选题"
    opts = [str(form.get(f"o{i}") or "").strip() for i in range(1, 5)]
    opts = [o for o in opts if o]
    vals = (form.get("subject") or "数学", kind, (form.get("stem") or "").strip(),
            json.dumps(opts, ensure_ascii=False), (form.get("answer") or "").strip(),
            (form.get("analysis") or "").strip(), int(form.get("difficulty") or 3),
            (form.get("kps") or "").strip(), (form.get("tags") or "").strip(),
            (form.get("source") or "").strip())
    if not vals[2]:
        return back("/qbank")
    if qid:
        db.x("""UPDATE qbank SET subject=?, kind=?, stem=?, opts=?, answer=?, analysis=?,
                       difficulty=?, kps=?, tags=?, source=? WHERE id=?""", vals + (qid,))
        return back(f"/qbank/{qid}")
    nid_ = db.x("""INSERT INTO qbank(subject, kind, stem, opts, answer, analysis, difficulty,
                                    kps, tags, source, created_at)
                   VALUES(?,?,?,?,?,?,?,?,?,?,?)""",
                vals + (datetime.now().strftime("%Y-%m-%d %H:%M"),))
    return back("/qbank")


@app.post("/qbank/{qid}/delete")
def qbank_delete(qid: int):
    db.x("DELETE FROM qbank WHERE id=?", (qid,))
    return back("/qbank")


# ---------------------------------------------------------------- 组题（卷子）
@app.get("/papers", response_class=HTMLResponse)
def papers_list(request: Request, view: str = ""):
    c = ctx(request, "papers")
    rows = db.q("""SELECT p.*, cl.name cname,
                     (SELECT COUNT(*) FROM paper_q x WHERE x.pid=p.id) nq,
                     (SELECT IFNULL(SUM(score),0) FROM paper_q x WHERE x.pid=p.id) sumsc,
                     (SELECT COUNT(*) FROM paper_sub s WHERE s.pid=p.id AND s.graded=1) ngraded,
                     (SELECT IFNULL(AVG(score),0) FROM paper_sub s WHERE s.pid=p.id AND s.graded=1) avgsc
                   FROM papers p LEFT JOIN classes cl ON cl.id=p.cid
                   ORDER BY p.id DESC""")
    return tpl.TemplateResponse(request, "papers.html", ctx(
        request, "grade" if view == "grade" else "papers", rows=rows, view=view))


@app.post("/papers/new")
def papers_new(title: str = Form(...), subject: str = Form(""), cid: int = Form(0),
               note: str = Form(""), full: str = Form("100")):
    try:
        fullf = float(full)
    except ValueError:
        fullf = 100.0
    pid = db.x("INSERT INTO papers(title, subject, cid, note, full, created_at) VALUES(?,?,?,?,?,?)",
               (title.strip(), subject, cid or None, note, fullf,
                datetime.now().strftime("%Y-%m-%d %H:%M")))
    return back(f"/papers/{pid}")


@app.get("/papers/{pid}", response_class=HTMLResponse)
def paper_edit(request: Request, pid: int, q: str = "", kind: str = ""):
    p = db.one("""SELECT p.*, cl.name cname FROM papers p LEFT JOIN classes cl ON cl.id=p.cid
                  WHERE p.id=?""", (pid,))
    if not p:
        return back("/papers")
    picked = _qload(db.q("""SELECT q.*, pq.id pqid, pq.no, pq.score
                            FROM paper_q pq JOIN qbank q ON q.id=pq.qid
                            WHERE pq.pid=? ORDER BY pq.no, pq.id""", (pid,)))
    picked_ids = {r["id"] for r in picked}
    where, args = ["1=1"], []
    if q:
        where.append("(stem LIKE ? OR kps LIKE ?)")
        args += ["%" + q + "%"] * 2
    if kind:
        where.append("kind=?")
        args.append(kind)
    pool = _qload(db.q("SELECT * FROM qbank WHERE " + " AND ".join(where) + " ORDER BY id DESC",
                       tuple(args)))
    pool = [r for r in pool if r["id"] not in picked_ids][:80]
    tot = sum(float(r["score"] or 0) for r in picked)
    return tpl.TemplateResponse(request, "paper.html", ctx(
        request, "papers", p=p, picked=picked, pool=pool, tot=tot, q=q, kind=kind,
        kinds=Q_KINDS))


@app.post("/papers/{pid}/add")
async def paper_add(request: Request, pid: int):
    form = await request.form()
    qids = [int(v) for v in form.getlist("qids") if str(v).isdigit()]
    if not qids:
        return back(f"/papers/{pid}")
    base = db.one("SELECT IFNULL(MAX(no),0) n FROM paper_q WHERE pid=?", (pid,))["n"] or 0
    for i, qid in enumerate(qids, start=1):
        try:
            db.x("INSERT INTO paper_q(pid, qid, no, score) VALUES(?,?,?,?)",
                 (pid, qid, base + i, 5))
        except Exception:
            pass
    return back(f"/papers/{pid}")


@app.post("/papers/{pid}/q/{pqid}/score")
def paper_score(pid: int, pqid: int, score: str = Form("5")):
    try:
        v = float(score)
    except ValueError:
        v = 5.0
    db.x("UPDATE paper_q SET score=? WHERE id=? AND pid=?", (v, pqid, pid))
    return back(f"/papers/{pid}")


@app.post("/papers/{pid}/q/{pqid}/delete")
def paper_qdel(pid: int, pqid: int):
    db.x("DELETE FROM paper_q WHERE id=? AND pid=?", (pqid, pid))
    return back(f"/papers/{pid}")


@app.post("/papers/{pid}/delete")
def paper_del(pid: int):
    db.x("DELETE FROM papers WHERE id=?", (pid,))
    return back("/papers")


# ---------------------------------------------------------------- 在线批改
@app.get("/grade")
def grade_home(pid: int = 0, cid: int = 0):
    """批改入口：直接打开最近的一份卷子；没卷子就回组题页。"""
    if not pid:
        row = db.one("SELECT id FROM papers ORDER BY id DESC LIMIT 1")
        if not row:
            return back("/papers")
        pid = row["id"]
    return RedirectResponse(f"/papers/{pid}/grade" + (f"?cid={cid}" if cid else ""), status_code=302)


SDIR = os.path.join(ROOT, "data", "scans")          # 拍照/扫描的原图
os.makedirs(SDIR, exist_ok=True)


@app.get("/papers/{pid}/grade", response_class=HTMLResponse)
def paper_grade(request: Request, pid: int, cid: int = 0):
    p = db.one("""SELECT p.*, cl.name cname FROM papers p LEFT JOIN classes cl ON cl.id=p.cid
                  WHERE p.id=?""", (pid,))
    if not p:
        return back("/papers")
    qs = db.q("""SELECT pq.id pqid, pq.no, pq.score, pq.qid, q.stem, q.answer, q.kind
                 FROM paper_q pq JOIN qbank q ON q.id=pq.qid WHERE pq.pid=? ORDER BY pq.no, pq.id""", (pid,))
    cid = cid or p["cid"] or ctx(request, "papers")["cid"]
    studs = db.q("SELECT id, no, name FROM students WHERE cid=? ORDER BY no", (cid,))
    subs = {r["sid"]: r for r in db.q("SELECT * FROM paper_sub WHERE pid=?", (pid,))}
    grid = []
    for s in studs:
        sub = subs.get(s["id"])
        raw = {}
        if sub and sub["ans"]:
            try:
                raw = json.loads(sub["ans"])
            except Exception:
                raw = {}
        got = {}
        for q in qs:
            v = raw.get(str(q["qid"]))
            if v is None:
                continue
            v = float(v)
            # 老数据只存 1/0，按“满分 / 零分”换算
            got[str(q["pqid"])] = v * float(q["score"] or 0) if v in (0.0, 1.0) else v
        grid.append({"s": s, "got": got,
                     "score": float(sub["score"]) if (sub and sub["score"] is not None)
                              else (round(sum(got.values()), 1) if got else None),
                     "graded": bool(sub and sub["graded"])})

    # 按题型分组，表头一行题型 + 一行题号 + 一行标准答案/分值
    order = ["单选题", "判断题", "填空题", "计算题", "解答题", "应用题", "作文题", "其他"]
    groups, seen = [], {}
    for q in qs:
        kind = (q["kind"] or "其他").strip()
        if kind not in seen:
            seen[kind] = {"kind": kind, "qs": []}
            groups.append(seen[kind])
        seen[kind]["qs"].append(q)
    groups.sort(key=lambda g: order.index(g["kind"]) if g["kind"] in order else 99)

    qstat = {}
    for q in qs:
        vals = [g["got"].get(str(q["pqid"])) for g in grid]
        done = [v for v in vals if v is not None]
        full_q = float(q["score"] or 0)
        qstat[q["pqid"]] = {
            "done": len(done),
            "right": sum(1 for v in done if full_q and abs(v - full_q) < 1e-6),
            "rate": (round(sum(1 for v in done if full_q and abs(v - full_q) < 1e-6) * 100 / len(done))
                     if done else None)}

    full = sum(float(q["score"] or 0) for q in qs)
    graded_n = sum(1 for g in grid if g["graded"])
    scores = [g["score"] for g in grid if g["score"] is not None]
    avg = round(sum(scores) / len(scores), 1) if scores else None

    # 左边一列：所有卷子 + 每份的批改进度
    rail = db.q("""SELECT p.id, p.title, p.subject, p.full, p.created_at, cl.name cname, p.cid,
                     (SELECT COUNT(*) FROM paper_q x WHERE x.pid=p.id) nq,
                     (SELECT COUNT(*) FROM paper_sub s WHERE s.pid=p.id AND s.graded=1) ng,
                     (SELECT COUNT(*) FROM students st WHERE st.cid=p.cid) nstu
                   FROM papers p LEFT JOIN classes cl ON cl.id=p.cid ORDER BY p.id DESC""")
    for r in rail:
        r["todo"] = max(0, int(r["nstu"] or 0) - int(r["ng"] or 0))

    scans = []
    sdir = os.path.join(SDIR, str(pid))
    if os.path.isdir(sdir):
        scans = sorted(os.listdir(sdir))

    # 这次的分已经导入过成绩没有
    imported = db.one("SELECT id FROM exams WHERE cid=? AND name=? AND full=?",
                      (cid, p["title"], full))
    return tpl.TemplateResponse(request, "grade.html", ctx(
        request, "grade", p=p, qs=qs, groups=groups, grid=grid, qstat=qstat, full=full,
        cid=cid, avg=avg, graded_n=graded_n, nstu=len(studs), rail=rail, scans=scans,
        imported=imported))


@app.post("/papers/{pid}/grade/num")
async def paper_grade_num(request: Request, pid: int):
    """逐题打分（0 ~ 该题满分），总分自动累加。"""
    form = await request.form()
    p = db.one("SELECT * FROM papers WHERE id=?", (pid,))
    if not p:
        return back("/papers")
    qs = db.q("SELECT pq.id pqid, pq.qid, pq.score FROM paper_q pq WHERE pq.pid=?", (pid,))
    studs = db.q("SELECT id FROM students WHERE cid=?", (p["cid"] or 0,))
    now = datetime.now().strftime("%Y-%m-%d %H:%M")
    with db.connect() as conn:
        for s in studs:
            got, touched = {}, False
            for q in qs:
                key = f"s{s['id']}q{q['pqid']}"
                if key not in form:
                    continue
                touched = True
                txt = str(form.get(key) or "").strip()
                if txt == "":
                    continue
                try:
                    v = float(txt)
                except ValueError:
                    continue
                v = max(0.0, min(float(q["score"] or 0), v))
                got[str(q["qid"])] = v
            if not touched:
                continue
            conn.execute("""INSERT INTO paper_sub(pid, sid, ans, score, graded, at)
                            VALUES(?,?,?,?,1,?)
                            ON CONFLICT(pid, sid) DO UPDATE SET
                              ans=excluded.ans, score=excluded.score, graded=1, at=excluded.at""",
                         (pid, s["id"], json.dumps(got), round(sum(got.values()), 1), now))
        conn.commit()
    return back(f"/papers/{pid}/grade")


@app.post("/papers/{pid}/scan")
async def paper_scan(pid: int, f: UploadFile = File(...)):
    """拍照 / 扫描件入库，页面上能对照着批。"""
    p = db.one("SELECT id FROM papers WHERE id=?", (pid,))
    if not p:
        return {"ok": False, "msg": "没有这份卷子"}
    head = f.file.read(12) or b""
    f.file.seek(0)
    ext = ".png" if head[:8] == b"\x89PNG\r\n\x1a\n" else ".jpg"
    if head[:4] == b"%PDF":
        ext = ".pdf"
    d = os.path.join(SDIR, str(pid))
    os.makedirs(d, exist_ok=True)
    name = datetime.now().strftime("%Y%m%d%H%M%S%f") + ext
    with open(os.path.join(d, name), "wb") as fh:
        shutil.copyfileobj(f.file, fh)
    return {"ok": True, "name": name, "list": sorted(os.listdir(d))}


@app.post("/papers/{pid}/scan/del")
def paper_scan_del(pid: int, name: str = Form(...)):
    d = os.path.join(SDIR, str(pid))
    tgt = os.path.join(d, os.path.basename(name))
    try:
        os.remove(tgt)
    except OSError:
        pass
    return {"ok": True, "list": sorted(os.listdir(d)) if os.path.isdir(d) else []}


@app.get("/scan-img/{pid}/{name}")
def scan_img(pid: int, name: str):
    fp = os.path.join(SDIR, str(pid), os.path.basename(name))
    if not os.path.exists(fp):
        return back("/papers")
    return FileResponse(fp)


@app.post("/papers/{pid}/to-exam")
def paper_to_exam(pid: int):
    """批完一键导入成绩：按这份卷建一次考试，把分数写进 scores。"""
    p = db.one("SELECT * FROM papers WHERE id=?", (pid,))
    if not p:
        return back("/papers")
    cid = p["cid"] or 0
    full = db.one("SELECT IFNULL(SUM(score),0) s FROM paper_q WHERE pid=?", (pid,))["s"] or 100
    name = p["title"]
    ex = db.one("SELECT id FROM exams WHERE cid=? AND name=?", (cid, name))
    if ex:
        eid = ex["id"]
        db.x("UPDATE exams SET full=?, date=?, subject=?, kind=? WHERE id=?",
             (full, today_str(), p["subject"] or "", "小测", eid))
    else:
        eid = db.x("INSERT INTO exams(cid, name, subject, date, full, kind) VALUES(?,?,?,?,?,?)",
                   (cid, name, p["subject"] or "", today_str(), full, "小测"))
    n = 0
    for r in db.q("SELECT sid, score FROM paper_sub WHERE pid=? AND graded=1", (pid,)):
        if r["score"] is None:
            continue
        db.x("""INSERT INTO scores(exam_id, sid, score) VALUES(?,?,?)
                ON CONFLICT(exam_id, sid) DO UPDATE SET score=excluded.score""",
             (eid, r["sid"], float(r["score"])))
        n += 1
    return back(f"/papers/{pid}/grade?imported={n}")


@app.post("/papers/{pid}/grade")
async def paper_grade_save(request: Request, pid: int):
    form = await request.form()
    p = db.one("SELECT * FROM papers WHERE id=?", (pid,))
    if not p:
        return back("/papers")
    qs = db.q("SELECT qid, score FROM paper_q WHERE pid=?", (pid,))
    cid = p["cid"] or 0
    studs = db.q("SELECT id FROM students WHERE cid=?", (cid,))
    now = datetime.now().strftime("%Y-%m-%d %H:%M")
    with db.connect() as conn:
        for s in studs:
            marks, sc, any_ = {}, 0.0, False
            for q in qs:
                key = f"m_{s['id']}_{q['qid']}"
                if key not in form:
                    continue
                any_ = True
                v = 1 if str(form.get(key)) in ("1", "on", "true") else 0
                marks[str(q["qid"])] = v
                sc += float(q["score"] or 0) * v
            if not any_:
                continue
            conn.execute("""INSERT INTO paper_sub(pid, sid, ans, score, graded, at)
                            VALUES(?,?,?,?,1,?)
                            ON CONFLICT(pid, sid) DO UPDATE SET
                              ans=excluded.ans, score=excluded.score, graded=1, at=excluded.at""",
                         (pid, s["id"], json.dumps(marks), sc, now))
        conn.commit()
    return back(f"/papers/{pid}/grade")


# ---------------------------------------------------------------- 错题集
@app.get("/wbank", response_class=HTMLResponse)
def wbank(request: Request, tab: str = "stu", sid: int = 0, pid: int = 0):
    c = ctx(request, "wbank")
    cid = c["cid"]
    papers = db.q("SELECT * FROM papers WHERE cid=? OR cid IS NULL ORDER BY id DESC", (cid,))
    studs = db.q("SELECT id, no, name FROM students WHERE cid=? ORDER BY no", (cid,))
    if not sid and studs:
        sid = studs[0]["id"]
    rows = db.q("""SELECT s.*, p.title ptitle, p.id pid FROM paper_sub s
                   JOIN papers p ON p.id=s.pid
                   WHERE s.graded=1 AND p.cid=? ORDER BY s.at DESC""", (cid,))
    qmap = {r["id"]: r for r in _qload(db.q("SELECT * FROM qbank"))}
    pqset = {}
    for r in db.q("""SELECT pq.pid, pq.qid, pq.score, pq.no FROM paper_q pq
                     JOIN papers p ON p.id=pq.pid WHERE p.cid=?""", (cid,)):
        pqset[(r["pid"], r["qid"])] = r

    # 按学生：他所有卷子里的错题
    stu_rows = []
    for r in rows:
        try:
            marks = json.loads(r["ans"] or "{}")
        except Exception:
            marks = {}
        for qid_s, v in marks.items():
            if int(v) == 0:
                q = qmap.get(int(qid_s))
                if not q:
                    continue
                pq = pqset.get((r["pid"], int(qid_s)), {})
                stu_rows.append({"sid": r["sid"], "pid": r["pid"], "ptitle": r["ptitle"],
                                 "at": r["at"], "score": r["score"], "q": q,
                                 "qscore": pq.get("score"), "no": pq.get("no")})
    by_stu = {s["id"]: [] for s in studs}
    cnt_stu = {}
    for r in stu_rows:
        by_stu.setdefault(r["sid"], []).append(r)
        cnt_stu[r["sid"]] = cnt_stu.get(r["sid"], 0) + 1

    # 按题：谁错了
    by_q, cnt_q = {}, {}
    for r in rows:
        try:
            marks = json.loads(r["ans"] or "{}")
        except Exception:
            marks = {}
        for qid_s, v in marks.items():
            if int(v) == 0:
                by_q.setdefault(int(qid_s), []).append({"sid": r["sid"], "pid": r["pid"],
                                                        "ptitle": r["ptitle"], "at": r["at"]})
                cnt_q[int(qid_s)] = cnt_q.get(int(qid_s), 0) + 1
    qlist = sorted([qmap[k] for k in by_q if k in qmap], key=lambda q: -cnt_q.get(q["id"], 0))

    # 默认停在第一个有错题的学生，避免一进来就是空白
    if not by_stu.get(sid):
        cand = [s["id"] for s in studs if by_stu.get(s["id"])]
        if cand:
            sid = cand[0]

    return tpl.TemplateResponse(request, "wbank.html", ctx(
        request, "wbank", tab=tab, sid=sid, pid=pid, papers=papers, studs=studs,
        by_stu=by_stu, cnt_stu=cnt_stu, by_q=by_q, cnt_q=cnt_q, qlist=qlist,
        sname={s["id"]: s["name"] for s in studs}, total=len(stu_rows)))


# ---------------------------------------------------------------- 资料库
FDIR = os.path.join(ROOT, "data", "files")
F_KINDS = ["文档", "课件", "试卷", "图片", "表格", "视频", "其他"]


def _fsize(n):
    n = int(n or 0)
    if n < 1024:
        return "%d B" % n
    if n < 1048576:
        return "%.1f KB" % (n / 1024.0)
    if n < 1073741824:
        return "%.1f MB" % (n / 1048576.0)
    return "%.2f GB" % (n / 1073741824.0)


@app.get("/files", response_class=HTMLResponse)
def files_page(request: Request, q: str = "", kind: str = ""):
    q, kind = (q or "").strip(), (kind or "").strip()
    where, args = ["1=1"], []
    if q:
        where.append("(title LIKE ? OR note LIKE ?)")
        args += ["%" + q + "%"] * 2
    if kind:
        where.append("kind=?")
        args.append(kind)
    rows = db.q("SELECT * FROM files WHERE " + " AND ".join(where) + " ORDER BY id DESC",
                tuple(args))
    for r in rows:
        r["sz"] = _fsize(r["size"])
        r["ext"] = (os.path.splitext(r["path"] or "")[1].lstrip(".") or "").upper()
        r["gone"] = not os.path.exists(os.path.join(FDIR, r["path"] or ""))
    stat = {r["kind"]: r["n"] for r in db.q("SELECT kind, COUNT(*) n FROM files GROUP BY kind")}
    return tpl.TemplateResponse(request, "files.html", ctx(
        request, "files", rows=rows, q=q, kind=kind, kinds=F_KINDS, stat=stat,
        total=sum(stat.values()),
        allsize=_fsize(sum(int(r["size"] or 0) for r in db.q("SELECT size FROM files")))))


@app.post("/files/upload")
async def files_upload(f: UploadFile = File(...), title: str = Form(""), kind: str = Form("文档"),
                       note: str = Form("")):
    raw = (f.filename or "").replace("\\", "/").split("/")[-1].strip()
    if not raw:
        return back("/files")
    os.makedirs(FDIR, exist_ok=True)
    save = datetime.now().strftime("%Y%m%d%H%M%S") + "_" + raw
    dst = os.path.join(FDIR, save)
    with open(dst, "wb") as fh:
        shutil.copyfileobj(f.file, fh)
    db.x("""INSERT INTO files(title, kind, path, size, mime, note, created_at)
            VALUES(?,?,?,?,?,?,?)""",
         (title.strip() or os.path.splitext(raw)[0], kind or "文档", save,
          os.path.getsize(dst), f.content_type or "", note,
          datetime.now().strftime("%Y-%m-%d %H:%M")))
    return back("/files")


@app.get("/files/{fid}/down")
def files_down(fid: int):
    r = db.one("SELECT * FROM files WHERE id=?", (fid,))
    if not r:
        return back("/files")
    dst = os.path.join(FDIR, r["path"] or "")
    if not os.path.exists(dst):
        return back("/files")
    ext = os.path.splitext(r["path"])[1]
    return FileResponse(dst, filename=(r["title"] or "file") + ext,
                        media_type=r["mime"] or "application/octet-stream")


@app.post("/files/{fid}/delete")
def files_delete(fid: int):
    r = db.one("SELECT path FROM files WHERE id=?", (fid,))
    if r:
        p = os.path.join(FDIR, r["path"] or "")
        if os.path.exists(p):
            try:
                os.remove(p)
            except OSError:
                pass
        db.x("DELETE FROM files WHERE id=?", (fid,))
    return back("/files")


# ---------------------------------------------------------------- Excel 导入
TPLS = {
    "students": ["姓名", "学号", "班级", "性别", "生日"],
    "qbank": ["题型", "题干", "选项A", "选项B", "选项C", "选项D", "答案", "解析", "难度",
              "知识点", "标签", "来源"],
    "scores": ["考试名称", "班级", "姓名", "分数", "满分", "考试日期"],
}
TPL_DEMO = {
    "students": ["李小明", "21", "高一(3)班", "男", "2008-03-12"],
    "qbank": ["单选题", "下列长度的三条线段能组成三角形的是（　　）", "3、4、5", "1、2、3",
              "2、2、6", "5、5、5", "ABD", "两边之和大于第三边", "2", "三角形的边",
              "重点", "教材例题改编"],
    "scores": ["期中考试", "高一(3)班", "李小明", "92", "100", "2026-11-06"],
}
TPLS_DESC = {
    "students": "名单 · 姓名必填；班级留空就导进当前班，学号留空自动往后排",
    "qbank": "题库 · 题干必填；选项 A–D 可空（填空、解答题不用填），难度 1–5",
    "scores": "成绩 · 考试名称 + 姓名 + 分数必填；同一场考试重复导会覆盖旧分",
}


def _read_xlsx(content: bytes):
    from openpyxl import load_workbook
    wb = load_workbook(io.BytesIO(content), data_only=True)
    ws = wb[wb.sheetnames[0]]
    out = []
    for r in ws.iter_rows(values_only=True):
        cells = ["" if c is None else str(c).strip() for c in r]
        if any(cells):
            out.append(cells)
    return out


def _col(head, row, *names):
    for n in names:
        for i, h in enumerate(head):
            if h.replace(" ", "") == n:
                return row[i] if i < len(row) else ""
    return ""


@app.get("/import", response_class=HTMLResponse)
def import_page(request: Request, type: str = "students", ok: int = 0, skip: int = 0,
                err: int = 0):
    counts = {
        "students": db.one("SELECT COUNT(*) c FROM students")["c"],
        "qbank": db.one("SELECT COUNT(*) c FROM qbank")["c"],
        "scores": db.one("SELECT COUNT(*) c FROM scores")["c"],
    }
    return tpl.TemplateResponse(request, "import.html", ctx(
        request, "import", type=type, ok=ok, skip=skip, err=err, tpls=TPLS,
        tdesc=TPLS_DESC, counts=counts))


@app.get("/import/tpl/{kind}")
def import_tpl(kind: str):
    if kind not in TPLS:
        return back("/import")
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    wb = Workbook()
    ws = wb.active
    ws.title = "sheet1"
    ws.append(TPLS[kind])
    ws.append(TPL_DEMO[kind])
    for c in ws[1]:
        c.font = Font(bold=True, color="FFFFFF")
        c.fill = PatternFill("solid", fgColor="2F6F62")
        c.alignment = Alignment(horizontal="center")
    for i, h in enumerate(TPLS[kind], start=1):
        ws.column_dimensions[chr(64 + i)].width = max(12, min(46, len(h) * 3 + 10))
    ws.freeze_panes = "A2"
    bio = io.BytesIO()
    wb.save(bio)
    bio.seek(0)
    name = {"students": "导入模板-学生名单", "qbank": "导入模板-题库",
            "scores": "导入模板-成绩"}[kind] + ".xlsx"
    return StreamingResponse(
        bio, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename*=UTF-8''%s" % quote(name)})


@app.post("/import/{kind}")
async def do_import(kind: str, f: UploadFile = File(...), cid: int = Form(0)):
    if kind not in TPLS:
        return back("/import")
    content = await f.read()
    try:
        rows = _read_xlsx(content) if content else []
    except Exception:
        rows = []
    if len(rows) < 2:
        return RedirectResponse("/import?type=%s&err=1" % kind, status_code=303)
    head, body = rows[0], rows[1:]
    ok = skip = err = 0
    subj = db.get_settings().get("subject") or "数学"
    if kind == "students":
        cmap = {c["name"]: c["id"] for c in db.q("SELECT id, name FROM classes")}
        for row in body:
            nm = _col(head, row, "姓名", "学生姓名", "名字")
            if not nm:
                err += 1
                continue
            tcid = cmap.get(_col(head, row, "班级")) or cid
            if not tcid or not db.one("SELECT id FROM classes WHERE id=?", (tcid,)):
                err += 1
                continue
            if db.one("SELECT id FROM students WHERE cid=? AND name=?", (tcid, nm)):
                skip += 1
                continue
            no = _col(head, row, "学号", "编号")
            try:
                no = int(float(no)) if no else 0
            except ValueError:
                no = 0
            if not no:
                no = db.one("SELECT IFNULL(MAX(no),0) n FROM students WHERE cid=?",
                            (tcid,))["n"] + 1
            db.x("INSERT INTO students(cid, no, name, gender, birthday) VALUES(?,?,?,?,?)",
                 (tcid, no, nm, _col(head, row, "性别") or "男",
                  _col(head, row, "生日", "出生日期")))
            ok += 1
    elif kind == "qbank":
        for row in body:
            stem = _col(head, row, "题干", "题目")
            if not stem:
                err += 1
                continue
            opts = [o for o in [_col(head, row, "选项" + x) for x in "ABCD"] if o]
            try:
                d = int(float(_col(head, row, "难度") or 3))
            except ValueError:
                d = 3
            db.x("""INSERT INTO qbank(subject, kind, stem, opts, answer, analysis, difficulty,
                                      kps, tags, source, created_at)
                    VALUES(?,?,?,?,?,?,?,?,?,?,?)""",
                 (subj, _col(head, row, "题型") or "单选题", stem,
                  json.dumps(opts, ensure_ascii=False), _col(head, row, "答案"),
                  _col(head, row, "解析"), min(5, max(1, d)), _col(head, row, "知识点"),
                  _col(head, row, "标签"), _col(head, row, "来源", "出处"),
                  datetime.now().strftime("%Y-%m-%d %H:%M")))
            ok += 1
    elif kind == "scores":
        cmap = {c["name"]: c["id"] for c in db.q("SELECT id, name FROM classes")}
        for row in body:
            ename = _col(head, row, "考试名称", "考试")
            nm = _col(head, row, "姓名", "学生姓名")
            scs = _col(head, row, "分数", "成绩")
            tcid = cmap.get(_col(head, row, "班级")) or cid
            if not (ename and nm) or not tcid:
                err += 1
                continue
            stu = db.one("SELECT id FROM students WHERE cid=? AND name=?", (tcid, nm))
            if not stu:
                err += 1
                continue
            try:
                v = float(scs)
            except ValueError:
                err += 1
                continue
            ex = db.one("SELECT id FROM exams WHERE cid=? AND name=?", (tcid, ename))
            if ex:
                eid = ex["id"]
            else:
                try:
                    fullf = float(_col(head, row, "满分") or 100)
                except ValueError:
                    fullf = 100.0
                eid = db.x("""INSERT INTO exams(cid, name, subject, date, full, kind)
                              VALUES(?,?,?,?,?,'平时测验')""",
                           (tcid, ename, subj,
                            _col(head, row, "考试日期") or date.today().isoformat(), fullf))
            db.x("""INSERT INTO scores(exam_id, sid, score) VALUES(?,?,?)
                    ON CONFLICT(exam_id, sid) DO UPDATE SET score=excluded.score""",
                 (eid, stu["id"], v))
            ok += 1
    return RedirectResponse("/import?type=%s&ok=%d&skip=%d&err=%d" % (kind, ok, skip, err),
                            status_code=303)
