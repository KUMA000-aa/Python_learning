/**
 * 用真实 island-map.js + 真实 index.wxss 渲染「闯关海图」预览。
 * 左：375px 手机宽度下的整页海图；右：11 座岛的放大图鉴。
 *
 * 用法：node scripts/build-island-preview.js
 * 产物：island-preview.html
 */
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..')
const map = require(path.join(ROOT, 'utils/island-map'))

const wxss = fs.readFileSync(path.join(ROOT, 'pages/index/index.wxss'), 'utf8')
const css = wxss.replace(/(\d*\.?\d+)rpx/g, (_, n) => (parseFloat(n) / 2).toFixed(2).replace(/\.00$/, '') + 'px')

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
  const view = units.map((u) => ({
    title: u.title,
    color: u.color,
    levels: u.levels,
    doneCount: u.levels.filter((l) => l.state === 'done').length,
    levelCount: u.levels.length
  }))
  view.forEach((u) => {
    u.percent = u.levelCount ? Math.round((u.doneCount / u.levelCount) * 100) : 0
  })
  return view
}

function renderMap(units) {
  const m = map.buildMap(prepare(units))
  const ribbons = m.ribbons.map((rb) =>
    '<div class="ribbon" style="top:' + rb.top / 2 + 'px">' +
      '<div class="ribbon-dot" style="background:' + rb.color + '"></div>' +
      '<span class="ribbon-title">' + rb.title + '</span>' +
      '<span class="ribbon-prog">' + rb.done + '/' + rb.total + '</span>' +
    '</div>'
  ).join('')

  const nodes = m.nodes.map((n) => {
    const cls = 'isl ' + n.state + (n.isNext ? ' next' : '')
    const stars = n.state === 'todo' ? '' :
      '<div class="isl-stars">' +
        [1, 2, 3].map((i) => '<span class="isl-star' + (n.stars >= i ? ' on' : '') + '">★</span>').join('') +
      '</div>'
    const meta = n.state === 'todo' ? '' : '<div class="isl-meta">最佳 ' + n.bestScoreText + ' 分</div>'
    return (
      '<div class="' + cls + '" style="left:' + n.left / 2 + 'px;top:' + n.top / 2 + 'px">' +
        (n.isNext ? '<div class="isl-bubble">出发</div>' : '') +
        '<div class="isl-art" style="background-image:url(\'' + n.art + '\')">' +
          '<div class="isl-no">第 ' + n.order + ' 关</div>' + stars +
        '</div>' +
        '<div class="isl-plate"><div class="isl-name">' + n.title + '</div>' + meta + '</div>' +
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
        ribbons + nodes +
      '</div>' +
    '</div>'
  )
}

// 11 座岛按主题顺序的大图（去掉文字，方便看画得怎么样）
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
<title>闯关海图 · 预览</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0; padding: 20px; background: #DCE5ED;
    font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
    display: flex; align-items: flex-start; gap: 28px;
  }
  .phone {
    width: 375px; flex-shrink: 0; background: #F7F7F9;
    border-radius: 26px; overflow: hidden; box-shadow: 0 14px 34px rgba(20, 30, 45, .18);
  }
  .fake-status { height: 26px; display: flex; justify-content: space-between; align-items: center;
    padding: 0 18px; font-size: 10px; color: #333; background: #fff; }
  .fake-nav { height: 42px; line-height: 42px; text-align: center; font-size: 14px; font-weight: 700;
    color: #fff; background: linear-gradient(135deg, #58CC02, #37A000); }
  .page { padding: 16px 16px 24px; }

  /* ===== 真实 index.wxss（rpx→px）+ 预览兜底 ===== */
  ${css}
  .sea { background-color: #8FD8F2; }

  /* ===== 右侧：全岛图鉴 ===== */
  .side { flex: 1; min-width: 0; max-width: 620px; }
  .side h2 { font-size: 14px; color: #223; margin: 0 0 12px; }
  .gallery { display: flex; flex-wrap: wrap; gap: 10px; }
  .gal-item { width: 188px; background: #EAF4FB; border-radius: 14px; padding: 4px 0 6px; text-align: center; }
  .gal-art { height: 124px; background-size: 100% 100%; background-repeat: no-repeat; }
  .gal-cap { font-size: 11px; color: #456; margin-top: 2px; font-weight: 700; }
</style>
</head>
<body>
  <div class="phone">
    <div class="fake-status"><span>9:41</span><span>●●●</span></div>
    <div class="fake-nav">Python 学习</div>
    <div class="page">
      ${renderMap(mock)}
    </div>
  </div>
  <div class="side">
    <h2>11 座岛（主题顺序）</h2>
    <div class="gallery">${gallery}</div>
  </div>
</body>
</html>`

fs.writeFileSync(path.join(ROOT, 'island-preview.html'), html, 'utf8')
console.log('已生成：' + path.join(ROOT, 'island-preview.html'))
