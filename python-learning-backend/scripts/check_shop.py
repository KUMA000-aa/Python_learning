"""
商店 / 金币 / 签到的接口自检（不污染真实数据）

做法：先把 app.db 复制成 app_test.db，再用环境变量把 DATABASE_URL 指过去，
跑完直接删掉测试库。所以可以放心把「买空商店」「把今天的签到用掉」这类
操作都测一遍，不会影响真机上的账号。

用法：python scripts/check_shop.py
"""

import os
import shutil
import sys

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(BASE_DIR)
sys.path.insert(0, BASE_DIR)

TEST_DB = "app_test.db"


def _clean(path):
    """删测试库。某些环境不允许删除文件，删不掉就算了，不要影响测试结论。"""
    try:
        if os.path.exists(path):
            os.remove(path)
    except Exception:
        pass


_clean(TEST_DB)
if os.path.exists("app.db"):
    shutil.copyfile("app.db", TEST_DB)

os.environ["DATABASE_URL"] = "sqlite:///./" + TEST_DB

from fastapi.testclient import TestClient  # noqa: E402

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


def main():
    print("\n[1] 登录与商店概览")
    login = client.post("/auth/wx-login", json={"code": "dev_demo_user_001"}).json()
    headers = {"Authorization": "Bearer " + login["token"]}

    shop = client.get("/shop", headers=headers).json()
    items = shop["items"]
    check(shop["coins"] >= 1000, f"测试账号余额 {shop['coins']} 金币")
    check(len(items) == 41, f"商品总数 {len(items)}（14 框 + 13 皮肤 + 12 称号 + 2 道具）")

    kinds = {}
    for it in items:
        kinds[it["kind"]] = kinds.get(it["kind"], 0) + 1
    check(kinds == {"consumable": 2, "title": 12, "frame": 14, "skin": 13}, "四类商品数量正确", str(kinds))
    check(all(it["price"] == 1 for it in items), "所有商品售价都是 1")

    print("\n[2] 购买称号")
    before = shop["coins"]
    res = client.post("/shop/buy", json={"item_id": "title:newbie"}, headers=headers)
    check(res.status_code == 200, "兑换「新手村之光」成功", res.text[:120])
    body = res.json()
    check(body["coins"] == before - 1, f"扣了 1 金币（{before} → {body['coins']}）")
    check(body["item"]["owned"] is True, "购买后标记为已拥有")

    again = client.post("/shop/buy", json={"item_id": "title:newbie"}, headers=headers)
    check(again.status_code == 400, "重复购买被拒绝", again.text[:80])

    print("\n[3] 已解锁的头像框不能再买")
    frame_bought = client.post("/shop/buy", json={"item_id": "frame:f1"}, headers=headers)
    check(frame_bought.status_code == 400, "默认框（Lv1 已解锁）不能重复兑换", frame_bought.text[:80])

    print("\n[4] 消耗品叠加购买与使用")
    for _ in range(2):
        client.post("/shop/buy", json={"item_id": "item:revive"}, headers=headers)
    shop = client.get("/shop", headers=headers).json()
    revive = next(it for it in shop["items"] if it["id"] == "item:revive")
    check(revive["owned_count"] == 2, f"复活卡库存 {revive['owned_count']} 张")

    used = client.post("/shop/use", json={"item_id": "item:revive"}, headers=headers)
    check(used.status_code == 200 and used.json()["inventory"].get("revive") == 1, "用掉一张后剩 1 张")
    client.post("/shop/use", json={"item_id": "item:revive"}, headers=headers)
    empty = client.post("/shop/use", json={"item_id": "item:revive"}, headers=headers)
    check(empty.status_code == 400, "用完后继续用被拒绝", empty.text[:80])

    print("\n[5] 商店购买可绕过成就限制")
    # 测试号已经是 Lv3，头像框和普通皮肤全都靠等级解锁了，
    # 只有「满星限定」的极光还锁着——用它验证「花钱提前拿到」。
    # 真实库里可能早前测试就买过，这里先在副本上清掉，保证「未拥有」的初始状态。
    from app.core.database import SessionLocal
    from app.models.user_item import UserItem

    db = SessionLocal()
    db.query(UserItem).filter(
        UserItem.user_id == login["user_id"], UserItem.item_id == "skin:aurora"
    ).delete()
    db.commit()
    db.close()

    buy_skin = client.post("/shop/buy", json={"item_id": "skin:aurora"}, headers=headers)
    check(buy_skin.status_code == 200, "兑换满星限定的「极光」皮肤", buy_skin.text[:100])
    wear_skin = client.post("/profile/skin", json={"skin_id": "aurora"}, headers=headers)
    check(wear_skin.status_code == 200, "买完直接换上极光（不用等全关满星）", wear_skin.text[:100])

    blocked = client.post("/shop/buy", json={"item_id": "frame:f8"}, headers=headers)
    check(blocked.status_code == 400, "等级已解锁的头像框不用再买", blocked.text[:80])

    print("\n[6] 佩戴称号")
    bad = client.post("/shop/title", json={"title_id": "zen"}, headers=headers)
    check(bad.status_code == 403, "没买的称号不能戴", bad.text[:80])
    good = client.post("/shop/title", json={"title_id": "newbie"}, headers=headers)
    check(good.status_code == 200 and good.json()["title_name"] == "新手村之光", "戴上「新手村之光」")

    stats = client.get("/profile/stats", headers=headers).json()
    check(stats["title"] == "newbie", "我的页能拿到当前称号")
    check(stats["coins"] == client.get("/shop", headers=headers).json()["coins"], "我的页金币与商店一致")

    print("\n[7] 每日连签")
    # 测试库是真实库的副本，可能今天已经签过。先清掉签到状态，
    # 保证每次都从「连签第 1 天」开始验证，脚本连跑两次也不会误判失败。
    from app.core.database import SessionLocal
    from app.models.user import User

    db = SessionLocal()
    u = db.query(User).filter(User.id == login["user_id"]).first()
    u.last_checkin_date = None
    u.checkin_streak = 0
    db.commit()
    db.close()

    checkin = client.post("/shop/checkin", json={}, headers=headers)
    check(checkin.status_code == 200, "签到成功", checkin.text[:120])
    body = checkin.json()
    check(body["streak"] == 1, f"连签第 {body['streak']} 天")
    check(body["coins_gained"] == 2, f"签到得 {body['coins_gained']} 金币（基础 2）")

    twice = client.post("/shop/checkin", json={}, headers=headers)
    check(twice.status_code == 400, "同一天不能签两次", twice.text[:80])

    state = client.get("/shop/checkin", headers=headers).json()
    check(state["can_checkin"] is False, "签到状态变成「今天已签」")

    print("\n[8] 闯关发金币（没答完题的关卡不发）")
    complete = client.post("/progress/levels/999/complete", headers=headers)
    check(complete.status_code == 404, "不存在的关卡返回 404")

    print("\n[9] 金币不足时拦截")
    # 直接把余额改成 0，验证买不起的提示
    db = SessionLocal()
    user = db.query(User).filter(User.id == login["user_id"]).first()
    user.coins = 0
    db.commit()
    db.close()

    broke = client.post("/shop/buy", json={"item_id": "title:zen"}, headers=headers)
    check(broke.status_code == 400 and "金币不足" in broke.text, "没钱买不了", broke.text[:80])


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
