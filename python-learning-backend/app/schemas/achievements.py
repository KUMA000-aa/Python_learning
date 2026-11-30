from pydantic import BaseModel


class AchievementItemOut(BaseModel):
    id: str
    name: str
    desc: str
    emoji: str
    tier: str            # bronze / silver / gold
    tier_name: str
    tier_color: str
    tier_light: str
    tier_glow: str

    metric: str
    current: int         # 已推进多少（封顶到 target）
    target: int
    percent: int
    unlocked: bool
    hint: str            # 「还差 3」这类提示

    coins: int           # 解锁奖励金币
    title_id: str        # 附赠称号（金徽章才有）


class AchievementGroupOut(BaseModel):
    tier: str
    tier_name: str
    tier_color: str
    tier_light: str
    items: list[AchievementItemOut]


class AchievementsOut(BaseModel):
    total: int
    unlocked: int
    percent: int
    coins_gained: int = 0            # 本次对账新发的金币（打开页面时才结算）
    newly: list[AchievementItemOut] = []  # 本次新点亮的徽章
    groups: list[AchievementGroupOut]
