"""
生成皮肤/头像框图鉴页（skin-catalog.html）

数据直接读 app/core/skins.py 与 app/core/leveling.py，
所以图鉴里的颜色一定和真机一致，不会出现「图上一个样、手机另一个样」。

运行：python scripts/build_catalog.py
输出：项目根目录 skin-catalog.html
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.core.leveling import AVATAR_FRAMES, TIERS  # noqa: E402
from app.core.skins import SKINS  # noqa: E402

OUT = ROOT.parent / "skin-catalog.html"


def phone(skin: dict) -> str:
    """用该皮肤的色板画一台小手机（首页 + 卡片 + tabbar）"""
    t = skin["tokens"]
    card_bg = t.get("card_grad") or t["card"]
    tabs = ["学习", "排行", "错题", "我的"]
    tab_html = "".join(
        '<span class="%s">%s</span>' % ("on" if i == 0 else "", name)
        for i, name in enumerate(tabs)
    )
    return f"""
    <div class="phone" style="
      --bg:{t['bg']}; --glow:{t['glow']}; --card:{t['card']}; --cardbg:{card_bg};
      --border:{t['border']}; --text:{t['text']}; --sub:{t['sub']}; --muted:{t['muted']};
      --line:{t['line']}; --track:{t['track']}; --p:{t['primary']}; --pd:{t['primary_dark']};
      --ps:{t['primary_soft']}; --ac:{t['accent']}; --onp:{t['on_primary']};
      --h1:{t['hero_from']}; --h2:{t['hero_to']}; --ht:{t['hero_text']}; --hb:{t['hero_border']};
    ">
      <div class="hero">
        <div class="hero-top"><b>{skin['emoji']} Python 学习</b><span>Lv3</span></div>
        <div class="hero-sub">今天再拿 3 颗星</div>
        <div class="hero-bar"><i></i></div>
        <div class="hero-meta"><span>黑铁 Ⅲ</span><span>250 / 368</span></div>
      </div>

      <div class="card">
        <div class="card-head"><b>Python 基础</b><span>2/2 关</span></div>
        <div class="stages"><i class="done">✓</i><i class="cur">1</i><i class="todo">2</i></div>
        <button class="btn">继续学习</button>
      </div>

      <div class="mini">
        <div><b>92%</b><span>正确率</span></div>
        <div><b>6/33</b><span>星星</span></div>
        <div><b>5</b><span>连对</span></div>
      </div>

      <div class="tabbar">{tab_html}</div>
    </div>"""


def frame_ring(frame: dict) -> str:
    c1, c2 = frame["accent"], frame.get("accent2", frame["accent"])
    return f"""
    <div class="frame">
      <div class="ring" style="background: linear-gradient(135deg, {c1}, {c2})">
        <div class="ring-in"><span>{frame['emoji']}</span></div>
      </div>
      <div class="fname">{frame['name']}</div>
      <div class="flv">Lv{frame['min_level']}</div>
    </div>"""


def tier_chips() -> str:
    return "".join(
        '<span class="tier" style="background:%s;color:%s">%s Lv%d-%d</span>'
        % (t["light"], t["color"], t["name"], t["start"], t["end"])
        for t in TIERS
    )


def build() -> str:
    skins_html = "".join(
        f"""
    <div class="skin">
      {phone(s)}
      <div class="meta">
        <div class="row1">
          <b>{s['emoji']} {s['name']}</b>
          <span class="badge" style="background:{s['tokens']['primary_soft']};color:{s['tokens']['primary']}">
            {'深色' if s['dark'] else '浅色'}
          </span>
        </div>
        <div class="row2">{s['subtitle']}</div>
        <div class="row3">{s['desc']}</div>
        <div class="tags">{''.join('<i>%s</i>' % x for x in s['tags'])}</div>
      </div>
    </div>"""
        for s in SKINS
    )

    frames_html = "".join(frame_ring(f) for f in AVATAR_FRAMES)

    light = sum(1 for s in SKINS if not s["dark"])
    dark = len(SKINS) - light

    return f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>皮肤与头像框图鉴</title>
<style>
  * {{ box-sizing: border-box; }}
  body {{
    margin: 0; padding: 40px 36px 60px;
    background: #F4F5F7; color: #23262B;
    font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
  }}
  h1 {{ font-size: 26px; margin: 0 0 6px; letter-spacing: .5px; }}
  .lead {{ color: #6C7480; font-size: 13px; line-height: 1.7; max-width: 880px; }}
  .stat {{ display: flex; gap: 10px; margin: 18px 0 28px; flex-wrap: wrap; }}
  .chip {{
    background: #fff; border: 1px solid #E6E8EC; border-radius: 999px;
    padding: 6px 14px; font-size: 12px; color: #3A4048;
  }}
  .chip b {{ color: #111; }}
  h2 {{ font-size: 17px; margin: 34px 0 14px; }}
  h2 small {{ font-weight: 400; color: #8A929C; font-size: 12px; margin-left: 8px; }}

  .grid {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 18px; }}
  .skin {{
    background: #fff; border: 1px solid #E7E9EE; border-radius: 18px;
    padding: 14px; box-shadow: 0 6px 18px rgba(20, 26, 38, .05);
  }}

  /* ===== 小手机 ===== */
  .phone {{
    height: 286px; border-radius: 16px; padding: 10px 10px 0;
    background-color: var(--bg);
    background-image: radial-gradient(120% 40% at 50% 0%, var(--glow), rgba(0,0,0,0) 72%);
    display: flex; flex-direction: column; overflow: hidden;
    color: var(--text); position: relative;
  }}
  .hero {{
    border-radius: 12px; padding: 10px;
    background: linear-gradient(135deg, var(--h1), var(--h2));
    color: var(--ht); border: 1px solid var(--hb);
  }}
  .hero-top {{ display: flex; align-items: center; justify-content: space-between; font-size: 11px; }}
  .hero-top b {{ font-size: 11.5px; }}
  .hero-top span {{ font-size: 9px; opacity: .9; }}
  .hero-sub {{ font-size: 8.5px; opacity: .82; margin-top: 4px; }}
  .hero-bar {{ height: 4px; border-radius: 999px; background: rgba(255,255,255,.28); margin-top: 7px; overflow: hidden; }}
  .hero-bar i {{ display: block; height: 100%; width: 68%; background: #fff; border-radius: 999px; opacity: .9; }}
  .hero-meta {{ display: flex; justify-content: space-between; font-size: 8px; opacity: .85; margin-top: 4px; }}

  .card {{
    margin-top: 9px; border-radius: 12px; padding: 10px;
    background: var(--cardbg, var(--card));
    border: 1px solid var(--border);
  }}
  .card-head {{ display: flex; justify-content: space-between; font-size: 10px; color: var(--text); }}
  .card-head span {{ color: var(--muted); font-size: 8.5px; }}
  .stages {{ display: flex; align-items: center; gap: 0; margin: 9px 0 10px; }}
  .stages i {{
    width: 22px; height: 22px; border-radius: 50%; font-style: normal;
    display: flex; align-items: center; justify-content: center;
    font-size: 9px; font-weight: 700;
  }}
  .stages i.done {{ background: var(--p); color: var(--onp); }}
  .stages i.cur {{ background: var(--ps); color: var(--p); box-shadow: 0 0 0 2px var(--p) inset; }}
  .stages i.todo {{ background: var(--track); color: var(--muted); }}
  .stages i + i {{ margin-left: 10px; }}
  .btn {{
    width: 100%; border: 0; border-radius: 9px; padding: 7px 0;
    background: var(--p); color: var(--onp); font-size: 10px; font-weight: 700;
    box-shadow: 0 2px 0 var(--pd);
  }}
  .mini {{
    margin-top: 9px; border-radius: 12px; padding: 9px 0;
    background: var(--cardbg, var(--card)); border: 1px solid var(--border);
    display: flex;
  }}
  .mini div {{ flex: 1; text-align: center; }}
  .mini b {{ display: block; font-size: 11.5px; color: var(--text); font-weight: 800; }}
  .mini span {{ font-size: 8px; color: var(--muted); }}

  .tabbar {{
    margin-top: auto; display: flex; justify-content: space-around;
    background: var(--card); border-top: 1px solid var(--line);
    padding: 6px 0 7px; font-size: 7.5px; color: var(--muted);
  }}
  .tabbar .on {{ color: var(--p); font-weight: 700; }}

  /* ===== 卡片下方说明 ===== */
  .meta {{ padding: 12px 2px 2px; }}
  .row1 {{ display: flex; align-items: center; gap: 8px; }}
  .row1 b {{ font-size: 13px; }}
  .badge {{ font-size: 10px; padding: 2px 7px; border-radius: 999px; }}
  .row2 {{ font-size: 11px; color: #6C7480; margin-top: 5px; }}
  .row3 {{ font-size: 11px; color: #9AA0A8; line-height: 1.6; margin-top: 3px; min-height: 32px; }}
  .tags {{ display: flex; gap: 6px; margin-top: 6px; }}
  .tags i {{ font-style: normal; font-size: 10px; color: #6C7480; background: #F3F4F6; border-radius: 6px; padding: 2px 7px; }}

  /* ===== 头像框 ===== */
  .frames {{ display: grid; grid-template-columns: repeat(7, 1fr); gap: 14px; }}
  .frame {{
    background: #fff; border: 1px solid #E7E9EE; border-radius: 14px;
    padding: 14px 8px 10px; text-align: center;
    box-shadow: 0 4px 12px rgba(20, 26, 38, .04);
  }}
  .ring {{
    width: 64px; height: 64px; border-radius: 50%; margin: 0 auto;
    padding: 5px; display: flex; align-items: center; justify-content: center;
  }}
  .ring-in {{
    width: 100%; height: 100%; border-radius: 50%; background: #fff;
    display: flex; align-items: center; justify-content: center; font-size: 20px;
  }}
  .fname {{ font-size: 11.5px; margin-top: 8px; color: #2A2F36; font-weight: 600; }}
  .flv {{ font-size: 10px; color: #9AA0A8; margin-top: 2px; }}

  .tier {{
    display: inline-block; font-size: 11px; padding: 4px 10px;
    border-radius: 999px; margin: 0 6px 6px 0;
  }}
</style>
</head>
<body>
  <h1>皮肤 · 头像框图鉴</h1>
  <div class="lead">
    页面里的颜色全部取自后端 <code>app/core/skins.py</code> 与 <code>app/core/leveling.py</code>，
    和真机走的是同一份色板：皮肤 = 20 个令牌，头像框 = 双色渐变环。
  </div>
  <div class="stat">
    <span class="chip">皮肤 <b>{len(SKINS)}</b> 套</span>
    <span class="chip">浅色 <b>{light}</b> / 深色 <b>{dark}</b></span>
    <span class="chip">头像框 <b>{len(AVATAR_FRAMES)}</b> 个</span>
    <span class="chip">解锁门槛 <b>Lv1 ~ Lv3</b></span>
  </div>

  <h2>一、皮肤全集 <small>每套都用真实色板渲染首页，含 hero 渐变、卡片、进度条、按钮、tabbar</small></h2>
  <div class="grid">{skins_html}
  </div>

  <h2>二、头像框 <small>双色渐变环，accent → accent2</small></h2>
  <div class="frames">{frames_html}
  </div>

  <h2>三、段位配色 <small>头像框名称与段位刻意不重名，避免「青铜段位戴白银环」</small></h2>
  <div>{tier_chips()}</div>
</body>
</html>"""


if __name__ == "__main__":
    OUT.write_text(build(), encoding="utf-8")
    print("已生成", OUT)
