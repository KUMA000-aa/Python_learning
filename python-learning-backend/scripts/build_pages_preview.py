"""
生成「任务 / 徽章 / 称号 / 等级榜」四个页面的实景预览（用真实接口数据）

做法和 build_shop_preview.py 一样：直接把 core 模块算出来的数据铺进 HTML，
样式按 1rpx = 0.5px 换算，尽量贴近小程序里的真实观感。
目的只有一个：在开开发者工具之前，先看出排版有没有错位、文字有没有溢出去。

用法：python scripts/build_pages_preview.py
"""

import os
import sys

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(BASE_DIR)
sys.path.insert(0, BASE_DIR)

from app.core import achievements as achieve  # noqa: E402
from app.core import activity, daily, inventory  # noqa: E402
from app.core.database import SessionLocal  # noqa: E402
from app.core.leveling import level_progress  # noqa: E402
from app.core.shop import find_title  # noqa: E402
from app.core.titles import title_state  # noqa: E402
from app.models.achievement import UserAchievement  # noqa: E402
from app.models.user import User  # noqa: E402

PHONE_W = 375


def shell(title, body, bg="#F7F7F9"):
    """一部手机的外壳"""
    return f"""
  <div class="phone">
    <div class="status"><span>9:41</span><span>●●●</span></div>
    <div class="nav">{title}</div>
    <div class="screen" style="background:{bg}">
      {body}
    </div>
  </div>"""


def tasks_body(db, user):
    day = activity.today()
    metrics = activity.daily_metrics(db, user.id, day)
    tasks = daily.task_state(metrics)
    done = daily.done_count(tasks)
    need = daily.DAILY_NEED
    claimed = daily.claimed_today(db, user.id, day)
    days_total = len(daily.claimed_days(db, user.id))
    owned = set()
    for kind in ("frame", "skin", "title"):
        owned |= inventory.owned_refs(db, user.id, kind)
    miles = daily.milestone_state(days_total, owned)

    task_rows = ""
    for t in tasks:
        task_rows += f"""
      <div class="tk {'on' if t['done'] else ''}">
        <div class="tk-icon">{t['emoji']}</div>
        <div class="tk-main">
          <div class="tk-top"><span class="tk-name">{t['name']}</span><span class="tk-num">{t['current']}/{t['target']}</span></div>
          <div class="tk-desc">{t['desc']}</div>
          <div class="tk-bar"><div class="tk-fill" style="width:{t['percent']}%"></div></div>
        </div>
        <div class="tk-check {'on' if t['done'] else ''}">{'✓' if t['done'] else ''}</div>
      </div>"""

    mile_cards = ""
    for m in miles:
        mile_cards += f"""
      <div class="mi {'on' if m['earned'] else ''}">
        <div class="mi-emoji">{m['emoji']}</div>
        <div class="mi-name">{m['name']}</div>
        <div class="mi-label">{m['label']}</div>
        <div class="mi-bar"><div class="mi-fill" style="width:{m['percent']}%"></div></div>
        <div class="mi-state">{'已到手' if m['earned'] else str(m['current']) + '/' + str(m['days']) + ' 天'}</div>
      </div>"""

    # 小组：直接用真实成员
    from app.core import group_task

    gname = group_task.group_name_of(user)
    members = group_task.members_of(db, gname) if gname else []
    states = group_task.daily_member_states(db, members, day)
    member_html = ""
    for s in states:
        member_html += f"""
        <div class="gm {'ok' if s['finished'] else ''}">
          <div class="gm-avatar">{s['nickname'][:1]}</div>
          <div class="gm-name">{s['nickname']}</div>
          <div class="gm-state">{'✓' if s['finished'] else str(s['done']) + '/' + str(s['need'])}</div>
        </div>"""

    ready = group_task.all_finished(states)
    if done >= need:
        count_html = '<span class="htc-ok">✓</span><span class="htc-dim">已达标</span>'
    else:
        count_html = f'<span class="htc-num">{done}</span><span class="htc-dim">/{need}</span>'
    return f"""
    <div class="pad">
      <div class="hero hero-task">
        <div class="hero-top">
          <div>
            <div class="ht-title">每日任务</div>
            <div class="ht-sub">{day} · 完成 {need} 项即可领奖</div>
          </div>
          <div class="ht-count">{count_html}</div>
        </div>
        <div class="hero-bar"><div class="hb-fill" style="width:{min(100, round(done / need * 100))}%"></div></div>
        <div class="hero-foot">
          <div class="hf-reward"><span class="hr-coin">🪙 +{daily.DAILY_COINS}</span><span class="hr-exp">+{daily.DAILY_EXP} EXP</span></div>
          <div class="hf-btn {'done' if claimed else 'ready'}">{'✓ 今天已领' if claimed else '领取奖励'}</div>
        </div>
      </div>

      <div class="sec-title">今天要做的事</div>
      <div class="tasks">{task_rows}</div>

      <div class="sec-title">累计奖励<span class="sec-note">已领 {days_total} 天</span></div>
      <div class="miles">{mile_cards}</div>

      <div class="sec-title">小组共同任务<span class="sec-note">{gname or '未分组'} · {len(members)} 人</span></div>
      <div class="group">
        <div class="g-sec">
          <div class="g-head"><span class="g-title">今天的共同任务</span><span class="g-tag {'ok' if ready else ''}">{'全员达成' if ready else '等待队友'}</span></div>
          <div class="g-members">{member_html}</div>
          <div class="g-foot"><span class="g-reward">🪙 {group_task.GROUP_DAILY_COINS} 金币 / 人</span><div class="g-btn {'ready' if ready else ''}">领取</div></div>
        </div>
      </div>
      <div class="foot">去成就徽章墙看看 ›</div>
    </div>"""


def badges_body(db, user):
    stats = activity.lifetime_stats(db, user.id)
    stats["level"] = level_progress(user.exp or 0)["level"]
    stats["checkin_streak"] = int(user.checkin_streak or 0)
    stats["decor_owned"] = len(inventory.owned_refs(db, user.id))

    existing = {
        row.achievement_id
        for row in db.query(UserAchievement).filter(UserAchievement.user_id == user.id).all()
    }
    items = achieve.achievement_state(stats, existing)
    unlocked = sum(1 for i in items if i["unlocked"])
    percent = int(unlocked / len(items) * 100) if items else 0

    groups_html = ""
    for tier in ("bronze", "silver", "gold"):
        group_items = [i for i in items if i["tier"] == tier]
        if not group_items:
            continue
        cards = ""
        for item in group_items:
            ring = (
                f"background:linear-gradient(140deg,{item['tier_color']} 0%,{item['tier_light']} 100%);"
                f"box-shadow:0 4px 10px {item['tier_glow']}"
                if item["unlocked"]
                else "background:#F0F2F4"
            )
            cards += f"""
        <div class="bd {'on' if item['unlocked'] else ''}">
          <div class="bd-ring" style="{ring}">
            <div class="bd-inner"><span class="bd-emoji {'dim' if not item['unlocked'] else ''}">{item['emoji']}</span></div>
            {'' if item['unlocked'] else '<div class="bd-lock">🔒</div>'}
          </div>
          <div class="bd-name">{item['name']}</div>
          <div class="bd-desc">{item['desc']}</div>
          <div class="bd-bar"><div class="bd-fill" style="width:{item['percent']}%;background:{item['tier_color'] if item['unlocked'] else '#C4C9D1'}"></div></div>
          <div class="bd-state" style="color:{item['tier_color'] if item['unlocked'] else '#A6A6A6'}">
            {'已点亮' if item['unlocked'] else str(item['current']) + '/' + str(item['target'])}
          </div>
        </div>"""
        groups_html += f"""
      <div class="group">
        <div class="gr-head"><span class="gr-dot" style="background:{group_items[0]['tier_color']}"></span>
          <span class="gr-name">{group_items[0]['tier_name']}徽章</span>
          <span class="gr-count">{sum(1 for i in group_items if i['unlocked'])}/{len(group_items)}</span></div>
        <div class="grid">{cards}</div>
      </div>"""

    return f"""
    <div class="pad">
      <div class="hero hero-badge">
        <div class="hero-main">
          <div class="hero-title">成就徽章</div>
          <div class="hero-sub">每一枚都对应一个真实的学习里程碑</div>
          <div class="hero-bar"><div class="hb-fill" style="width:{percent}%"></div></div>
          <div class="hero-foot">已点亮 {unlocked} / {len(items)} 枚 · 完成度 {percent}%</div>
        </div>
        <div class="hero-medal">🏅</div>
      </div>
      {groups_html}
      <div class="foot">徽章会在打开本页时自动结算，达成即点亮</div>
    </div>"""


def titles_body(db, user):
    owned = inventory.owned_refs(db, user.id, "title")
    items = title_state(owned, user.title)
    wearing = find_title(user.title)

    rows = ""
    for item in items:
        badge_bg = item["color"] if item["owned"] else "#EDEFF2"
        action = "佩戴中" if item["equipped"] else ("戴上" if item["owned"] else "🔒")
        action_cls = "using" if item["equipped"] else ("off" if not item["owned"] else "")
        name_color = item["color"] if item["owned"] else "#2E2E2E"
        hint = item["hint"] if not item["owned"] else ("✓ 正在佩戴" if item["equipped"] else "")
        rows += f"""
      <div class="row {'on' if item['equipped'] else ''} {'locked' if not item['owned'] else ''}">
        <div class="rw-badge" style="background:{badge_bg}"><span class="rw-emoji {'dim' if not item['owned'] else ''}">{item['emoji']}</span></div>
        <div class="rw-main">
          <div class="rw-top"><span class="rw-name" style="color:{name_color}">{item['name']}</span><span class="rw-src">{item['source_name']}</span></div>
          <div class="rw-desc">{item['desc']}</div>
          {f'<div class="rw-hint">{hint}</div>' if hint else ''}
        </div>
        <div class="rw-action {action_cls}">{action}</div>
      </div>"""

    wear_html = ""
    if wearing:
        wear_html = f"""
      <div class="wearing">
        <span class="wr-label">当前佩戴</span>
        <div class="wr-main"><span class="wr-emoji">{wearing['emoji']}</span><span class="wr-name">{wearing['name']}</span></div>
        <div class="wr-off">摘下</div>
      </div>"""

    return f"""
    <div class="pad">
      <div class="intro">
        <div>
          <div class="intro-title">称号图鉴</div>
          <div class="intro-sub">戴在名字下面，不只是一个标签</div>
        </div>
        <div class="intro-count"><span class="ic-num">{len(owned)}</span><span class="ic-dim">/{len(items)}</span></div>
      </div>
      {wear_html}
      <div class="filters">
        <div class="ft on">全部</div><div class="ft">已拥有</div><div class="ft">商店</div><div class="ft">成就</div><div class="ft">任务</div>
      </div>
      <div class="list">{rows}</div>
      <div class="foot">佩戴称号只是好看，不加属性，随时可以换</div>
    </div>"""


def rank_body(db, users):
    rows = []
    for user in users:
        snapshot = level_progress(user.exp or 0)
        title = find_title(user.title)
        rows.append((user, snapshot, title))
    rows.sort(key=lambda r: (-(r[0].exp or 0), r[0].id))

    medals = ["🥇", "🥈", "🥉"]
    podium_rows = rows[:3]
    # 领奖台视觉顺序：第二名、第一名、第三名（中间最高）
    if len(podium_rows) >= 3:
        podium_rows = [podium_rows[1], podium_rows[0], podium_rows[2]]
    elif len(podium_rows) == 2:
        podium_rows = [podium_rows[1], podium_rows[0]]

    podium = ""
    for index, (user, snapshot, title) in enumerate(podium_rows):
        rank = rows.index((user, snapshot, title)) + 1
        name = user.nickname or f"学习者 {user.id}"
        sub = f"{snapshot['tier_name']}{snapshot['tier_roman']} · {int(user.exp or 0)} EXP"
        if title:
            sub += f" · {title['name']}"
        podium += f"""
        <div class="p-item">
          <div class="p-medal">{medals[rank - 1]}</div>
          <div class="p-avatar {'big' if rank == 1 else ''}">{name[:1]}</div>
          <div class="p-name">{name}</div>
          <div class="p-main">Lv{snapshot['level']}</div>
          <div class="p-sub">{sub}</div>
        </div>"""

    rest = ""
    for index, (user, snapshot, title) in enumerate(rows[3:], start=4):
        name = user.nickname or f"学习者 {user.id}"
        sub = f"{snapshot['tier_name']}{snapshot['tier_roman']} · {int(user.exp or 0)} EXP"
        rest += f"""
      <div class="row-rankitem">
        <div class="rr-rank">{index}</div>
        <div class="rr-avatar">{name[:1]}</div>
        <div class="rr-main"><div class="rr-name">{name}</div><div class="rr-sub">{sub}</div></div>
        <div class="rr-value">Lv{snapshot['level']}</div>
      </div>"""

    return f"""
    <div class="pad">
      <div class="head">
        <div><div class="title">排行榜</div><div class="sub">共 {len(users)} 位学习者</div></div>
        <div class="head-icon">🏆</div>
      </div>
      <div class="seg">
        <div class="seg-item">🏁 闯关进度</div>
        <div class="seg-item on">🎖 等级</div>
        <div class="seg-item">📅 每日打卡</div>
        <div class="seg-item">👥 小组</div>
      </div>
      <div class="tip">按累计经验排名，等级由经验直接推导</div>
      <div class="podium">{podium}</div>
      <div class="listrank">{rest}</div>
    </div>"""


CSS = """
* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  background: #EBEEF2;
  font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
  padding: 22px;
  display: flex;
  gap: 20px;
  align-items: flex-start;
}
.phone {
  width: 375px;
  background: #F7F7F9;
  border-radius: 26px;
  overflow: hidden;
  box-shadow: 0 14px 34px rgba(20, 30, 45, .13);
  flex-shrink: 0;
}
.status {
  height: 26px; display: flex; justify-content: space-between; align-items: center;
  padding: 0 18px; font-size: 10px; color: #333; background: #fff;
}
.nav {
  height: 42px; line-height: 42px; text-align: center;
  font-size: 14px; font-weight: 700; color: #fff;
  background: linear-gradient(135deg, #58CC02, #37A000);
}
.screen { height: 812px; overflow: hidden; }
.pad { padding: 12px; }

/* ===== 通用 ===== */
.sec-title {
  display: flex; align-items: baseline; margin: 16px 3px 7px;
  font-size: 12.5px; font-weight: 800; color: #3A3A3A;
}
.sec-note { margin-left: auto; font-size: 10px; font-weight: 600; color: #A6A6A6; }
.foot { margin: 15px 4px 20px; text-align: center; font-size: 10.5px; color: #ABABAB; }

/* ===== 任务页 ===== */
.hero {
  padding: 14px 13px 12px; border-radius: 15px; background: #fff;
  border: 1px solid #EFF1F3; box-shadow: 0 5px 13px rgba(30, 40, 50, .05);
}
.hero-badge { display: flex; align-items: center; padding: 14px; }
.hero-top { display: flex; align-items: flex-end; justify-content: space-between; }
.ht-title { font-size: 20px; font-weight: 800; color: #2E2E2E; }
.ht-sub { margin-top: 3px; font-size: 10.5px; color: #8A8A8A; }
.ht-count { display: flex; align-items: baseline; color: #58CC02; }
.htc-num { font-size: 24px; font-weight: 800; }
.htc-ok { font-size: 17px; font-weight: 800; margin-right: 3px; }
.htc-dim { font-size: 12px; font-weight: 700; color: #B6B6B6; }
.hero-bar { margin-top: 9px; height: 8px; border-radius: 999px; background: #EFF1F3; overflow: hidden; }
.hb-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #58CC02, #FFC800); }
.hero-foot { display: flex; align-items: center; justify-content: space-between; margin-top: 10px; }
.hf-reward { display: flex; align-items: baseline; }
.hr-coin { font-size: 12px; font-weight: 800; color: #E0A100; }
.hr-exp { margin-left: 7px; font-size: 10.5px; font-weight: 700; color: #7A7A7A; }
.hf-btn {
  min-width: 95px; height: 34px; line-height: 34px; padding: 0 13px; text-align: center;
  border-radius: 999px; font-size: 12px; font-weight: 800; color: #fff;
  background: linear-gradient(135deg, #58CC02, #37A000);
  box-shadow: 0 5px 11px rgba(88, 204, 2, .28);
}
.hf-btn.done { color: #58CC02; background: #F1FBE7; box-shadow: none; }

.tasks { border-radius: 13px; background: #fff; border: 1px solid #EFF1F3; overflow: hidden; }
.tk { display: flex; align-items: center; padding: 11px; border-bottom: 1px solid #F2F3F5; }
.tk:last-child { border-bottom: none; }
.tk-icon {
  width: 34px; height: 34px; line-height: 34px; text-align: center; border-radius: 10px;
  font-size: 16px; margin-right: 9px; background: #F5F6F8; flex-shrink: 0;
}
.tk.on .tk-icon { background: #F1FBE7; }
.tk-main { flex: 1; min-width: 0; }
.tk-top { display: flex; align-items: baseline; }
.tk-name { font-size: 13px; font-weight: 800; color: #2E2E2E; }
.tk-num { margin-left: 6px; font-size: 10px; font-weight: 700; color: #A6A6A6; }
.tk-desc { margin-top: 2px; font-size: 10px; color: #8A8A8A; }
.tk-bar { margin-top: 5px; height: 5px; border-radius: 999px; background: #EFF1F3; overflow: hidden; }
.tk-fill { height: 100%; border-radius: 999px; background: #58CC02; }
.tk-check {
  width: 22px; height: 22px; line-height: 22px; text-align: center; border-radius: 50%;
  margin-left: 8px; font-size: 12px; font-weight: 800; color: #fff; background: #EDEFF2;
}
.tk-check.on { background: #58CC02; }

.miles { display: flex; justify-content: space-between; }
.mi {
  width: 32%; padding: 11px 7px 9px; border-radius: 12px; text-align: center;
  background: #fff; border: 1px solid #EFF1F3;
}
.mi.on { border-color: #58CC02; background: #F1FBE7; }
.mi-emoji { font-size: 21px; }
.mi-name { margin-top: 5px; font-size: 11px; font-weight: 800; color: #2E2E2E; }
.mi-label { margin-top: 1px; font-size: 9px; color: #A6A6A6; }
.mi-bar { margin-top: 6px; height: 4px; border-radius: 999px; background: #EFF1F3; overflow: hidden; }
.mi-fill { height: 100%; border-radius: 999px; background: #58CC02; }
.mi-state { margin-top: 4px; font-size: 9px; font-weight: 700; color: #8A8A8A; }
.mi.on .mi-state { color: #58CC02; }

.group { border-radius: 13px; background: #fff; border: 1px solid #EFF1F3; overflow: hidden; }
.g-sec { padding: 12px 11px; }
.g-head { display: flex; align-items: center; justify-content: space-between; }
.g-title { font-size: 12.5px; font-weight: 800; color: #2E2E2E; }
.g-tag { padding: 2px 7px; border-radius: 999px; font-size: 9px; font-weight: 700; color: #9A9A9A; background: #F2F3F5; }
.g-tag.ok { color: #58CC02; background: #F1FBE7; }
.g-members { display: flex; flex-wrap: wrap; margin-top: 9px; }
.gm { width: 25%; text-align: center; margin-bottom: 6px; }
.gm-avatar {
  width: 32px; height: 32px; line-height: 32px; margin: 0 auto; border-radius: 50%;
  font-size: 13px; font-weight: 800; color: #8A8A8A; background: #EFF1F3;
}
.gm.ok .gm-avatar { color: #fff; background: linear-gradient(135deg, #58CC02, #37A000); }
.gm-name { margin-top: 3px; font-size: 9.5px; color: #3A3A3A; }
.gm-state { margin-top: 1px; font-size: 9px; font-weight: 700; color: #A6A6A6; }
.gm.ok .gm-state { color: #58CC02; }
.g-foot { display: flex; align-items: center; justify-content: space-between; margin-top: 3px; }
.g-reward { font-size: 10px; font-weight: 700; color: #7A7A7A; }
.g-btn {
  min-width: 75px; height: 31px; line-height: 31px; text-align: center; border-radius: 999px;
  font-size: 11px; font-weight: 800; color: #A0A0A0; background: #F1F2F4;
}
.g-btn.ready {
  color: #fff; background: linear-gradient(135deg, #58CC02, #37A000);
  box-shadow: 0 4px 9px rgba(88, 204, 2, .24);
}

/* ===== 徽章页 ===== */
.hero-main { flex: 1; min-width: 0; }
.hero-title { font-size: 20px; font-weight: 800; color: #2E2E2E; }
.hero-sub { margin-top: 3px; font-size: 10.5px; color: #8A8A8A; }
.hero-foot2 { }
.hero-medal { font-size: 38px; margin-left: 9px; }
.group .gr-head { display: flex; align-items: center; margin: 0 3px 7px; }
.gr-dot { width: 8px; height: 8px; border-radius: 3px; margin-right: 5px; }
.gr-name { flex: 1; font-size: 12.5px; font-weight: 800; color: #3A3A3A; }
.gr-count { font-size: 10.5px; font-weight: 700; color: #A0A0A0; }
.group { margin-top: 15px; border: none; background: transparent; }
.grid { display: flex; flex-wrap: wrap; justify-content: space-between; }
.bd {
  width: 48.5%; margin-bottom: 9px; padding: 12px 10px 10px; border-radius: 13px;
  background: #fff; border: 1px solid #EFF1F3; text-align: center;
}
.bd.on { border-color: transparent; }
.bd-ring {
  position: relative; width: 58px; height: 58px; margin: 0 auto; border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
}
.bd-inner { width: 48px; height: 48px; border-radius: 50%; background: #fff; display: flex; align-items: center; justify-content: center; }
.bd-emoji { font-size: 23px; }
.bd-emoji.dim { opacity: .42; filter: grayscale(1); }
.bd-lock {
  position: absolute; right: -1px; bottom: -1px; width: 19px; height: 19px; line-height: 19px;
  border-radius: 50%; font-size: 10px; text-align: center; background: #fff;
  box-shadow: 0 2px 5px rgba(0, 0, 0, .1);
}
.bd-name { margin-top: 8px; font-size: 12.5px; font-weight: 800; color: #2E2E2E; }
.bd-desc { margin-top: 2px; font-size: 9.5px; line-height: 1.4; color: #8A8A8A; height: 26px; overflow: hidden; }
.bd-bar { margin-top: 5px; height: 5px; border-radius: 999px; background: #EFF1F3; overflow: hidden; }
.bd-fill { height: 100%; border-radius: 999px; }
.bd-state { margin-top: 4px; font-size: 9.5px; font-weight: 700; color: #A6A6A6; }

/* ===== 称号页 ===== */
.intro { display: flex; align-items: flex-end; justify-content: space-between; }
.intro-title { font-size: 21px; font-weight: 800; color: #2E2E2E; }
.intro-sub { margin-top: 4px; font-size: 11.5px; color: #8A8A8A; }
.intro-count { display: flex; align-items: baseline; color: #58CC02; }
.ic-num { font-size: 22px; font-weight: 800; }
.ic-dim { font-size: 12px; font-weight: 700; color: #B6B6B6; }
.wearing { display: flex; align-items: center; margin-top: 12px; padding: 10px 12px; border-radius: 11px; background: #F1FBE7; }
.wr-label { font-size: 10.5px; font-weight: 700; color: #7A7A7A; }
.wr-main { flex: 1; display: flex; align-items: center; margin-left: 8px; }
.wr-emoji { font-size: 15px; margin-right: 4px; }
.wr-name { font-size: 13.5px; font-weight: 800; color: #2E2E2E; }
.wr-off { font-size: 11px; font-weight: 700; color: #58CC02; padding: 4px 8px; border-radius: 999px; background: #fff; }
.filters { display: flex; margin-top: 12px; }
.ft {
  height: 28px; line-height: 28px; padding: 0 13px; margin-right: 7px; border-radius: 999px;
  font-size: 11.5px; font-weight: 700; color: #7A7A7A; background: #fff; border: 1px solid #EFF1F3;
}
.ft.on { color: #fff; background: linear-gradient(135deg, #58CC02, #37A000); border-color: transparent; }
.list { margin-top: 11px; }
.row {
  display: flex; align-items: center; padding: 11px; margin-bottom: 8px; border-radius: 12px;
  background: #fff; border: 1px solid #EFF1F3;
}
.row.on { border-color: #58CC02; box-shadow: 0 4px 11px rgba(88, 204, 2, .2); }
.row.locked { background: #F6F7F8; border-color: transparent; }
.rw-badge { width: 38px; height: 38px; border-radius: 12px; display: flex; align-items: center; justify-content: center; margin-right: 10px; flex-shrink: 0; }
.rw-emoji { font-size: 18px; }
.rw-emoji.dim { opacity: .45; filter: grayscale(1); }
.rw-main { flex: 1; min-width: 0; }
.rw-top { display: flex; align-items: center; }
.rw-name { font-size: 14px; font-weight: 800; max-width: 150px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.rw-src { margin-left: 6px; padding: 1px 5px; border-radius: 4px; font-size: 9.5px; font-weight: 700; color: #9A9A9A; background: #F2F3F5; }
.rw-desc { margin-top: 3px; font-size: 11px; line-height: 1.35; color: #7A7A7A; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.rw-hint { margin-top: 3px; font-size: 10px; line-height: 1.3; color: #A6A6A6; }
.rw-action {
  margin-left: 6px; padding: 5px 11px; border-radius: 999px; font-size: 11px; font-weight: 800;
  color: #58CC02; background: #F1FBE7; flex-shrink: 0;
}
.rw-action.using { color: #fff; background: linear-gradient(135deg, #58CC02, #37A000); }
.rw-action.off { color: #B0B0B0; background: transparent; padding-right: 3px; }

/* ===== 排行榜 ===== */
.head { display: flex; align-items: center; justify-content: space-between; }
.title { font-size: 22px; font-weight: 800; color: #2E2E2E; }
.sub { margin-top: 3px; font-size: 11px; color: #8A8A8A; }
.head-icon { font-size: 26px; }
.seg { display: flex; margin-top: 13px; padding: 4px; background: #fff; border-radius: 999px; }
.seg-item {
  flex: 1; text-align: center; padding: 8px 0; border-radius: 999px;
  font-size: 10.5px; font-weight: 700; color: #8A8A8A;
}
.seg-item.on {
  color: #fff; background: linear-gradient(135deg, #58CC02, #37A000);
  box-shadow: 0 3px 7px rgba(88, 204, 2, .28);
}
.tip { font-size: 10.5px; color: #ABABAB; margin: 8px 6px 0; }
.podium { display: flex; align-items: flex-end; justify-content: center; margin-top: 16px; }
.p-item { flex: 1; text-align: center; }
.p-medal { font-size: 18px; }
.p-avatar {
  width: 48px; height: 48px; line-height: 48px; margin: 5px auto 0; border-radius: 50%;
  font-size: 19px; font-weight: 800; color: #fff; background: linear-gradient(140deg, #9AA7B8, #6E7B8B);
}
.p-avatar.big { width: 58px; height: 58px; line-height: 58px; font-size: 22px; background: linear-gradient(140deg, #F5B400, #D18F00); }
.p-name { margin-top: 6px; font-size: 12px; font-weight: 800; color: #2E2E2E; }
.p-main { margin-top: 2px; font-size: 13px; font-weight: 800; color: #58CC02; }
.p-sub {
  margin-top: 2px; font-size: 9px; color: #9A9A9A; padding: 0 4px;
  line-height: 1.3; overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
}
.listrank { margin-top: 16px; }
.row-rankitem { display: flex; align-items: center; padding: 10px; margin-bottom: 7px; background: #fff; border-radius: 12px; }
.rr-rank { width: 22px; font-size: 12px; font-weight: 800; color: #9A9A9A; }
.rr-avatar { width: 30px; height: 30px; line-height: 30px; text-align: center; border-radius: 50%; font-size: 12px; font-weight: 800; color: #fff; background: #B7C2CE; margin-right: 10px; }
.rr-main { flex: 1; min-width: 0; }
.rr-name { font-size: 12.5px; font-weight: 700; color: #2E2E2E; }
.rr-sub { margin-top: 2px; font-size: 9.5px; color: #9A9A9A; }
.rr-value { font-size: 13px; font-weight: 800; color: #58CC02; }
"""


def main():
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == 1).first()
        if user is None:
            print("找不到测试账号")
            return
        users = db.query(User).order_by(User.id).limit(8).all()

        parts = [
            shell("任务", tasks_body(db, user)),
            shell("成就徽章", badges_body(db, user)),
            shell("称号", titles_body(db, user)),
            shell("排行榜", rank_body(db, users)),
        ]
    finally:
        db.close()

    html = (
        "<!DOCTYPE html><html lang=\"zh-CN\"><head><meta charset=\"utf-8\">"
        "<title>任务 / 徽章 / 称号 / 等级榜</title><style>"
        + CSS
        + "</style></head><body>"
        + "".join(parts)
        + "</body></html>"
    )

    out = os.path.join(BASE_DIR, "..", "python-learning-miniapp", "pages-preview.html")
    out = os.path.abspath(out)
    with open(out, "w", encoding="utf-8") as f:
        f.write(html)
    print("已生成：" + out)


if __name__ == "__main__":
    main()
