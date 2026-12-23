"""
章节拼图（全站唯一口径）

规则：
- 每一章（Unit）对应一幅专属拼图，插画主题由章节顺序决定（style）；
- 拼图块数按章节关卡数排布（关卡少时一关发多块，保证拼图有足够块数可玩）：
    1 关 → 2×2 = 4 块（每关 4 块）
    2 关 → 4×2 = 8 块（每关 4 块）
    3 关 → 3×3 = 9 块（每关 3 块）
    4 关 → 4×3 = 12 块（每关 3 块）
    5 关及以上 → n×2 块（每关 2 块）
- 每关「首次通关」从本章**还没拥有的碎片编号**里随机抽 N 块发放（随机、不重复）；
- 碎片落库在 user_puzzle_pieces（user_id + unit_id + piece_no 唯一）；
- 老用户进度：进入拼图页 / 首次结算时按「已通关关卡数 × 每关碎片数」自动补齐随机碎片，
  补发也只从还没拥有的编号里随机抽，不重复；
- 拼图由用户自己在拼图页拼好：调 POST /puzzles/{unit_id}/complete 校验「碎片是否集齐」，
  通过后发一次奖励（金币 + 专属头像框 / 皮肤 / 称号），记录在 user_puzzles，幂等不重复发。
"""

import random
from datetime import datetime

from sqlalchemy.orm import Session

from app.core import inventory
from app.models.course import Course, Level, Unit
from app.models.progress import UserProgress
from app.models.puzzle import UserPuzzle, UserPuzzlePiece
from app.models.user import User

# 拼图板固定 640×400 的插画区域，列/行按章节关卡数切分
PIECE_W = 640
PIECE_H = 400

# 完成拼图的奖励：按章节顺序循环取（题库 3 章正好各拿一个专属外观）
PUZZLE_REWARDS = [
    {
        "coins": 60,
        "kind": "frame",
        "ref": "f16",
        "name": "拼图新星",
        "emoji": "🧩",
        "label": "专属头像框",
        "hint": "完成第 1 章拼图获得",
    },
    {
        "coins": 100,
        "kind": "skin",
        "ref": "puzzle_ocean",
        "name": "拼图·深海蓝",
        "emoji": "🌊",
        "label": "专属皮肤",
        "hint": "完成第 2 章拼图获得",
    },
    {
        "coins": 150,
        "kind": "title",
        "ref": "puzzleking",
        "name": "拼图大师",
        "emoji": "👑",
        "label": "专属称号",
        "hint": "完成第 3 章拼图获得",
    },
]


def layout_for(level_count: int) -> dict:
    """
    按关卡数决定拼图排布与每关发放的碎片数。
    保证 cols × rows == level_count × per_level。
    """
    n = max(int(level_count or 0), 1)
    if n == 1:
        cols, rows, per = 2, 2, 4
    elif n == 2:
        cols, rows, per = 4, 2, 4
    elif n == 3:
        cols, rows, per = 3, 3, 3
    elif n == 4:
        cols, rows, per = 4, 3, 3
    else:
        cols, rows, per = n, 2, 2
    return {
        "cols": cols,
        "rows": rows,
        "per_level": per,
        "piece_count": cols * rows,
    }


def reward_for_index(index: int) -> dict:
    return PUZZLE_REWARDS[int(index) % len(PUZZLE_REWARDS)]


# ===== 查询辅助 =====
def _ordered_units(db: Session) -> list[Unit]:
    return (
        db.query(Unit)
        .join(Course, Unit.course_id == Course.id)
        .order_by(Course.order_index, Course.id, Unit.order_index, Unit.id)
        .all()
    )


def _sorted_levels(unit: Unit):
    return sorted(
        unit.levels or [],
        key=lambda lv: (lv.order_index if lv.order_index is not None else 0, lv.id),
    )


def _completed_level_ids(db: Session, user_id: int, unit_id: int | None = None) -> set[int]:
    query = (
        db.query(UserProgress.level_id)
        .join(Level, Level.id == UserProgress.level_id)
        .filter(
            UserProgress.user_id == user_id,
            UserProgress.is_completed.is_(True),
        )
    )
    if unit_id is not None:
        query = query.filter(Level.unit_id == unit_id)
    return {int(row[0]) for row in query.all()}


def _owned_piece_nos(db: Session, user_id: int, unit_id: int) -> set[int]:
    rows = (
        db.query(UserPuzzlePiece.piece_no)
        .filter(
            UserPuzzlePiece.user_id == user_id,
            UserPuzzlePiece.unit_id == unit_id,
        )
        .all()
    )
    return {int(row[0]) for row in rows}


def _finished_map(db: Session, user_id: int) -> dict[int, UserPuzzle]:
    rows = (
        db.query(UserPuzzle)
        .filter(UserPuzzle.user_id == user_id, UserPuzzle.completed.is_(True))
        .all()
    )
    return {row.unit_id: row for row in rows}


# ===== 随机发碎片 =====
def _sync_pieces(
    db: Session,
    user_id: int,
    unit: Unit,
    done_count: int | None = None,
) -> tuple[set[int], list[int], dict]:
    """
    让用户的本章碎片数对齐「已通关关卡数 × 每关碎片数」：
    差多少就从**还没拥有的编号**里随机抽多少，绝不重复发放。
    返回 (当前拥有的编号集合, 本次新增的编号, layout)，不 commit。
    """
    levels = _sorted_levels(unit)
    layout = layout_for(len(levels))
    total = layout["piece_count"]
    if done_count is None:
        done_count = sum(1 for lv in levels if lv.id in _completed_level_ids(db, user_id, unit.id))
    owned = _owned_piece_nos(db, user_id, unit.id)
    target = min(total, max(int(done_count or 0), 0) * layout["per_level"])
    need = target - len(owned)
    added: list[int] = []
    if need > 0:
        candidates = [i for i in range(total) if i not in owned]
        pick = random.sample(candidates, min(need, len(candidates)))
        added = sorted(pick)
        for no in added:
            db.add(UserPuzzlePiece(user_id=user_id, unit_id=unit.id, piece_no=no))
        owned = owned | set(added)
    return owned, added, layout


def _reward_payload(index: int, claimed: bool, owned_items: set[str] | None = None) -> dict:
    reward = reward_for_index(index)
    ref = reward["ref"]
    owned = bool(owned_items and ref in owned_items)
    return {
        "coins": int(reward["coins"]),
        "kind": reward["kind"],
        "ref": ref,
        "name": reward["name"],
        "emoji": reward["emoji"],
        "label": reward["label"],
        "hint": reward["hint"],
        "claimed": bool(claimed),
        "owned": owned or bool(claimed),
    }


# ===== 对外：总览 =====
def build_puzzles(db: Session, user_id: int) -> dict:
    """全部章节拼图 + 碎片进度 + 奖励状态（会顺手补齐老用户欠发的碎片）"""
    units = _ordered_units(db)
    finished = _finished_map(db, user_id)
    owned_items = (
        inventory.owned_refs(db, user_id, "frame")
        | inventory.owned_refs(db, user_id, "skin")
        | inventory.owned_refs(db, user_id, "title")
    )

    puzzles = []
    total_pieces = 0
    collected_pieces = 0
    completed = 0
    ready_count = 0
    dirty = False

    for i, unit in enumerate(units):
        levels = _sorted_levels(unit)
        if not levels:
            continue

        layout = layout_for(len(levels))
        done_ids = _completed_level_ids(db, user_id, unit.id)
        done_count = sum(1 for lv in levels if lv.id in done_ids)
        owned, added, _ = _sync_pieces(db, user_id, unit, done_count)
        if added:
            dirty = True

        total = layout["piece_count"]
        collected = len(owned)
        ready = collected >= total
        done_row = finished.get(unit.id)
        complete = bool(done_row and done_row.completed)

        level_nodes = []
        next_level = None
        for j, lv in enumerate(levels):
            done = lv.id in done_ids
            if not done and next_level is None:
                next_level = {"id": lv.id, "title": lv.title, "no": j + 1}
            level_nodes.append(
                {
                    "id": lv.id,
                    "title": lv.title,
                    "no": j + 1,
                    "completed": done,
                    "pieces": layout["per_level"],
                }
            )

        total_pieces += total
        collected_pieces += collected
        if complete:
            completed += 1
        if ready and not complete:
            ready_count += 1

        puzzles.append(
            {
                "unit_id": unit.id,
                "title": unit.title,
                "description": unit.description or "",
                "order": len(puzzles) + 1,
                "style": ("snake", "ocean", "strings")[i % 3],
                "color": ("#58CC02", "#1CB0F6", "#CE82FF", "#FF9600", "#FF4B4B")[i % 5],
                "cols": layout["cols"],
                "rows": layout["rows"],
                "piece_count": total,
                "pieces_per_level": layout["per_level"],
                "level_count": len(levels),
                "collected_count": collected,
                "pieces": sorted(owned),
                "percent": round(collected / total * 100) if total else 0,
                "ready": ready and not complete,
                "complete": complete,
                "reward": _reward_payload(i, complete, owned_items),
                "levels": level_nodes,
                "next_level": next_level,
            }
        )

    if dirty:
        db.commit()

    return {
        "total": len(puzzles),
        "completed": completed,
        "ready": ready_count,
        "total_pieces": total_pieces,
        "collected_pieces": collected_pieces,
        "percent": round(collected_pieces / total_pieces * 100) if total_pieces else 0,
        "puzzles": puzzles,
    }


def _reward_for_unit(db: Session, unit: Unit) -> tuple[int, dict]:
    """按章节顺序找到该章的奖励配置与序号（0 起）"""
    ordered = _ordered_units(db)
    index = 0
    for i, u in enumerate(ordered):
        if u.id == unit.id:
            index = i
            break
    return index, reward_for_index(index)


# ===== 对外：首次通关发碎片（结算时调用） =====
def level_reward(db: Session, user_id: int, level_id: int) -> dict:
    """
    某一关「刚首次通关」时调用：按该章当前已通关关卡数补齐随机碎片。
    返回结算页需要的拼图字段（本次新增块数、块编号、章节累计进度）。
    """
    level = db.query(Level).filter(Level.id == level_id).first()
    if level is None:
        return {}
    unit = db.query(Unit).filter(Unit.id == level.unit_id).first()
    if unit is None:
        return {}

    levels = _sorted_levels(unit)
    if not levels:
        return {}

    done_ids = _completed_level_ids(db, user_id, unit.id)
    done_count = sum(1 for lv in levels if lv.id in done_ids)
    owned, added, layout = _sync_pieces(db, user_id, unit, done_count)
    if added:
        db.commit()

    total = layout["piece_count"]
    collected = len(owned)
    return {
        "puzzle_earned": bool(added),
        "puzzle_pieces": len(added),
        "puzzle_piece_nos": added,
        "puzzle_title": unit.title,
        "puzzle_unit_id": unit.id,
        "puzzle_collected": collected,
        "puzzle_total": total,
        "puzzle_complete": collected >= total,
    }


# ===== 对外：完成拼图领奖 =====
def finish_puzzle(db: Session, user: User, unit_id: int) -> dict | None:
    """
    用户在拼图页亲手拼好之后调用：
      · 校验碎片是否集齐（不齐抛 ValueError，由路由转 400）；
      · 集齐则发一次奖励（金币 + 专属外观）并标记完成，重复调用幂等不重复发。
    单元不存在返回 None（路由转 404）。
    """
    unit = db.query(Unit).filter(Unit.id == unit_id).first()
    if unit is None:
        return None

    levels = _sorted_levels(unit)
    if not levels:
        return None

    done_ids = _completed_level_ids(db, user.id, unit.id)
    done_count = sum(1 for lv in levels if lv.id in done_ids)
    owned, added, layout = _sync_pieces(db, user.id, unit, done_count)
    if added:
        db.commit()

    total = layout["piece_count"]
    collected = len(owned)
    if collected < total:
        raise ValueError(f"碎片还没集齐（{collected}/{total}），去通关本章关卡收集吧")

    row = (
        db.query(UserPuzzle)
        .filter(UserPuzzle.user_id == user.id, UserPuzzle.unit_id == unit.id)
        .first()
    )
    index, reward = _reward_for_unit(db, unit)

    if row is not None and row.completed:
        return {
            "unit_id": unit.id,
            "title": unit.title,
            "completed": True,
            "already": True,
            "coins_gained": 0,
            "coins_total": int(user.coins or 0),
            "reward": _reward_payload(index, True),
            "message": "这幅拼图已经拼好并领过奖励啦",
        }

    if row is None:
        row = UserPuzzle(user_id=user.id, unit_id=unit.id)
        db.add(row)

    coins = int(reward["coins"])
    user.coins = int(user.coins or 0) + coins
    inventory.add_decor(db, user.id, reward["kind"], reward["ref"])

    row.completed = True
    row.coins_awarded = coins
    row.reward_kind = reward["kind"]
    row.reward_ref = reward["ref"]
    row.completed_at = datetime.utcnow()
    db.commit()

    return {
        "unit_id": unit.id,
        "title": unit.title,
        "completed": True,
        "already": False,
        "coins_gained": coins,
        "coins_total": int(user.coins or 0),
        "reward": _reward_payload(index, True),
        "message": f"拼图完成！+{coins} 金币 · 获得{reward['label']}「{reward['name']}」",
    }
