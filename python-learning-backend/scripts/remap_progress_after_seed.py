"""
版本更新后的数据迁移：重新灌入新关卡，同时保住用户已有进度。

背景：`python -m app.seed` 会清空 courses / units / levels / questions，
关卡 id 全部变化，user_progress 与 answer_records 会指向已删除的行。

做法：
1. 先把「旧关卡顺序 / 旧题目顺序 / 每人每关的星级与分数 / 每条作答」读进内存；
2. 调 seed() 灌入新关卡（19 关）；
3. 调 seed_leaderboard() 重建排行榜演示同学（只动 demo_ 账号）；
4. 按「第 i 关 → 新库第 i 关、第 j 题 → 新库第 j 题」的顺序把旧数据映射回去，
   映射不到的（新关卡变多了不会出现，变少才会）直接丢弃。

可重复运行：第二次跑时旧关卡已经被替换，快照里就是当前数据，映射结果不变。
运行：python scripts/remap_progress_after_seed.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import text  # noqa: E402

from app.core.database import SessionLocal  # noqa: E402
from app.seed import seed  # noqa: E402
from app.seed_leaderboard import seed_leaderboard  # noqa: E402


def snapshot():
    """把旧关卡结构、进度、作答全部读进内存（按 id 升序 = 关卡顺序）"""
    db = SessionLocal()
    try:
        levels = db.execute(text("SELECT id FROM levels ORDER BY id")).scalars().all()
        questions = {}
        for level_id in levels:
            questions[level_id] = (
                db.execute(
                    text(
                        "SELECT id FROM questions WHERE level_id = :lid "
                        "ORDER BY order_index, id"
                    ),
                    {"lid": level_id},
                )
                .scalars()
                .all()
            )

        progress = db.execute(
            text(
                "SELECT user_id, level_id, is_completed, score, stars, best_score, "
                "attempts, exp_awarded, exp_gained FROM user_progress"
            )
        ).all()

        answers = db.execute(
            text(
                "SELECT user_id, question_id, level_id, user_answer, is_correct, "
                "duration_ms, answered_at FROM answer_records"
            )
        ).all()

        data = {
            "levels": list(levels),
            "questions": questions,
            "progress": [tuple(row) for row in progress],
            "answers": [tuple(row) for row in answers],
        }
        print(
            f"快照：{len(data['levels'])} 关 / "
            f"{sum(len(v) for v in questions.values())} 题 / "
            f"{len(data['progress'])} 条进度 / {len(data['answers'])} 条作答"
        )
        return data
    finally:
        db.close()


def remap(data):
    """把快照里的进度与作答按顺序映射到新关卡/新题目"""
    db = SessionLocal()
    try:
        # 只映射还存在的用户：演示同学会在 seed_leaderboard 里被重建（换新 id），
        # 旧 id 的进度直接丢掉，否则会留下悬空行
        alive_users = set(db.execute(text("SELECT id FROM users")).scalars().all())

        new_levels = db.execute(text("SELECT id FROM levels ORDER BY id")).scalars().all()
        level_map = {}
        for old_index, old_level_id in enumerate(data["levels"]):
            if old_index < len(new_levels):
                level_map[old_level_id] = new_levels[old_index]

        new_questions = {}
        for new_level_id in new_levels:
            new_questions[new_level_id] = (
                db.execute(
                    text(
                        "SELECT id FROM questions WHERE level_id = :lid "
                        "ORDER BY order_index, id"
                    ),
                    {"lid": new_level_id},
                )
                .scalars()
                .all()
            )

        question_map = {}
        for old_level_id, old_qids in data["questions"].items():
            new_level_id = level_map.get(old_level_id)
            if not new_level_id:
                continue
            for old_index, old_qid in enumerate(old_qids):
                targets = new_questions.get(new_level_id, [])
                if old_index < len(targets):
                    question_map[old_qid] = targets[old_index]

        # 先清空（seed 已经把关卡重建，旧的进度/作答都是悬空行）
        db.execute(text("DELETE FROM user_progress"))
        db.execute(text("DELETE FROM answer_records"))

        kept_progress = 0
        for row in data["progress"]:
            (user_id, level_id, is_completed, score, stars, best_score,
             attempts, exp_awarded, exp_gained) = row
            if user_id not in alive_users:
                continue
            new_level_id = level_map.get(level_id)
            if not new_level_id:
                continue
            db.execute(
                text(
                    "INSERT INTO user_progress "
                    "(user_id, level_id, is_completed, score, stars, best_score, "
                    " attempts, exp_awarded, exp_gained, updated_at) "
                    "VALUES (:u, :l, :c, :s, :st, :bs, :at, :ea, :eg, datetime('now'))"
                ),
                {
                    "u": user_id, "l": new_level_id, "c": is_completed, "s": score,
                    "st": stars, "bs": best_score, "at": attempts,
                    "ea": exp_awarded, "eg": exp_gained,
                },
            )
            kept_progress += 1

        kept_answers = 0
        for row in data["answers"]:
            (user_id, question_id, level_id, user_answer, is_correct,
             duration_ms, answered_at) = row
            if user_id not in alive_users:
                continue
            new_qid = question_map.get(question_id)
            new_level_id = level_map.get(level_id)
            if not new_qid or not new_level_id:
                continue
            db.execute(
                text(
                    "INSERT INTO answer_records "
                    "(user_id, question_id, level_id, user_answer, is_correct, "
                    " duration_ms, answered_at) "
                    "VALUES (:u, :q, :l, :a, :c, :d, :t)"
                ),
                {
                    "u": user_id, "q": new_qid, "l": new_level_id, "a": user_answer,
                    "c": is_correct, "d": duration_ms, "t": answered_at,
                },
            )
            kept_answers += 1

        db.commit()
        print(
            f"映射完成：{len(level_map)} 关 / {len(question_map)} 题 / "
            f"保留 {kept_progress} 条进度 / {kept_answers} 条作答"
        )
    finally:
        db.close()


if __name__ == "__main__":
    data = snapshot()
    print("重新灌入关卡…")
    seed()
    print("映射旧用户进度…")
    remap(data)
    print("重建排行榜演示同学（会换掉 demo_ 用户 id，所以放最后）…")
    seed_leaderboard()
