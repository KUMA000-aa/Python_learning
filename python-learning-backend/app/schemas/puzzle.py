from pydantic import BaseModel


class PuzzleLevelOut(BaseModel):
    """拼图对应的本章关卡：首次通关按进度攒 pieces 块不重复碎片（关卡多时可能为 0）"""

    id: int
    title: str
    no: int
    completed: bool
    pieces: int


class PuzzleNextLevelOut(BaseModel):
    """本章下一关：点「去闯关」时给个跳转入口"""

    id: int
    title: str
    no: int


class PuzzleRewardOut(BaseModel):
    """完成拼图的奖励：金币 + 专属外观（头像框 / 皮肤 / 称号）"""

    coins: int
    kind: str               # frame / skin / title
    ref: str                # 外观 id
    name: str
    emoji: str
    label: str              # 专属头像框 / 专属皮肤 / 专属称号
    hint: str = ""          # 获取方式一句话
    claimed: bool = False   # 是否已领过
    owned: bool = False     # 是否已拥有该外观


class PuzzleOut(BaseModel):
    """某一章的专属拼图与碎片 / 拼图 / 领奖状态"""

    unit_id: int
    title: str
    description: str = ""
    order: int
    style: str                 # 插画主题：snake / ocean / strings
    color: str                 # 章节主色
    cols: int                  # 拼图列数
    rows: int                  # 拼图行数
    piece_count: int           # 总碎片数 = cols × rows（每幅拼图最多 16 块）
    pieces_per_level: int      # 单关首次通关最多能攒到几块碎片（关卡少时为 2~4，关卡多时为 1）
    levels_per_piece: int = 1  # 攒 1 块碎片平均要过几关（关卡多时 > 1，部分碎片要连过 2~N 关）
    level_count: int
    collected_count: int       # 已收集碎片数
    pieces: list[int]          # 已收集的碎片编号（0 起，按行优先）
    percent: int
    ready: bool                # 碎片已集齐，等用户去拼图页拼好领奖
    complete: bool             # 拼图已拼好并领过奖励
    reward: PuzzleRewardOut
    levels: list[PuzzleLevelOut]
    next_level: PuzzleNextLevelOut | None = None


class PuzzlesOut(BaseModel):
    """拼图总览：顶部统计 + 各章节拼图"""

    total: int
    completed: int             # 已拼好的拼图数
    ready: int = 0             # 碎片集齐待拼的拼图数
    total_pieces: int
    collected_pieces: int
    percent: int
    puzzles: list[PuzzleOut]


class PuzzleCompleteOut(BaseModel):
    """完成拼图领奖结果（重复调用幂等，already=true 且不再发奖）"""

    unit_id: int
    title: str
    completed: bool = True
    already: bool = False
    coins_gained: int = 0
    coins_total: int = 0
    reward: PuzzleRewardOut
    message: str = ""
