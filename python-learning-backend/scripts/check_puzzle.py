"""
章节拼图的自检（不污染真实数据）

和 check_tasks.py 一样：把 app.db 复制成临时库再跑，跑完删掉。

覆盖：
1) 新账号 /puzzles：3 章专属拼图、插画主题各不相同、初始碎片为 0
2) 首次通关本章 1 关：结算返回 +2 碎片，/puzzles 对应列解锁
3) 重复结算同一关：不再发碎片
4) 没通关（题目没答完/没全对）：不发碎片
5) 打通整章：拼图集齐，complete=true，next_level 清空
6) 其它章节独立计数
7) 老进度无拼图表：直接通关过的关卡自动算成已收集（进度由 UserProgress 推导）

用法：python scripts/check_puzzle.py
"""

import os
import shutil
import sqlite3
import sys

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(BASE_DIR)
sys.path.insert(0, BASE_DIR)

TEST_DB = "app_puzzle_test.db"


def _clean(path):
    try:
        if os.path.exists(path):
            os.remove(path)
    except Exception:
        pass


_clean(TEST_DB)
if not os.path.exists("app.db"):
    print("找不到 app.db，先跑 python -m app.init_db")
    sys.exit(1)
shutil.copyfile("app.db", TEST_DB)

os.environ["DATABASE_URL"] = "sqlite:///./" + TEST_DB

from fastapi.testclient import TestClient  # noqa: E402

from app.core.database import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.models.progress import UserProgress  # noqa: E402

client = TestClient(app)

failed = 0


def check(cond, msg, extra=""):
    global failed
    if cond:
        print(f"  ✓ {msg}")
    else:
        failed += 1
        print(f"  ✗ {msg}" + (f"  →  {extra}" if extra else ""))


def sql(statement, params=()):
    conn = sqlite3.connect(TEST_DB)
    conn.execute(statement, params)
    conn.commit()
    conn.close()


def seed_answers(uid, level_id, limit=None):
    """给某关写入答对记录（默认整关；limit 用于只写部分题模拟没答完）"""
    conn = sqlite3.connect(TEST_DB)
    rows = conn.execute(
        "SELECT id FROM questions WHERE level_id = ? ORDER BY order_index, id",
        (level_id,),
    ).fetchall()
    qids = [r[0] for r in rows]
    if limit is not None:
        qids = qids[:limit]
    conn.execute(
        "DELETE FROM answer_records WHERE user_id = ? AND level_id = ?",
        (uid, level_id),
    )
    for qid in qids:
        conn.execute(
            "INSERT INTO answer_records (user_id, question_id, level_id, user_answer, is_correct, answered_at) "
            "VALUES (?, ?, ?, ?, 1, datetime('now'))",
            (uid, qid, level_id, "A"),
        )
    conn.commit()
    conn.close()
    return len(qids)


def puzzle_of(data, unit_id):
    return next((p for p in data["puzzles"] if p["unit_id"] == unit_id), None)


def main():
    print("\n[1] 新账号：/puzzles 初始状态")
    login = client.post("/auth/mock-login", json={"nickname": "puzzle_check"}).json()
    headers = {"Authorization": "Bearer " + login["token"]}
    uid = login["user_id"]
    for table in ("answer_records", "user_progress", "user_achievements", "daily_claims", "user_items"):
        sql(f"DELETE FROM {table} WHERE user_id = ?", (uid,))
    sql("UPDATE users SET exp = 0, coins = 0, checkin_streak = 0, last_checkin_date = NULL WHERE id = ?", (uid,))
    check(bool(login.get("token")), "登录成功")

    courses = client.get("/courses", headers=headers).json()
    units = []
    for course in courses:
        units.extend(course.get("units", []))
    check(len(units) == 3, f"课程树有 3 章（{len(units)}）")

    data = client.get("/puzzles", headers=headers).json()
    check(data["total"] == 3 and data["completed"] == 0, "3 幅拼图，已完成 0 幅")
    check(data["total_pieces"] == 22, f"总碎片 22（{data['total_pieces']}）")
    check(data["collected_pieces"] == 0 and data["percent"] == 0, "初始碎片 0，完成度 0")
    check(len(data["puzzles"]) == 3, "返回 3 章拼图")

    styles = [p["style"] for p in data["puzzles"]]
    colors = [p["color"] for p in data["puzzles"]]
    check(styles == ["snake", "ocean", "strings"], f"每章专属插画主题（{styles}）")
    check(len(set(colors)) == 3, f"每章主色不同（{colors}）")

    p1, p2, p3 = data["puzzles"]
    u1 = units[0]
    check(p1["unit_id"] == u1["id"] and p1["title"] == u1["title"], "第 1 幅拼图对应第 1 章")
    check(p1["piece_count"] == 8 and p1["level_count"] == 4, "第 1 章：4 关 → 8 块碎片")
    check(p2["piece_count"] == 8 and p3["piece_count"] == 6, "其余章节：8 / 6 块碎片")
    check(all(not lv["completed"] for lv in p1["levels"]), "初始所有关卡列未解锁")
    check(p1["next_level"] and p1["next_level"]["no"] == 1, "下一关指向第 1 关")
    check(
        [lv["no"] for lv in p1["levels"]] == [1, 2, 3, 4],
        "关卡列按顺序编号 1..4",
    )

    print("\n[2] 首次通关第 1 章第 1 关：+2 碎片")
    lv1 = u1["levels"][0]["id"]
    n1 = seed_answers(uid, lv1)
    check(n1 > 0, f"写入 {n1} 条正确作答")
    r1 = client.post(f"/progress/levels/{lv1}/complete", headers=headers).json()
    check(r1["puzzle_earned"] is True, "puzzle_earned = true")
    check(r1["puzzle_pieces"] == 2, f"本次 +{r1['puzzle_pieces']} 碎片")
    check(r1["puzzle_title"] == u1["title"], f"拼图所属章节「{r1['puzzle_title']}」")
    check(r1["puzzle_unit_id"] == u1["id"], "带回 unit_id 供跳转拼图页")
    check(r1["puzzle_collected"] == 2 and r1["puzzle_total"] == 8, "本章进度 2/8")
    check(r1["puzzle_complete"] is False, "尚未集齐")

    d2 = client.get("/puzzles", headers=headers).json()
    c1 = puzzle_of(d2, u1["id"])
    check(c1["collected_count"] == 2 and c1["percent"] == 25, "GET：第 1 章 2/8（25%）")
    check(c1["levels"][0]["completed"] is True and c1["levels"][1]["completed"] is False, "第 1 列解锁，第 2 列仍锁")
    check(c1["next_level"]["no"] == 2, "下一关推进到第 2 关")
    check(d2["collected_pieces"] == 2, "总已收集 2 块")

    print("\n[3] 重复结算同一关：不再发碎片")
    r2 = client.post(f"/progress/levels/{lv1}/complete", headers=headers).json()
    check(r2["puzzle_earned"] is False and r2["puzzle_pieces"] == 0, "再次结算 +0 碎片")
    check(client.get("/puzzles", headers=headers).json()["collected_pieces"] == 2, "总碎片仍是 2")

    print("\n[4] 没通关：不发碎片")
    lv3 = u1["levels"][2]["id"]
    one = seed_answers(uid, lv3, limit=1)
    check(one == 1, "只写 1 题作答（没答完）")
    r3 = client.post(f"/progress/levels/{lv3}/complete", headers=headers).json()
    check(r3["is_completed"] is False, "本次未通关")
    check(r3["puzzle_earned"] is False and r3["puzzle_pieces"] == 0, "未通关不发碎片")
    c1_after_fail = puzzle_of(client.get("/puzzles", headers=headers).json(), u1["id"])
    check(c1_after_fail["collected_count"] == 2, "第 1 章仍是 2/8")

    print("\n[5] 打通整章：集齐拼图")
    lv2 = u1["levels"][1]["id"]
    lv4 = u1["levels"][3]["id"]
    for lid, expect in ((lv2, 4), (lv3, 6), (lv4, 8)):
        seed_answers(uid, lid)
        res = client.post(f"/progress/levels/{lid}/complete", headers=headers).json()
        check(res["puzzle_collected"] == expect, f"关卡 {lid} 后本章 {res['puzzle_collected']}/8")
        if lid == lv4:
            check(res["puzzle_earned"] is True, "最后一关首次通关发碎片")
            check(res["puzzle_complete"] is True, "恰好在本关拼完整章拼图")

    d5 = client.get("/puzzles", headers=headers).json()
    c1_done = puzzle_of(d5, u1["id"])
    check(c1_done["complete"] is True and c1_done["percent"] == 100, "第 1 章拼图 complete = true")
    check(c1_done["next_level"] is None, "已通关章节 next_level 清空")
    check(d5["completed"] == 1 and d5["collected_pieces"] == 8, "总览：完成 1 幅 / 已收集 8 块")
    check(d5["percent"] == round(8 / 22 * 100), f"总完成度 {d5['percent']}%")

    print("\n[6] 其它章节独立计数")
    lv_c2 = units[1]["levels"][0]["id"]
    seed_answers(uid, lv_c2)
    r_c2 = client.post(f"/progress/levels/{lv_c2}/complete", headers=headers).json()
    check(r_c2["puzzle_earned"] is True and r_c2["puzzle_pieces"] == 2, "第 2 章第 1 关 +2 碎片")
    d6 = client.get("/puzzles", headers=headers).json()
    c2 = puzzle_of(d6, units[1]["id"])
    check(c2["collected_count"] == 2 and c2["percent"] == 25, "第 2 章 2/8")
    check(puzzle_of(d6, units[2]["id"])["collected_count"] == 0, "第 3 章不受影响")
    check(d6["completed"] == 1 and d6["collected_pieces"] == 10, "总览：完成 1 幅 / 共 10 块")

    print("\n[7] 老进度（直接标记已通关）：自动算成已收集")
    lv_c4 = units[2]["levels"][0]["id"]
    db = SessionLocal()
    try:
        db.add(
            UserProgress(
                user_id=uid,
                level_id=lv_c4,
                is_completed=True,
                score=100.0,
                stars=3,
                best_score=100.0,
                attempts=1,
                exp_awarded=True,
                coins_awarded=True,
            )
        )
        db.commit()
    finally:
        db.close()
    d7 = client.get("/puzzles", headers=headers).json()
    c3 = puzzle_of(d7, units[2]["id"])
    check(c3["collected_count"] == 2 and c3["percent"] == 33, "第 3 章按进度推导为 2/6（33%）")
    check(c3["levels"][0]["completed"] is True, "已通关的那一列亮起")
    check(c3["next_level"] and c3["next_level"]["no"] == 2, "下一关指向第 2 关")

    print("\n[8] 鉴权")
    unauth = client.get("/puzzles")
    check(unauth.status_code == 401, f"未登录访问返回 401（{unauth.status_code}）")


if __name__ == "__main__":
    try:
        main()
    finally:
        _clean(TEST_DB)
    print("\n" + ("全部通过" if failed == 0 else f"{failed} 项失败"))
    sys.exit(1 if failed else 0)
