"""
章节拼图的自检（不污染真实数据）

把 app.db 复制成临时库再跑，跑完删掉。

覆盖：
1) 新账号 /puzzles：3 章专属拼图、排版（关卡少时一关多块）、奖励配置
2) 首次通关：随机发 N 块不重复碎片，带回编号；/puzzles 同步
3) 重复结算同一关：不再发碎片
4) 没通关：不发碎片
5) 打通整章：碎片集齐 ready=true；POST /puzzles/{id}/complete → 金币 + 专属头像框，幂等
6) 碎片不齐就领奖：400 拦截
7) 第 2 / 3 章奖励：专属皮肤、专属称号（外观进图鉴且不在商店出售）
8) 老进度（直接标记已通关）：GET 自动补齐随机碎片、不重复、再次 GET 稳定
9) 鉴权：401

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


def new_user(nickname):
    login = client.post("/auth/mock-login", json={"nickname": nickname}).json()
    headers = {"Authorization": "Bearer " + login["token"]}
    uid = login["user_id"]
    for table in (
        "answer_records",
        "user_progress",
        "user_achievements",
        "daily_claims",
        "user_items",
        "user_puzzles",
        "user_puzzle_pieces",
    ):
        sql(f"DELETE FROM {table} WHERE user_id = ?", (uid,))
    sql(
        "UPDATE users SET exp = 0, coins = 0, checkin_streak = 0, last_checkin_date = NULL WHERE id = ?",
        (uid,),
    )
    return uid, headers


def clear_level(uid, headers, level_id, expect_before=None, expect_after=None):
    seed_answers(uid, level_id)
    return client.post(f"/progress/levels/{level_id}/complete", headers=headers).json()


def main():
    print("\n[1] 新账号：/puzzles 初始状态与排版")
    uid, headers = new_user("puzzle_check")
    courses = client.get("/courses", headers=headers).json()
    units = []
    for course in courses:
        units.extend(course.get("units", []))
    check(len(units) == 3, f"课程树有 3 章（{len(units)}）")

    data = client.get("/puzzles", headers=headers).json()
    check(data["total"] == 3 and data["completed"] == 0 and data["ready"] == 0, "3 幅拼图：已完成 0 / 待拼 0")
    check(data["total_pieces"] == 33, f"总碎片 12+12+9 = 33（{data['total_pieces']}）")
    check(data["collected_pieces"] == 0 and data["percent"] == 0, "初始碎片 0，完成度 0")

    p1, p2, p3 = data["puzzles"]
    u1, u2, u3 = units[0], units[1], units[2]
    check([p["style"] for p in data["puzzles"]] == ["snake", "ocean", "strings"], "每章专属插画主题")
    check(p1["cols"] == 4 and p1["rows"] == 3 and p1["piece_count"] == 12 and p1["pieces_per_level"] == 3,
          "第 1 章（4 关）：4×3 = 12 块，每关 3 块")
    check(p2["piece_count"] == 12 and p2["pieces_per_level"] == 3, "第 2 章（4 关）：12 块，每关 3 块")
    check(p3["cols"] == 3 and p3["rows"] == 3 and p3["piece_count"] == 9 and p3["pieces_per_level"] == 3,
          "第 3 章（3 关）：3×3 = 9 块，每关 3 块")
    check(all(p["piece_count"] == p["level_count"] * p["pieces_per_level"] for p in data["puzzles"]),
          "块数 = 关卡数 × 每关碎片数")
    check(all(p["pieces"] == [] and not p["complete"] and not p["ready"] for p in data["puzzles"]), "初始无碎片")

    check([p["reward"]["kind"] for p in data["puzzles"]] == ["frame", "skin", "title"], "奖励依次为头像框 / 皮肤 / 称号")
    check([p["reward"]["ref"] for p in data["puzzles"]] == ["f16", "puzzle_ocean", "puzzleking"], "奖励编号配置正确")
    check([p["reward"]["coins"] for p in data["puzzles"]] == [60, 100, 150], "奖励金币 60 / 100 / 150")
    check(all(not p["reward"]["claimed"] and not p["reward"]["owned"] for p in data["puzzles"]), "初始奖励未领取")
    check(all(not lv["completed"] for lv in p1["levels"]) and p1["next_level"]["no"] == 1, "初始关卡未通关，下一关第 1 关")

    print("\n[2] 首次通关第 1 章第 1 关：随机发 3 块不重复碎片")
    lv1 = u1["levels"][0]["id"]
    r1 = clear_level(uid, headers, lv1)
    nos1 = r1["puzzle_piece_nos"]
    check(r1["puzzle_earned"] is True and r1["puzzle_pieces"] == 3, "本次 +3 块碎片")
    check(len(nos1) == 3 and len(set(nos1)) == 3, f"碎片编号不重复（{nos1}）")
    check(all(0 <= n < 12 for n in nos1), "编号在 0..11 范围内")
    check(r1["puzzle_collected"] == 3 and r1["puzzle_total"] == 12, "本章进度 3/12")
    check(r1["puzzle_complete"] is False, "尚未集齐")
    check(r1["puzzle_unit_id"] == u1["id"] and r1["puzzle_title"] == u1["title"], "带回章节信息")

    d2 = client.get("/puzzles", headers=headers).json()
    c1 = puzzle_of(d2, u1["id"])
    check(sorted(c1["pieces"]) == sorted(nos1), "GET /puzzles 里的碎片编号与结算返回一致")
    check(c1["collected_count"] == 3 and c1["percent"] == 25, "第 1 章 3/12（25%）")
    check(c1["levels"][0]["completed"] is True and c1["levels"][1]["completed"] is False, "仅第 1 关通关")
    check(c1["next_level"]["no"] == 2, "下一关推进到第 2 关")
    check(d2["collected_pieces"] == 3, "总已收集 3 块")

    print("\n[3] 重复结算同一关：不再发碎片")
    r2 = client.post(f"/progress/levels/{lv1}/complete", headers=headers).json()
    check(r2["puzzle_earned"] is False and r2["puzzle_pieces"] == 0 and r2["puzzle_piece_nos"] == [], "再次结算 +0 碎片")
    check(client.get("/puzzles", headers=headers).json()["collected_pieces"] == 3, "总碎片仍是 3")

    print("\n[4] 没通关：不发碎片")
    lv3 = u1["levels"][2]["id"]
    seed_answers(uid, lv3, limit=1)
    r3 = client.post(f"/progress/levels/{lv3}/complete", headers=headers).json()
    check(r3["is_completed"] is False, "本次未通关")
    check(r3["puzzle_earned"] is False and r3["puzzle_pieces"] == 0, "未通关不发碎片")
    check(puzzle_of(client.get("/puzzles", headers=headers).json(), u1["id"])["collected_count"] == 3, "第 1 章仍是 3/12")

    print("\n[5] 打通整章：碎片集齐，拼完后领奖")
    lv2 = u1["levels"][1]["id"]
    lv4 = u1["levels"][3]["id"]
    all_nos = set(nos1)
    for lid, expect in ((lv2, 6), (lv3, 9), (lv4, 12)):
        res = clear_level(uid, headers, lid)
        new_nos = res["puzzle_piece_nos"]
        check(len(new_nos) == 3 and not (set(new_nos) & all_nos), f"关卡 {lid}：+3 块新碎片且不与已有重复（{new_nos}）")
        all_nos |= set(new_nos)
        check(res["puzzle_collected"] == expect, f"关卡 {lid} 后本章 {res['puzzle_collected']}/12")
        if lid == lv4:
            check(res["puzzle_complete"] is True, "打通整章：碎片集齐")
    check(all_nos == set(range(12)), "12 块碎片全部集齐、无重复无遗漏")

    d5 = client.get("/puzzles", headers=headers).json()
    c1_done = puzzle_of(d5, u1["id"])
    check(c1_done["ready"] is True and c1_done["complete"] is False, "碎片集齐待拼：ready=true / complete=false")
    check(c1_done["percent"] == 100 and c1_done["next_level"] is None, "进度 100%，next_level 清空")

    # 拼图还没拼完前：ready 计数 +1
    check(d5["ready"] == 1 and d5["completed"] == 0, "总览：待拼 1 幅 / 已完成 0 幅")

    coins_before = client.get("/shop", headers=headers).json()["coins"]
    fin = client.post(f"/puzzles/{u1['id']}/complete", headers=headers)
    check(fin.status_code == 200, "拼图完成领奖成功", fin.text[:120])
    body = fin.json()
    check(body["already"] is False and body["coins_gained"] == 60, "首次拼好 +60 金币")
    check(body["coins_total"] == coins_before + 60, f"金币 {coins_before} → {body['coins_total']}")
    check(body["reward"]["kind"] == "frame" and body["reward"]["ref"] == "f16" and body["reward"]["claimed"] is True,
          "奖励专属头像框 f16「拼图新星」")
    check("拼图新星" in body["message"], f"提示语含奖励名（{body['message']}）")

    again = client.post(f"/puzzles/{u1['id']}/complete", headers=headers).json()
    check(again["already"] is True and again["coins_gained"] == 0 and again["coins_total"] == body["coins_total"], "重复领奖幂等：不再加金币")

    frames = client.get("/profile/frames", headers=headers).json()
    f16 = next((f for f in frames if f["id"] == "f16"), None)
    check(f16 is not None and f16["unlocked"] is True and f16["via"] == "reward", "头像框 f16 已解锁且来源 reward")
    d5b = client.get("/puzzles", headers=headers).json()
    c1_fin = puzzle_of(d5b, u1["id"])
    check(c1_fin["complete"] is True and c1_fin["ready"] is False, "第 1 章拼图已完成：complete=true / ready=false")
    check(c1_fin["reward"]["claimed"] is True, "奖励标记为已领取")
    check(d5b["completed"] == 1 and d5b["ready"] == 0, "总览：已完成 1 幅 / 待拼 0 幅")

    print("\n[6] 碎片不齐就领奖：400 拦截")
    early = client.post(f"/puzzles/{u2['id']}/complete", headers=headers)
    check(early.status_code == 400, f"第 2 章碎片 0/12，领奖被拦截（{early.status_code}）")

    print("\n[7] 第 2 / 3 章：专属皮肤与专属称号")
    for lv in u2["levels"]:
        clear_level(uid, headers, lv["id"])
    c2 = puzzle_of(client.get("/puzzles", headers=headers).json(), u2["id"])
    check(c2["collected_count"] == 12 and len(set(c2["pieces"])) == 12 and c2["ready"] is True, "第 2 章 12 块集齐")
    coins_before2 = client.get("/shop", headers=headers).json()["coins"]
    fin2 = client.post(f"/puzzles/{u2['id']}/complete", headers=headers).json()
    check(fin2["coins_gained"] == 100 and fin2["coins_total"] == coins_before2 + 100, f"第 2 章拼图 +100 金币（{coins_before2} → {fin2['coins_total']}）")
    check(fin2["reward"]["kind"] == "skin" and fin2["reward"]["ref"] == "puzzle_ocean", "奖励专属皮肤 puzzle_ocean")
    skins = client.get("/profile/skins", headers=headers).json()
    sk = next((s for s in skins if s["id"] == "puzzle_ocean"), None)
    check(sk is not None and sk["unlocked"] is True, "皮肤 puzzle_ocean 已解锁")

    for lv in u3["levels"]:
        clear_level(uid, headers, lv["id"])
    c3 = puzzle_of(client.get("/puzzles", headers=headers).json(), u3["id"])
    check(c3["collected_count"] == 9 and len(set(c3["pieces"])) == 9 and c3["ready"] is True, "第 3 章 9 块集齐")
    coins_before3 = client.get("/shop", headers=headers).json()["coins"]
    fin3 = client.post(f"/puzzles/{u3['id']}/complete", headers=headers).json()
    check(fin3["coins_gained"] == 150 and fin3["coins_total"] == coins_before3 + 150, f"第 3 章拼图 +150 金币（{coins_before3} → {fin3['coins_total']}）")
    check(fin3["reward"]["kind"] == "title" and fin3["reward"]["ref"] == "puzzleking", "奖励专属称号 puzzleking")
    titles = client.get("/titles", headers=headers).json()
    tt = next((t for t in titles["items"] if t["id"] == "puzzleking"), None)
    check(tt is not None and tt["owned"] is True and tt["source"] == "puzzle", "称号「拼图大师」已拥有且来源为拼图")
    check(tt is not None and tt["buyable"] is False, "拼图称号不在商店出售")

    shop = client.get("/shop", headers=headers).json()
    shop_ids = {item["id"] for item in shop["items"]}
    check("frame:f16" not in shop_ids and "skin:puzzle_ocean" not in shop_ids, "拼图奖励外观不在商店出售")

    print("\n[8] 老进度（直接标记已通关）：自动补齐随机碎片")
    uid2, headers2 = new_user("puzzle_legacy")
    for lv in u1["levels"][:2]:
        sql(
            "INSERT INTO user_progress (user_id, level_id, is_completed, score, stars, best_score, attempts, "
            "exp_awarded, exp_gained, coins_awarded) VALUES (?, ?, 1, 100, 3, 100, 1, 1, 0, 1)",
            (uid2, lv["id"]),
        )
    legacy = client.get("/puzzles", headers=headers2).json()
    lc = puzzle_of(legacy, u1["id"])
    check(lc["collected_count"] == 6 and len(set(lc["pieces"])) == 6, "已通关 2 关 → 自动补 6 块随机碎片")
    check(all(0 <= n < 12 for n in lc["pieces"]), "补发编号都在范围内")
    legacy2 = client.get("/puzzles", headers=headers2).json()
    check(sorted(puzzle_of(legacy2, u1["id"])["pieces"]) == sorted(lc["pieces"]), "再次 GET 碎片集合不变（不重复发）")
    check(lc["next_level"]["no"] == 3, "下一关指向第 3 关")

    print("\n[9] 鉴权")
    unauth = client.get("/puzzles")
    check(unauth.status_code == 401, f"未登录 GET /puzzles 返回 401（{unauth.status_code}）")
    unauth_post = client.post(f"/puzzles/{u1['id']}/complete")
    check(unauth_post.status_code == 401, f"未登录 POST /puzzles/{u1['id']}/complete 返回 401（{unauth_post.status_code}）")


if __name__ == "__main__":
    try:
        main()
    finally:
        _clean(TEST_DB)
    print("\n" + ("全部通过" if failed == 0 else f"{failed} 项失败"))
    sys.exit(1 if failed else 0)
