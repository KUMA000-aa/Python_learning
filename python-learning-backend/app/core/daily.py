"""
每日任务（全站唯一口径）

为什么是「完成其中一部分」而不是「全做完」：
题库原有 11 关 69 题，单关 6-7 题；代码实验室另加 14 关 28 题。要求 5 项全做会卡住没时间的人，
所以设成 5 项里完成 3 项即可领奖——每天打一关、顺手订正一道错题就够。

指标全部来自 activity.daily_metrics()，任务本身不落进度表：
今天做了多少，随时算得出来。只有「领了没有」需要落库（daily_claims）。
"""

from datetime import date

from sqlalchemy.orm import Session

from app.core import inventory
from app.models.achievement import DailyClaim

# ===== 奖励 =====
DAILY_COINS = 8
DAILY_EXP = 40
DAILY_NEED = 3  # 5 项里完成 3 项即可领

# ===== 任务 =====
# metric 对应 activity.daily_metrics() 的键
DAILY_TASKS = [
    {
        "id": "answer5",
        "name": "热身五题",
        "desc": "今天作答 5 道题",
        "emoji": "✏️",
        "metric": "answered",
        "target": 5,
    },
    {
        "id": "correct5",
        "name": "答对五题",
        "desc": "今天至少答对 5 道题",
        "emoji": "✅",
        "metric": "correct",
        "target": 5,
    },
    {
        "id": "fix1",
        "name": "订正错题",
        "desc": "把以前答错的题重新答对 1 道",
        "emoji": "🔧",
        "metric": "fixed",
        "target": 1,
    },
    {
        "id": "star3",
        "name": "三星之光",
        "desc": "今天有一关全对（三星）",
        "emoji": "⭐",
        "metric": "three_star",
        "target": 1,
    },
    {
        "id": "clear1",
        "name": "推进一步",
        "desc": "今天完整答完一关（每题都作答）",
        "emoji": "🏁",
        "metric": "cleared",
        "target": 1,
    },
]

# ===== 里程碑（按「累计领奖天数」发）=====
MILESTONES = [
    {"days": 7, "kind": "frame", "ref": "f15", "name": "任务之星", "emoji": "🌠", "label": "头像框"},
    {"days": 14, "kind": "skin", "ref": "quest", "name": "落日远征", "emoji": "🌇", "label": "皮肤"},
    {"days": 30, "kind": "title", "ref": "steadfast", "name": "恒心者", "emoji": "⛰️", "label": "称号"},
]


def task_state(metrics: dict) -> list[dict]:
    """5 个任务的当前进度"""
    items = []
    for task in DAILY_TASKS:
        current = int(metrics.get(task["metric"], 0) or 0)
        target = int(task["target"])
        done = current >= target
        items.append(
            {
                "id": task["id"],
                "name": task["name"],
                "desc": task["desc"],
                "emoji": task["emoji"],
                "metric": task["metric"],
                "current": min(current, target),
                "target": target,
                "percent": 100 if done else min(99, int(current / target * 100)),
                "done": done,
            }
        )
    return items


def done_count(tasks: list[dict]) -> int:
    return sum(1 for t in tasks if t["done"])


def claimed_today(db: Session, user_id: int, day: date) -> bool:
    return (
        db.query(DailyClaim)
        .filter(
            DailyClaim.user_id == user_id,
            DailyClaim.day == day.isoformat(),
            DailyClaim.kind == "daily",
        )
        .first()
        is not None
    )


def claimed_days(db: Session, user_id: int) -> set[str]:
    """累计领过奖的日期集合（里程碑按这个算天数）"""
    rows = (
        db.query(DailyClaim.day)
        .filter(DailyClaim.user_id == user_id, DailyClaim.kind == "daily")
        .all()
    )
    return {row[0] for row in rows}


def milestone_state(days: int, owned: set[str]) -> list[dict]:
    """里程碑进度 + 是否已到手（owned 是 user_items 的 ref 集合）"""
    items = []
    for m in MILESTONES:
        items.append(
            {
                "days": m["days"],
                "kind": m["kind"],
                "ref": m["ref"],
                "name": m["name"],
                "emoji": m["emoji"],
                "label": m["label"],
                "current": min(days, m["days"]),
                "percent": 100
                if m["ref"] in owned or days >= m["days"]
                else min(99, int(days / m["days"] * 100)),
                "earned": m["ref"] in owned,
                "reached": days >= m["days"],
            }
        )
    return items


def grant_milestones(db: Session, user_id: int, days: int, items: dict) -> list[dict]:
    """
    达到天数就把奖励入库（幂等：已拥有就跳过）。
    items 是 {kind: set(ref)} 的已拥有集合，由调用方传入避免重复查询。
    """
    granted = []
    for m in MILESTONES:
        if days < m["days"]:
            continue
        if m["ref"] in items.get(m["kind"], set()):
            continue
        inventory.add_decor(db, user_id, m["kind"], m["ref"])
        items.setdefault(m["kind"], set()).add(m["ref"])
        granted.append(m)
    return granted
