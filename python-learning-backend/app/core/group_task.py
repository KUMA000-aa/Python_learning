"""
小组共同任务（全站唯一口径）

规则：**组内每个成员都达成，组里每个人才能领**。
- 每日：每位成员today完成 3 项每日任务
- 每周：每位成员本周累计领到 5 天每日奖励

这么设计是为了让「一起学」真的发生：一个人摆烂，全组当天都领不到，
压力从「我自己的进度」变成「别拖累队友」。

不落进度表，全部实时算——成员数最多几个人，查询成本可忽略。
"""

from datetime import date, timedelta

from sqlalchemy.orm import Session

from app.core.activity import daily_metrics, day_bounds
from app.core.daily import DAILY_NEED, done_count, task_state
from app.models.achievement import DailyClaim
from app.models.user import User

GROUP_DAILY_COINS = 5
GROUP_WEEKLY_COINS = 15
GROUP_WEEKLY_EXP = 60
WEEKLY_NEED_DAYS = 5  # 一周 7 天里，每人至少领 5 天


def group_name_of(user: User) -> str:
    return (user.group_name or "").strip()


def members_of(db: Session, group_name: str) -> list[User]:
    """同组成员，按 id 排序保证前端顺序稳定"""
    if not group_name:
        return []
    return (
        db.query(User)
        .filter(User.group_name == group_name)
        .order_by(User.id.asc())
        .all()
    )


def _display_name(user: User) -> str:
    name = (user.nickname or "").strip()
    return name or f"学习者 {user.id}"


def daily_member_states(db: Session, members: list[User], day: date) -> list[dict]:
    """每位成员今天的任务完成情况"""
    states = []
    for member in members:
        metrics = daily_metrics(db, member.id, day)
        tasks = task_state(metrics)
        finished = done_count(tasks)
        states.append(
            {
                "user_id": member.id,
                "nickname": _display_name(member),
                "avatar_url": member.avatar_url,
                "done": finished,
                "need": DAILY_NEED,
                "finished": finished >= DAILY_NEED,
            }
        )
    return states


def weekly_days(db: Session, user_id: int, start: date) -> int:
    """
    本周领过几天每日奖励。
    上界取「今天」而不是周日：周中被问到时，「本周已完成 3/5 天」才说得通，
    也避免脏数据里的未来日期被算进来。
    """
    end = min(start + timedelta(days=6), date.today())
    rows = (
        db.query(DailyClaim.day)
        .filter(
            DailyClaim.user_id == user_id,
            DailyClaim.kind == "daily",
            DailyClaim.day >= start.isoformat(),
            DailyClaim.day <= end.isoformat(),
        )
        .distinct()
        .all()
    )
    return len({row[0] for row in rows})


def weekly_member_states(db: Session, members: list[User], start: date) -> list[dict]:
    states = []
    for member in members:
        days = weekly_days(db, member.id, start)
        states.append(
            {
                "user_id": member.id,
                "nickname": _display_name(member),
                "avatar_url": member.avatar_url,
                "done": min(days, WEEKLY_NEED_DAYS),
                "need": WEEKLY_NEED_DAYS,
                "finished": days >= WEEKLY_NEED_DAYS,
            }
        )
    return states


def all_finished(states: list[dict]) -> bool:
    """全员达成；空组不算达成（没有队友就没有共同任务）"""
    return bool(states) and all(s["finished"] for s in states)


def claimed(db: Session, user_id: int, kind: str, key: str) -> bool:
    return (
        db.query(DailyClaim)
        .filter(
            DailyClaim.user_id == user_id,
            DailyClaim.kind == kind,
            DailyClaim.day == key,
        )
        .first()
        is not None
    )


def week_key(start: date) -> str:
    return start.isoformat()


def today_bounds_for_debug() -> tuple[str, str]:
    """给自检脚本用：返回今天 UTC 区间，便于直接塞测试数据"""
    start, end = day_bounds(date.today())
    return start.isoformat(sep=" "), end.isoformat(sep=" ")
