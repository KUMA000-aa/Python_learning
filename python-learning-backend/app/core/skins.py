"""
皮肤系统（全站唯一口径）

和「头像框」的区别：
    头像框只是头像周围的一圈装饰，改的是一张图；
    皮肤改的是整个界面的观感——页面底色、卡片质感、主色、顶部 hero 渐变、导航栏。

设计要点：
1) 皮肤只定义「色板令牌」，不写任何样式规则。前端把令牌转成 CSS 变量，
   各页面用 var(--sk-primary) 之类取值，所以加皮肤不用改页面；
2) 解锁条件只有两种：
   - level      达到指定等级（跟头像框同一套等级口径）
   - full_stars 所有关卡都拿到 3 星（成就类，给「技术流」一个专属款）
3) 每个皮肤都自带 dark 标记。深色皮肤要求页面所有文字/卡片都走变量，
   否则会出现「深底浅卡片里黑字」这种脏搭配。

色板令牌（tokens）字段说明：
    bg            页面底色
    glow          背景氛围光的颜色（半透明，铺在页面顶部）
    card          卡片底色
    border        卡片描边
    text          主要文字
    sub           次要文字
    muted         更淡的说明文字
    line          分割线
    track         进度条/进度槽底色
    primary       主色（按钮、进度、选中态）
    primary_dark  主色暗调（按钮立体投影）
    primary_soft  主色浅底（选中行、浅色标签）
    accent        强调色（星星、气泡、特殊标记）
    on_primary    主色上的文字色
    hero_from     顶部 hero 渐变起色
    hero_to       顶部 hero 渐变止色
    hero_text     hero 上的文字色
    hero_border   hero 描边（深色皮肤靠它做出霓虹边）
    nav           导航栏底色
    nav_text      导航栏文字（只接受 '#ffffff' / '#000000'，微信只认这两值）
"""

DEFAULT_SKIN = "classic"

# 稀有度：只影响前端标签配色与文案，不参与解锁判断
RARITIES = {
    "normal": {"name": "普通", "color": "#8A94A6", "light": "#F2F4F7"},
    "rare": {"name": "稀有", "color": "#1CB0F6", "light": "#E8F6FF"},
    "epic": {"name": "史诗", "color": "#A855F7", "light": "#F4EBFF"},
    "legend": {"name": "传说", "color": "#E0A100", "light": "#FFF7E0"},
    "limited": {"name": "限定", "color": "#FF5E93", "light": "#FFEDF3"},
}

SKINS = [
    {
        "id": "classic",
        "name": "原野绿",
        "subtitle": "默认皮肤 · 一起从零开始",
        "desc": "最耐看的一套配色，绿白搭配不刺眼，长时间刷题也不累。",
        "emoji": "🌿",
        "rarity": "normal",
        "unlock_type": "level",
        "min_level": 1,
        "dark": False,
        "tags": ["护眼", "元气"],
        "tokens": {
            "bg": "#F7F7F9",
            "glow": "rgba(88, 204, 2, 0.10)",
            "card": "#FFFFFF",
            "card_grad": "linear-gradient(168deg, #FFFFFF 0%, #F9FBF6 100%)",
            "border": "#EFF1F3",
            "text": "#3C3C3C",
            "sub": "#6E6E6E",
            "muted": "#A8A8A8",
            "line": "#F0F0F0",
            "track": "#EFEFEF",
            "primary": "#58CC02",
            "primary_dark": "#46A302",
            "primary_soft": "#EFF9E6",
            "accent": "#FFC800",
            "on_primary": "#FFFFFF",
            "hero_from": "#58CC02",
            "hero_to": "#37A000",
            "hero_text": "#FFFFFF",
            "hero_border": "rgba(255, 255, 255, 0.22)",
            "nav": "#4BB802",
            "nav_text": "#ffffff",
        },
    },
    {
        "id": "ocean",
        "name": "深海蓝",
        "subtitle": "Lv2 解锁 · 冷静专注",
        "desc": "蓝青渐变像下潜到海底，适合晚上安静地推关卡。",
        "emoji": "🌊",
        "rarity": "normal",
        "unlock_type": "level",
        "min_level": 2,
        "dark": False,
        "tags": ["专注", "清爽"],
        "tokens": {
            "bg": "#F0F6FC",
            "glow": "rgba(28, 176, 246, 0.12)",
            "card": "#FFFFFF",
            "card_grad": "linear-gradient(168deg, #FFFFFF 0%, #F2F8FD 100%)",
            "border": "#E2EEF8",
            "text": "#1F2D3D",
            "sub": "#5B7285",
            "muted": "#93A6B6",
            "line": "#E8F0F7",
            "track": "#E6EFF7",
            "primary": "#1CB0F6",
            "primary_dark": "#1489C4",
            "primary_soft": "#E6F5FE",
            "accent": "#17C3B2",
            "on_primary": "#FFFFFF",
            "hero_from": "#2AA9F0",
            "hero_to": "#0A4F86",
            "hero_text": "#FFFFFF",
            "hero_border": "rgba(255, 255, 255, 0.22)",
            "nav": "#0F7FD0",
            "nav_text": "#ffffff",
        },
    },
    {
        "id": "sakura",
        "name": "樱花粉",
        "subtitle": "Lv2 解锁 · 温柔一点",
        "desc": "粉白配色配暖橙星星，答错题的时候也不会太有压力。",
        "emoji": "🌸",
        "rarity": "rare",
        "unlock_type": "level",
        "min_level": 2,
        "dark": False,
        "tags": ["温柔", "治愈"],
        "tokens": {
            "bg": "#FFF4F8",
            "glow": "rgba(255, 94, 147, 0.12)",
            "card": "#FFFFFF",
            "card_grad": "linear-gradient(168deg, #FFFFFF 0%, #FFF5F9 100%)",
            "border": "#FBE4EC",
            "text": "#3E2A33",
            "sub": "#7A5B67",
            "muted": "#B294A0",
            "line": "#FBEAF0",
            "track": "#FBE6EE",
            "primary": "#FF5E93",
            "primary_dark": "#E13E76",
            "primary_soft": "#FFEAF1",
            "accent": "#FFB86B",
            "on_primary": "#FFFFFF",
            "hero_from": "#FF8FB0",
            "hero_to": "#E2467C",
            "hero_text": "#FFFFFF",
            "hero_border": "rgba(255, 255, 255, 0.28)",
            "nav": "#F0558A",
            "nav_text": "#ffffff",
        },
    },
    {
        "id": "parchment",
        "name": "羊皮卷",
        "subtitle": "Lv3 解锁 · 复古手稿",
        "desc": "牛皮纸底 + 棕墨主色，像在翻一本旧 Python 手册。",
        "emoji": "📜",
        "rarity": "rare",
        "unlock_type": "level",
        "min_level": 3,
        "dark": False,
        "tags": ["复古", "纸感"],
        "tokens": {
            "bg": "#F4EADA",
            "glow": "rgba(169, 116, 63, 0.14)",
            "card": "#FFFBF2",
            "card_grad": "linear-gradient(168deg, #FFFBF2 0%, #F7EEDF 100%)",
            "border": "#EADFC8",
            "text": "#43331F",
            "sub": "#7A6448",
            "muted": "#A89577",
            "line": "#EDE2CC",
            "track": "#E8DCC5",
            "primary": "#B0722F",
            "primary_dark": "#8C5620",
            "primary_soft": "#F8EEDC",
            "accent": "#C0392B",
            "on_primary": "#FFF9EE",
            "hero_from": "#C68F55",
            "hero_to": "#7E5122",
            "hero_text": "#FFF8EA",
            "hero_border": "rgba(255, 248, 234, 0.28)",
            "nav": "#9A6226",
            "nav_text": "#ffffff",
        },
    },
    {
        "id": "aurora",
        "name": "极光",
        "subtitle": "限定 · 全部关卡 3 星通关",
        "desc": "紫到青的极光渐变。不是熬时间拿的，是把每一关都打到满分换来的。",
        "emoji": "🌌",
        "rarity": "limited",
        "unlock_type": "full_stars",
        "min_level": 1,
        "dark": False,
        "tags": ["限定", "满星"],
        "tokens": {
            "bg": "#F3F0FF",
            "glow": "rgba(124, 92, 255, 0.14)",
            "card": "#FFFFFF",
            "card_grad": "linear-gradient(168deg, #FFFFFF 0%, #F5F2FF 100%)",
            "border": "#E7E2FB",
            "text": "#2C2545",
            "sub": "#635B85",
            "muted": "#9C95BC",
            "line": "#EDE9FB",
            "track": "#EAE5FA",
            "primary": "#7C5CFF",
            "primary_dark": "#5B3FD6",
            "primary_soft": "#F0EBFF",
            "accent": "#00D4C8",
            "on_primary": "#FFFFFF",
            "hero_from": "#8B5CF6",
            "hero_to": "#12B5C9",
            "hero_text": "#FFFFFF",
            "hero_border": "rgba(255, 255, 255, 0.26)",
            "nav": "#6D4BE8",
            "nav_text": "#ffffff",
        },
    },
    {
        "id": "cyber",
        "name": "赛博夜",
        "subtitle": "Lv3 解锁 · 深色 · 霓虹",
        "desc": "深底 + 电光蓝，夜间刷题专用。全程深色卡片，眼睛不容易干。",
        "emoji": "🌃",
        "rarity": "epic",
        "unlock_type": "level",
        "min_level": 3,
        "dark": True,
        "tags": ["深色", "夜间"],
        "tokens": {
            "bg": "#0D0F16",
            "glow": "rgba(0, 229, 255, 0.10)",
            "card": "#161A25",
            "card_grad": "linear-gradient(168deg, #1B2030 0%, #14171F 100%)",
            "border": "#242A3A",
            "text": "#E9EFFA",
            "sub": "#9AA6C0",
            "muted": "#6D7896",
            "line": "#232938",
            "track": "#1E2431",
            "primary": "#4C6FFF",
            "primary_dark": "#2F4EDC",
            "primary_soft": "#1A2340",
            "accent": "#00E5FF",
            "on_primary": "#FFFFFF",
            "hero_from": "#2A2168",
            "hero_to": "#0B0E18",
            "hero_text": "#EAF6FF",
            "hero_border": "rgba(0, 229, 255, 0.35)",
            "nav": "#10141F",
            "nav_text": "#ffffff",
        },
    },
    {
        "id": "royal",
        "name": "曜金",
        "subtitle": "Lv3 解锁 · 深色 · 黑金",
        "desc": "黑底描金边，段位越高越压得住。适合已经打到王者段的人。",
        "emoji": "👑",
        "rarity": "legend",
        "unlock_type": "level",
        "min_level": 3,
        "dark": True,
        "tags": ["深色", "尊贵"],
        "tokens": {
            "bg": "#100E0A",
            "glow": "rgba(232, 185, 58, 0.10)",
            "card": "#1A1712",
            "card_grad": "linear-gradient(168deg, #201B13 0%, #17140F 100%)",
            "border": "#2A241A",
            "text": "#F5EEDC",
            "sub": "#B9AE93",
            "muted": "#877C63",
            "line": "#262117",
            "track": "#221D14",
            "primary": "#B5820A",
            "primary_dark": "#8A6104",
            "primary_soft": "#241E12",
            "accent": "#F2C14E",
            "on_primary": "#FFF6DF",
            "hero_from": "#3A2A12",
            "hero_to": "#14100A",
            "hero_text": "#F7EDD6",
            "hero_border": "rgba(242, 193, 78, 0.40)",
            "nav": "#100E0A",
            "nav_text": "#ffffff",
        },
    },
    {
        "id": "matcha",
        "name": "抹茶奶绿",
        "subtitle": "Lv1 解锁 · 清爽回甘",
        "desc": "抹茶拿铁那种低饱和绿，配一点奶白，盯久了眼睛很放松。",
        "emoji": "🍵",
        "rarity": "normal",
        "unlock_type": "level",
        "min_level": 1,
        "dark": False,
        "tags": ["清爽", "低饱和"],
        "tokens": {
            "bg": "#F5F8F1",
            "glow": "rgba(124, 160, 90, 0.12)",
            "card": "#FFFFFF",
            "card_grad": "linear-gradient(168deg, #FFFFFF 0%, #F7FBF2 100%)",
            "border": "#E6EDDD",
            "text": "#2E3328",
            "sub": "#66705A",
            "muted": "#A2AC97",
            "line": "#ECF2E4",
            "track": "#E8F0DD",
            "primary": "#7BA05B",
            "primary_dark": "#5D7F41",
            "primary_soft": "#EFF6E6",
            "accent": "#D9A93F",
            "on_primary": "#FFFFFF",
            "hero_from": "#93BC76",
            "hero_to": "#4F6F38",
            "hero_text": "#FFFFFF",
            "hero_border": "rgba(255, 255, 255, 0.26)",
            "nav": "#5C7F42",
            "nav_text": "#ffffff",
        },
    },
    {
        "id": "peach",
        "name": "蜜桃乌龙",
        "subtitle": "Lv2 解锁 · 暖橘奶感",
        "desc": "桃粉打底叠一层暖橘，像下午三点的那杯奶茶。",
        "emoji": "🍑",
        "rarity": "rare",
        "unlock_type": "level",
        "min_level": 2,
        "dark": False,
        "tags": ["温暖", "治愈"],
        "tokens": {
            "bg": "#FFF7F3",
            "glow": "rgba(255, 138, 101, 0.12)",
            "card": "#FFFFFF",
            "card_grad": "linear-gradient(168deg, #FFFFFF 0%, #FFF6F1 100%)",
            "border": "#FBE6DC",
            "text": "#3B2C26",
            "sub": "#7B6157",
            "muted": "#B79E93",
            "line": "#FAEAE2",
            "track": "#F8E6DC",
            "primary": "#FF8A65",
            "primary_dark": "#E2643C",
            "primary_soft": "#FFEDE6",
            "accent": "#FFB74D",
            "on_primary": "#FFFFFF",
            "hero_from": "#FFA57F",
            "hero_to": "#E4572E",
            "hero_text": "#FFFFFF",
            "hero_border": "rgba(255, 255, 255, 0.30)",
            "nav": "#F0754B",
            "nav_text": "#ffffff",
        },
    },
    {
        "id": "lavender",
        "name": "紫雾",
        "subtitle": "Lv2 解锁 · 安静柔和",
        "desc": "淡化的紫罗兰，像傍晚起雾时那片天色。",
        "emoji": "🪻",
        "rarity": "rare",
        "unlock_type": "level",
        "min_level": 2,
        "dark": False,
        "tags": ["柔和", "文艺"],
        "tokens": {
            "bg": "#F8F5FE",
            "glow": "rgba(140, 110, 255, 0.12)",
            "card": "#FFFFFF",
            "card_grad": "linear-gradient(168deg, #FFFFFF 0%, #F8F4FF 100%)",
            "border": "#EBE4FB",
            "text": "#2F2747",
            "sub": "#6A5E8A",
            "muted": "#A79CC2",
            "line": "#F0EAFB",
            "track": "#EDE5FA",
            "primary": "#8A6BFF",
            "primary_dark": "#6B4BE0",
            "primary_soft": "#F1ECFF",
            "accent": "#FF8FB1",
            "on_primary": "#FFFFFF",
            "hero_from": "#A183FF",
            "hero_to": "#5B3FD6",
            "hero_text": "#FFFFFF",
            "hero_border": "rgba(255, 255, 255, 0.26)",
            "nav": "#6C4BE6",
            "nav_text": "#ffffff",
        },
    },
    {
        "id": "glacier",
        "name": "冰川",
        "subtitle": "Lv3 解锁 · 冷冽通透",
        "desc": "冰蓝里掺一点青，深色字压在冷白底上，像刚擦过的玻璃。",
        "emoji": "🧊",
        "rarity": "rare",
        "unlock_type": "level",
        "min_level": 3,
        "dark": False,
        "tags": ["冷调", "通透"],
        "tokens": {
            "bg": "#F2F9FB",
            "glow": "rgba(56, 190, 210, 0.12)",
            "card": "#FFFFFF",
            "card_grad": "linear-gradient(168deg, #FFFFFF 0%, #F3FBFD 100%)",
            "border": "#DEF0F5",
            "text": "#20343C",
            "sub": "#56707B",
            "muted": "#93A9B2",
            "line": "#E7F4F8",
            "track": "#E2F2F6",
            "primary": "#2BB8D6",
            "primary_dark": "#16869F",
            "primary_soft": "#E6F7FB",
            "accent": "#37C2B8",
            "on_primary": "#FFFFFF",
            "hero_from": "#56CBE1",
            "hero_to": "#1A7C96",
            "hero_text": "#FFFFFF",
            "hero_border": "rgba(255, 255, 255, 0.26)",
            "nav": "#1C93AD",
            "nav_text": "#ffffff",
        },
    },
    {
        "id": "ink",
        "name": "墨夜",
        "subtitle": "Lv3 解锁 · 深色 · 墨玉",
        "desc": "接近纯黑的墨底配青瓷绿，安静，但字和按钮都够亮。",
        "emoji": "🖋️",
        "rarity": "epic",
        "unlock_type": "level",
        "min_level": 3,
        "dark": True,
        "tags": ["深色", "沉稳"],
        "tokens": {
            "bg": "#121417",
            "glow": "rgba(96, 200, 178, 0.10)",
            "card": "#1A1D22",
            "card_grad": "linear-gradient(168deg, #1F2329 0%, #15181C 100%)",
            "border": "#282C34",
            "text": "#E8EBEF",
            "sub": "#A1A9B5",
            "muted": "#6F7785",
            "line": "#23272E",
            "track": "#1F242B",
            "primary": "#5FD3B4",
            "primary_dark": "#359E84",
            "primary_soft": "#17302B",
            "accent": "#E4C07A",
            "on_primary": "#08201A",
            "hero_from": "#2B4C45",
            "hero_to": "#0E1416",
            "hero_text": "#EAF7F2",
            "hero_border": "rgba(95, 211, 180, 0.35)",
            "nav": "#14181A",
            "nav_text": "#ffffff",
        },
    },
    {
        "id": "nebula",
        "name": "星云",
        "subtitle": "Lv3 解锁 · 深色 · 星云",
        "desc": "深紫压到墨蓝的夜空底，主色带一点电光紫，晚上刷题很有感觉。",
        "emoji": "🌠",
        "rarity": "legend",
        "unlock_type": "level",
        "min_level": 3,
        "dark": True,
        "tags": ["深色", "浪漫"],
        "tokens": {
            "bg": "#0E0B1A",
            "glow": "rgba(150, 110, 255, 0.14)",
            "card": "#171225",
            "card_grad": "linear-gradient(168deg, #1D1731 0%, #120E1F 100%)",
            "border": "#272040",
            "text": "#EDE8FF",
            "sub": "#A79BC6",
            "muted": "#7A6F99",
            "line": "#241E38",
            "track": "#1C1730",
            "primary": "#9B6BFF",
            "primary_dark": "#6E45D8",
            "primary_soft": "#241A3D",
            "accent": "#35D6FF",
            "on_primary": "#FFFFFF",
            "hero_from": "#4B2E8A",
            "hero_to": "#150C28",
            "hero_text": "#F3EDFF",
            "hero_border": "rgba(155, 107, 255, 0.38)",
            "nav": "#150F26",
            "nav_text": "#ffffff",
        },
    },
    # unlock_type="reward"：既不是等级解锁，也不在商店出售，
    # 只能靠「每日任务累计完成 14 天」这类渠道拿到（本文件之外的发放入口）。
    {
        "id": "quest",
        "name": "落日远征",
        "subtitle": "任务限定 · 每日坚持 14 天",
        "desc": "橘红与暖白，像收工时的晚霞。只有坚持做每日任务的人才拿得到。",
        "emoji": "🌇",
        "rarity": "limited",
        "unlock_type": "reward",
        "min_level": 0,
        "reward_hint": "每日任务累计完成 14 天",
        "dark": False,
        "tags": ["限定", "任务"],
        "tokens": {
            "bg": "#FDF6F0",
            "glow": "rgba(242, 118, 46, 0.12)",
            "card": "#FFFFFF",
            "card_grad": "linear-gradient(168deg, #FFFFFF 0%, #FFF6EF 100%)",
            "border": "#F6E6D9",
            "text": "#3B2B22",
            "sub": "#7A6255",
            "muted": "#B39C8D",
            "line": "#F5E9DF",
            "track": "#F3E7DC",
            "primary": "#F2762E",
            "primary_dark": "#C85A1C",
            "primary_soft": "#FDEDE2",
            "accent": "#FFB020",
            "on_primary": "#FFFFFF",
            "hero_from": "#FF9A4D",
            "hero_to": "#E0561B",
            "hero_text": "#FFFFFF",
            "hero_border": "rgba(255, 255, 255, 0.25)",
            "nav": "#D9631F",
            "nav_text": "#ffffff",
        },
    },
    # unlock_type="reward"：完成章节拼图（第 2 章）获得，不上架商店、不看等级。
    {
        "id": "puzzle_ocean",
        "name": "拼图·深海蓝",
        "subtitle": "拼图限定 · 完成第 2 章拼图",
        "desc": "鲸鱼拼图拼好时的那片海，蓝得干净又有层次。只有亲手拼完第 2 章拼图的人才拿得到。",
        "emoji": "🧩",
        "rarity": "limited",
        "unlock_type": "reward",
        "min_level": 0,
        "reward_hint": "完成第 2 章拼图获得",
        "dark": False,
        "tags": ["限定", "拼图"],
        "tokens": {
            "bg": "#EEF7FD",
            "glow": "rgba(28, 176, 246, 0.14)",
            "card": "#FFFFFF",
            "card_grad": "linear-gradient(168deg, #FFFFFF 0%, #F0F8FE 100%)",
            "border": "#DCEBF8",
            "text": "#16324A",
            "sub": "#557087",
            "muted": "#8FA6BA",
            "line": "#E4EFF8",
            "track": "#E3EEF8",
            "primary": "#1CB0F6",
            "primary_dark": "#0E86C6",
            "primary_soft": "#E2F3FE",
            "accent": "#17C3B2",
            "on_primary": "#FFFFFF",
            "hero_from": "#38B6F5",
            "hero_to": "#0A4C80",
            "hero_text": "#FFFFFF",
            "hero_border": "rgba(255, 255, 255, 0.24)",
            "nav": "#0F7FD0",
            "nav_text": "#ffffff",
        },
    },
]


# ===== 查询 =====
def find_skin(skin_id: str | None) -> dict | None:
    for skin in SKINS:
        if skin["id"] == skin_id:
            return skin
    return None


def default_skin() -> dict:
    return find_skin(DEFAULT_SKIN) or SKINS[0]


def rarity_of(skin: dict) -> dict:
    return RARITIES.get(skin.get("rarity", "normal"), RARITIES["normal"])


# ===== 解锁判断 =====
def is_unlocked(
    skin: dict,
    level: int,
    total_stars: int = 0,
    max_stars: int = 0,
    owned: set[str] | None = None,
) -> bool:
    """
    解锁条件，命中任意一条即可：
    · 已拥有（owned）——商店买到或任务奖励，和等级解锁互不冲突
    · reward 限定款：只能靠拥有，等级再高也不解锁
    · full_stars 限定款：全部关卡满星
    · level 等级款：达到 min_level
    full_stars 需要 max_stars > 0（一关都没有时不算解锁，不然新用户白拿限定皮肤）。
    """
    if owned and skin["id"] in owned:
        return True
    kind = skin.get("unlock_type")
    if kind == "reward":
        return False
    if kind == "full_stars":
        return max_stars > 0 and total_stars >= max_stars
    return int(level) >= int(skin.get("min_level", 1))


def unlock_hint(
    skin: dict,
    level: int,
    total_stars: int = 0,
    max_stars: int = 0,
    owned: set[str] | None = None,
) -> str:
    """一句话说明怎么解锁，直接给前端显示，前端不再拼字符串"""
    if owned and skin["id"] in owned:
        return "已拥有"
    kind = skin.get("unlock_type")
    if kind == "reward":
        return skin.get("reward_hint") or "完成任务或成就后解锁"
    if kind == "full_stars":
        if max_stars <= 0:
            return "通关任意关卡后开始计算"
        return f"已获 {total_stars}/{max_stars} 星"
    left = max(int(skin.get("min_level", 1)) - int(level), 0)
    if left <= 0:
        return "已解锁"
    return f"Lv{skin['min_level']} 解锁 · 还差 {left} 级"


def _public(
    skin: dict,
    level: int,
    equipped: str,
    total_stars: int,
    max_stars: int,
    owned: set[str] | None = None,
) -> dict:
    rarity = rarity_of(skin)
    unlocked = is_unlocked(skin, level, total_stars, max_stars, owned)
    kind = skin.get("unlock_type")
    owned_this = bool(owned and skin["id"] in owned)
    # 解锁来源：level（等级）/ stars（满星）/ shop（金币买）/ reward（任务成就）/ ""（未解锁）
    if owned_this:
        via = "reward" if kind == "reward" else "shop"
    elif kind == "level" and int(level) >= int(skin["min_level"]):
        via = "level"
    elif unlocked:
        via = "stars"
    else:
        via = ""
    return {
        "id": skin["id"],
        "name": skin["name"],
        "subtitle": skin["subtitle"],
        "desc": skin["desc"],
        "emoji": skin["emoji"],
        "dark": bool(skin["dark"]),
        "tags": list(skin["tags"]),
        "unlock_type": skin["unlock_type"],
        "min_level": int(skin["min_level"]),
        "rarity": skin["rarity"],
        "rarity_name": rarity["name"],
        "rarity_color": rarity["color"],
        "rarity_light": rarity["light"],
        "tokens": dict(skin["tokens"]),
        "unlocked": unlocked,
        "equipped": skin["id"] == equipped,
        "unlock_hint": unlock_hint(skin, level, total_stars, max_stars, owned),
        "levels_left": max(int(skin["min_level"]) - int(level), 0)
        if kind == "level"
        else 0,
        "via": via,
    }


def skins_state(
    level: int,
    equipped: str | None = None,
    total_stars: int = 0,
    max_stars: int = 0,
    owned: set[str] | None = None,
) -> list[dict]:
    """
    全部皮肤 + 解锁/佩戴状态。
    equipped 传空或传了不存在的 id 时，回落到默认皮肤，
    这样即使数据库里存了个已下线的皮肤 id，页面也不会没有主色可用。
    """
    current = equipped if find_skin(equipped) else DEFAULT_SKIN
    return [
        _public(skin, level, current, total_stars, max_stars, owned)
        for skin in SKINS
    ]


def equipped_skin(equipped: str | None) -> dict:
    """当前佩戴的皮肤（带解锁信息），给 /profile/stats 用"""
    return find_skin(equipped) or default_skin()


def skin_payload(
    level: int,
    equipped: str | None,
    total_stars: int = 0,
    max_stars: int = 0,
) -> dict:
    """当前皮肤的精简结构：前端一进页面就能先套色，不用等全量列表"""
    skin = equipped_skin(equipped)
    rarity = rarity_of(skin)
    return {
        "id": skin["id"],
        "name": skin["name"],
        "emoji": skin["emoji"],
        "dark": bool(skin["dark"]),
        "rarity": skin["rarity"],
        "rarity_name": rarity["name"],
        "tokens": dict(skin["tokens"]),
    }


def skins_unlocked_between(
    old_level: int,
    new_level: int,
    total_stars: int = 0,
    max_stars: int = 0,
) -> list[dict]:
    """本次升级新解锁的皮肤（按等级解锁的那些）"""
    result = []
    for skin in SKINS:
        if skin["unlock_type"] != "level":
            continue
        if int(old_level) < int(skin["min_level"]) <= int(new_level):
            result.append(
                {
                    "id": skin["id"],
                    "name": skin["name"],
                    "emoji": skin["emoji"],
                    "rarity": skin["rarity"],
                    "light": rarity_of(skin)["light"],
                }
            )
    return result
