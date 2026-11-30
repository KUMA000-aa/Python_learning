from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core import achievements as achieve
from app.core import activity, inventory
from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.leveling import level_progress
from app.models.achievement import UserAchievement
from app.models.user import User
from app.schemas.achievements import (
    AchievementGroupOut,
    AchievementItemOut,
    AchievementsOut,
)

router = APIRouter(prefix="/achievements", tags=["achievements"])

# 墙上从上到下的顺序：铜 → 银 → 金，和「难度递增」的直觉一致
TIER_ORDER = ["bronze", "silver", "gold"]


def _stats(db: Session, user: User) -> dict:
    """把徽章需要的全部指标凑齐（统计来自 activity，其余是账号状态）"""
    stats = activity.lifetime_stats(db, user.id)
    stats["level"] = level_progress(user.exp or 0)["level"]
    stats["checkin_streak"] = int(user.checkin_streak or 0)
    # 装饰总数：框 + 皮肤 + 称号，去重后按条数算
    stats["decor_owned"] = len(inventory.owned_refs(db, user.id))
    return stats


@router.get("", response_model=AchievementsOut)
def list_achievements(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    成就徽章墙。
    进入即对账：达到条件的徽章当场点亮、发金币、附赠称号（只发一次）。
    这样玩家打完一关回到「我的」，不用手动点「领取」也能看到新徽章。
    """
    stats = _stats(db, current_user)

    existing = {
        row.achievement_id
        for row in db.query(UserAchievement)
        .filter(UserAchievement.user_id == current_user.id)
        .all()
    }
    newly = achieve.sync(db, current_user, stats)
    coins_gained = sum(item["coins"] for item in newly)

    if newly:
        db.commit()
        db.refresh(current_user)
        existing |= {item["id"] for item in newly}

    items = achieve.achievement_state(stats, existing)

    groups = []
    for tier in TIER_ORDER:
        group_items = [i for i in items if i["tier"] == tier]
        if not group_items:
            continue
        groups.append(
            AchievementGroupOut(
                tier=tier,
                tier_name=group_items[0]["tier_name"],
                tier_color=group_items[0]["tier_color"],
                tier_light=group_items[0]["tier_light"],
                items=[AchievementItemOut(**item) for item in group_items],
            )
        )

    unlocked = sum(1 for i in items if i["unlocked"])
    return AchievementsOut(
        total=len(items),
        unlocked=unlocked,
        percent=int(unlocked / len(items) * 100) if items else 0,
        coins_gained=coins_gained,
        newly=[AchievementItemOut(**item) for item in newly],
        groups=groups,
    )
