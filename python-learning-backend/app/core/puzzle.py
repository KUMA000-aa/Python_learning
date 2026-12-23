"""
章节拼图（全站唯一口径）

规则：
- 每一章（Unit）对应一幅专属拼图，插画主题由章节顺序决定（style）；
- **每幅拼图最多 16 块**；拼图块数按章节关卡数排布：
    · 关卡少（1~8 关）：一关发多块
        1 关 → 2×2 = 4 块（每关 4 块）
        2 关 → 4×2 = 8 块（每关 4 块）
        3 关 → 3×3 = 9 块（每关 3 块）
        4 关 → 4×3 = 12 块（每关 3 块）
        5~8 关 → n×2 块（每关 2 块，10 / 12 / 14 / 16 块）
    · 关卡多（≥9 关）：块数封顶 16 块，从候选网格里取不超过关卡数的最大块数，
      多出来的关卡靠「完成多关才攒到 1 块碎片」摊平（每关平均 ≤ 1 块）：
        9 关 → 3×3 = 9 块（每关 1 块）
        10~11 关 → 5×2 = 10 块（部分碎片要连过 2 关）
        12~14 关 → 4×3 = 12 块（部分碎片要连过 2 关）
        15 关 → 5×3 = 15 块（每关 1 块）
        16 关 → 4×4 = 16 块（每关 1 块）
        17 关及以上 → 4×4 = 16 块（每 2 关左右攒 1 块，关卡越多每块要过的关越多）
- 每关「首次通关」按进度随机从本章**还没拥有的碎片编号**里抽（随机、不重复）：
  已攒碎片数 = earned_pieces(已通关关卡数)，本次新增 = 通关前后的差值（可能是 0 块）；
- 碎片落库在 user_puzzle_pieces（user_id + unit_id + piece_no 唯一）；
- 老用户进度：进入拼图页 / 首次结算时按 earned_pieces(已通关关卡数) 自动补齐随机碎片，
  补发也只从还没拥有的编号里随机抽，不重复；拼图块数收紧（历史碎片编号超出新块数）时清掉越界编号；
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

# 每幅拼图最多 16 块（关卡再多也不会超过）
MAX_PIECE_COUNT = 16

# 关卡多（≥9 关）时的候选网格：块数 ≤ 16，宽高比尽量贴近 640×400 的插画
_MULTI_GRIDS = [
    (4, 4),  # 16 块
    (5, 3),  # 15 块
    (4, 3),  # 12 块
    (5, 2),  # 10 块
    (3, 3),  # 9 块
]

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


def earned_pieces(done_count: int, level_count: int, piece_count: int) -> int:
    """
    已通关 done_count 关时，本章累计能攒到几块碎片（0 ~ piece_count）。
    · 关卡少（块数能被关卡数整除）：正好每关固定发 整数块；
    · 关卡多（块数 < 关卡数）：按比例四舍五入，部分碎片要连过 2 关才攒到 1 块，
      第一关和最后一关都至少能攒到 1 块（不会出现「通了关一块都没有」在首尾）。
    """
    n = max(int(level_count or 0), 1)
    total = max(int(piece_count or 0), 1)
    d = max(0, min(int(done_count or 0), n))
    if d <= 0:
        return 0
    return min(total, (d * total + n // 2) // n)


def layout_for(level_count: int) -> dict:
    """
    按关卡数决定拼图排布，**每幅拼图最多 16 块**：
      · 1~8 关：沿用一关发多块（一关 2~4 块，最多 n×2 块）；
      · ≥9 关：块数封顶 16，取不超过关卡数的最大候选网格，
        多出来的关卡靠「完成多关才攒到 1 块」摊平（levels_per_piece > 1）。
    返回 level_count / cols / rows / piece_count / pieces_per_level / levels_per_piece。
    """
    n = max(int(level_count or 0), 1)
    if n == 1:
        cols, rows = 2, 2
    elif n == 2:
        cols, rows = 4, 2
    elif n == 3:
        cols, rows = 3, 3
    elif n == 4:
        cols, rows = 4, 3
    elif n <= 8:
        cols, rows = n, 2
    else:
        cols, rows = next((c, r) for c, r in _MULTI_GRIDS if c * r <= n)

    total = cols * rows
    assert total <= MAX_PIECE_COUNT, f"拼图块数 {total} 超过上限 {MAX_PIECE_COUNT}"
    deltas = [
        earned_pieces(j, n, total) - earned_pieces(j - 1, n, total)
        for j in range(1, n + 1)
    ]
    return {
        "level_count": n,
        "cols": cols,
        "rows": rows,
        "piece_count": total,
        "pieces_per_level": max(deltas) if deltas else 1,   # 单关最多发几块
        "levels_per_piece": -(-n // total) if total < n else 1,  # 攒 1 块平均要几关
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
    让用户的本章碎片数对齐「按已通关关卡数应攒到的碎片数 earned_pieces」：
    差多少就从**还没拥有的编号**里随机抽多少，绝不重复发放；
    关卡数变少（排版收紧到 ≤16 块）时顺手清掉超出范围的旧碎片编号。
    返回 (当前拥有的编号集合, 本次新增的编号, layout)；有改动时已 commit。
    """
    levels = _sorted_levels(unit)
    layout = layout_for(len(levels))
    total = layout["piece_count"]
    if done_count is None:
        done_count = sum(1 for lv in levels if lv.id in _completed_level_ids(db, user_id, unit.id))

    # 老数据对齐：拼图块数比历史记录少时，超出 total 范围的旧碎片作废
    stale = (
        db.query(UserPuzzlePiece)
        .filter(
            UserPuzzlePiece.user_id == user_id,
            UserPuzzlePiece.unit_id == unit.id,
            UserPuzzlePiece.piece_no >= total,
        )
        .delete(synchronize_session=False)
    )
    owned = {no for no in _owned_piece_nos(db, user_id, unit.id) if 0 <= no < total}
    target = earned_pieces(done_count, len(levels), total)
    need = target - len(owned)
    added: list[int] = []
    if need > 0:
        candidates = [i for i in range(total) if i not in owned]
        pick = random.sample(candidates, min(need, len(candidates)))
        added = sorted(pick)
        for no in added:
            db.add(UserPuzzlePiece(user_id=user_id, unit_id=unit.id, piece_no=no))
        owned = owned | set(added)
    if added or stale:
        db.commit()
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

    for i, unit in enumerate(units):
        levels = _sorted_levels(unit)
        if not levels:
            continue

        layout = layout_for(len(levels))
        done_ids = _completed_level_ids(db, user_id, unit.id)
        done_count = sum(1 for lv in levels if lv.id in done_ids)
        owned, added, _ = _sync_pieces(db, user_id, unit, done_count)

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
                    # 首次通关这一关能攒到几块（关卡多时部分关卡为 0，要和后面几关一起攒满 1 块）
                    "pieces": earned_pieces(j + 1, len(levels), total)
                    - earned_pieces(j, len(levels), total),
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
                "pieces_per_level": layout["pieces_per_level"],
                "levels_per_piece": layout["levels_per_piece"],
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
