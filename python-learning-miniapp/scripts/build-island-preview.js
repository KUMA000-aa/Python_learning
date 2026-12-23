/**
 * 用真实 island-map.js / level-trail.js + 真实页面 WXSS 渲染「闯关地图」预览。
 * 左：首页（一章一座岛）；中：章节内页（关卡路线卡片）；右：11 套主题图鉴。
 *
 * 用法：node scripts/build-island-preview.js
 * 产物：island-preview.html
 */
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..')
const map = require(path.join(ROOT, 'utils/island-map'))
const levelTrail = require(path.join(ROOT, 'utils/level-trail'))

function rpxToPx(css) {
  return css.replace(/(\d*\.?\d+)rpx/g, (_, n) => {
    const v = parseFloat(n) / 2
    return (v % 1 === 0 ? v : v.toFixed(2)) + 'px'
  })
}

const indexCss = rpxToPx(fs.readFileSync(path.join(ROOT, 'pages/index/index.wxss'), 'utf8'))
const chapterCss = rpxToPx(fs.readFileSync(path.join(ROOT, 'pages/chapter/chapter.wxss'), 'utf8'))
const css = indexCss + '\n' + chapterCss

// 模拟真实数据：3 章 4/4/3 关，含已通关 / 进行中 / 未探索
const mock = [
  { title: 'CH1-Python基础', color: '#58CC02', levels: [
    { id: 1, title: '行与缩进', state: 'done', stars: 3, bestScoreText: '100' },
    { id: 2, title: '标识符与保留字', state: 'done', stars: 2, bestScoreText: '86' },
    { id: 3, title: '注释', state: 'doing', stars: 1, bestScoreText: '48', isNext: true },
    { id: 4, title: '输入输出', state: 'todo', stars: 0, bestScoreText: '0' }
  ]},
  { title: 'CH2-Python序列之列表', color: '#1CB0F6', levels: [
    { id: 5, title: '列表元素的增删改', state: 'done', stars: 3, bestScoreText: '100' },
    { id: 6, title: '列表元素的排序', state: 'done', stars: 3, bestScoreText: '92' },
    { id: 7, title: '数值列表：用数字说话', state: 'done', stars: 2, bestScoreText: '78' },
    { id: 8, title: '列表切片', state: 'todo', stars: 0, bestScoreText: '0' }
  ]},
  { title: 'CH4-Python控制结构与字符串', color: '#CE82FF', levels: [
    { id: 9, title: '字符串的拼接：名字的组成', state: 'todo', stars: 0, bestScoreText: '0' },
    { id: 10, title: '字符转换', state: 'todo', stars: 0, bestScoreText: '0' },
    { id: 11, title: '字符串查找与替换', state: 'todo', stars: 0, bestScoreText: '0' }
  ]}
]

function prepare(units) {
  return units.map((u) => {
    const levels = u.levels || []
    const doneCount = levels.filter((l) => l.state === 'done').length
    const started = levels.filter((l) => l.state !== 'todo').length
    const stars = levels.reduce((sum, l) => sum + (l.stars || 0), 0)
    const state = levels.length > 0 && doneCount >= levels.length
      ? 'done'
      : started > 0
        ? 'doing'
        : 'todo'
    return {
      id: u.id,
      title: u.title,
      color: u.color,
      levels,
      levelCount: levels.length,
      doneCount,
      startedCount: started,
      stars,
      maxStars: levels.length * 3,
      percent: levels.length ? Math.round((doneCount / levels.length) * 100) : 0,
      state,
      isNext: !!u.isNext
    }
  })
}

function renderHome(units) {
  const view = prepare(units.map((u, i) => Object.assign({ id: i + 1 }, u)))
  view[0].isNext = true
  const m = map.buildChapterMap(view)
  const nodes = m.nodes.map((n) => {
    const cls = 'isl ' + n.state + (n.isNext ? ' next' : '')
    return (
      '<div class="' + cls + '" style="left:' + n.left / 2 + 'px;top:' + n.top / 2 + 'px">' +
        (n.isNext ? '<div class="isl-bubble">出发</div>' : '') +
        '<div class="isl-art" style="background-image:url(\'' + n.art + '\')">' +
          '<div class="isl-no">第 ' + n.order + ' 章</div>' +
          '<div class="isl-count">' + n.doneCount + '/' + n.levelCount + ' 关</div>' +
        '</div>' +
        '<div class="isl-plate">' +
          '<div class="isl-name">' + n.title + '</div>' +
          '<div class="isl-meta">' + n.metaText + '</div>' +
        '</div>' +
      '</div>'
    )
  }).join('')

  return (
    '<div class="course">' +
      '<div class="chart-head">' +
        '<div class="chart-title">🗺 Python 程序设计</div>' +
        '<div class="chart-desc">按头歌课程整理的练习题库</div>' +
      '</div>' +
      '<div class="sea" style="height:' + m.H / 2 + 'px;background-image:url(\'' + m.sea + '\')">' +
        nodes +
      '</div>' +
    '</div>'
  )
}

function renderChapter(units) {
  const unit = prepare(units)[0]
  const next = unit.levels.find((l) => l.state !== 'done') || unit.levels[0]
  unit.levels.forEach((l) => { l.isNext = !!next && l.id === next.id })
  const steps = levelTrail.buildTrail(unit.levels, unit.color)

  const rows = steps.map((n) => {
    const cls = 'trail-step ' + n.state + (n.isNext ? ' next' : '') + (n.isLast ? ' last' : '')
    const badgeInner = n.state === 'done'
      ? '<div class="trail-check">✓</div>'
      : '<div class="trail-num">' + n.no + '</div>'
    const ping = n.isNext ? '<div class="trail-ping" style="' + n.pingStyle + '"></div>' : ''
    const stars = [1, 2, 3]
      .map((i) => '<span class="trail-star' + (n.stars >= i ? ' on' : '') + '">★</span>')
      .join('')
    const meta = n.state === 'todo'
      ? '第 ' + n.no + ' 关 · 还没挑战过'
      : '第 ' + n.no + ' 关 · 最佳 ' + n.bestScoreText + ' 分'
    return (
      '<div class="' + cls + '">' +
        '<div class="trail-rail">' +
          '<div class="trail-badge" style="' + n.badgeStyle + '">' + ping + badgeInner + '</div>' +
          (n.isLast ? '' : '<div class="trail-line"></div>') +
        '</div>' +
        '<div class="trail-card" style="' + n.cardStyle + '">' +
          '<div class="trail-main">' +
            '<div class="trail-row">' +
              '<span class="trail-name">' + n.title + '</span>' +
              '<span class="trail-tag" style="' + n.tagStyle + '">' + n.stateLabel + '</span>' +
            '</div>' +
            '<div class="trail-meta"><span>' + meta + '</span></div>' +
            '<div class="trail-stars">' + stars + '</div>' +
          '</div>' +
          '<div class="trail-go' + (n.state === 'todo' && !n.isNext ? ' dim' : '') + '" style="' + n.goStyle + '">' +
            n.goText +
          '</div>' +
        '</div>' +
      '</div>'
    )
  }).join('')

  const continueRow = next
    ? '<div class="continue">' +
        '<div class="continue-icon">▶</div>' +
        '<div class="continue-main">' +
          '<div class="continue-title">继续本章</div>' +
          '<div class="continue-sub">' + next.title + '</div>' +
        '</div>' +
        '<div class="continue-cta">开始</div>' +
      '</div>'
    : ''

  return (
    '<div class="ch-head">' +
      '<div class="ch-top">' +
        '<div class="ch-dot" style="background:' + unit.color + '"></div>' +
        '<div class="ch-title">' + unit.title + '</div>' +
      '</div>' +
      '<div class="ch-meta">本章共 ' + unit.levelCount + ' 关 · 每关最多 3 颗星</div>' +
      '<div class="ch-stats">' +
        '<div class="ch-stat"><div class="ch-stat-num">' + unit.doneCount + '<span class="ch-stat-dim">/' + unit.levelCount + '</span></div><div class="ch-stat-label">已通关</div></div>' +
        '<div class="ch-stat"><div class="ch-stat-num">' + unit.stars + '<span class="ch-stat-dim">/' + unit.maxStars + '</span></div><div class="ch-stat-label">星星</div></div>' +
        '<div class="ch-stat"><div class="ch-stat-num">' + unit.percent + '<span class="ch-stat-dim">%</span></div><div class="ch-stat-label">完成度</div></div>' +
      '</div>' +
      '<div class="ch-bar"><div class="ch-bar-fill" style="width:' + unit.percent + '%;background:' + unit.color + '"></div></div>' +
    '</div>' +
    continueRow +
    '<div class="trail-head">' +
      '<div class="trail-title">🚩 本章关卡</div>' +
      '<div class="trail-desc">沿路线逐关挑战，通关后记录星星与最佳分</div>' +
    '</div>' +
    '<div class="trail">' + rows + '</div>'
  )
}

// 11 套主题大图（去掉文字，方便看画得怎么样）
const gallery = map.THEMES.map((t, i) => {
  const uri = map.dataUri(map.islandSvg(t, i * 13 + 7, false))
  return (
    '<div class="gal-item">' +
      '<div class="gal-art" style="background-image:url(\'' + uri + '\')"></div>' +
      '<div class="gal-cap">' + (i + 1) + ' · ' + t.id + '</div>' +
    '</div>'
  )
}).join('')

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>闯关地图 · 预览</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0; padding: 20px; background: #DCE5ED;
    font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
    display: flex; align-items: flex-start; gap: 22px;
  }
  ${css}
  .page { padding: 14px 16px 22px; background: #F7F7F9; min-height: 100%; }
  .phone {
    width: 375px; flex-shrink: 0; background: #F7F7F9;
    border-radius: 26px; overflow: hidden; box-shadow: 0 14px 34px rgba(20, 30, 45, .18);
  }
  .fake-status { height: 26px; display: flex; justify-content: space-between; align-items: center;
    padding: 0 18px; font-size: 10px; color: #333; background: #fff; }
  .fake-nav { height: 42px; line-height: 42px; text-align: center; font-size: 14px; font-weight: 700;
    color: #fff; background: linear-gradient(135deg, #58CC02, #37A000); }
  .phone-cap { text-align: center; font-size: 12px; font-weight: 700; color: #35506A; margin: 8px 0 0; }
  .sea { background-color: #8FD8F2; }

  .side { flex: 1; min-width: 0; max-width: 430px; }
  .side h2 { font-size: 14px; color: #223; margin: 0 0 12px; }
  .gallery { display: flex; flex-wrap: wrap; gap: 10px; }
  .gal-item { width: 126px; background: #EAF4FB; border-radius: 14px; padding: 4px 0 6px; text-align: center; }
  .gal-art { height: 84px; background-size: 100% 100%; background-repeat: no-repeat; }
  .gal-cap { font-size: 10px; color: #456; margin-top: 2px; font-weight: 700; }
</style>
</head>
<body>
  <div>
    <div class="phone">
      <div class="fake-status"><span>9:41</span><span>●●●</span></div>
      <div class="fake-nav">Python 学习</div>
      <div class="page">${renderHome(mock)}</div>
    </div>
    <div class="phone-cap">首页：一章一座岛，点岛进入章节</div>
  </div>
  <div>
    <div class="phone">
      <div class="fake-status"><span>9:41</span><span>●●●</span></div>
      <div class="fake-nav">CH1-Python基础</div>
      <div class="page">${renderChapter(mock)}</div>
    </div>
    <div class="phone-cap">章节内页：关卡路线卡片，逐关挑战</div>
  </div>
  <div class="side">
    <h2>11 套岛屿主题（首页章节岛）</h2>
    <div class="gallery">${gallery}</div>
  </div>
</body>
</html>`

fs.writeFileSync(path.join(ROOT, 'island-preview.html'), html, 'utf8')
console.log('已生成：' + path.join(ROOT, 'island-preview.html'))
