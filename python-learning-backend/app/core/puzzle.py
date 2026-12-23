"""
章节拼图（全站唯一口径）

规则：
- 每一章（Unit）对应一幅专属拼图，插画主题由章节顺序决定（style）；
- 每章关卡数 = 拼图的列数，拼图固定 2 行，即每关对应一整列、共 2 块碎片；
- 关卡「首次通关」即解锁对应列的 2 块碎片；
- 拼图进度直接从 UserProgress.is_completed 推导，不单独落库：
  老用户之前通关过的关卡会自动算成已收集，重复闯关也不会重复发碎片。

返回给前端的每章结构里，`levels` 与拼图列一一对应（左到右），
前端按列的 completed 决定哪些碎片揭晓。
"""

from sqlalchemy.orm import Session

from app.models.course import Course, Level, Unit
from app.models.progress import UserProgress

# 每关通关后解锁的碎片数（2 行拼图 → 每列 2 块）
PIECES_PER_LEVEL = 2
ROWS = 2

# 专属插画主题（与小程序 utils/puzzle-art.js 的 style 对应）
PUZZLE_STYLES = ["snake", "ocean", "strings"]

# 章节主色（与首页 UNIT_COLORS 保持一致）
PUZZLE_COLORS = ["#58CC02", "#1CB0F6", "#CE82FF", "#FF9600", "#FF4B4B"]


def _ordered_units(db: Session) -> list[Unit]:
    return (
        db.query(Unit)
        .join(Course, Unit.course_id == Course.id)
        .order_by(Course.order_index, Course.id, Unit.order_index, Unit.id)
        .all()
    )


def _completed_level_ids(db: Session, user_id: int) -> set[int]:
    rows = (
        db.query(UserProgress.level_id)
        .filter(
            UserProgress.user_id == user_id,
            UserProgress.is_completed.is_(True),
        )
        .all()
    )
    return {row[0] for row in rows}


def _sorted_levels(unit: Unit):
    return sorted(
        unit.levels or [],
        key=lambda lv: (lv.order_index if lv.order_index is not None else 0, lv.id),
    )


def build_puzzles(db: Session, user_id: int) -> dict:
    """全部章节拼图 + 碎片进度 + 总览"""
    done_ids = _completed_level_ids(db, user_id)
    puzzles = []
    total_pieces = 0
    collected_pieces = 0
    completed_puzzles = 0

    for i, unit in enumerate(_ordered_units(db)):
        levels = _sorted_levels(unit)
        if not levels:
            continue

        level_nodes = []
        done_cols = 0
        next_level = None

        for j, lv in enumerate(levels):
            done = lv.id in done_ids
            if done:
                done_cols += 1
            elif next_level is None:
                next_level = {
                    "id": lv.id,
                    "title": lv.title,
                    "no": j + 1,
                }
            level_nodes.append(
                {
                    "id": lv.id,
                    "title": lv.title,
                    "no": j + 1,
                    "completed": done,
                    "pieces": PIECES_PER_LEVEL,
                }
            )

        piece_count = len(levels) * PIECES_PER_LEVEL
        collected_count = done_cols * PIECES_PER_LEVEL
        complete = done_cols >= len(levels)
        percent = round(collected_count / piece_count * 100) if piece_count else 0

        total_pieces += piece_count
        collected_pieces += collected_count
        if complete:
            completed_puzzles += 1

        puzzles.append(
            {
                "unit_id": unit.id,
                "title": unit.title,
                "description": unit.description or "",
                "order": len(puzzles) + 1,
                "style": PUZZLE_STYLES[i % len(PUZZLE_STYLES)],
                "color": PUZZLE_COLORS[i % len(PUZZLE_COLORS)],
                "piece_count": piece_count,
                "collected_count": collected_count,
                "percent": percent,
                "complete": complete,
                "level_count": len(levels),
                "levels": level_nodes,
                "next_level": next_level,
            }
        )

    return {
        "total": len(puzzles),
        "completed": completed_puzzles,
        "total_pieces": total_pieces,
        "collected_pieces": collected_pieces,
        "percent": round(collected_pieces / total_pieces * 100) if total_pieces else 0,
        "puzzles": puzzles,
    }


def level_reward(db: Session, user_id: int, level_id: int) -> dict | None:
    """
    某一关「刚首次通关」时该发的拼图奖励。
    调用方已确认是首次通关；这里算这一章最新的碎片进度，返回给结算页展示。
    """
    level = db.query(Level).filter(Level.id == level_id).first()
    if level is None:
        return None
    unit = db.query(Unit).filter(Unit.id == level.unit_id).first()
    if unit is None:
        return None

    levels = _sorted_levels(unit)
    if not levels:
        return None

    done_ids = _completed_level_ids(db, user_id)
    done_cols = sum(1 for lv in levels if lv.id in done_ids)
    total = len(levels) * PIECES_PER_LEVEL
    collected = min(total, done_cols * PIECES_PER_LEVEL)

    return {
        "puzzle_earned": True,
        "puzzle_pieces": PIECES_PER_LEVEL,
        "puzzle_title": unit.title,
        "puzzle_unit_id": unit.id,
        "puzzle_collected": collected,
        "puzzle_total": total,
        "puzzle_complete": done_cols >= len(levels),
    }
