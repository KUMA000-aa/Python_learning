from pydantic import BaseModel

from app.core.economy import CHECKIN_CYCLE


class ShopItemOut(BaseModel):
    """一件商品 + 这个用户自己的状态"""

    id: str                  # 复合 id：frame:f3
    kind: str                # consumable / title / frame / skin
    kind_name: str
    ref: str                 # 编号：f3
    name: str
    emoji: str
    desc: str
    detail: str = ""
    price: int
    color: str               # 商品主色，前端画缩略图用
    color2: str
    stackable: bool = False  # 可重复购买（消耗品）

    owned: bool = False      # 已拥有（买过，或本身已通过等级/星星解锁）
    owned_count: int = 0     # 消耗品持有张数
    equipped: bool = False   # 正在佩戴/使用
    unlock_hint: str = ""    # 「Lv3 解锁 · 还差 2 级」「已拥有」
    via: str = ""            # level / stars / shop / ""
    affordable: bool = True  # 金币够不够


class CheckinStateOut(BaseModel):
    can_checkin: bool
    streak: int              # 当前连签天数
    next_streak: int         # 今天签下去会是第几天
    broken: bool             # 是否已断签（可用续签卡救）
    gap_days: int
    last_date: str = ""
    today: str = ""
    today_reward: int = 0
    cycle: int = CHECKIN_CYCLE


class ShopOut(BaseModel):
    coins: int
    items: list[ShopItemOut]
    checkin: CheckinStateOut
    inventory: dict[str, int] = {}   # {"revive": 2, "streak": 1}
    titles: list[dict] = []          # 已拥有的称号（可佩戴）
    title: str = ""
    title_name: str = ""
    title_emoji: str = ""
    title_color: str = ""


class BuyIn(BaseModel):
    item_id: str


class BuyOut(BaseModel):
    message: str
    coins: int
    item: ShopItemOut
    inventory: dict[str, int] = {}


class TitleIn(BaseModel):
    title_id: str = ""       # 空串 = 摘下


class TitleOut(BaseModel):
    title: str = ""
    title_name: str = ""
    title_emoji: str = ""
    title_color: str = ""
    titles: list[dict] = []


class CheckinIn(BaseModel):
    use_streak_card: bool = False


class CheckinOut(BaseModel):
    message: str
    coins: int
    coins_gained: int
    streak: int
    used_streak_card: bool = False
    state: CheckinStateOut


class UseIn(BaseModel):
    item_id: str             # item:revive / item:streak


class UseOut(BaseModel):
    message: str
    item_id: str
    inventory: dict[str, int] = {}
