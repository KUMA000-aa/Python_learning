"""
生成兑换商店的实景预览图（HTML）

数据不是手写的：直接调 /shop 接口拿测试账号的真实返回，
所以预览里的金币、已拥有标记、解锁提示都和真机一致。

用法：python scripts/build_shop_preview.py
产物：shop-preview.html（项目根目录）
"""

import os
import sys

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(BASE_DIR)
sys.path.insert(0, BASE_DIR)

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

# ---------- 取真实数据 ----------
client = TestClient(app)
login = client.post("/auth/wx-login", json={"code": "dev_demo_user_001"}).json()
state = client.get("/shop", headers={"Authorization": "Bearer " + login["token"]}).json()

COINS = state["coins"]
CHECKIN = state["checkin"]

# 每类挑几件，太长截图看不清
PICK = {
    "consumable": 2,
    "title": 4,
    "frame": 3,
    "skin": 3,
}
picked = []
seen = {}
for item in state["items"]:
    kind = item["kind"]
    if seen.get(kind, 0) >= PICK.get(kind, 0):
        continue
    seen[kind] = seen.get(kind, 0) + 1
    picked.append(item)


def btn_of(item):
    if item["kind"] == "consumable":
        return ("兑换 1", "buy") if item["affordable"] else ("金币不足", "poor")
    if item["equipped"]:
        return "使用中", "using"
    if item["owned"]:
        return ("佩戴", "owned") if item["kind"] == "title" else ("已拥有", "owned")
    if not item["affordable"]:
        return "金币不足", "poor"
    return "兑换 1", "buy"


cards = []
for item in picked:
    text, tone = btn_of(item)
    flag = ""
    if item["equipped"]:
        flag = '<span class="it-flag">使用中</span>'
    # 已拥有不再重复挂角标——底部按钮已经写了「已拥有」，两处一样会显得啰嗦

    price = (
        '<span class="it-price">🪙 %d</span>' % item["price"]
        if item["kind"] == "consumable" or not item["owned"]
        else ""
    )
    hint = ("持有 %d 张" % item["owned_count"]) if (item["kind"] == "consumable" and item["owned_count"]) else item["unlock_hint"]

    cards.append(
        f"""      <div class="item">
        <div class="it-top" style="background: linear-gradient(135deg, {item['color']}, {item['color2']})">
          <span class="it-emoji">{item['emoji']}</span>{flag}
        </div>
        <div class="it-body">
          <div class="it-name">{item['name']}</div>
          <div class="it-desc">{item['desc']}</div>
          <div class="it-meta">{price}<span class="it-hint">{hint}</span></div>
          <div class="it-btn {tone}">{text}</div>
        </div>
      </div>"""
    )

CARDS = "\n".join(cards)

sign_text = "今日已签" if not CHECKIN["can_checkin"] else f"签到 +{CHECKIN['today_reward']}"
streak_line = (
    f"已连签 {CHECKIN['streak']} 天" if CHECKIN["streak"] > 0 else "还没开始连签"
)
title_pill = (
    f'<span class="wr-pill" style="color:{state["title_color"]};border-color:{state["title_color"]}">'
    f'{state["title_emoji"]} {state["title_name"]}</span>'
    if state["title_name"]
    else ""
)

HTML = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<title>兑换商店 · 实景预览</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    background: #EEF2F7;
    font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
    color: #1F2430;
    padding: 22px 16px 44px;
  }
  .page { width: 375px; margin: 0 auto; }
  .cap { font-size: 12px; color: #6B7280; text-align: center; margin: 0 0 10px; }
  .block { margin-bottom: 30px; }

  /* ===== 金币卡 ===== */
  .wallet {
    display: flex; align-items: center; justify-content: space-between;
    padding: 17px 18px; border-radius: 17px;
    background: linear-gradient(135deg, #58CC02, #46A302);
    color: #fff; box-shadow: 0 7px 15px rgba(0,0,0,.12);
  }
  .w-label { font-size: 11px; opacity: .85; letter-spacing: .5px; }
  .w-coins { display: flex; align-items: baseline; margin-top: 4px; }
  .w-num { font-size: 35px; font-weight: 800; line-height: 1; }
  .w-unit { font-size: 12px; margin-left: 4px; opacity: .9; }
  .w-hint { margin-top: 6px; font-size: 11px; opacity: .88; }
  .checkin {
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    min-width: 85px; padding: 10px 11px; border-radius: 13px;
    background: rgba(255,255,255,.22); border: 1px solid rgba(255,255,255,.42);
  }
  .ck-emoji { font-size: 17px; line-height: 1; }
  .ck-text { margin-top: 4px; font-size: 11px; font-weight: 700; white-space: nowrap; }

  .wearing { display: flex; align-items: center; margin-top: 11px; }
  .wr-label { font-size: 11px; color: #A0A0A0; margin-right: 7px; }
  .wr-pill {
    padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 700;
    border: 1px solid currentColor; background: #fff;
  }

  /* ===== 分类 ===== */
  .tabs { display: flex; margin: 13px 0 11px; }
  .tab {
    margin-right: 8px; padding: 7px 15px; border-radius: 999px;
    font-size: 13px; font-weight: 600; color: #6B6B6B;
    background: #fff; border: 1px solid #EDEDED;
  }
  .tab.on { color: #fff; background: #58CC02; border-color: #58CC02; }

  /* ===== 网格 ===== */
  .grid { display: flex; flex-wrap: wrap; justify-content: space-between; }
  .item {
    width: 166px; margin-bottom: 12px; border-radius: 14px; overflow: hidden;
    background: #fff; border: 1px solid #EFEFEF; box-shadow: 0 3px 9px rgba(0,0,0,.05);
  }
  .it-top { position: relative; height: 74px; display: flex; align-items: center; justify-content: center; }
  .it-emoji { font-size: 31px; line-height: 1; }
  .it-flag {
    position: absolute; right: 6px; top: 6px; padding: 2px 7px; border-radius: 999px;
    background: rgba(0,0,0,.34); color: #fff; font-size: 9px; font-weight: 600;
  }
  .it-body { padding: 9px 10px 10px; }
  .it-name { font-size: 14px; font-weight: 700; color: #2F2F2F; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .it-desc {
    margin-top: 3px; font-size: 10px; line-height: 1.45; color: #A0A0A0; height: 29px;
    display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden;
  }
  .it-meta { display: flex; align-items: center; justify-content: space-between; margin-top: 6px; min-height: 15px; }
  .it-price { font-size: 11px; font-weight: 700; color: #FFB300; }
  .it-hint { font-size: 9px; color: #B5B5B5; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100px; }
  .it-btn { margin-top: 7px; height: 30px; line-height: 30px; text-align: center; border-radius: 9px; font-size: 12px; font-weight: 700; }
  .it-btn.buy { background: #58CC02; color: #fff; box-shadow: 0 2px 0 #46A302; }
  .it-btn.owned { background: #F1FBE7; color: #46A302; }
  .it-btn.using { background: #EFEFEF; color: #9A9A9A; }
  .it-btn.poor { background: #F2F2F2; color: #AAA; }

  /* ===== 我的页金币卡 ===== */
  .coin-card {
    display: flex; align-items: center; justify-content: space-between;
    padding: 13px 15px; border-radius: 15px; background: #fff;
    border: 1px solid #EFEFEF; box-shadow: 0 3px 9px rgba(0,0,0,.05);
  }
  .cc-main { flex: 1; }
  .cc-label { font-size: 10.5px; color: #A0A0A0; letter-spacing: .5px; }
  .cc-row { display: flex; align-items: baseline; margin-top: 2px; }
  .cc-num { font-size: 28px; font-weight: 800; line-height: 1; color: #2F2F2F; }
  .cc-unit { margin-left: 3px; font-size: 11px; color: #A0A0A0; }
  .cc-sub { margin-top: 4px; font-size: 10px; color: #6B6B6B; }
  .cc-btns { display: flex; flex-direction: column; margin-left: 8px; }
  .cc-btn { min-width: 70px; height: 28px; line-height: 28px; text-align: center; border-radius: 8px; font-size: 12px; font-weight: 700; }
  .cc-btn.ck { background: #58CC02; color: #fff; box-shadow: 0 1.5px 0 #46A302; }
  .cc-btn.ck.done { background: #F0F0F0; color: #9A9A9A; box-shadow: none; }
  .cc-btn.go { margin-top: 4px; background: #F1FBE7; color: #58CC02; }

  .hero-tags { display: flex; align-items: center; flex-wrap: wrap; margin-top: 8px; }
  .tag {
    font-size: 10.5px; font-weight: 800; border-radius: 4px; padding: 1.5px 5px;
  }
  .tag.tier { background: #EFF2F5; color: #6E7B8B; }
  .tag.title { margin-left: 4px; border: .5px solid currentColor; }

  /* ===== 结算金币条 ===== */
  .coin-gain {
    display: flex; align-items: center; margin-top: 11px; padding: 10px 12px;
    border-radius: 11px; background: #F1FBE7;
  }
  .cg-emoji { font-size: 19px; margin-right: 8px; }
  .cg-plus { font-size: 17px; font-weight: 800; color: #58CC02; }
  .cg-label { margin-left: 3px; font-size: 11px; font-weight: 600; color: #6B6B6B; }
  .cg-total { margin-top: 2px; font-size: 10px; color: #9A9A9A; }

  /* ===== 复活卡 ===== */
  .revive {
    display: flex; align-items: center; justify-content: center;
    margin-top: 8px; padding: 8px 12px; border-radius: 9px;
    background: #FFF0F5; border: 1px dashed #FF9EC4;
  }
  .revive-emoji { font-size: 15px; margin-right: 5px; }
  .revive-text { font-size: 13px; font-weight: 700; color: #E0457B; }
  .revive-count { margin-left: 6px; font-size: 10px; color: #C98AA4; }
  .fb-card { background: #fff; border-radius: 14px; padding: 14px; box-shadow: 0 3px 9px rgba(0,0,0,.05); }
  .fb-line { font-size: 13px; color: #5B5B5B; margin-top: 5px; }
</style>
</head>
<body>
  <div class="page">
    <div class="block">
      <div class="cap">兑换商店 · 金币 {{COINS}} 枚（真实接口数据）</div>
      <div class="wallet">
        <div>
          <div class="w-label">我的金币</div>
          <div class="w-coins"><span class="w-num">{{COINS}}</span><span class="w-unit">枚</span></div>
          <div class="w-hint">{{STREAK}}</div>
        </div>
        <div class="checkin">
          <span class="ck-emoji">📅</span>
          <span class="ck-text">{{SIGN}}</span>
        </div>
      </div>
      <div class="wearing">
        <span class="wr-label">当前称号</span>{{TITLE_PILL}}
      </div>
      <div class="tabs">
        <div class="tab on">全部</div><div class="tab">道具</div>
        <div class="tab">称号</div><div class="tab">头像框</div><div class="tab">皮肤</div>
      </div>
      <div class="grid">
{{CARDS}}
      </div>
    </div>

    <div class="block">
      <div class="cap">我的页 · 金币卡</div>
      <div class="hero-tags">
        <span class="tag tier">Lv3 · 黑铁 Ⅲ</span>
        <span class="tag title" style="color:{{TITLE_COLOR}}">{{TITLE_EMOJI}} {{TITLE_NAME}}</span>
      </div>
      <div class="coin-card" style="margin-top:10px">
        <div class="cc-main">
          <div class="cc-label">金币余额</div>
          <div class="cc-row"><span class="cc-num">{{COINS}}</span><span class="cc-unit">枚</span></div>
          <div class="cc-sub">🔥 已连签 {{STREAK_N}} 天，今天还没签</div>
        </div>
        <div class="cc-btns">
          <div class="cc-btn ck">签到</div>
          <div class="cc-btn go">兑换 ›</div>
        </div>
      </div>
    </div>

    <div class="block">
      <div class="cap">结算页 · 金币条 / 答题页 · 复活卡</div>
      <div class="fb-card">
        <div class="coin-gain">
          <span class="cg-emoji">🪙</span>
          <div>
            <div><span class="cg-plus">+9</span><span class="cg-label">金币</span></div>
            <div class="cg-total">当前余额 {{COINS}} 枚 · 去「我的 → 兑换」花掉</div>
          </div>
        </div>
        <div class="revive">
          <span class="revive-emoji">💖</span>
          <span class="revive-text">用复活卡重答</span>
          <span class="revive-count">剩 2 张</span>
        </div>
      </div>
    </div>
  </div>
</body>
</html>
"""

html = (
    HTML.replace("{{COINS}}", str(COINS))
    .replace("{{STREAK}}", streak_line)
    .replace("{{SIGN}}", sign_text)
    .replace("{{TITLE_PILL}}", title_pill)
    .replace("{{TITLE_COLOR}}", state.get("title_color") or "#58CC02")
    .replace("{{TITLE_EMOJI}}", state.get("title_emoji") or "")
    .replace("{{TITLE_NAME}}", state.get("title_name") or "未佩戴")
    .replace("{{STREAK_N}}", str(CHECKIN["streak"]))
    .replace("{{CARDS}}", CARDS)
)

out = os.path.join(BASE_DIR, "..", "python-learning-miniapp", "shop-preview.html")
with open(out, "w", encoding="utf-8") as f:
    f.write(html)

print(f"已生成 {out}")
print(f"金币 {COINS}，商品 {len(picked)} 件，称号 {state.get('title_name') or '无'}")
