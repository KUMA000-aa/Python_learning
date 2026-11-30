from typing import Literal

from pydantic import BaseModel


class DailyTaskOut(BaseModel):
    id: str
    name: str
    desc: str
    emoji: str
    metric: str
    current: int
    target: int
    percent: int
    done: bool


class MilestoneOut(BaseModel):
    days: int
    kind: str          # frame / skin / title
    ref: str
    name: str
    emoji: str
    label: str         # 头像框 / 皮肤 / 称号
    current: int
    percent: int
    earned: bool
    reached: bool


class GroupMemberOut(BaseModel):
    user_id: int
    nickname: str
    avatar_url: str | None = None
    done: int
    need: int
    finished: bool


class GroupTaskOut(BaseModel):
    """小组共同任务：只有全员达成，组里每个人才能领"""

    group_name: str = ""
    in_group: bool = False
    member_count: int = 0
    daily_members: list[GroupMemberOut] = []
    weekly_members: list[GroupMemberOut] = []
    daily_ready: bool = False     # 全员完成今天的每日任务
    weekly_ready: bool = False    # 全员本周领满 5 天
    daily_claimed: bool = False
    weekly_claimed: bool = False
    daily_coins: int = 0
    weekly_coins: int = 0
    weekly_exp: int = 0
    weekly_need_days: int = 0
    hint: str = ""


class TasksOut(BaseModel):
    day: str
    coins: int                     # 今天领奖能拿多少金币
    exp: int
    tasks: list[DailyTaskOut]
    done_count: int
    need: int                      # 完成几项可领
    can_claim: bool
    claimed_today: bool
    days_total: int                # 累计领过多少天（里程碑按它算）
    milestones: list[MilestoneOut]
    group: GroupTaskOut


class ClaimOut(BaseModel):
    coins: int
    exp: int
    coins_total: int
    exp_total: int
    level: int
    days_total: int
    granted: list[MilestoneOut] = []   # 本次新到手的里程碑奖励
    message: str = ""


class GroupClaimIn(BaseModel):
    kind: Literal["daily", "weekly"] = "daily"


class GroupClaimOut(BaseModel):
    kind: str
    coins: int
    exp: int
    coins_total: int
    exp_total: int
    message: str = ""
