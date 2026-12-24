"""给「程序设计基础B」新题库补充代码可视化。

代码来源分两部分：
1. 旧「Python 程序设计」题库的 69 段可视化代码中，仍在新题库里的 64 道题按题干迁移；
2. CSV 待支持清单里的 49 道题，代码在 program_visual_codes_entries.json 中维护。

题库里已经存在的 code 不会被覆盖；只在 code 为空时补齐。
"""

import json
import re
import unicodedata
from functools import lru_cache
from pathlib import Path

from app.core.database import SessionLocal
from app.models import Course, Level, Question, Unit

COURSE_TITLE = "程序设计基础B · 课程同步题库"
READONLY_MARKER = "# @visual-readonly\n"
_CODE_DATA_PATH = Path(__file__).with_name("program_visual_codes_entries.json")


def stem_key(text):
    """按题干匹配：忽略空白、全半角差异和 CSV 里的 / 分隔符。"""
    s = unicodedata.normalize("NFKC", text or "")
    s = s.replace("\r\n", "\n").replace("\r", "\n").replace("/", "")
    return re.sub(r"\s+", "", s)


@lru_cache(maxsize=1)
def _load_csv_codes():
    data = json.loads(_CODE_DATA_PATH.read_text(encoding="utf-8"))
    result = {}
    for entry in data["entries"]:
        code = (entry.get("code") or "").strip("\n")
        if not entry.get("executable", True) and not code.startswith(READONLY_MARKER):
            code = READONLY_MARKER + code
        result[stem_key(entry["stem"])] = code
    return result


@lru_cache(maxsize=1)
def _load_old_codes():
    from app.seed import UNITS
    from app.visual_codes import VISUAL_CODES

    result = {}
    for unit in UNITS:
        for level in unit["levels"]:
            codes = VISUAL_CODES.get(level["title"], [])
            if len(codes) != len(level["questions"]):
                continue
            for question, code in zip(level["questions"], codes):
                if (code or "").strip():
                    result[stem_key(question["stem"])] = code
    return result


def code_for_stem(stem):
    key = stem_key(stem)
    return _load_csv_codes().get(key) or _load_old_codes().get(key)


def apply_program_visual_codes(db=None):
    """给新题库中缺少 code 的题目补上可视化代码。返回统计信息。"""
    own_session = db is None
    if own_session:
        db = SessionLocal()
    try:
        course = db.query(Course).filter(Course.title == COURSE_TITLE).first()
        if course is None:
            raise RuntimeError(f"找不到课程：{COURSE_TITLE}")

        rows = (
            db.query(Question)
            .join(Level, Question.level_id == Level.id)
            .join(Unit, Level.unit_id == Unit.id)
            .filter(Unit.course_id == course.id)
            .all()
        )
        csv_codes = _load_csv_codes()
        old_codes = _load_old_codes()
        stats = {
            "course_id": course.id,
            "questions": len(rows),
            "updated": 0,
            "from_csv": 0,
            "from_old": 0,
            "readonly": 0,
            "already": 0,
            "missing": 0,
        }
        for question in rows:
            if (question.code or "").strip():
                stats["already"] += 1
                continue
            key = stem_key(question.stem)
            code = csv_codes.get(key)
            if code:
                stats["from_csv"] += 1
            else:
                code = old_codes.get(key)
                if code:
                    stats["from_old"] += 1
            if not code:
                stats["missing"] += 1
                continue
            question.code = code
            stats["updated"] += 1
            if code.startswith(READONLY_MARKER):
                stats["readonly"] += 1
        if own_session:
            db.commit()
        else:
            db.flush()
        return stats
    finally:
        if own_session:
            db.close()


if __name__ == "__main__":
    print(apply_program_visual_codes())
