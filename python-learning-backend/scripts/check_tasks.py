"""
任务 / 徽章 / 称号 / 等级榜的后端自检（不污染真实数据）

和 check_shop.py 一样：把 app.db 复制成临时库再跑，跑完删掉。

覆盖：
1) 每日任务进度、达标领奖、重复领奖拦截、未达标拦截
2) 里程碑（累计 7 天发头像框）
3) 徽章自动对账、金币发放、重复打开不重复发
4) 金徽章附赠称号 + 称号佩戴校验
5) 小组每日共同任务（全员达成才能领）
6) 小组每周任务（把阈值临时调成 1 天来测路径）
7) 等级榜排序

用法：python scripts/check_tasks.py
"""

import os
import shutil
import sys
from datetime import timedelta

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(BASE_DIR)
sys.path.insert(0, BASE_DIR)

TEST_DB = "app_tasks_test.db"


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

from app.core import activity, group_task  # noqa: E402
from app.core.database import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.models.achievement import DailyClaim, UserAchievement  # noqa: E402
from app.models.progress import UserProgress  # noqa: E402
from app.models.user import User  # noqa: E402

client = TestClient(app)

failed = 0


def check(cond, msg, extra=""):
    global failed
    if cond:
        print(f"  ✓ {msg}")
    else:
        failed += 1
        print(f"  ✗ {msg}" + (f"  →  {extra}" if extra else ""))


def reset_user(user_id: int):
    """把这个账号的历史领奖与徽章清空，让测试从零开始"""
    db = SessionLocal()
    try:
        db.query(DailyClaim).filter(DailyClaim.user_id == user_id).delete()
        db.query(UserAchievement).filter(UserAchievement.user_id == user_id).delete()
        db.commit()
    finally:
        db.close()


def main():
    print("\n[1] 登录测试账号")
    login = client.post("/auth/wx-login", json={"code": "dev_demo_user_001"}).json()
    headers = {"Authorization": "Bearer " + login["token"]}
    uid = login["user_id"]
    check(bool(login.get("token")), "登录成功")
    reset_user(uid)

    print("\n[2] 每日任务：进度与可领状态")
    data = client.get("/tasks", headers=headers).json()
    check(len(data["tasks"]) == 5, f"5 个任务（{len(data['tasks'])}）")
    check(data["need"] == 3, "完成 3 项即可领奖")
    check(data["done_count"] >= 3, f"今天已完成 {data['done_count']} 项")
    check(data["can_claim"] is True, "可以领奖")
    check(data["days_total"] == 0, "累计领奖天数从 0 开始")
    check(all(0 <= t["percent"] <= 100 for t in data["tasks"]), "进度百分比在 0-100")

    print("\n[3] 领每日奖励")
    before = client.get("/shop", headers=headers).json()["coins"]
    claim = client.post("/tasks/claim", headers=headers)
    check(claim.status_code == 200, "领奖成功", claim.text[:120])
    body = claim.json()
    check(body["coins"] == 8, f"金币 +{body['coins']}")
    check(body["exp"] == 40, f"经验 +{body['exp']}")
    check(body["coins_total"] == before + 8, f"余额 {before} → {body['coins_total']}")
    check(body["days_total"] == 1, "累计天数变成 1")

    again = client.post("/tasks/claim", headers=headers)
    check(again.status_code == 400, "同一天不能领两次", again.text[:80])

    print("\n[4] 没完成任务不能领")
    blank = client.post("/auth/mock-login", json={"nickname": "check_tasks_blank"}).json()
    blank_headers = {"Authorization": "Bearer " + blank["token"]}
    check(client.get("/tasks", headers=blank_headers).json()["done_count"] == 0, "新账号完成 0 项")
    denied = client.post("/tasks/claim", headers=blank_headers)
    check(denied.status_code == 400 and "再完成" in denied.text, "未达标被拦截", denied.text[:80])

    print("\n[5] 里程碑：累计 7 天发专属头像框")
    # 补 6 天历史领奖记录（昨天往前），再领今天 → 第 7 天
    db = SessionLocal()
    today = activity.today()
    for back in range(1, 7):
        db.add(
            DailyClaim(
                user_id=uid,
                day=(today - timedelta(days=back)).isoformat(),
                kind="daily",
                coins=8,
                exp=40,
            )
        )
    db.query(DailyClaim).filter(
        DailyClaim.user_id == uid,
        DailyClaim.kind == "daily",
        DailyClaim.day == today.isoformat(),
    ).delete()
    db.commit()
    db.close()

    claim7 = client.post("/tasks/claim", headers=headers)
    check(claim7.status_code == 200, "第 7 天领奖成功", claim7.text[:120])
    body7 = claim7.json()
    check(body7["days_total"] == 7, f"累计 {body7['days_total']} 天")
    granted = [g["ref"] for g in body7["granted"]]
    check("f15" in granted, f"触发里程碑奖励（{granted}）")

    frames = client.get("/profile/frames", headers=headers).json()
    f15 = next((f for f in frames if f["id"] == "f15"), None)
    check(f15 is not None and f15["unlocked"], "头像是已解锁「任务之星」")
    check(f15 is not None and f15["via"] == "reward", "来源标记为 reward")

    print("\n[6] 商店不出售奖励型外观")
    shop = client.get("/shop", headers=headers).json()
    ids = {item["id"] for item in shop["items"]}
    check("frame:f15" not in ids, "任务框不在商店")
    check("skin:quest" not in ids, "任务皮肤不在商店")

    print("\n[7] 徽章墙：自动对账 + 发金币")
    ach = client.get("/achievements", headers=headers).json()
    check(ach["unlocked"] > 0, f"已点亮 {ach['unlocked']}/{ach['total']}")
    check(ach["coins_gained"] > 0, f"本次补发 {ach['coins_gained']} 金币")
    again_ach = client.get("/achievements", headers=headers).json()
    check(again_ach["coins_gained"] == 0, "重复打开不再发金币（幂等）")
    check(again_ach["unlocked"] == ach["unlocked"], "已点亮数量不变")

    print("\n[8] 金徽章附赠称号")
    # 给每一关都建/改一条进度并设成三星 → 触发「满星大师」与「全通关」
    from app.models.course import Level

    db = SessionLocal()
    all_levels = db.query(Level).order_by(Level.id).all()
    for level in all_levels:
        row = (
            db.query(UserProgress)
            .filter(UserProgress.user_id == uid, UserProgress.level_id == level.id)
            .first()
        )
        if row is None:
            row = UserProgress(user_id=uid, level_id=level.id)
            db.add(row)
        row.stars = 3
        row.is_completed = True
        row.best_score = 100.0
    db.commit()
    db.close()

    ach2 = client.get("/achievements", headers=headers).json()
    newly = {item["id"] for item in ach2["newly"]}
    check("full_stars" in newly, f"点亮满星大师（{sorted(newly)}）")

    titles = client.get("/titles", headers=headers).json()
    star = next((t for t in titles["items"] if t["id"] == "starmaster"), None)
    check(star is not None and star["owned"], "称号「星辰执笔」已入库")
    check(star is not None and star["source"] == "achievement", "来源标记为成就")

    print("\n[9] 称号佩戴")
    equip = client.post("/titles/equip", json={"title_id": "starmaster"}, headers=headers)
    check(equip.status_code == 200, "佩戴「星辰执笔」", equip.text[:100])
    check(
        equip.status_code == 200 and equip.json()["equipped"] == "starmaster",
        "接口回报佩戴中",
    )
    bad = client.post("/titles/equip", json={"title_id": "zen"}, headers=headers)
    check(bad.status_code == 403, "没拥有的称号戴不上", bad.text[:80])
    off = client.post("/titles/equip", json={"title_id": ""}, headers=headers)
    check(off.status_code == 200 and off.json()["equipped"] == "", "可以摘下称号")

    print("\n[10] 小组每日共同任务")
    group = client.get("/tasks", headers=headers).json()["group"]
    if not group["in_group"]:
        check(False, "测试账号没有小组，先跑 scripts/seed_group_demo.py")
    else:
        check(group["daily_ready"] is True, "全组今日任务已达成")
        check(len(group["daily_members"]) >= 2, f"组内 {len(group['daily_members'])} 人")
        claim_g = client.post("/tasks/group/claim", json={"kind": "daily"}, headers=headers)
        check(claim_g.status_code == 200, "领取小组每日奖励", claim_g.text[:120])
        check(claim_g.json()["coins"] == 5, "小组奖励 5 金币")
        claim_g2 = client.post("/tasks/group/claim", json={"kind": "daily"}, headers=headers)
        check(claim_g2.status_code == 400, "重复领取被拦截", claim_g2.text[:80])

        print("\n[11] 小组每周共同任务（阈值临时调成 1 天）")
        group_task.WEEKLY_NEED_DAYS = 1
        db = SessionLocal()
        members = group_task.members_of(db, group["group_name"])
        for member in members:
            exists = (
                db.query(DailyClaim)
                .filter(
                    DailyClaim.user_id == member.id,
                    DailyClaim.kind == "daily",
                    DailyClaim.day == today.isoformat(),
                )
                .first()
            )
            if exists is None:
                db.add(
                    DailyClaim(
                        user_id=member.id,
                        day=today.isoformat(),
                        kind="daily",
                        coins=8,
                        exp=40,
                    )
                )
        db.commit()
        db.close()

        weekly = client.get("/tasks", headers=headers).json()["group"]
        check(weekly["weekly_ready"] is True, "全组本周达成")
        claim_w = client.post(
            "/tasks/group/claim", json={"kind": "weekly"}, headers=headers
        )
        check(claim_w.status_code == 200, "领取小组每周奖励", claim_w.text[:120])
        check(claim_w.json()["exp"] > 0, f"每周奖励含经验 +{claim_w.json()['exp']}")

    print("\n[12] 等级榜")
    lb = client.get("/leaderboard?limit=10", headers=headers).json()
    levels = lb["levels"]
    check(len(levels) > 0, f"等级榜 {len(levels)} 条")
    exps = [row["exp"] for row in levels]
    check(exps == sorted(exps, reverse=True), "按经验降序")
    check(all("tier_name" in row and "level_title" in row for row in levels), "带段位与等级称号")
    me = lb["levels_me"]
    check(me is not None and me["user_id"] == uid, "能定位到「我的排名」")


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
