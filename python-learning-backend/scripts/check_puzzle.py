"""
章节拼图的自检（不污染真实数据）

把 app.db 复制成临时库再跑，跑完删掉。

覆盖：
1) 排版纯函数：每幅拼图最多 16 块；关卡多时完成多关才攒 1 块（1~64 关全覆盖）
2) 新账号 /puzzles：各章专属拼图、排版、各关可得碎片数、奖励配置
3) 首次通关：按进度随机攒 N 块不重复碎片，带回编号；/puzzles 同步
4) 重复结算同一关：不再发碎片
5) 没通关：不发碎片
6) 打通整章：碎片集齐 ready=true；POST /puzzles/{id}/complete → 金币 + 专属外观，幂等
7) 碎片不齐就领奖：400 拦截
8) 第 2 / 3 / 4 章奖励：专属称号、专属头像框（外观进图鉴且不在商店出售）
9) 老进度（直接标记已通关）：GET 自动补齐随机碎片、不重复、再次 GET 稳定
10) 新手村（14 关）：4×3 = 12 块，2 关本次 +0 块（完成多关才攒 1 块），14 关正好攒满 12 块
11) 历史 28 块旧数据（14 关 × 2 块）：自动收紧成 12 块并清理越界旧碎片
12) 鉴权：401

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

from app.core.puzzle import earned_pieces, layout_for  # noqa: E402
from app.main import app  # noqa: E402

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


def clear_level(uid, headers, level_id):
    seed_answers(uid, level_id)
    return client.post(f"/progress/levels/{level_id}/complete", headers=headers).json()


def main():
    print("\n[1] 排版规则：每幅拼图最多 16 块；关卡多时完成多关才攒 1 块")
    check(all(layout_for(n)["piece_count"] <= 16 for n in range(1, 65)), "1~64 关的拼图块数都不超过 16")
    for n, cols, rows, lpp in ((1, 2, 2, 1), (3, 3, 3, 1), (4, 4, 3, 1), (8, 8, 2, 1),
                               (9, 3, 3, 1), (12, 4, 3, 1), (14, 4, 3, 2), (15, 5, 3, 1),
                               (16, 4, 4, 1), (20, 4, 4, 2), (40, 4, 4, 3)):
        L = layout_for(n)
        check((L["cols"], L["rows"], L["piece_count"], L["levels_per_piece"]) == (cols, rows, cols * rows, lpp),
              f"{n} 关 → {cols}×{rows} = {cols * rows} 块，每块约 {lpp} 关",
              str(L))
    d20 = [earned_pieces(j, 20, 16) - earned_pieces(j - 1, 20, 16) for j in range(1, 21)]
    check(sum(d20) == 16 and all(d in (0, 1) for d in d20) and d20[0] == 1 and d20[-1] == 1,
          "20 关（4×4=16 块）：20 关共攒 16 块，每关 0~1 块，首尾关都能攒到")
    check(earned_pieces(0, 20, 16) == 0 and earned_pieces(20, 20, 16) == 16, "未通关攒 0 块、全通关攒满 16 块")
    d4 = [earned_pieces(j, 4, 12) - earned_pieces(j - 1, 4, 12) for j in range(1, 5)]
    check(d4 == [3, 3, 3, 3], "关卡少（4 关 12 块）仍按每关 3 块整数发放")

    print("\n[2] 新账号：/puzzles 初始状态与排版")
    uid, headers = new_user("puzzle_check")
    courses = client.get("/courses", headers=headers).json()
    units = []
    for course in courses:
        units.extend(course.get("units", []))
    check(len(units) == 4, f"课程树有 4 章（{len(units)}）")
    by_title = {u["title"]: u for u in units}
    u_begin = by_title["新手村"]
    u1 = by_title["CH1-Python基础"]
    u2 = by_title["CH2-Python序列之列表"]
    u3 = by_title["CH4-Python控制结构与字符串"]
    check(len(u_begin["levels"]) == 14 and len(u1["levels"]) == 4 and len(u2["levels"]) == 4 and len(u3["levels"]) == 3,
          "章节关卡数：新手村 14 / CH1 4 / CH2 4 / CH4 3")

    data = client.get("/puzzles", headers=headers).json()
    check(data["total"] == 4 and data["completed"] == 0 and data["ready"] == 0, "4 幅拼图：已完成 0 / 待拼 0")
    check(data["total_pieces"] == 45, f"总碎片 12+12+12+9 = 45（{data['total_pieces']}）")
    check(data["collected_pieces"] == 0 and data["percent"] == 0, "初始碎片 0，完成度 0")
    check([p["style"] for p in data["puzzles"]] == ["snake", "ocean", "strings", "snake"], "每章专属插画主题（按章节顺序）")
    check(all(p["piece_count"] <= 16 for p in data["puzzles"]), "每幅拼图最多 16 块")
    check(all(sum(lv["pieces"] for lv in p["levels"]) == p["piece_count"] for p in data["puzzles"]),
          "每章各关可攒碎片数之和 = 拼图块数")

    p1, p2, p3, p4 = data["puzzles"]
    check(p1["unit_id"] == u_begin["id"] and p1["piece_count"] == 12 and p1["level_count"] == 14,
          "第 1 幅（新手村 14 关）：12 块（不再按每关 2 块排成 28 块）")
    check(p1["cols"] == 4 and p1["rows"] == 3 and p1["pieces_per_level"] == 1 and p1["levels_per_piece"] == 2,
          "新手村：4×3 = 12 块，部分碎片要连过 2 关（levels_per_piece=2）")
    check([lv["pieces"] for lv in p1["levels"]] == [1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1],
          f"新手村各关可得碎片：[1,1,1,0,1,1,1,1,1,1,0,1,1,1]（{[lv['pieces'] for lv in p1['levels']]}）")
    check(p2["cols"] == 4 and p2["rows"] == 3 and p2["piece_count"] == 12 and p2["pieces_per_level"] == 3
          and p2["levels_per_piece"] == 1, "CH1（4 关）：4×3 = 12 块，每关 3 块")
    check(p3["piece_count"] == 12 and p3["pieces_per_level"] == 3, "CH2（4 关）：12 块，每关 3 块")
    check(p4["cols"] == 3 and p4["rows"] == 3 and p4["piece_count"] == 9 and p4["pieces_per_level"] == 3,
          "CH4（3 关）：3×3 = 9 块，每关 3 块")
    check(all(p["pieces"] == [] and not p["complete"] and not p["ready"] for p in data["puzzles"]), "初始无碎片")

    check([p["reward"]["kind"] for p in data["puzzles"]] == ["frame", "skin", "title", "frame"],
          "奖励按章节顺序循环：头像框 / 皮肤 / 称号 / 头像框")
    check([p["reward"]["ref"] for p in data["puzzles"]] == ["f16", "puzzle_ocean", "puzzleking", "f16"],
          "奖励编号配置正确")
    check([p["reward"]["coins"] for p in data["puzzles"]] == [60, 100, 150, 60], "奖励金币 60 / 100 / 150 / 60")
    check(all(not p["reward"]["claimed"] and not p["reward"]["owned"] for p in data["puzzles"]), "初始奖励未领取")
    check(all(not lv["completed"] for lv in p2["levels"]) and p2["next_level"]["no"] == 1, "CH1 初始未通关，下一关第 1 关")

    print("\n[3] 首次通关 CH1 第 1 关（4 关 12 块）：随机攒 3 块不重复碎片")
    lv1 = u1["levels"][0]["id"]
    r1 = clear_level(uid, headers, lv1)
    nos1 = r1["puzzle_piece_nos"]
    check(r1["puzzle_earned"] is True and r1["puzzle_pieces"] == 3, "本次 +3 块碎片")
    check(len(nos1) == 3 and len(set(nos1)) == 3, f"碎片编号不重复（{nos1}）")
    check(all(0 <= n < 12 for n in nos1), "编号在 0..11 范围内")
    check(r1["puzzle_collected"] == 3 and r1["puzzle_total"] == 12, "本章进度 3/12")
    check(r1["puzzle_complete"] is False, "尚未集齐")
    check(r1["puzzle_unit_id"] == u1["id"] and r1["puzzle_title"] == u1["title"], "带回章节信息")

    d3 = client.get("/puzzles", headers=headers).json()
    c1 = puzzle_of(d3, u1["id"])
    check(sorted(c1["pieces"]) == sorted(nos1), "GET /puzzles 里的碎片编号与结算返回一致")
    check(c1["collected_count"] == 3 and c1["percent"] == 25, "CH1 3/12（25%）")
    check(c1["levels"][0]["completed"] is True and c1["levels"][1]["completed"] is False, "仅第 1 关通关")
    check(c1["next_level"]["no"] == 2, "下一关推进到第 2 关")
    check(d3["collected_pieces"] == 3, "总已收集 3 块")

    print("\n[4] 重复结算同一关：不再发碎片")
    r2 = client.post(f"/progress/levels/{lv1}/complete", headers=headers).json()
    check(r2["puzzle_earned"] is False and r2["puzzle_pieces"] == 0 and r2["puzzle_piece_nos"] == [], "再次结算 +0 碎片")
    check(client.get("/puzzles", headers=headers).json()["collected_pieces"] == 3, "总碎片仍是 3")

    print("\n[5] 没通关：不发碎片")
    lv3 = u1["levels"][2]["id"]
    seed_answers(uid, lv3, limit=1)
    r3 = client.post(f"/progress/levels/{lv3}/complete", headers=headers).json()
    check(r3["is_completed"] is False, "本次未通关")
    check(r3["puzzle_earned"] is False and r3["puzzle_pieces"] == 0, "未通关不发碎片")
    check(puzzle_of(client.get("/puzzles", headers=headers).json(), u1["id"])["collected_count"] == 3, "CH1 仍是 3/12")

    print("\n[6] 打通整章 CH1：碎片集齐，拼完后领奖")
    lv2 = u1["levels"][1]["id"]
    lv4 = u1["levels"][3]["id"]
    all_nos = set(nos1)
    for lid, expect in ((lv2, 6), (lv3, 9), (lv4, 12)):
        res = clear_level(uid, headers, lid)
        new_nos = res["puzzle_piece_nos"]
        check(len(new_nos) == 3 and not (set(new_nos) & all_nos), f"关卡 {lid}：+3 块新碎片且不与已有重复（{new_nos}）")
        all_nos |= set(new_nos)
        check(res["puzzle_collected"] == expect, f"关卡 {lid} 后 CH1 {res['puzzle_collected']}/12")
        if lid == lv4:
            check(res["puzzle_complete"] is True, "打通整章：碎片集齐")
    check(all_nos == set(range(12)), "12 块碎片全部集齐、无重复无遗漏")

    d6 = client.get("/puzzles", headers=headers).json()
    c1_done = puzzle_of(d6, u1["id"])
    check(c1_done["ready"] is True and c1_done["complete"] is False, "碎片集齐待拼：ready=true / complete=false")
    check(c1_done["percent"] == 100 and c1_done["next_level"] is None, "进度 100%，next_level 清空")
    check(d6["ready"] == 1 and d6["completed"] == 0, "总览：待拼 1 幅 / 已完成 0 幅")

    coins_before = client.get("/shop", headers=headers).json()["coins"]
    fin = client.post(f"/puzzles/{u1['id']}/complete", headers=headers)
    check(fin.status_code == 200, "拼图完成领奖成功", fin.text[:120])
    body = fin.json()
    check(body["already"] is False and body["coins_gained"] == 100, "CH1 首次拼好 +100 金币")
    check(body["coins_total"] == coins_before + 100, f"金币 {coins_before} → {body['coins_total']}")
    check(body["reward"]["kind"] == "skin" and body["reward"]["ref"] == "puzzle_ocean" and body["reward"]["claimed"] is True,
          "奖励专属皮肤 puzzle_ocean「拼图·深海蓝」")
    check("拼图·深海蓝" in body["message"], f"提示语含奖励名（{body['message']}）")

    again = client.post(f"/puzzles/{u1['id']}/complete", headers=headers).json()
    check(again["already"] is True and again["coins_gained"] == 0 and again["coins_total"] == body["coins_total"],
          "重复领奖幂等：不再加金币")

    skins = client.get("/profile/skins", headers=headers).json()
    sk = next((s for s in skins if s["id"] == "puzzle_ocean"), None)
    check(sk is not None and sk["unlocked"] is True, "皮肤 puzzle_ocean 已解锁")
    d6b = client.get("/puzzles", headers=headers).json()
    c1_fin = puzzle_of(d6b, u1["id"])
    check(c1_fin["complete"] is True and c1_fin["ready"] is False, "CH1 拼图已完成：complete=true / ready=false")
    check(c1_fin["reward"]["claimed"] is True, "奖励标记为已领取")
    check(d6b["completed"] == 1 and d6b["ready"] == 0, "总览：已完成 1 幅 / 待拼 0 幅")

    print("\n[7] 碎片不齐就领奖：400 拦截")
    early = client.post(f"/puzzles/{u2['id']}/complete", headers=headers)
    check(early.status_code == 400, f"CH2 碎片 0/12，领奖被拦截（{early.status_code}）")

    print("\n[8] CH2 / CH4 奖励：专属称号、专属头像框")
    for lv in u2["levels"]:
        clear_level(uid, headers, lv["id"])
    c2 = puzzle_of(client.get("/puzzles", headers=headers).json(), u2["id"])
    check(c2["collected_count"] == 12 and len(set(c2["pieces"])) == 12 and c2["ready"] is True, "CH2 12 块集齐")
    coins_before2 = client.get("/shop", headers=headers).json()["coins"]
    fin2 = client.post(f"/puzzles/{u2['id']}/complete", headers=headers).json()
    check(fin2["coins_gained"] == 150 and fin2["coins_total"] == coins_before2 + 150,
          f"CH2 拼图 +150 金币（{coins_before2} → {fin2['coins_total']}）")
    check(fin2["reward"]["kind"] == "title" and fin2["reward"]["ref"] == "puzzleking", "奖励专属称号 puzzleking")
    titles = client.get("/titles", headers=headers).json()
    tt = next((t for t in titles["items"] if t["id"] == "puzzleking"), None)
    check(tt is not None and tt["owned"] is True and tt["source"] == "puzzle", "称号「拼图大师」已拥有且来源为拼图")
    check(tt is not None and tt["buyable"] is False, "拼图称号不在商店出售")

    for lv in u3["levels"]:
        clear_level(uid, headers, lv["id"])
    c3 = puzzle_of(client.get("/puzzles", headers=headers).json(), u3["id"])
    check(c3["collected_count"] == 9 and len(set(c3["pieces"])) == 9 and c3["ready"] is True, "CH4 9 块集齐")
    coins_before3 = client.get("/shop", headers=headers).json()["coins"]
    fin3 = client.post(f"/puzzles/{u3['id']}/complete", headers=headers).json()
    check(fin3["coins_gained"] == 60 and fin3["coins_total"] == coins_before3 + 60,
          f"CH4 拼图 +60 金币（{coins_before3} → {fin3['coins_total']}）")
    check(fin3["reward"]["kind"] == "frame" and fin3["reward"]["ref"] == "f16", "奖励专属头像框 f16「拼图新星」")
    frames = client.get("/profile/frames", headers=headers).json()
    f16 = next((f for f in frames if f["id"] == "f16"), None)
    check(f16 is not None and f16["unlocked"] is True and f16["via"] == "reward", "头像框 f16 已解锁且来源 reward")

    shop = client.get("/shop", headers=headers).json()
    shop_ids = {item["id"] for item in shop["items"]}
    check("frame:f16" not in shop_ids and "skin:puzzle_ocean" not in shop_ids, "拼图奖励外观不在商店出售")

    print("\n[9] 老进度（直接标记已通关）：自动补齐随机碎片")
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

    print("\n[10] 新手村（14 关）：完成多关才攒 1 块，14 关正好攒满 12 块")
    uid3, headers3 = new_user("puzzle_many_levels")
    gained = []
    collected_seq = []
    for lv in u_begin["levels"]:
        res = clear_level(uid3, headers3, lv["id"])
        gained.append(res["puzzle_pieces"])
        collected_seq.append(res["puzzle_collected"])
    check(sum(gained) == 12 and gained.count(0) == 2, f"14 关共攒 12 块，其中 2 关本次 +0 块（{gained}）")
    check(gained[0] == 1 and gained[-1] == 1, "第 1 关与最后 1 关都能攒到碎片")
    check(collected_seq == [1, 2, 3, 3, 4, 5, 6, 7, 8, 9, 9, 10, 11, 12],
          f"通关累计进度 1→12（{collected_seq}）")
    c4 = puzzle_of(client.get("/puzzles", headers=headers3).json(), u_begin["id"])
    check(c4["piece_count"] == 12 and c4["collected_count"] == 12 and c4["pieces"] == list(range(12)),
          "新手村 12 块集齐（0..11）且不重复")
    check(c4["ready"] is True and c4["complete"] is False and c4["percent"] == 100, "ready=true / 100%，待亲手拼好领奖")
    check(c4["levels"][3]["pieces"] == 0 and c4["levels"][3]["completed"] is True, "第 4 关首次通关本次 +0 块但仍算通关")

    print("\n[11] 历史 28 块旧数据（14 关 × 2 块）：自动收紧成 12 块并清理越界碎片")
    for lv in u_begin["levels"]:
        sql(
            "INSERT INTO user_progress (user_id, level_id, is_completed, score, stars, best_score, attempts, "
            "exp_awarded, exp_gained, coins_awarded) VALUES (?, ?, 1, 100, 3, 100, 1, 1, 0, 1)",
            (uid2, lv["id"]),
        )
    for no in range(28):
        sql(
            "INSERT INTO user_puzzle_pieces (user_id, unit_id, piece_no, created_at) VALUES (?, ?, ?, datetime('now'))",
            (uid2, u_begin["id"], no),
        )
    old4 = puzzle_of(client.get("/puzzles", headers=headers2).json(), u_begin["id"])
    check(old4["piece_count"] == 12 and old4["collected_count"] == 12 and old4["pieces"] == list(range(12)),
          "旧的 0..27 共 28 块收紧成 0..11 共 12 块")
    check(old4["ready"] is True and old4["percent"] == 100, "收紧后直接集齐：ready=true / 100%")
    conn = sqlite3.connect(TEST_DB)
    remain = conn.execute(
        "SELECT COUNT(*), MAX(piece_no) FROM user_puzzle_pieces WHERE user_id = ? AND unit_id = ?",
        (uid2, u_begin["id"]),
    ).fetchone()
    conn.close()
    check(remain[0] == 12 and remain[1] == 11, f"越界旧碎片行被清掉，库里只剩 12 行（{remain}）")
    again4 = puzzle_of(client.get("/puzzles", headers=headers2).json(), u_begin["id"])
    check(again4["pieces"] == old4["pieces"], "再次 GET 稳定，不会重复补发")

    print("\n[12] 鉴权")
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
