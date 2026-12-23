from pydantic import BaseModel


class PuzzleLevelOut(BaseModel):
    """拼图的一列（对应本章一关）；通关后该列 2 块碎片一起解锁"""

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


class PuzzleOut(BaseModel):
    """某一章的专属拼图与碎片进度"""

    unit_id: int
    title: str
    description: str = ""
    order: int
    style: str                 # 插画主题：snake / ocean / strings
    color: str                 # 章节主色
    piece_count: int           # 总碎片数 = 关卡数 × 2
    collected_count: int       # 已收集碎片数
    percent: int
    complete: bool
    level_count: int
    levels: list[PuzzleLevelOut]
    next_level: PuzzleNextLevelOut | None = None


class PuzzlesOut(BaseModel):
    """拼图总览：顶部统计 + 各章节拼图"""

    total: int
    completed: int
    total_pieces: int
    collected_pieces: int
    percent: int
    puzzles: list[PuzzleOut]
