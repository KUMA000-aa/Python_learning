from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, UniqueConstraint

from app.core.database import Base


class UserAchievement(Base):
    """徽章解锁记录：只增不改，unlocked_at 用于墙上的「点亮时间」"""

    __tablename__ = "user_achievements"
    __table_args__ = (
        UniqueConstraint("user_id", "achievement_id", name="uq_user_achievement"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    achievement_id = Column(String(32), nullable=False)
    unlocked_at = Column(DateTime, default=datetime.utcnow)


class DailyClaim(Base):
    """
    发奖记录（每日任务 / 小组每日 / 小组每周）。

    day 的语义按 kind 分：
      daily / group_daily → 当天日期 YYYY-MM-DD
      group_weekly        → 本周周一日期（同一周只有一条）
    唯一约束保证「同一天同一项只能领一次」，重复点击不会重复发奖。
    """

    __tablename__ = "daily_claims"
    __table_args__ = (
        UniqueConstraint("user_id", "day", "kind", name="uq_user_daily_claim"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    day = Column(String(10), nullable=False, index=True)
    kind = Column(String(16), nullable=False)
    coins = Column(Integer, default=0)
    exp = Column(Integer, default=0)
    claimed_at = Column(DateTime, default=datetime.utcnow)
