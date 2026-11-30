"""
兑换商店的商品目录（全站唯一口径）

商店里卖四类东西，全部来自已有配置，不另建一套数据：
  · 头像框  ← app/core/leveling.AVATAR_FRAMES
  · 皮肤    ← app/core/skins.SKINS
  · 称号    ← 本文件的 TITLES（新东西，只有商店能拿到）
  · 道具    ← 本文件的 CONSUMABLES（复活卡 / 续签卡，可重复买）

定价：暂定全部 1 金币（PRICE），方便测试；上线前改这一处即可。

商品 id 用「类型:编号」的复合形式（frame:f3 / skin:cyber / title:ninja / item:revive），
好处是不同类型同号也不会撞，前端拿到 id 直接回传，不用分辨类型。
"""

from app.core.economy import CHECKIN_CYCLE
from app.core.leveling import AVATAR_FRAMES
from app.core.skins import SKINS
# 称号目录独立在 titles.py（商店、称号页、成就奖励共用一份），
# 这里只取出「商店能卖」的那部分，保持商品目录结构不变。
from app.core.titles import SHOP_TITLES as TITLES
from app.core.titles import find_title  # 对外仍从 shop 导出，兼容既有调用

PRICE = 1  # 暂定：所有商品 1 金币

KIND_LABELS = {
    "consumable": "道具",
    "title": "称号",
    "frame": "头像框",
    "skin": "皮肤",
}

# 商店分类顺序：消耗品放前面，皮肤这种「大件」放最后
KIND_ORDER = ["consumable", "title", "frame", "skin"]

# ===== 称号 =====
# 目录见 app/core/titles.py，这里直接用顶部导入的 TITLES（= 商店可售那批）。

# ===== 消耗品 =====
CONSUMABLES = [
    {
        "id": "revive",
        "name": "复活卡",
        "emoji": "💖",
        "color": "#FF5C8A",
        "desc": "答错后立刻用一张，本题可以重新作答一次",
        "detail": "每题限用一次；用完这张卡就没了",
    },
    {
        "id": "streak",
        "name": "续签卡",
        "emoji": "📅",
        "color": "#1CB0F6",
        "desc": "断签时补上一天，连签天数不清零",
        "detail": f"连签满 {CHECKIN_CYCLE} 天的周期奖励也不会断",
    },
]


def _frame_items() -> list[dict]:
    # 奖励型框（unlock_type=reward）不挂到商店，只能靠任务/成就拿
    return [
        {
            "id": "frame:" + frame["id"],
            "kind": "frame",
            "ref": frame["id"],
            "name": frame["name"],
            "emoji": frame["emoji"],
            "desc": "头像外圈的一枚渐变色环",
            "detail": f"等级解锁：Lv{frame['min_level']}",
            "color": frame["accent"],
            "color2": frame.get("accent2", frame["accent"]),
            "price": PRICE,
        }
        for frame in AVATAR_FRAMES
        if frame.get("unlock_type", "level") == "level"
    ]


def _skin_items() -> list[dict]:
    return [
        {
            "id": "skin:" + skin["id"],
            "kind": "skin",
            "ref": skin["id"],
            "name": skin["name"],
            "emoji": skin["emoji"],
            "desc": skin["subtitle"],
            "detail": "整套换肤：底色、卡片、主色、导航栏",
            "color": skin["tokens"]["primary"],
            "color2": skin["tokens"]["accent"],
            "price": PRICE,
        }
        for skin in SKINS
        if skin.get("unlock_type") != "reward"
    ]


def _title_items() -> list[dict]:
    return [
        {
            "id": "title:" + title["id"],
            "kind": "title",
            "ref": title["id"],
            "name": title["name"],
            "emoji": title["emoji"],
            "desc": title["desc"],
            "detail": "佩戴后显示在昵称下方",
            "color": title["color"],
            "color2": title["color"],
            "price": PRICE,
        }
        for title in TITLES
    ]


def _consumable_items() -> list[dict]:
    return [
        {
            "id": "item:" + item["id"],
            "kind": "consumable",
            "ref": item["id"],
            "name": item["name"],
            "emoji": item["emoji"],
            "desc": item["desc"],
            "detail": item["detail"],
            "color": item["color"],
            "color2": item["color"],
            "price": PRICE,
            "stackable": True,  # 可重复购买，按张计数
        }
        for item in CONSUMABLES
    ]


def build_catalog() -> list[dict]:
    """全量商品，按 KIND_ORDER 排好"""
    groups = {
        "consumable": _consumable_items(),
        "title": _title_items(),
        "frame": _frame_items(),
        "skin": _skin_items(),
    }
    catalog = []
    for kind in KIND_ORDER:
        for item in groups[kind]:
            item["kind_name"] = KIND_LABELS[kind]
            catalog.append(item)
    return catalog


def find_item(item_id: str | None) -> dict | None:
    if not item_id:
        return None
    for item in build_catalog():
        if item["id"] == item_id:
            return item
    return None


def preview_colors() -> dict:
    """给「我的」页做商店小图用：三类各挑一个代表色"""
    return {
        "frame": AVATAR_FRAMES[5]["accent"] if len(AVATAR_FRAMES) > 5 else "#F5B400",
        "skin": SKINS[5]["tokens"]["primary"] if len(SKINS) > 5 else "#58CC02",
        "title": TITLES[3]["color"] if len(TITLES) > 3 else "#7C6CFF",
    }
