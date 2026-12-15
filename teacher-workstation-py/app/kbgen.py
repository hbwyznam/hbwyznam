"""知识库「AI 生成体系」。

两条路：
1) 内置教材模板（不用联网）——按人教版初中数学目录生成章 / 节 / 知识点 / 卡片；
2) 本机大模型——设置里填 OpenAI 兼容的接口地址、模型名、key，由模型按章节产 JSON。
两者都走同一套写库逻辑，已存在的章 / 节 / 知识点 / 卡片一律跳过，不会覆盖或删除你手改的内容。
"""
from __future__ import annotations

import json
import urllib.error
import urllib.request

from . import db
from .kbgen_extra import EXTRA

# ---------------------------------------------------------------- 内置目录模板

# 每章：(章号, 章名, 课时, 学习目标, [(节号, 节名, [(知识点, 学习要求, [(卡片类型, 卡片标题, 卡片正文)])])])
MATH_8A = [
    ("第十一章", "三角形", 7, "理解三角形及其内角、外角、中线、高线、角平分线等概念，探索并证明三角形的内角和定理、多边形的内角和与外角和公式。", [
        ("11.1", "与三角形有关的线段", [
            ("三角形的边", "理解", [("公式定理", "三角形三边关系",
                              "三角形两边的和大于第三边，两边的差小于第三边。\n即 |a − b| < c < a + b。")]),
            ("三角形的高、中线与角平分线", "理解", [("概念", "三角形的三条重要线段",
                                            "高：从顶点向对边所在直线作垂线，顶点和垂足之间的线段。\n"
                                            "中线：连接顶点与对边中点的线段，三条中线交于重心。\n"
                                            "角平分线：平分内角并与对边相交的线段。")]),
        ]),
        ("11.2", "与三角形有关的角", [
            ("三角形内角和定理", "掌握", [("公式定理", "三角形内角和定理",
                                     "三角形三个内角的和等于 180°。")]),
            ("外角的性质", "掌握", [("公式定理", "外角的性质",
                               "三角形的一个外角等于与它不相邻的两个内角的和；外角大于任何一个与它不相邻的内角。")]),
        ]),
        ("11.3", "多边形及其内角和", [
            ("多边形内角和公式", "掌握", [("公式定理", "多边形内角和",
                                    "n 边形的内角和等于 (n − 2) × 180°。")]),
            ("多边形外角和", "掌握", [("公式定理", "多边形外角和",
                                 "多边形的外角和等于 360°，与边数无关。")]),
        ]),
    ]),
    ("第十二章", "全等三角形", 7, "理解全等三角形的概念与性质，掌握三角形全等的判定方法，会用角的平分线的性质解决问题。", [
        ("12.1", "全等三角形", [
            ("全等三角形的性质", "掌握", [("概念", "全等三角形的性质",
                                    "全等三角形的对应边相等、对应角相等；对应线段（高、中线、角平分线）也相等。")]),
        ]),
        ("12.2", "三角形全等的判定", [
            ("全等判定方法", "掌握", [("公式定理", "三角形全等的判定",
                                  "SSS、SAS、ASA、AAS 四种一般判定；直角三角形另有 HL（斜边、直角边）。\n"
                                  "注意：SSA 与 AAA 不能判定全等。")]),
        ]),
        ("12.3", "角的平分线的性质", [
            ("角平分线的性质与判定", "掌握", [("公式定理", "角平分线的性质",
                                      "角平分线上的点到角两边的距离相等；反过来，到角两边距离相等的点在角的平分线上。")]),
        ]),
    ]),
    ("第十三章", "轴对称", 14, "理解轴对称与轴对称图形，掌握线段垂直平分线与等腰三角形的性质，会用坐标表示轴对称、解决最短路径问题。", [
        ("13.1", "轴对称", [
            ("轴对称与轴对称图形", "理解", [("概念", "轴对称",
                                     "把一个图形沿一条直线折叠，如果它能与另一个图形重合，就说这两个图形关于这条直线对称；\n"
                                     "对称轴是对应点连线的垂直平分线。")]),
        ]),
        ("13.2", "画轴对称图形", [
            ("用坐标表示轴对称", "掌握", [("公式定理", "关于坐标轴对称的点的坐标",
                                    "点 (x, y) 关于 x 轴对称得 (x, −y)；关于 y 轴对称得 (−x, y)。")]),
        ]),
        ("13.3", "等腰三角形", [
            ("等腰三角形的性质", "掌握", [("公式定理", "等腰三角形的性质",
                                    "两腰相等、两底角相等（等边对等角）；顶角平分线、底边上的中线、底边上的高互相重合（三线合一）。")]),
            ("等腰三角形的判定", "掌握", [("公式定理", "等腰三角形的判定",
                                    "有两个角相等的三角形是等腰三角形（等角对等边）；有一个角是 60° 的等腰三角形是等边三角形。")]),
        ]),
        ("13.4", "最短路径问题", [
            ("将军饮马模型", "应用", [("方法", "最短路径（将军饮马）",
                                 "在直线同侧求两点到直线上一点的距离和最小：把其中一点关于直线作对称点，连另一对称点与另一点的线段，交点即所求。")]),
        ]),
    ]),
    ("第十四章", "整式的乘法与因式分解", 14, "掌握幂的运算性质、整式的乘除与乘法公式，会用提公因式法和公式法进行因式分解。", [
        ("14.1", "整式的乘法", [
            ("幂的运算性质", "掌握", [("公式定理", "幂的运算性质",
                                 "a^m · a^n = a^(m+n)；(a^m)^n = a^(mn)；(ab)^n = a^n b^n；a^m ÷ a^n = a^(m−n)（a≠0）。")]),
            ("整式的乘法", "掌握", [("方法", "单项式、多项式相乘",
                                "单项式相乘：系数相乘、同底数幂相加指数；\n多项式相乘：用一个多项式的每一项去乘另一个多项式的每一项，再把积相加。")]),
        ]),
        ("14.2", "乘法公式", [
            ("平方差公式", "掌握", [("公式定理", "平方差公式",
                               "(a + b)(a − b) = a² − b²。")]),
            ("完全平方公式", "掌握", [("公式定理", "完全平方公式",
                                "(a ± b)² = a² ± 2ab + b²。")]),
        ]),
        ("14.3", "因式分解", [
            ("提公因式法", "掌握", [("方法", "提公因式法",
                               "ma + mb + mc = m(a + b + c)；公因式取各项系数的最大公约数与相同字母的最低次幂。")]),
            ("公式法", "掌握", [("方法", "公式法分解因式",
                             "a² − b² = (a + b)(a − b)；a² ± 2ab + b² = (a ± b)²。")]),
        ]),
    ]),
    ("第十五章", "分式", 14, "理解分式的概念与基本性质，掌握分式的运算与分式方程的解法，会检验增根、解决实际问题。", [
        ("15.1", "分式", [
            ("分式有意义的条件", "理解", [("概念", "分式有意义的条件",
                                   "形如 A/B（B 中含字母）的式子叫分式；B ≠ 0 时分式有意义；A = 0 且 B ≠ 0 时分式的值为 0。")]),
        ]),
        ("15.2", "分式的运算", [
            ("分式的乘除与加减", "掌握", [("方法", "分式的运算",
                                   "乘法：分子乘分子、分母乘分母，先约分再乘；除法：乘以除式的倒数；\n"
                                   "加减：同分母分母不变、分子相加减，异分母先通分。")]),
            ("整数指数幂", "理解", [("公式定理", "负整数指数幂",
                               "a^(−n) = 1 / a^n（a ≠ 0）；a^0 = 1（a ≠ 0）。")]),
        ]),
        ("15.3", "分式方程", [
            ("分式方程的解法", "掌握", [("方法", "解分式方程",
                                 "方程两边同乘最简公分母化为整式方程求解，求出根后必须代入最简公分母检验，使公分母为 0 的是增根，要舍去。")]),
        ]),
    ]),
]

MATH_7A = [
    ("第一章", "有理数", 14, "理解有理数的意义，掌握有理数的运算与科学记数法。", [
        ("1.1", "正数和负数", []),
        ("1.2", "有理数", []),
        ("1.3", "有理数的加减法", []),
        ("1.4", "有理数的乘除法", []),
        ("1.5", "有理数的乘方", []),
    ]),
    ("第二章", "整式的加减", 8, "理解单项式、多项式与同类项，会进行整式的加减运算。", [
        ("2.1", "整式", []),
        ("2.2", "整式的加减", []),
    ]),
    ("第三章", "一元一次方程", 16, "理解方程与解方程的意义，掌握一元一次方程的解法与应用。", [
        ("3.1", "从算式到方程", []),
        ("3.2", "解一元一次方程（一）——合并同类项与移项", []),
        ("3.3", "解一元一次方程（二）——去括号与去分母", []),
        ("3.4", "实际问题与一元一次方程", []),
    ]),
    ("第四章", "几何图形初步", 12, "认识立体图形与平面图形，掌握直线、射线、线段与角的基本性质。", [
        ("4.1", "几何图形", []),
        ("4.2", "直线、射线、线段", []),
        ("4.3", "角", []),
    ]),
]

MATH_7B = [
    ("第五章", "相交线与平行线", 14, "掌握相交线、平行线的性质与判定，会进行简单平移。", [
        ("5.1", "相交线", []),
        ("5.2", "平行线及其判定", []),
        ("5.3", "平行线的性质", []),
        ("5.4", "平移", []),
    ]),
    ("第六章", "实数", 8, "理解平方根、立方根与无理数，认识实数的分类。", [
        ("6.1", "平方根", []),
        ("6.2", "立方根", []),
        ("6.3", "实数", []),
    ]),
    ("第七章", "平面直角坐标系", 7, "理解有序数对与平面直角坐标系，会建立坐标系描述位置。", [
        ("7.1", "平面直角坐标系", []),
        ("7.2", "坐标方法的简单应用", []),
    ]),
    ("第八章", "二元一次方程组", 12, "掌握代入法、加减法解二元一次方程组及其应用。", [
        ("8.1", "二元一次方程组", []),
        ("8.2", "消元——解二元一次方程组", []),
        ("8.3", "实际问题与二元一次方程组", []),
        ("8.4", "三元一次方程组的解法", []),
    ]),
    ("第九章", "不等式与不等式组", 11, "理解不等式的基本性质，掌握一元一次不等式（组）的解法。", [
        ("9.1", "不等式及其解集", []),
        ("9.2", "一元一次不等式", []),
        ("9.3", "一元一次不等式组", []),
    ]),
    ("第十章", "数据的收集、整理与描述", 8, "掌握全面调查与抽样调查，会用统计图描述数据。", [
        ("10.1", "统计调查", []),
        ("10.2", "直方图", []),
    ]),
]

MATH_8B = [
    ("第十六章", "二次根式", 9, "理解二次根式的意义与性质，掌握二次根式的化简与运算。", [
        ("16.1", "二次根式", [("二次根式有意义的条件", "理解", [])]),
        ("16.2", "二次根式的乘除", [("二次根式的乘除法则", "掌握", [])]),
        ("16.3", "二次根式的加减", [("最简二次根式与合并", "掌握", [])]),
    ]),
    ("第十七章", "勾股定理", 8, "掌握勾股定理及其逆定理，会用它们解决直角三角形问题。", [
        ("17.1", "勾股定理", [("勾股定理", "掌握", [("公式定理", "勾股定理",
                                             "直角三角形两直角边的平方和等于斜边的平方：a² + b² = c²。")])]),
        ("17.2", "勾股定理的逆定理", [("勾股定理的逆定理", "掌握", [("公式定理", "勾股定理的逆定理",
                                                             "如果三角形三边满足 a² + b² = c²，那么这个三角形是直角三角形。")])]),
    ]),
    ("第十八章", "平行四边形", 14, "掌握平行四边形与特殊平行四边形的性质、判定及三角形中位线定理。", [
        ("18.1", "平行四边形", [("平行四边形的性质与判定", "掌握", [])]),
        ("18.2", "特殊的平行四边形", [("矩形、菱形、正方形", "掌握", [])]),
    ]),
    ("第十九章", "一次函数", 14, "理解函数概念，掌握一次函数的图象、性质与应用。", [
        ("19.1", "函数", [("函数的概念与自变量的取值范围", "理解", [])]),
        ("19.2", "一次函数", [("一次函数的图象与性质", "掌握", [("公式定理", "一次函数 y = kx + b",
                                                          "k > 0 时 y 随 x 增大而增大；k < 0 时 y 随 x 增大而减小；\n"
                                                          "b 是图象与 y 轴交点的纵坐标；k 相等时两直线平行。")])]),
        ("19.3", "课题学习 选择方案", []),
    ]),
    ("第二十章", "数据的分析", 10, "理解平均数、中位数、众数与方差，会用它们分析数据。", [
        ("20.1", "数据的集中趋势", [("平均数、中位数、众数", "理解", [])]),
        ("20.2", "数据的波动程度", [("方差", "掌握", [("公式定理", "方差",
                                                 "s² = [(x₁ − x̄)² + (x₂ − x̄)² + … + (xₙ − x̄)²] / n，方差越小数据越稳定。")])]),
    ]),
]

MATH_9A = [
    ("第二十一章", "一元二次方程", 13, "掌握一元二次方程的解法与根的判别式，会列方程解决实际问题。", [
        ("21.1", "一元二次方程", []),
        ("21.2", "解一元二次方程", [("配方法、公式法、因式分解法", "掌握", [])]),
        ("21.3", "实际问题与一元二次方程", []),
    ]),
    ("第二十二章", "二次函数", 15, "掌握二次函数的图象与性质，理解二次函数与一元二次方程的联系。", [
        ("22.1", "二次函数的图象和性质", [("顶点式与对称轴", "掌握", [("公式定理", "二次函数的顶点与对称轴",
                                                            "y = a(x − h)² + k 的顶点是 (h, k)，对称轴 x = h；\n"
                                                            "y = ax² + bx + c 的对称轴 x = −b/2a，顶点 ( −b/2a, (4ac − b²)/4a )。")])]),
        ("22.2", "二次函数与一元二次方程", []),
        ("22.3", "实际问题与二次函数", []),
    ]),
    ("第二十三章", "旋转", 9, "理解图形旋转与中心对称，会画旋转后的图形。", [
        ("23.1", "图形的旋转", []),
        ("23.2", "中心对称", []),
        ("23.3", "课题学习 图案设计", []),
    ]),
    ("第二十四章", "圆", 16, "掌握圆的基本性质、与圆有关的位置关系及弧长、扇形面积计算。", [
        ("24.1", "圆的有关性质", [("垂径定理与圆周角定理", "掌握", [])]),
        ("24.2", "点和圆、直线和圆的位置关系", [("切线的判定与性质", "掌握", [])]),
        ("24.3", "正多边形和圆", []),
        ("24.4", "弧长和扇形面积", [("弧长与扇形面积公式", "掌握", [("公式定理", "弧长与扇形面积",
                                                              "弧长 l = nπR/180；扇形面积 S = nπR²/360 = lR/2。")])]),
    ]),
    ("第二十五章", "概率初步", 9, "理解随机事件与概率，会用列举法和频率估计概率。", [
        ("25.1", "随机事件与概率", []),
        ("25.2", "用列举法求概率", []),
        ("25.3", "用频率估计概率", []),
    ]),
]

MATH_9B = [
    ("第二十六章", "反比例函数", 8, "理解反比例函数的概念、图象与性质，会解决实际问题。", [
        ("26.1", "反比例函数", [("反比例函数的图象与性质", "掌握", [("公式定理", "反比例函数 y = k/x",
                                                          "k > 0 时图象在第一、三象限，每个象限内 y 随 x 增大而减小；k < 0 时在第二、四象限，每个象限内 y 随 x 增大而增大。")])]),
        ("26.2", "实际问题与反比例函数", []),
    ]),
    ("第二十七章", "相似", 14, "掌握相似三角形的判定与性质，理解位似图形。", [
        ("27.1", "图形的相似", []),
        ("27.2", "相似三角形", [("相似三角形的判定与性质", "掌握", [])]),
        ("27.3", "位似", []),
    ]),
    ("第二十八章", "锐角三角函数", 12, "理解锐角三角函数，会解直角三角形及其应用。", [
        ("28.1", "锐角三角函数", [("正弦、余弦、正切", "掌握", [("公式定理", "特殊角的三角函数值",
                                                          "sin30° = 1/2，cos30° = √3/2，tan30° = √3/3；\n"
                                                          "sin45° = cos45° = √2/2，tan45° = 1；\n"
                                                          "sin60° = √3/2，cos60° = 1/2，tan60° = √3。")])]),
        ("28.2", "解直角三角形及其应用", []),
    ]),
    ("第二十九章", "投影与视图", 8, "了解投影与三视图，会画简单几何体的三视图。", [
        ("29.1", "投影", []),
        ("29.2", "三视图", []),
        ("29.3", "课题学习 制作立体模型", []),
    ]),
]

TEMPLATES = {
    "数学": {"八年级上册": MATH_8A, "七年级上册": MATH_7A, "七年级下册": MATH_7B,
             "八年级下册": MATH_8B, "九年级上册": MATH_9A, "九年级下册": MATH_9B},
}

VOLUME_KEYS = [
    ("七年级上册", ("七上", "7上", "七年级上")),
    ("七年级下册", ("七下", "7下", "七年级下")),
    ("八年级上册", ("八上", "8上", "八年级上")),
    ("八年级下册", ("八下", "8下", "八年级下")),
    ("九年级上册", ("九上", "9上", "九年级上")),
    ("九年级下册", ("九下", "9下", "九年级下")),
]


def pick_volume(book_name: str, subject: str) -> str | None:
    """从书名（如「八年级上册」）认出是哪一册。"""
    name = (book_name or "").replace(" ", "")
    for vol, keys in VOLUME_KEYS:
        if vol in name or any(k in name for k in keys):
            return vol
    return None


def template_outline(book_name: str, subject: str) -> dict | None:
    subj = (subject or "").strip()
    table = None
    if subj in TEMPLATES:
        table = TEMPLATES[subj]
    elif "数学" in subj or "math" in subj.lower():
        table = TEMPLATES["数学"]
    if not table:
        return None
    vol = pick_volume(book_name, subj)
    if not vol:
        return None
    rows = table.get(vol)
    if not rows:
        return None
    chapters = []
    for no, title, hours, goal, nodes in rows:
        chapters.append({
            "no": no, "title": title, "hours": hours, "goal": goal,
            "nodes": [{"no": n_no, "title": n_title,
                       "points": [{"title": p_title, "req": p_req,
                                   "cards": [{"kind": k, "title": t, "body": b} for k, t, b in cards]}
                                  for p_title, p_req, cards in
                                  list(points) + list(EXTRA.get((vol, n_no), []))]}
                      for n_no, n_title, points in nodes],
        })
    return {"chapters": chapters}


# ---------------------------------------------------------------- 模型调用


def model_ready(cfg: dict) -> bool:
    return bool((cfg.get("ai_base") or "").strip() and (cfg.get("ai_model") or "").strip())


def _snippet(text: str) -> dict | None:
    """从模型回复里抠出第一个完整 JSON 对象。"""
    if not text:
        return None
    t = text.strip()
    if t.startswith("```"):
        t = t.split("```")[1] if "```" in t[3:] else t.lstrip("`")
        t = t.replace("json\n", "", 1) if t.lower().startswith("json") else t
    i, j = t.find("{"), t.rfind("}")
    if i < 0 or j <= i:
        return None
    try:
        return json.loads(t[i:j + 1])
    except Exception:
        return None


def call_model(cfg: dict, prompt: str, timeout: int = 120) -> dict | None:
    base = (cfg.get("ai_base") or "").strip().rstrip("/")
    if not base:
        return None
    url = base if base.endswith("/chat/completions") else base + "/chat/completions"
    body = {
        "model": (cfg.get("ai_model") or "").strip(),
        "messages": [
            {"role": "system", "content": "你是一位初中数学教研员，只输出 JSON，不要写解释文字。"},
            {"role": "user", "content": prompt},
        ],
        "temperature": 0.2,
        "max_tokens": 4000,
    }
    headers = {"Content-Type": "application/json"}
    key = (cfg.get("ai_key") or "").strip()
    if key:
        headers["Authorization"] = "Bearer " + key
    req = urllib.request.Request(url, data=json.dumps(body).encode("utf-8"),
                                 headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            data = json.loads(r.read().decode("utf-8", "replace"))
        txt = (data.get("choices") or [{}])[0].get("message", {}).get("content", "")
        return _snippet(txt)
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, ValueError,
            KeyError, IndexError):
        return None


def _prompt(book_name: str, subject: str, have: list[str]) -> str:
    known = "、".join(have[:30]) or "（暂无）"
    return (
        f"请为《{book_name}》（学科：{subject}）生成一份章节知识体系。\n"
        f"已有章节：{known}。只需补充缺失部分，已存在的不重复。\n"
        "严格输出如下 JSON（不要注释、不要多余文字）：\n"
        '{"chapters":[{"no":"第十二章","title":"全等三角形","hours":7,"goal":"学习目标一句话",'
        '"nodes":[{"no":"12.1","title":"全等三角形","points":[{"title":"知识点名","req":"理解",'
        '"cards":[{"kind":"概念","title":"卡片标题","body":"卡片正文，可用 \\n 换行"}]}]}]}]}\n'
        "要求：3—5 章；每章 2—4 节；每节 1—3 个知识点；每个知识点 0—1 张卡片；"
        "kind 只能取 概念 / 公式定理 / 方法 / 易错 / 例题。"
    )


# ---------------------------------------------------------------- 写库


def _norm(s: str) -> str:
    return " ".join((s or "").split()).lower()


def apply(bid: int, data: dict) -> dict:
    """把生成的体系写进数据库，已存在的跳过。返回统计。"""
    stat = {"units": 0, "nodes": 0, "points": 0, "cards": 0, "skip": 0}
    chapters = (data or {}).get("chapters") or []
    if not chapters:
        return stat
    have_u = {_norm(f"{(r['no'] or '')}{r['title']}") for r in
              db.q("SELECT no, title FROM kb_units WHERE bid=?", (bid,))}
    for ch in chapters:
        c_no, c_title = (ch.get("no") or "").strip(), (ch.get("title") or "").strip()
        if not c_title:
            continue
        key = _norm(c_no + c_title)
        if key in have_u:
            uid = None
            row = db.one("SELECT id FROM kb_units WHERE bid=? AND title=?", (bid, c_title))
            uid = row["id"] if row else None
            stat["skip"] += 1
        else:
            uid = db.x("INSERT INTO kb_units(bid,no,title,hours,goal,sort) VALUES(?,?,?,?,?,?)",
                       (bid, c_no, c_title, int(ch.get("hours") or 0), ch.get("goal") or "", 99))
            have_u.add(key)
            stat["units"] += 1
        if not uid:
            continue
        have_n = {_norm(f"{(r['no'] or '')}{r['title']}") for r in
                  db.q("SELECT no, title FROM kb_nodes WHERE uid=?", (uid,))}
        for nd in (ch.get("nodes") or []):
            n_no, n_title = (nd.get("no") or "").strip(), (nd.get("title") or "").strip()
            if not n_title:
                continue
            nkey = _norm(n_no + n_title)
            if nkey in have_n:
                row = db.one("SELECT id FROM kb_nodes WHERE uid=? AND title=?", (uid, n_title))
                nid = row["id"] if row else None
                stat["skip"] += 1
            else:
                nid = db.x("INSERT INTO kb_nodes(uid,no,title,sort) VALUES(?,?,?,?)",
                           (uid, n_no, n_title, 99))
                have_n.add(nkey)
                stat["nodes"] += 1
            if not nid:
                continue
            have_p = {_norm(r["title"]) for r in
                      db.q("SELECT title FROM kb_points WHERE nid=?", (nid,))}
            for pt in (nd.get("points") or []):
                p_title = (pt.get("title") or "").strip()
                if not p_title:
                    continue
                if _norm(p_title) in have_p:
                    stat["skip"] += 1
                else:
                    db.x("INSERT INTO kb_points(nid,title,tags,sort,req) VALUES(?,?,?,?,?)",
                         (nid, p_title, "", 99, pt.get("req") or "理解"))
                    have_p.add(_norm(p_title))
                    stat["points"] += 1
                for cd in (pt.get("cards") or []):
                    t = (cd.get("title") or "").strip()
                    if not t or not cd.get("body"):
                        continue
                    if db.one("SELECT id FROM kb_cards WHERE uid=? AND title=?", (uid, t)):
                        stat["skip"] += 1
                        continue
                    db.x("""INSERT INTO kb_cards(uid,nid,kind,title,body,tags,src,created_at)
                            VALUES(?,?,?,?,?,?,?,datetime('now','localtime'))""",
                         (uid, nid, cd.get("kind") or "概念", t, cd.get("body") or "",
                          pt.get("req") or "", "AI 生成"))
                    stat["cards"] += 1
    return stat


def generate(cfg: dict, bid: int, book_name: str, subject: str, use_model: str = "auto") -> dict:
    """use_model: auto（配了模型就走模型）/ model / template。"""
    have = [f"{r['no'] or ''} {r['title']}" for r in
            db.q("SELECT u.no, u.title FROM kb_units u WHERE u.bid=? ORDER BY u.sort, u.id", (bid,))]
    src = "template"
    data = None
    tried = False
    if use_model != "template" and model_ready(cfg):
        tried = True
        data = call_model(cfg, _prompt(book_name, subject, have))
        if data:
            src = "model"
    if not data:
        data = template_outline(book_name, subject)
        if tried:
            src = "fallback"
        elif use_model == "model":
            src = "nocfg"
        else:
            src = "template"
        if not data:
            src = "none"
    stat = apply(bid, data or {})
    stat["src"] = src
    return stat
