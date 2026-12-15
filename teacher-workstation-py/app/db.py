"""SQLite 访问层：建表、查询助手、示例数据。"""
from __future__ import annotations

import json
import os
import sqlite3
from datetime import date, datetime, time, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT, "data")
DB_PATH = os.path.join(DATA_DIR, "workstation.db")

SCHEMA = """
CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT);

CREATE TABLE IF NOT EXISTS classes(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, grade TEXT, term TEXT, is_hr INTEGER DEFAULT 0,
  note TEXT, sort INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS students(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cid INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  no INTEGER, name TEXT NOT NULL, gender TEXT DEFAULT '男',
  role TEXT, tags TEXT, phone TEXT, note TEXT, birthday TEXT
);

CREATE TABLE IF NOT EXISTS tt(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cid INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  day INTEGER NOT NULL, period INTEGER NOT NULL,
  subject TEXT, room TEXT, note TEXT,
  UNIQUE(cid, day, period)
);

CREATE TABLE IF NOT EXISTS units(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cid INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  subject TEXT, title TEXT NOT NULL, hours INTEGER DEFAULT 1,
  done INTEGER DEFAULT 0, week INTEGER, note TEXT
);

CREATE TABLE IF NOT EXISTS homework(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cid INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  subject TEXT, title TEXT NOT NULL, kind TEXT DEFAULT '作业',
  date TEXT, due TEXT, note TEXT, checked INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS exams(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cid INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  name TEXT NOT NULL, subject TEXT, date TEXT, full REAL DEFAULT 100,
  kind TEXT DEFAULT '平时测验'
);

CREATE TABLE IF NOT EXISTS scores(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exam_id INTEGER NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  sid INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  score REAL,
  UNIQUE(exam_id, sid)
);

CREATE TABLE IF NOT EXISTS preps(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cid INTEGER, subject TEXT, title TEXT NOT NULL, date TEXT, kind TEXT,
  goal TEXT, created_at TEXT, status TEXT DEFAULT '草稿', pno INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS hw_st(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hid INTEGER NOT NULL REFERENCES homework(id) ON DELETE CASCADE,
  sid INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  st TEXT NOT NULL DEFAULT '未交',
  UNIQUE(hid, sid)
);

CREATE TABLE IF NOT EXISTS prep_steps(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  prep_id INTEGER NOT NULL REFERENCES preps(id) ON DELETE CASCADE,
  name TEXT, minutes INTEGER DEFAULT 5, content TEXT, sort INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS duty(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cid INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  day INTEGER NOT NULL, task TEXT, people TEXT, sort INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS att(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cid INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  d TEXT NOT NULL, sid INTEGER NOT NULL, status TEXT DEFAULT '出勤', note TEXT,
  UNIQUE(cid, d, sid)
);

CREATE TABLE IF NOT EXISTS cw(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cid INTEGER,
  title TEXT NOT NULL, sub TEXT DEFAULT '',
  scenes TEXT NOT NULL DEFAULT '[]',
  created_at TEXT, updated_at TEXT
);

CREATE TABLE IF NOT EXISTS seats(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cid INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  sid INTEGER NOT NULL,
  pos TEXT NOT NULL,
  UNIQUE(cid, sid),
  UNIQUE(cid, pos)
);

CREATE TABLE IF NOT EXISTS kb_books(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, subject TEXT, grade TEXT, term TEXT,
  sort INTEGER DEFAULT 0, note TEXT
);

CREATE TABLE IF NOT EXISTS kb_units(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bid INTEGER NOT NULL REFERENCES kb_books(id) ON DELETE CASCADE,
  no TEXT, title TEXT NOT NULL, hours INTEGER DEFAULT 0, goal TEXT,
  sort INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS kb_nodes(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  uid INTEGER NOT NULL REFERENCES kb_units(id) ON DELETE CASCADE,
  no TEXT, title TEXT NOT NULL, sort INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS kb_points(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nid INTEGER NOT NULL REFERENCES kb_nodes(id) ON DELETE CASCADE,
  title TEXT NOT NULL, tags TEXT, sort INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS kb_cards(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  uid INTEGER NOT NULL REFERENCES kb_units(id) ON DELETE CASCADE,
  nid INTEGER, kind TEXT DEFAULT '概念',
  title TEXT NOT NULL, body TEXT DEFAULT '', tags TEXT, src TEXT,
  created_at TEXT
);

CREATE TABLE IF NOT EXISTS qbank(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subject TEXT, kind TEXT DEFAULT '单选题',
  stem TEXT NOT NULL, opts TEXT, answer TEXT, analysis TEXT,
  difficulty INTEGER DEFAULT 3, kps TEXT, tags TEXT, source TEXT,
  created_at TEXT
);

CREATE TABLE IF NOT EXISTS papers(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL, subject TEXT, cid INTEGER, note TEXT,
  full REAL DEFAULT 100, created_at TEXT
);

CREATE TABLE IF NOT EXISTS paper_q(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pid INTEGER NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
  qid INTEGER NOT NULL REFERENCES qbank(id) ON DELETE CASCADE,
  no INTEGER, score REAL DEFAULT 5,
  UNIQUE(pid, qid)
);

CREATE TABLE IF NOT EXISTS paper_sub(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pid INTEGER NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
  sid INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  ans TEXT, score REAL, graded INTEGER DEFAULT 0, at TEXT,
  UNIQUE(pid, sid)
);

CREATE TABLE IF NOT EXISTS files(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL, kind TEXT DEFAULT '文档',
  path TEXT, size INTEGER, mime TEXT,
  uid INTEGER, nid INTEGER, note TEXT, created_at TEXT
);

CREATE TABLE IF NOT EXISTS praise(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sid INTEGER NOT NULL, cid INTEGER, d TEXT,
  n INTEGER DEFAULT 1, note TEXT,
  UNIQUE(sid, d)
);

CREATE TABLE IF NOT EXISTS points(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sid INTEGER NOT NULL, cid INTEGER,
  delta INTEGER NOT NULL DEFAULT 0,
  reason TEXT, tag TEXT,
  ts TEXT
);
CREATE INDEX IF NOT EXISTS ix_points_cid_ts ON points(cid, ts);

CREATE TABLE IF NOT EXISTS honor(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cid INTEGER, path TEXT NOT NULL,
  title TEXT, note TEXT, created_at TEXT
);

CREATE TABLE IF NOT EXISTS stu_log(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sid INTEGER NOT NULL,
  at TEXT, kind TEXT, text TEXT,
  created_at TEXT
);
"""

DEFAULT_SETTINGS = {
    "teacher": "张老师",
    "subject": "数学",
    "school": "",
    "term": "2026 秋季学期",
    "grade": "高一",
    "bell": "",
    "view": "student",
    "ai_base": "",
    "ai_key": "",
    "ai_model": "",
}


class _Conn(sqlite3.Connection):
    """with 结束时同时提交并关闭连接。"""

    def __exit__(self, exc_type, exc, tb):
        try:
            return super().__exit__(exc_type, exc, tb)
        finally:
            self.close()


def connect() -> sqlite3.Connection:
    os.makedirs(DATA_DIR, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=15, factory=_Conn)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    conn.execute("PRAGMA journal_mode=WAL")
    return conn


def q(sql: str, args: tuple = ()) -> list[dict]:
    with connect() as conn:
        return [dict(r) for r in conn.execute(sql, args).fetchall()]


def one(sql: str, args: tuple = ()) -> dict | None:
    rows = q(sql, args)
    return rows[0] if rows else None


def x(sql: str, args: tuple = ()) -> int:
    with connect() as conn:
        cur = conn.execute(sql, args)
        conn.commit()
        return cur.lastrowid or cur.rowcount


def get_settings() -> dict:
    s = dict(DEFAULT_SETTINGS)
    for row in q("SELECT k, v FROM settings"):
        s[row["k"]] = row["v"]
    return s


def set_settings(data: dict) -> None:
    with connect() as conn:
        for k, v in data.items():
            conn.execute(
                "INSERT INTO settings(k, v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v",
                (k, str(v)),
            )
        conn.commit()


def _migrate() -> None:
    """老库补列：students.birthday、preps.status/pno、知识库的收藏/要点/学习要求。"""
    for table, cols in (
        ("students", {"birthday": "TEXT", "family": "TEXT", "comment": "TEXT",
                      "study": "TEXT", "character": "TEXT"}),
        ("preps", {"status": "TEXT DEFAULT '草稿'", "pno": "INTEGER DEFAULT 0"}),
        ("kb_points", {"req": "TEXT DEFAULT '理解'", "sort2": "INTEGER DEFAULT 0"}),
        ("kb_cards", {"fav": "INTEGER DEFAULT 0", "note": "TEXT", "updated_at": "TEXT"}),
    ):
        have = {r["name"] for r in q(f"PRAGMA table_info({table})")}
        for name, decl in cols.items():
            if name not in have:
                try:
                    x(f"ALTER TABLE {table} ADD COLUMN {name} {decl}")
                except Exception:
                    pass


def init(seed_demo: bool = True) -> None:
    with connect() as conn:
        conn.executescript(SCHEMA)
        conn.commit()
    _migrate()
    if seed_demo and not one("SELECT id FROM classes LIMIT 1"):
        seed()
    if seed_demo and not one("SELECT id FROM cw LIMIT 1"):
        c = one("SELECT id FROM classes WHERE is_hr=1") or one("SELECT id FROM classes ORDER BY id LIMIT 1")
        if c:
            seed_cw(c["id"])
    if seed_demo and not one("SELECT id FROM kb_books LIMIT 1"):
        seed_kb()
    if seed_demo and not one("SELECT id FROM qbank LIMIT 1"):
        seed_qbank()
    if seed_demo and not one("SELECT id FROM points LIMIT 1"):
        seed_points()
    backfill_profiles()


POINT_REASONS = [
    ("回答正确", 2, "课堂"), ("主动发言", 1, "课堂"), ("作业优秀", 3, "作业"),
    ("帮助同学", 2, "品德"), ("值日认真", 2, "劳动"), ("进步明显", 3, "成长"),
    ("课堂违纪", -2, "纪律"), ("迟到", -1, "纪律"), ("未交作业", -3, "作业"),
]


def seed_points() -> None:
    """给示例班造一点积分流水，页面不至于空着。"""
    today = date.today()
    for c in q("SELECT id FROM classes ORDER BY id"):
        studs = q("SELECT id FROM students WHERE cid=? ORDER BY no", (c["id"],))
        for j, st in enumerate(studs):
            for i in range(3 + (j * 7) % 5):        # 每人 3~7 条
                reason, delta, tag = POINT_REASONS[(j * 5 + i * 3) % len(POINT_REASONS)]
                if delta < 0 and i % 3:              # 扣分只占三分之一
                    reason, delta, tag = POINT_REASONS[(i * 2 + j) % 6]
                d = (i * 2 + j) % 13
                ts = datetime.combine(today - timedelta(days=d),
                                      time(8 + (i * 2 + j) % 8, (j * 7 + i * 13) % 60))
                x("INSERT INTO points(sid, cid, delta, reason, tag, ts) VALUES(?,?,?,?,?,?)",
                  (st["id"], c["id"], delta, reason, tag, ts.isoformat(timespec="seconds")))


STU_BRIEFS = [
    "学习态度端正，成绩有上升空间；内向安静，做事认真细致",
    "课堂反应快，喜欢举手回答问题；作业书写还需要更工整些",
    "数学基础扎实，遇到难题愿意反复琢磨；和同学相处融洽",
    "性格开朗，班里活动很积极；自习课的专注度还要加强",
    "背书很快，语言表达清楚；理科计算容易粗心，需要多检查",
    "安静守纪，值日认真负责；遇到不会的题不太敢主动问",
    "思路灵活，喜欢用不同方法解题；容易受同桌影响分心",
    "成绩稳定在班级中上，体育特长突出；作业偶有迟交",
]
STU_FAMS = [
    "双亲家庭 · 二胎家庭，有一个上小学的妹妹",
    "双亲家庭 · 独生子女，父母均为公司职员",
    "双亲家庭 · 二胎家庭，哥哥在读高中",
    "三代同住，父母做生意，日常由奶奶照看",
    "双亲家庭 · 独生子女，母亲是小学老师",
    "双亲家庭 · 二胎家庭，有一个读幼儿园的弟弟",
    "随父母租住在学校附近，家中长辈在老家",
    "双亲家庭 · 独生子女，父亲长期在外地工作",
]
STU_TAGS = ["需要鼓励", "文艺特长", "计算粗心", "体育健将",
            "书写工整", "内向安静", "进步明显", "作业拖延"]


def backfill_profiles() -> None:
    """给老库里的学生补「简介 / 家庭 / 标签」，悬停卡和档案才有内容。"""
    rows = q("SELECT id, no, tags FROM students "
             "WHERE note IS NULL OR note='' OR family IS NULL OR family=''")
    for r in rows:
        i = r["no"] or 1
        tags = r["tags"] or (STU_TAGS[(i * 2) % len(STU_TAGS)] +
                             ("、" + STU_TAGS[(i * 2 + 5) % len(STU_TAGS)] if i % 3 == 0 else ""))
        x("UPDATE students SET note=?, family=?, tags=? WHERE id=?",
          (STU_BRIEFS[(i * 3) % len(STU_BRIEFS)], STU_FAMS[(i * 5) % len(STU_FAMS)], tags, r["id"]))


def seed() -> None:
    """首次运行放两三个虚拟班，界面不至于空着。"""
    today = date.today()
    c1 = x("INSERT INTO classes(name, grade, term, is_hr, sort) VALUES(?,?,?,?,?)",
           ("高一(3)班", "高一", "2026 秋季学期", 1, 1))
    c2 = x("INSERT INTO classes(name, grade, term, is_hr, sort) VALUES(?,?,?,?,?)",
           ("高一(5)班", "高一", "2026 秋季学期", 0, 2))

    surname_given = "王李张刘陈杨黄赵吴周徐孙马朱胡郭何高林罗"
    given = "浩然子萱欣怡梓涵雨泽佳怡思远嘉懿一诺若溪"
    roles = ["班长", "学习委员", "", "", "体育委员", "", "劳动委员", "", "", ""]
    briefs, fams, tagx = STU_BRIEFS, STU_FAMS, STU_TAGS
    for cid, n in ((c1, 12), (c2, 10)):
        for i in range(1, n + 1):
            name = surname_given[(i * 3) % len(surname_given)] + given[(i * 5) % len(given)]
            bd = "%04d-%02d-%02d" % (2009 + (i % 2), (i * 3) % 12 + 1, (i * 7) % 27 + 1)
            x("INSERT INTO students(cid, no, name, gender, role, birthday, note, family, tags) "
              "VALUES(?,?,?,?,?,?,?,?,?)",
              (cid, i, name, "男" if i % 2 else "女", roles[(i - 1) % len(roles)], bd,
               briefs[(i * 3) % len(briefs)], fams[(i * 5) % len(fams)],
               tagx[(i * 2) % len(tagx)] + ("、" + tagx[(i * 2 + 5) % len(tagx)] if i % 3 == 0 else "")))

    # 课表：班主任班排数学多，另一个班少一点
    subjects = ["语文", "数学", "英语", "物理", "化学", "历史", "体育", "自习"]
    for d in range(1, 6):
        for p in range(1, 8):
            x("INSERT INTO tt(cid, day, period, subject) VALUES(?,?,?,?)",
              (c1, d, p, subjects[(d + p) % len(subjects)]))
    for d in range(1, 6):
        for p in range(1, 6):
            x("INSERT INTO tt(cid, day, period, subject) VALUES(?,?,?,?)",
              (c2, d, p, subjects[(d + p + 2) % len(subjects)]))

    for i, (t, h, w, done) in enumerate([
        ("集合的概念", 2, 1, 1), ("集合间的基本关系", 1, 2, 1),
        ("集合的基本运算", 2, 3, 0), ("函数的概念", 2, 4, 0),
    ]):
        x("INSERT INTO units(cid, subject, title, hours, done, week) VALUES(?,?,?,?,?,?)",
          (c1, "数学", t, h, done, w))

    for i, (title, kind, d_off) in enumerate([
        ("练习册 P24 1-8 题", "作业", 0), ("导学案 3.1 预习", "预习", 1),
        ("错题整理：集合运算", "订正", -1),
    ]):
        d = (today - timedelta(days=d_off)).isoformat()
        x("INSERT INTO homework(cid, subject, title, kind, date, due, checked) VALUES(?,?,?,?,?,?,?)",
          (c1, "数学", title, kind, d, d, 1 if i == 2 else 0))

    # 四场考试：拉出「历次走势」，也让每个学生有自己的进退步
    import random
    random.seed(7)
    studs = q("SELECT id FROM students WHERE cid=?", (c1,))
    base = {s["id"]: random.uniform(0.52, 0.93) for s in studs}
    plan = [
        ("第一次月考", today - timedelta(days=96), 150, "月考"),
        ("期中考试", today - timedelta(days=52), 150, "期中"),
        ("第二次月考", today - timedelta(days=23), 150, "月考"),
        ("模块测验", today - timedelta(days=6), 100, "平时测验"),
    ]
    for i, (name, day, full, kind) in enumerate(plan):
        eid = x("INSERT INTO exams(cid, name, subject, date, full, kind) VALUES(?,?,?,?,?,?)",
                (c1, name, "数学", day.isoformat(), full, kind))
        for sid, b in base.items():
            rate = min(0.97, max(0.34, b + i * 0.015 + random.uniform(-0.05, 0.05)))
            x("INSERT INTO scores(exam_id, sid, score) VALUES(?,?,?)",
              (eid, sid, round(rate * full, 1)))

    p1 = x("INSERT INTO preps(cid, subject, title, date, kind, goal, created_at) VALUES(?,?,?,?,?,?,?)",
           (c1, "数学", "1.3 集合的基本运算（第 1 课时）", today.isoformat(), "新授课",
            "理解并集、交集的概念，会用韦恩图表示", datetime.now().strftime("%Y-%m-%d %H:%M")))
    for i, (nm, mi, ct) in enumerate([
        ("导入", 5, "复习上节课的集合关系，抛出「两个集合能合并吗」"),
        ("新授", 18, "并集、交集的定义；韦恩图演示；板书例题 1、2"),
        ("练习", 12, "课本 P11 练习 1-4，巡视指导"),
        ("小结", 5, "归纳运算律，布置作业"),
    ]):
        x("INSERT INTO prep_steps(prep_id, name, minutes, content, sort) VALUES(?,?,?,?,?)",
          (p1, nm, mi, ct, i))

    for d in range(1, 6):
        for i, (task, people) in enumerate([("扫地拖地", "王浩然、李思远"), ("擦黑板", "张子萱"),
                                            ("倒垃圾", "刘一诺")]):
            x("INSERT INTO duty(cid, day, task, people, sort) VALUES(?,?,?,?,?)",
              (c1, d, task, people, i))

    st = q("SELECT id FROM students WHERE cid=? ORDER BY no LIMIT 3", (c1,))
    for s in st:
        x("INSERT INTO att(cid, d, sid, status) VALUES(?,?,?,?)",
          (c1, today.isoformat(), s["id"], "出勤"))

    seed_cw(c1)


def seed_cw(cid: int) -> None:
    """放一份能直接放映的示例课件（页面结构照原版 scenes）。"""
    scenes = [
        {"type": "cover", "title": "1.3 集合的基本运算", "p": {
            "sub": "人教 A 版 · 必修第一册 · 第一章", "by": "张老师", "tone": "blue",
            "goals": ["理解并集、交集、补集的概念", "会用韦恩图表示集合的运算",
                      "能求简单集合的并集与交集"]}},
        {"type": "text", "title": "两个集合能做运算吗", "p": {
            "body": "实数可以加、减、乘、除，集合之间也有运算。\n"
                    "- 把两个集合的元素**合在一起**，叫并集\n"
                    "- 找出两个集合**公共的元素**，叫交集\n"
                    "- 在全集里去掉某个集合剩下的元素，叫补集\n"
                    "先看一个具体的例子：$A=\\{1,2,3\\}$，$B=\\{2,3,4\\}$。",
            "cap": "", "side": "right"}},
        {"type": "steps", "title": "并集怎么求", "p": {
            "problem": "已知 $A=\\{1,2,3\\}$，$B=\\{2,3,4\\}$，求 $A \\cup B$ 和 $A \\cap B$。",
            "steps": [
                {"t": "并集 $A \\cup B$：把两个集合的元素都放进来", "note": "重复的元素只写一次"},
                {"t": "$A \\cup B = \\{1,2,3,4\\}$", "note": "1 在 A 里，4 在 B 里，2、3 两边都有"},
                {"t": "交集 $A \\cap B$：只留两边都有的元素", "note": "公共元素是 2 和 3"},
                {"t": "$A \\cap B = \\{2,3\\}$", "note": "并集元素变多，交集元素变少"}],
            "end": "记忆办法：**并集取全，交集取共**。用韦恩图看，并集是两个圆覆盖的全部，交集是两个圆重叠的那一块。"}},
        {"type": "quiz", "title": "随堂练习", "p": {"qs": [
            {"stem": "已知 $A=\\{1,2,3\\}$，$B=\\{3,4\\}$，则 $A \\cap B=$（　　）",
             "opts": ["$\\{1,2\\}$", "$\\{3\\}$", "$\\{1,2,3,4\\}$", "$\\{4\\}$"], "ans": "B",
             "ana": "交集只取两个集合公共的元素，A 和 B 都有的只有 3。"},
            {"stem": "设 $A=\\{x \\mid x>1\\}$，$B=\\{x \\mid x<3\\}$，则 $A \\cup B=$（　　）",
             "opts": ["$\\{x \\mid 1<x<3\\}$", "$\\{x \\mid x>1\\}$", "全体实数", "$\\{x \\mid x<3\\}$"],
             "ans": "C", "ana": "并集是把两段都覆盖：大于 1 的那一段和小于 3 的那一段合起来，正好是全体实数。"},
            {"stem": "空集和任何集合的交集都是空集。", "ans": "对",
             "ana": "空集里没有元素，和任何集合都没有公共元素，所以交集是空集。"}]}},
        {"type": "text", "title": "小结与作业", "p": {
            "body": "这一节要记住三件事：\n"
                    "- 并集 $A \\cup B$：属于 A **或**属于 B 的元素\n"
                    "- 交集 $A \\cap B$：既属于 A **又**属于 B 的元素\n"
                    "- 韦恩图是最好的草稿纸，先画图再算\n"
                    "作业：课本 P12 练习 1、2、3；导学案 1.3 第二部分。",
            "cap": "", "side": "right"}},
    ]
    x("INSERT INTO cw(cid, title, sub, scenes, created_at, updated_at) VALUES(?,?,?,?,?,?)",
      (cid, "1.3 集合的基本运算", "数学", json.dumps(scenes, ensure_ascii=False),
       datetime.now().strftime("%Y-%m-%d %H:%M"), datetime.now().strftime("%Y-%m-%d %H:%M")))


def seed_kb(bid: int = 0) -> None:
    """知识库示例：人教版八年级上册数学（章 → 节 → 知识点 → 卡片）。"""
    if not bid:
        bid = x("INSERT INTO kb_books(name, subject, grade, term, sort) VALUES(?,?,?,?,?)",
                ("八年级上册", "数学", "八年级", "上册", 1))
    units = [
        ("第十一章", "三角形", 7,
         "理解三角形及其内角、外角、中线、高线、角平分线等概念，探索并证明三角形的内角和定理、多边形的内角和与外角和公式。",
         [("11.1", "与三角形有关的线段", ["三角形的边", "三角形的高、中线与角平分线", "三角形的稳定性"]),
          ("11.2", "与三角形有关的角", ["三角形的内角和", "三角形的外角"]),
          ("11.3", "多边形及其内角和", ["多边形的内角和", "多边形的外角和"])],
         [(0, "公式定理", "三角形三边关系", "三角形两边的和大于第三边，两边的差小于第三边。\n即 |a − b| < c < a + b。", "考点"),
          (0, "概念", "三角形的三条重要线段", "高：从顶点向对边所在直线作垂线，顶点和垂足之间的线段。\n中线：连接顶点与对边中点的线段，三条中线交于重心。\n角平分线：平分内角并与对边相交的线段。", "重点"),
          (1, "公式定理", "三角形内角和定理", "三角形三个内角的和等于 180°。", "重点"),
          (1, "公式定理", "外角的性质", "三角形的一个外角等于与它不相邻的两个内角的和；外角大于任何一个与它不相邻的内角。", "难点"),
          (2, "公式定理", "多边形内角和公式", "n 边形的内角和等于 (n − 2) × 180°。", "考点"),
          (2, "公式定理", "多边形外角和", "多边形的外角和等于 360°，与边数无关。", "重点")]),
        ("第十二章", "全等三角形", 5,
         "理解全等三角形的概念，探索并掌握判定三角形全等的方法，会用全等三角形证明线段或角相等。",
         [("12.1", "全等三角形", ["全等形与全等三角形", "全等三角形的性质"]),
          ("12.2", "三角形全等的判定", ["边边边（SSS）", "边角边（SAS）", "角边角（ASA）与角角边（AAS）", "斜边、直角边（HL）"]),
          ("12.3", "角的平分线的性质", ["角平分线的性质", "角平分线的判定"])],
         [(0, "概念", "全等三角形的性质", "全等三角形的对应边相等，对应角相等；周长、面积也相等。", "重点"),
          (1, "公式定理", "全等判定方法一览", "SSS：三边对应相等。\nSAS：两边及其夹角对应相等。\nASA：两角及其夹边对应相等。\nAAS：两角及其中一角的对边对应相等。\nHL：斜边和一条直角边对应相等（仅直角三角形）。\n注意：SSA 不能判定全等。", "考点"),
          (2, "公式定理", "角平分线的性质与判定", "性质：角平分线上的点到角两边的距离相等。\n判定：到角两边距离相等的点在角的平分线上。", "难点")]),
        ("第十三章", "轴对称", 8,
         "通过具体实例认识轴对称，探索它的基本性质，能画出简单平面图形关于给定对称轴的对称图形。",
         [("13.1", "轴对称", ["轴对称图形", "线段的垂直平分线", "轴对称的性质"]),
          ("13.2", "画轴对称图形", ["作轴对称图形", "用坐标表示轴对称"]),
          ("13.3", "等腰三角形", ["等腰三角形的性质", "等腰三角形的判定", "等边三角形"]),
          ("13.4", "最短路径问题", ["将军饮马问题"])],
         [(0, "概念", "轴对称与轴对称图形", "轴对称图形：一个图形沿一条直线折叠，直线两旁的部分能互相重合。\n两个图形成轴对称：沿一条直线折叠后能完全重合，这条直线是对称轴。", "重点"),
          (0, "公式定理", "垂直平分线的性质", "线段垂直平分线上的点与这条线段两个端点的距离相等；反之，到两端点距离相等的点在这条线段的垂直平分线上。", "考点"),
          (1, "公式定理", "关于坐标轴对称的点", "点 (x, y) 关于 x 轴对称的点是 (x, −y)；关于 y 轴对称的点是 (−x, y)。", "重点"),
          (2, "公式定理", "等腰三角形三线合一", "等腰三角形的顶角平分线、底边上的中线、底边上的高互相重合。\n等边三角形三边相等、三角都是 60°。", "难点"),
          (3, "例题", "将军饮马问题", "在直线 l 上找一点 P，使 PA + PB 最小：作 A 关于 l 的对称点 A′，连接 A′B 与 l 的交点即为 P。", "难点")]),
        ("第十四章", "整式的乘法与因式分解", 36,
         "掌握幂的运算性质、整式乘法和乘法公式，会用提公因式法、公式法分解因式。",
         [("14.1", "整式的乘法", ["同底数幂的乘法", "幂的乘方与积的乘方", "单项式、多项式相乘"]),
          ("14.2", "乘法公式", ["平方差公式", "完全平方公式"]),
          ("14.3", "因式分解", ["提公因式法", "公式法"])],
         [(0, "公式定理", "幂的三条运算性质", "a^m · a^n = a^(m+n)\n(a^m)^n = a^(mn)\n(ab)^n = a^n · b^n", "重点"),
          (1, "公式定理", "平方差公式", "(a + b)(a − b) = a² − b²。反过来可用于因式分解。", "考点"),
          (1, "公式定理", "完全平方公式", "(a ± b)² = a² ± 2ab + b²。注意中间项符号与 2 倍。", "考点"),
          (2, "概念", "因式分解的两种基本方法", "提公因式法：先看各项有没有公因式，有就先提出来。\n公式法：套平方差、完全平方公式。\n顺序：一提二套三检查。", "难点")]),
        ("第十五章", "分式", 20,
         "理解分式的概念与基本性质，会进行分式的加减乘除运算，能解可化为一元一次方程的分式方程。",
         [("15.1", "分式", ["分式的概念", "分式的基本性质"]),
          ("15.2", "分式的运算", ["分式的乘除", "分式的加减", "整数指数幂"]),
          ("15.3", "分式方程", ["分式方程的解法", "增根与检验"])],
         [(0, "概念", "分式有意义、值为零的条件", "分式 A/B 有意义的条件是 B ≠ 0；值为零的条件是 A = 0 且 B ≠ 0。", "重点"),
          (1, "公式定理", "分式加减法法则", "同分母：分母不变，分子相加减。\n异分母：先通分（找最简公分母），再按同分母相加。", "考点"),
          (2, "易错", "分式方程必须检验", "解分式方程要先去分母化为整式方程，解完后必须代入最简公分母检验，公分母为 0 的是增根，要舍去。", "难点")]),
    ]
    now = datetime.now().strftime("%Y-%m-%d %H:%M")
    for si, (uno, utitle, hours, goal, nodes, cards) in enumerate(units):
        uid = x("INSERT INTO kb_units(bid, no, title, hours, goal, sort) VALUES(?,?,?,?,?,?)",
                (bid, uno, utitle, hours, goal, si))
        nids = []
        for ni, (nno, ntitle, points) in enumerate(nodes):
            nid = x("INSERT INTO kb_nodes(uid, no, title, sort) VALUES(?,?,?,?)", (uid, nno, ntitle, ni))
            nids.append(nid)
            for pi, pt in enumerate(points):
                x("INSERT INTO kb_points(nid, title, tags, sort, req) VALUES(?,?,?,?,?)",
                  (nid, pt, "", pi, ["了解", "理解", "掌握", "运用"][pi % 4]))
        for ci, (idx, kind, title, body, tags) in enumerate(cards):
            x("""INSERT INTO kb_cards(uid, nid, kind, title, body, tags, created_at, updated_at)
                 VALUES(?,?,?,?,?,?,?,?)""",
              (uid, nids[idx] if idx < len(nids) else None, kind, title, body, tags, now, now))


def seed_qbank() -> None:
    """题库示例：八年级三角形 12 题 + 一份单元小测 + 一批批改结果（错题集靠它出数据）。"""
    import random
    random.seed(11)
    now = datetime.now().strftime("%Y-%m-%d %H:%M")
    Q = [
        ("单选题", "下列长度的三条线段能组成三角形的是（　　）",
         ["1，2，3", "2，3，6", "3，4，5", "4，5，10"], "C",
         "两边之和大于第三边：3+4>5，且 5−4<3，所以能组成三角形。", 2, "三角形的边", "考点"),
        ("单选题", "三角形的一个外角为 120°，与它不相邻的一个内角为 50°，则另一个不相邻的内角是（　　）",
         ["60°", "70°", "80°", "90°"], "B",
         "外角等于与它不相邻的两个内角的和：120° − 50° = 70°。", 2, "外角的性质", "重点"),
        ("单选题", "正五边形的内角和是（　　）",
         ["540°", "720°", "900°", "1080°"], "A",
         "n 边形内角和 (n−2)×180°，(5−2)×180° = 540°。", 2, "多边形内角和公式", "考点"),
        ("判断题", "三角形的高一定在三角形内部。", [], "错",
         "锐角三角形的三条高都在内部，直角三角形有两条高在边上，钝角三角形有两条高在外部。", 3, "三角形的高、中线与角平分线", "难点"),
        ("填空题", "n 边形的外角和等于 ______ 度。", [], "360",
         "多边形的外角和恒为 360°，与边数无关。", 1, "多边形外角和", "重点"),
        ("单选题", "等腰三角形的两边长分别为 3 和 7，则它的周长是（　　）",
         ["13", "17", "13 或 17", "无法确定"], "B",
         "腰只能是 7：3+3=6<7 不能构成三角形，所以三边为 7、7、3，周长 17。", 4, "三角形的边", "难点"),
        ("填空题", "三角形两个内角分别为 40° 和 60°，则第三个内角为 ______ 度。", [], "80",
         "内角和 180°：180 − 40 − 60 = 80。", 1, "三角形内角和定理", "重点"),
        ("单选题", "一个多边形的内角和是 1440°，这个多边形是（　　）",
         ["八边形", "九边形", "十边形", "十二边形"], "C",
         "(n−2)×180° = 1440°，n−2 = 8，n = 10。", 3, "多边形内角和公式", "考点"),
        ("判断题", "直角三角形的两个锐角互余。", [], "对",
         "内角和 180°，直角占 90°，剩 90° 由两个锐角平分。", 2, "三角形内角和定理", "重点"),
        ("解答题", "在 △ABC 中，∠A = 50°，∠B = 60°，求 ∠C 的度数。", [], "70°",
         "∠C = 180° − 50° − 60° = 70°。", 2, "三角形内角和定理", "考点"),
        ("单选题", "下列图形中具有稳定性的是（　　）",
         ["四边形", "五边形", "三角形", "六边形"], "C",
         "三角形具有稳定性，多边形不具有，所以生活中多用三角形做支架。", 1, "三角形的稳定性", "重点"),
        ("填空题", "一个多边形的每个外角都是 45°，它是 ______ 边形。", [], "8",
         "外角和 360°，360 ÷ 45 = 8。", 3, "多边形外角和", "考点"),
    ]
    ids = []
    for kind, stem, opts, ans, ana, diff, kps, tag in Q:
        ids.append(x("""INSERT INTO qbank(subject, kind, stem, opts, answer, analysis, difficulty,
                                       kps, tags, source, created_at)
                        VALUES(?,?,?,?,?,?,?,?,?,?,?)""",
                     ("数学", kind, stem, json.dumps(opts, ensure_ascii=False), ans, ana,
                      diff, kps, tag, "教材例题改编", now)))
    cid = one("SELECT id FROM classes WHERE is_hr=1") or one("SELECT id FROM classes ORDER BY id LIMIT 1")
    pid = x("INSERT INTO papers(title, subject, cid, note, full, created_at) VALUES(?,?,?,?,?,?)",
            ("第十一章 三角形 · 单元小测", "数学", cid["id"] if cid else None,
             "10 题，每题 10 分，45 分钟", 100, now))
    sel = ids[:10]
    for i, qid in enumerate(sel, start=1):
        x("INSERT INTO paper_q(pid, qid, no, score) VALUES(?,?,?,?)", (pid, qid, i, 10))
    if not cid:
        return
    for s in q("SELECT id FROM students WHERE cid=? ORDER BY no", (cid["id"],)):
        marks, right = {}, 0
        for qid in sel:
            ok = 1 if random.random() < 0.72 else 0
            marks[str(qid)] = ok
            right += ok
        x("""INSERT INTO paper_sub(pid, sid, ans, score, graded, at) VALUES(?,?,?,?,?,?)""",
          (pid, s["id"], json.dumps(marks), right * 10.0, 1, now))
