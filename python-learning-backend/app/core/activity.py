"""
学习行为统计（全站唯一口径）

每日任务要「今天答了几题」，徽章要「一共订正过几题」，
两处如果各写一份 SQL，迟早会出现「任务说完成、徽章没点亮」的矛盾。
所以统一切到这里算，上层只消费结果。

时间口径：
- AnswerRecord.answered_at 存的是 UTC（datetime.utcnow）；
- 「今天」按本机时区切，用 _offset() 动态取时差，换机器也不用改代码。
"""

from datetime import date, datetime, time, timedelta

from sqlalchemy.orm import Session

from app.models.answer import AnswerRecord
from app.models.course import Level
from app.models.progress import UserProgress
from app.models.question import Question


def _offset() -> timedelta:
    """本机时区与 UTC 的差值（中国 +8h 时就是 8 小时）"""
    return datetime.now() - datetime.utcnow()


def local_date(moment: datetime | None) -> date | None:
    """UTC 时间 → 本地日期"""
    if moment is None:
        return None
    return (moment + _offset()).date()


def today() -> date:
    return local_date(datetime.utcnow())


def day_bounds(day: date) -> tuple[datetime, datetime]:
    """本地某一天对应的 UTC 区间 [start, end)"""
    offset = _offset()
    start = datetime.combine(day, time.min) - offset
    return start, start + timedelta(days=1)


def week_start(day: date | None = None) -> date:
    """本周一（小组周任务用周一到周日）"""
    day = day or today()
    return day - timedelta(days=day.weekday())


def question_counts(db: Session) -> dict[int, int]:
    """每关的题目数：{level_id: n}"""
    rows = (
        db.query(Question.level_id, Question.id).all()
    )
    counts: dict[int, int] = {}
    for level_id, _qid in rows:
        counts[level_id] = counts.get(level_id, 0) + 1
    return counts


def _question_level_map(db: Session) -> dict[int, int]:
    """题目 → 所属关卡"""
    return {q.id: q.level_id for q in db.query(Question.id, Question.level_id).all()}


# ===== 当日表现 =====
def daily_metrics(db: Session, user_id: int, day: date | None = None) -> dict:
    """
    今天的学习数据：
      answered   今天答过多少道不同的题
      correct    今天答对多少道不同的题
      fixed      把「今天之前答错的题」今天答对了多少道（订正）
      cleared    今天完整答完（每题都碰过）的关卡数
      three_star 今天全对（可判三星）的关卡数
    """
    day = day or today()
    start, end = day_bounds(day)

    records = (
        db.query(AnswerRecord)
        .filter(
            AnswerRecord.user_id == user_id,
            AnswerRecord.answered_at >= start,
            AnswerRecord.answered_at < end,
        )
        .order_by(AnswerRecord.answered_at.asc(), AnswerRecord.id.asc())
        .all()
    )
    if not records:
        return {
            "answered": 0,
            "correct": 0,
            "fixed": 0,
            "cleared": 0,
            "three_star": 0,
        }

    answered_ids = {r.question_id for r in records}
    correct_ids = {r.question_id for r in records if r.is_correct}

    # 订正：这些题在今天之前错过
    wrong_before = {
        qid
        for (qid,) in db.query(AnswerRecord.question_id)
        .filter(
            AnswerRecord.user_id == user_id,
            AnswerRecord.answered_at < start,
            AnswerRecord.is_correct.is_(False),
            AnswerRecord.question_id.in_(answered_ids),
        )
        .distinct()
        .all()
    }
    fixed = len(correct_ids & wrong_before)

    # 关卡维度：今天碰过 / 今天全对
    q_level = _question_level_map(db)
    per_level_total = question_counts(db)
    touched: dict[int, set[int]] = {}
    right: dict[int, set[int]] = {}
    for r in records:
        level_id = q_level.get(r.question_id)
        if level_id is None:
            continue
        touched.setdefault(level_id, set()).add(r.question_id)
        if r.is_correct:
            right.setdefault(level_id, set()).add(r.question_id)

    cleared = sum(
        1 for lid, qs in touched.items() if len(qs) >= per_level_total.get(lid, 0) > 0
    )
    three_star = sum(
        1 for lid, qs in right.items() if len(qs) >= per_level_total.get(lid, 0) > 0
    )

    return {
        "answered": len(answered_ids),
        "correct": len(correct_ids),
        "fixed": fixed,
        "cleared": cleared,
        "three_star": three_star,
    }


# ===== 累计表现 =====
def lifetime_stats(db: Session, user_id: int) -> dict:
    """
    从第一条记录算到现在的累计数据，徽章/称号用它判断。
    一次遍历按时间正序推：先错后对的题记为「已订正」。
    """
    records = (
        db.query(AnswerRecord)
        .filter(AnswerRecord.user_id == user_id)
        .order_by(AnswerRecord.answered_at.asc(), AnswerRecord.id.asc())
        .all()
    )

    latest: dict[int, bool] = {}
    wrong_seen: set[int] = set()
    fixed: set[int] = set()
    for r in records:
        if r.is_correct:
            if r.question_id in wrong_seen:
                fixed.add(r.question_id)
        else:
            wrong_seen.add(r.question_id)
        latest[r.question_id] = r.is_correct

    answered_total = len(latest)
    correct_total = sum(1 for ok in latest.values() if ok)

    progress_rows = (
        db.query(UserProgress).filter(UserProgress.user_id == user_id).all()
    )
    completed_levels = sum(1 for p in progress_rows if p.is_completed)
    stars_total = sum(int(p.stars or 0) for p in progress_rows)
    three_star_levels = sum(1 for p in progress_rows if int(p.stars or 0) >= 3)

    total_levels = db.query(Level.id).count()
    total_questions = db.query(Question.id).count()

    return {
        "answered_total": answered_total,
        "correct_total": correct_total,
        "fixed_total": len(fixed),
        "completed_levels": completed_levels,
        "three_star_levels": three_star_levels,
        "stars_total": stars_total,
        "max_stars": total_levels * 3,
        "total_levels": total_levels,
        "total_questions": total_questions,
        "study_days": len({local_date(r.answered_at) for r in records if r.answered_at}),
        "accuracy": round(correct_total / answered_total * 100, 2) if answered_total else 0.0,
    }
