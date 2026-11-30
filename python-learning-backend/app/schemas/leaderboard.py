from pydantic import BaseModel


class ProgressRankItem(BaseModel):
    """闯关进度榜的一项：按通关数 → 星星 → 关卡总分排序"""

    rank: int
    user_id: int
    nickname: str
    avatar_url: str | None = None

    completed_levels: int     # 已通关关卡数
    total_levels: int         # 全部关卡数（分母）
    stars: int                # 星星总数
    score_sum: float          # 各关历史最高分之和
    is_me: bool = False


class CheckinRankItem(BaseModel):
    """打卡天数榜的一项：按有学习记录的天数排序"""

    rank: int
    user_id: int
    nickname: str
    avatar_url: str | None = None

    study_days: int           # 有作答记录的天数（= 打卡天数）
    answer_times: int         # 作答总次数
    is_me: bool = False


class LevelRankItem(BaseModel):
    """等级榜的一项：按累计经验（等价于等级）排序"""

    rank: int
    user_id: int
    nickname: str
    avatar_url: str | None = None

    level: int                # 等级
    level_title: str          # 等级称号，如「进阶者」
    exp: int                  # 累计经验（排序依据）
    tier_name: str            # 段位名（黑铁/青铜…）
    tier_color: str
    tier_light: str
    tier_roman: str           # 段内小级罗马数字
    title_name: str = ""      # 佩戴的称号（有就显示）
    is_me: bool = False


class GroupRankItem(BaseModel):
    """学习小组榜的一项：按组内成员得分总和排序"""

    rank: int
    group_name: str
    member_count: int
    total_score: float        # 组内所有成员各关最高分之和
    total_stars: int          # 组内星星总数
    is_me: bool = False       # 是否是我所在的小组


class LeaderboardOut(BaseModel):
    """
    三张榜单一次返回：切 tab 不用再发请求，秒切。
    `*_me` 是「我的排名」，即使排在 limit 之外也会带上。
    """

    total_users: int
    total_levels: int
    total_groups: int

    progress: list[ProgressRankItem] = []
    progress_me: ProgressRankItem | None = None

    checkin: list[CheckinRankItem] = []
    checkin_me: CheckinRankItem | None = None

    levels: list[LevelRankItem] = []
    levels_me: LevelRankItem | None = None

    groups: list[GroupRankItem] = []
    groups_me: GroupRankItem | None = None
