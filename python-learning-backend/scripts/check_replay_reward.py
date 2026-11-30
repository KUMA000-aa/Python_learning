"""
「重复闯关不再给经验和金币」的自检（不污染真实数据）

做法和 check_shop.py 一样：复制 app.db 到临时库再跑，跑完删掉。

验证点：
1) 某关第一次有效结算：经验和金币都发，且余额增量对得上；
2) 同一关第二次、第三次结算：exp_gained / coins_gained 都是 0，余额一分不变；
3) 结算响应里的 coins_first_clear 只在第一次为 true；
4) 规则函数本身：coins_for_level(3, False) 返回 0。

用法：python scripts/check_replay_reward.py
"""

import os
import shutil
import sys

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(BASE_DIR)
sys.path.insert(0, BASE_DIR)

TEST_DB = "app_replay_test.db"


def _clean(path):
    try:
        if os.path.exists(path):
            os.remove(path)
    except Exception:
        pass


_clean(TEST_DB)
if not os.path.exists("app.db"):
    print("找不到 app.db，先跑一次 python -m app.init_db")
    sys.exit(1)
shutil.copyfile("app.db", TEST_DB)

os.environ["DATABASE_URL"] = "sqlite:///./" + TEST_DB

from fastapi.testclient import TestClient  # noqa: E402

from app.core.economy import coins_for_level  # noqa: E402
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


def _pick_full_clear_level(uid):
    """挑一关「该用户每题都答对过」的关卡，重置发放标记后可当首次通关用"""
    import sqlite3

    conn = sqlite3.connect(TEST_DB)
    conn.row_factory = sqlite3.Row
    levels = conn.execute(
        "SELECT l.id, (SELECT COUNT(*) FROM questions q WHERE q.level_id = l.id) AS total "
        "FROM levels l ORDER BY l.id"
    ).fetchall()

    for lv in levels:
        if not lv["total"]:
            continue
        rows = conn.execute(
            "SELECT question_id, is_correct FROM answer_records "
            "WHERE user_id = ? AND level_id = ? ORDER BY answered_at DESC, id DESC",
            (uid, lv["id"]),
        ).fetchall()
        latest = {}
        for r in rows:
            latest.setdefault(r["question_id"], r["is_correct"])
        if len(latest) >= lv["total"] and all(latest.values()):
            conn.close()
            return lv["id"]
    conn.close()
    return None


def main():
    print("\n[1] 登录测试账号")
    login = client.post("/auth/wx-login", json={"code": "dev_demo_user_001"}).json()
    headers = {"Authorization": "Bearer " + login["token"]}
    uid = login["user_id"]
    check(bool(login.get("token")), "登录成功")

    level_id = _pick_full_clear_level(uid)
    if level_id is None:
        print("  ! 找不到「全部答对过」的关卡，先在小程序里把一关打通再跑")
        global failed
        failed += 1
        return
    print(f"  使用关卡 level_id={level_id}")

    # 把这一关的发放标记清空，模拟「还没领过奖」的首次通关
    import sqlite3

    conn = sqlite3.connect(TEST_DB)
    conn.execute(
        "UPDATE user_progress SET exp_awarded = 0, coins_awarded = 0 "
        "WHERE user_id = ? AND level_id = ?",
        (uid, level_id),
    )
    conn.commit()
    row = conn.execute(
        "SELECT COALESCE(exp, 0), COALESCE(coins, 0) FROM users WHERE id = ?", (uid,)
    ).fetchone()
    conn.close()
    exp_before, coins_before = int(row[0]), int(row[1])
    print(f"  起始：exp={exp_before} coins={coins_before}")

    print("\n[2] 第一次结算：经验和金币都该发")
    r1 = client.post(f"/progress/levels/{level_id}/complete", headers=headers).json()
    check(r1["exp_gained"] > 0, f"经验 +{r1['exp_gained']}", str(r1.get("exp_gained")))
    check(r1["coins_gained"] > 0, f"金币 +{r1['coins_gained']}", str(r1.get("coins_gained")))
    check(r1["coins_first_clear"] is True, "coins_first_clear = true")
    check(
        r1["coins_total"] == coins_before + r1["coins_gained"],
        f"余额 {coins_before} → {r1['coins_total']}",
        str(r1.get("coins_total")),
    )
    exp_after_first = r1["exp_total"]

    print("\n[3] 第二次结算（重复闯关）：一分不给")
    r2 = client.post(f"/progress/levels/{level_id}/complete", headers=headers).json()
    check(r2["exp_gained"] == 0, "经验 +0", str(r2.get("exp_gained")))
    check(r2["exp_total"] == exp_after_first, f"累计经验保持 {r2['exp_total']}", str(r2.get("exp_total")))
    check(r2["coins_gained"] == 0, "金币 +0", str(r2.get("coins_gained")))
    check(r2["coins_first_clear"] is False, "coins_first_clear = false")
    check(r2["coins_total"] == r1["coins_total"], f"余额保持 {r2['coins_total']}", str(r2.get("coins_total")))
    check(r2["attempts"] == r1["attempts"] + 1, f"挑战次数仍然累加（{r2['attempts']}）")

    print("\n[4] 第三次结算：仍然 0")
    r3 = client.post(f"/progress/levels/{level_id}/complete", headers=headers).json()
    check(r3["exp_gained"] == 0 and r3["coins_gained"] == 0, "经验与金币都为 0")
    check(r3["coins_total"] == r1["coins_total"], "余额没有变化")

    print("\n[5] 规则函数：重复通关恒为 0")
    gain, detail = coins_for_level(3, False)
    check(gain == 0, "coins_for_level(3, False) = 0", str(gain))
    check(detail.get("blocked") is True, "明细标记 blocked")
    gain_ok, _ = coins_for_level(3, True)
    check(gain_ok == 11, "首通 3 星仍然 11 金币", str(gain_ok))

    print("\n[6] 老数据回填：已领过经验的关卡视为金币已领")
    conn = sqlite3.connect(TEST_DB)
    conn.execute(
        "UPDATE user_progress SET exp_awarded = 1, coins_awarded = 0 "
        "WHERE user_id = ? AND level_id = ?",
        (uid, level_id),
    )
    # 清掉一次性标记，让迁移重新跑一遍
    conn.execute("DELETE FROM app_meta WHERE key = 'coins_once_per_level'")
    conn.commit()
    coins_before_fix = conn.execute(
        "SELECT COALESCE(coins, 0) FROM users WHERE id = ?", (uid,)
    ).fetchone()[0]
    conn.close()

    from app.init_db import _migrate_coins_once  # noqa: E402

    _migrate_coins_once()

    r4 = client.post(f"/progress/levels/{level_id}/complete", headers=headers).json()
    check(r4["coins_gained"] == 0, "回填后不会再补一次金币", str(r4.get("coins_gained")))
    check(r4["coins_total"] == coins_before_fix, "余额没有被改动", str(r4.get("coins_total")))


if __name__ == "__main__":
    try:
        main()
    finally:
        try:
            client.close()
        except Exception:
            pass
        _clean(TEST_DB)

    print("\n" + ("全部通过" if failed == 0 else f"{failed} 项失败"))
    sys.exit(1 if failed else 0)
