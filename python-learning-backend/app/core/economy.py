"""
金币经济规则（全站唯一口径）

金币有两个来源：
1) 闯关：只有「首次完整通关」发一次（答完全部题目、至少答对 1 题），
   星级越高越多。重复挑战同一关不再发金币——与经验口径一致，
   想赚币就去打没打过的关卡，而不是反复刷同一关三星。
2) 每日连签：基础 2 金币，连签每多一天 +1（最多 +3）；
   连签满 7 天额外给一份周期奖励。

规则集中在这里，前端只负责展示，改数值不用动页面。
"""

from datetime import datetime

# ===== 闯关产出 =====
COIN_CLEAR_BASE = 5        # 首次通关底薪
COIN_STAR_UNIT = 2         # 首次通关每颗星额外

# ===== 连签产出 =====
CHECKIN_BASE = 2            # 签到底薪
CHECKIN_STREAK_UNIT = 1     # 每多连一天额外
CHECKIN_STREAK_CAP = 3      # 连签加成封顶（第 4 天起不再叠加）
CHECKIN_CYCLE = 7           # 连签周期
CHECKIN_CYCLE_BONUS = 10    # 周期奖励（第 7/14/21 天）

DATE_FMT = "%Y-%m-%d"


def _clamp_stars(stars) -> int:
    return max(0, min(3, int(stars or 0)))


def coins_for_level(stars: int, first_clear: bool) -> tuple[int, dict]:
    """
    一次结算能拿多少金币。
    返回 (总额, 明细)，明细直接给结算页说明用，避免前端再算一遍。

    first_clear=False（重复闯关）返回 0：同一关的金币只能领一次，
    和经验一样——否则反复刷最简单的一关就能无限攒币，商店定价就失去意义。
    """
    stars = _clamp_stars(stars)
    if not first_clear:
        return 0, {"base": 0, "star_bonus": 0, "first_clear": False, "blocked": True}

    star_bonus = stars * COIN_STAR_UNIT
    return COIN_CLEAR_BASE + star_bonus, {
        "base": COIN_CLEAR_BASE,
        "star_bonus": star_bonus,
        "first_clear": True,
        "blocked": False,
    }


def checkin_reward(streak: int) -> tuple[int, dict]:
    """连签到第 N 天能拿多少金币"""
    streak = max(int(streak or 1), 1)
    bonus_days = min(streak - 1, CHECKIN_STREAK_CAP)
    base = CHECKIN_BASE + bonus_days * CHECKIN_STREAK_UNIT
    cycle_bonus = CHECKIN_CYCLE_BONUS if streak % CHECKIN_CYCLE == 0 else 0
    return base + cycle_bonus, {
        "base": base,
        "streak_bonus": bonus_days * CHECKIN_STREAK_UNIT,
        "cycle_bonus": cycle_bonus,
    }


def today_str() -> str:
    return datetime.now().strftime(DATE_FMT)


def _parse_date(value: str | None):
    if not value:
        return None
    try:
        return datetime.strptime(str(value)[:10], DATE_FMT).date()
    except (TypeError, ValueError):
        return None


def checkin_state(
    last_date: str | None,
    streak: int,
    today: datetime | None = None,
) -> dict:
    """
    今天能不能签、签了算第几天、是不是断签了。
    只做判断，不写库——写库交给路由，方便单测。
    """
    today_date = (today or datetime.now()).date()
    streak = max(int(streak or 0), 0)
    last = _parse_date(last_date)

    def payload(can: bool, next_streak: int, broken: bool, gap: int) -> dict:
        return {
            "can_checkin": can,
            "streak": streak,
            "next_streak": next_streak,
            "broken": broken,
            "gap_days": gap,
            "last_date": str(last) if last else "",
            "today": str(today_date),
            "today_reward": checkin_reward(next_streak)[0] if can else 0,
        }

    # 今天已经签过
    if last == today_date:
        return payload(False, streak, False, 0)

    # 昨天签过 → 连签继续
    if last is not None and (today_date - last).days == 1:
        return payload(True, streak + 1, False, 0)

    # 从没签过 → 第 1 天，不算断签
    if last is None:
        return payload(True, 1, False, 0)

    # 隔了不止一天 → 断签，从头开始（可用续签卡救回）
    return payload(True, 1, True, (today_date - last).days)
