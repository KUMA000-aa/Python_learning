"""
成就徽章（全站唯一口径）

设计原则：
1) 只做「看得见的里程碑」，不搞隐藏成就——玩家要知道自己离下一枚还差多少；
2) 每个徽章只有一个指标，指标来自 app/core/activity.py 的统计，不另存进度字段；
3) 解锁即时结算：打开徽章墙时对一次账，达到条件就写 user_achievements 并奖励；
4) 部分金徽章附赠称号（称号目录在 app/core/titles.py）。

奖励只在「首次解锁」发一次：user_achievements 里已有记录就不再发。
"""

from sqlalchemy.orm import Session

from app.core import inventory
from app.models.achievement import UserAchievement
from app.models.user import User

TIER_STYLES = {
    "bronze": {"name": "铜", "color": "#B87333", "light": "#FBF1E8", "glow": "rgba(184,115,51,.28)"},
    "silver": {"name": "银", "color": "#7D8FA6", "light": "#EEF2F7", "glow": "rgba(125,143,166,.28)"},
    "gold": {"name": "金", "color": "#E0A100", "light": "#FFF8E1", "glow": "rgba(224,161,0,.32)"},
}

# metric 取 activity.lifetime_stats() 的键；
# target_metric 存在时用统计值当目标（满星 / 全通这类随题库规模变化的条件）。
ACHIEVEMENTS = [
    # ---------- 铜 ----------
    {
        "id": "first_correct",
        "name": "启程",
        "desc": "答对第一道题",
        "emoji": "🌱",
        "tier": "bronze",
        "metric": "correct_total",
        "target": 1,
        "coins": 3,
    },
    {
        "id": "answer_50",
        "name": "五十题",
        "desc": "累计作答 50 道题",
        "emoji": "📖",
        "tier": "bronze",
        "metric": "answered_total",
        "target": 50,
        "coins": 5,
    },
    {
        "id": "clear_1",
        "name": "首战告捷",
        "desc": "完整通关第一关",
        "emoji": "🚩",
        "tier": "bronze",
        "metric": "completed_levels",
        "target": 1,
        "coins": 3,
    },
    {
        "id": "fix_10",
        "name": "修错匠",
        "desc": "订正 10 道以前答错的题",
        "emoji": "🔧",
        "tier": "bronze",
        "metric": "fixed_total",
        "target": 10,
        "coins": 5,
    },
    {
        "id": "day_7",
        "name": "七日同窗",
        "desc": "累计学习 7 天",
        "emoji": "📅",
        "tier": "bronze",
        "metric": "study_days",
        "target": 7,
        "coins": 5,
    },
    # ---------- 银 ----------
    {
        "id": "three_3",
        "name": "三星达人",
        "desc": "3 个关卡拿到三星",
        "emoji": "⭐",
        "tier": "silver",
        "metric": "three_star_levels",
        "target": 3,
        "coins": 8,
    },
    {
        "id": "streak_7",
        "name": "连签一周",
        "desc": "连续签到 7 天",
        "emoji": "🔥",
        "tier": "silver",
        "metric": "checkin_streak",
        "target": 7,
        "coins": 8,
    },
    {
        "id": "level_5",
        "name": "五级台阶",
        "desc": "等级达到 Lv5",
        "emoji": "🎖",
        "tier": "silver",
        "metric": "level",
        "target": 5,
        "coins": 8,
    },
    {
        "id": "decor_10",
        "name": "收藏家",
        "desc": "拥有 10 件头像框 / 皮肤 / 称号",
        "emoji": "🎨",
        "tier": "silver",
        "metric": "decor_owned",
        "target": 10,
        "coins": 8,
    },
    {
        "id": "answer_150",
        "name": "题海漫步",
        "desc": "累计作答 150 道题",
        "emoji": "🧭",
        "tier": "silver",
        "metric": "answered_total",
        "target": 150,
        "coins": 10,
    },
    # ---------- 金 ----------
    {
        "id": "hundred",
        "name": "百题斩",
        "desc": "累计答对 100 道题",
        "emoji": "⚔️",
        "tier": "gold",
        "metric": "correct_total",
        "target": 100,
        "coins": 15,
        "title_id": "hundredcuts",
    },
    {
        "id": "full_stars",
        "name": "满星大师",
        "desc": "全部关卡拿到三星",
        "emoji": "🌟",
        "tier": "gold",
        "metric": "stars_total",
        "target_metric": "max_stars",
        "coins": 20,
        "title_id": "starmaster",
    },
    {
        "id": "resident",
        "name": "常驻居民",
        "desc": "累计学习 30 天",
        "emoji": "🏠",
        "tier": "gold",
        "metric": "study_days",
        "target": 30,
        "coins": 15,
        "title_id": "resident",
    },
    {
        "id": "all_clear",
        "name": "全通关",
        "desc": "通关全部关卡",
        "emoji": "🏁",
        "tier": "gold",
        "metric": "completed_levels",
        "target_metric": "total_levels",
        "coins": 20,
    },
]

BY_ID = {a["id"]: a for a in ACHIEVEMENTS}


def _target(achievement: dict, stats: dict) -> int:
    if achievement.get("target_metric"):
        return max(int(stats.get(achievement["target_metric"], 0) or 0), 0)
    return int(achievement.get("target", 0) or 0)


def achievement_state(stats: dict, unlocked_ids: set[str]) -> list[dict]:
    """全部徽章 + 进度，前端直接画墙"""
    items = []
    for achievement in ACHIEVEMENTS:
        target = _target(achievement, stats)
        current = int(stats.get(achievement["metric"], 0) or 0)
        unlocked = achievement["id"] in unlocked_ids
        # 目标为 0（比如题库还没导入）时不算达成，避免白送
        done = unlocked or (target > 0 and current >= target)
        if done:
            percent = 100
        elif target > 0:
            percent = min(99, int(current / target * 100))
        else:
            percent = 0
        tier = TIER_STYLES.get(achievement["tier"], TIER_STYLES["bronze"])
        items.append(
            {
                "id": achievement["id"],
                "name": achievement["name"],
                "desc": achievement["desc"],
                "emoji": achievement["emoji"],
                "tier": achievement["tier"],
                "tier_name": tier["name"],
                "tier_color": tier["color"],
                "tier_light": tier["light"],
                "tier_glow": tier["glow"],
                "metric": achievement["metric"],
                "current": min(current, target) if target > 0 else current,
                "target": target,
                "percent": percent,
                "unlocked": done,
                "coins": int(achievement.get("coins", 0)),
                "title_id": achievement.get("title_id", ""),
                # 还没解锁时给一句「还差多少」，前端不用自己算
                "hint": ""
                if done
                else (f"还差 {max(target - current, 0)}" if target > 0 else "条件待定"),
            }
        )
    return items


def sync(db: Session, user: User, stats: dict) -> list[dict]:
    """
    对账：把已达成的徽章写库，首次解锁时发现金和称号。
    返回本次新解锁的徽章（用于「刚刚点亮」的提示），不 commit——交给路由统一提交。
    """
    existing = {
        row.achievement_id
        for row in db.query(UserAchievement)
        .filter(UserAchievement.user_id == user.id)
        .all()
    }

    newly = []
    for item in achievement_state(stats, existing):
        if not item["unlocked"] or item["id"] in existing:
            continue

        db.add(
            UserAchievement(user_id=user.id, achievement_id=item["id"])
        )
        existing.add(item["id"])
        if item["coins"]:
            user.coins = int(user.coins or 0) + item["coins"]
        if item["title_id"]:
            inventory.add_decor(db, user.id, "title", item["title_id"])
        newly.append(item)

    return newly
