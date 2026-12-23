/**
 * 用真实的 profile.wxss 渲染「我的」页入口区，方便肉眼验收排版。
 * 只做一件事：把 wxss 的 rpx 换算成 px、page 换成 body，然后套上 wxml 的结构。
 *
 * 用法：node scripts/build_profile_preview.js
 * 产物：profile-preview.html
 */
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..')
const wxss = fs.readFileSync(path.join(ROOT, 'pages/profile/profile.wxss'), 'utf8')

// 1rpx = 0.5px（iPhone 375 逻辑宽）
const css = wxss
  .replace(/(\d*\.?\d+)rpx/g, (_, n) => (parseFloat(n) / 2).toFixed(2).replace(/\.00$/, '') + 'px')
  .replace(/^page\s*\{/m, 'body {')

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>我的页入口区 · 排版验收</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0; padding: 12px; width: 375px;
    font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
    background: #F7F7F9;
  }
  .fake-status { height: 26px; display: flex; align-items: center; justify-content: space-between;
    padding: 0 18px; font-size: 10px; color: #333; background: #fff; }
  .fake-nav { height: 42px; line-height: 42px; text-align: center; font-size: 14px; font-weight: 700;
    color: #fff; background: linear-gradient(135deg, #58CC02, #37A000); }

  /* ===== 以下为真实 profile.wxss ===== */
  ${css}
</style>
</head>
<body>
  <div class="fake-status"><span>9:41</span><span>●●●</span></div>
  <div class="fake-nav">我的</div>

  <div class="pad">
    <!-- 错题入口（之前被压成 32% 宽、文字竖排） -->
    <div class="entry warn">
      <div class="entry-icon">📝</div>
      <div class="entry-main">
        <div class="entry-title">1 道错题待订正</div>
        <div class="entry-sub">点进去可以原地重做，答对后自动移出</div>
      </div>
      <div class="entry-arrow">›</div>
    </div>

    <!-- 快捷入口 -->
    <div class="entry">
      <div class="entry-icon">📚</div>
      <div class="entry-main">
        <div class="entry-title">继续闯关</div>
        <div class="entry-sub">回到闯关海图，挑下一座岛</div>
      </div>
      <div class="entry-arrow">›</div>
    </div>

    <!-- 收集入口：任务 / 徽章 / 称号 -->
    <div class="entry-row">
      <div class="q-entry"><span class="en-emoji">📝</span><div class="en-name">每日任务</div><div class="en-sub">3 项领金币</div></div>
      <div class="q-entry"><span class="en-emoji">🏅</span><div class="en-name">成就徽章</div><div class="en-sub">14 枚可点亮</div></div>
      <div class="q-entry"><span class="en-emoji">🏷</span><div class="en-name">称号</div><div class="en-sub">16 个可收集</div></div>
    </div>
  </div>
</body>
</html>`

fs.writeFileSync(path.join(ROOT, 'profile-preview.html'), html, 'utf8')
console.log('已生成：' + path.join(ROOT, 'profile-preview.html'))
