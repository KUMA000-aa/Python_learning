"""
称号目录（全站唯一口径）

称号只是装饰：佩戴后显示在「我的」页昵称下方，不提供任何数值加成。
三个来源分开记，前端按来源分组展示、判断「能不能买」：

  · shop        兑换商店购买（1 金币）
  · achievement 点亮指定徽章后自动到手（见 app/core/achievements.py）
  · task        每日任务里程碑（累计完成天数）

`hint` 是「还没拿到时怎么拿」的一句话说明，前端不自己拼字符串。
"""

TITLES = [
    # ===== 商店（12 个）=====
    {"id": "newbie", "name": "新手村之光", "emoji": "🌱", "color": "#58CC02", "desc": "每个大神都是从 print('hello') 开始的", "source": "shop"},
    {"id": "looper", "name": "循环怪", "emoji": "🔁", "color": "#1CB0F6", "desc": "for 和 while 闭着眼睛写", "source": "shop"},
    {"id": "bugslayer", "name": "Bug 猎手", "emoji": "🐞", "color": "#FF5C8A", "desc": "看到红色报错会兴奋", "source": "shop"},
    {"id": "nightowl", "name": "凌晨三点战神", "emoji": "🦉", "color": "#7C6CFF", "desc": "白天写不出，深夜一遍过", "source": "shop"},
    {"id": "slicer", "name": "切片狂魔", "emoji": "🔪", "color": "#00C2D1", "desc": "[start:stop:step] 从不写错", "source": "shop"},
    {"id": "decorator", "name": "装饰器信徒", "emoji": "🎀", "color": "#A855F7", "desc": "@ 开头的东西都想包一层", "source": "shop"},
    {"id": "pandastamer", "name": "Pandas 驯兽师", "emoji": "🐼", "color": "#F5B400", "desc": "DataFrame 再大也能掰开揉碎", "source": "shop"},
    {"id": "regexwizard", "name": "正则巫师", "emoji": "🧙", "color": "#D93A3A", "desc": "写出来的东西自己也要看半天", "source": "shop"},
    {"id": "indent", "name": "缩进强迫症", "emoji": "📏", "color": "#6E7B8B", "desc": "差一个空格会失眠", "source": "shop"},
    {"id": "zen", "name": "禅意程序员", "emoji": "🧘", "color": "#22B573", "desc": "代码能跑就别动它", "source": "shop"},
    {"id": "snakeknight", "name": "蟒蛇骑士", "emoji": "🐍", "color": "#2E7D32", "desc": "Python 是你的第二母语", "source": "shop"},
    {"id": "stackpopper", "name": "栈帧收集者", "emoji": "🧱", "color": "#E07B39", "desc": "递归到深处也不慌", "source": "shop"},
    # ===== 成就徽章奖励（3 个，不看金币）=====
    {
        "id": "starmaster",
        "name": "星辰执笔",
        "emoji": "✍️",
        "color": "#E0A100",
        "desc": "把每一关都写到三星",
        "source": "achievement",
        "hint": "点亮徽章「满星大师」自动获得",
        "from_achievement": "full_stars",
    },
    {
        "id": "hundredcuts",
        "name": "百题斩",
        "emoji": "⚔️",
        "color": "#D93A3A",
        "desc": "一百道题，一道不落",
        "source": "achievement",
        "hint": "点亮徽章「百题斩」自动获得",
        "from_achievement": "hundred",
    },
    {
        "id": "resident",
        "name": "常驻居民",
        "emoji": "🏠",
        "color": "#22B573",
        "desc": "在这里住下了",
        "source": "achievement",
        "hint": "点亮徽章「常驻居民」自动获得",
        "from_achievement": "resident",
    },
    # ===== 每日任务里程碑（1 个）=====
    {
        "id": "steadfast",
        "name": "恒心者",
        "emoji": "⛰️",
        "color": "#7C6CFF",
        "desc": "把小事做了三十天",
        "source": "task",
        "hint": "每日任务累计完成 30 天",
    },
    # ===== 章节拼图奖励（1 个）=====
    {
        "id": "puzzleking",
        "name": "拼图大师",
        "emoji": "🧩",
        "color": "#58CC02",
        "desc": "把每一块随机碎片都拼回原位",
        "source": "puzzle",
        "hint": "完成第 3 章拼图获得",
    },
]

# 兼容旧引用：商店只需要「可购买」的那部分
SHOP_TITLES = [t for t in TITLES if t.get("source") == "shop"]

BY_ID = {t["id"]: t for t in TITLES}

SOURCE_LABELS = {
    "shop": "兑换商店",
    "achievement": "成就徽章",
    "task": "每日任务",
    "puzzle": "章节拼图",
}


def find_title(title_id: str | None) -> dict | None:
    """按 id 找称号，找不到返回 None（数据库里可能存着已下线的 id）"""
    if not title_id:
        return None
    return BY_ID.get(title_id)


def title_state(
    owned: set[str],
    equipped: str | None,
) -> list[dict]:
    """
    全部称号 + 是否拥有 + 是否佩戴。
    拥有关系来自 user_items（kind='title'），商店购买和成就奖励都写在那里，
    所以这里不需要再判断来源，只负责把「怎么拿」翻译成前端能用的字段。
    """
    result = []
    for title in TITLES:
        has = title["id"] in owned
        result.append(
            {
                **title,
                "hint": "已拥有" if has else title.get("hint") or "去兑换商店购买",
                "source_name": SOURCE_LABELS.get(title["source"], ""),
                "owned": has,
                "equipped": title["id"] == (equipped or ""),
                "buyable": title["source"] == "shop",
            }
        )
    return result
