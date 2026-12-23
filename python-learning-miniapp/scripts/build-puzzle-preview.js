/**
 * 拼图页预览：用真实 puzzle.js 的数据链路 + 真实 puzzle.wxss 渲染。
 * 模拟 3 章拼图：CH1 已完成 2 关（4/8 块）、CH2 全部完成（8/8）、CH4 完成 1 关（2/6）。
 *
 * 用法：node scripts/build-puzzle-preview.js
 * 产物：puzzle-preview.html
 */
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..')

function rpxToPx(css) {
  return css.replace(/(\d*\.?\d+)rpx/g, (_, n) => {
    const v = parseFloat(n) / 2
    return (v % 1 === 0 ? v : v.toFixed(2)) + 'px'
  })
}

const pageCss = rpxToPx(fs.readFileSync(path.join(ROOT, 'pages/puzzle/puzzle.wxss'), 'utf8'))
const profileCss = rpxToPx(fs.readFileSync(path.join(ROOT, 'pages/profile/profile.wxss'), 'utf8'))
const resultCss = rpxToPx(fs.readFileSync(path.join(ROOT, 'pages/result/result.wxss'), 'utf8'))

// ===== 模拟后端 /puzzles 返回 =====
const mock = {
  total: 3,
  completed: 1,
  total_pieces: 22,
  collected_pieces: 14,
  percent: 64,
  puzzles: [
    {
      unit_id: 1,
      title: 'CH1-Python基础',
      description: '缩进、标识符与保留字、注释、输入输出',
      order: 1,
      style: 'snake',
      color: '#58CC02',
      piece_count: 8,
      collected_count: 4,
      percent: 50,
      complete: false,
      level_count: 4,
      next_level: { id: 3, title: '注释', no: 3 },
      levels: [
        { id: 1, title: '行与缩进', no: 1, completed: true, pieces: 2 },
        { id: 2, title: '标识符与保留字', no: 2, completed: true, pieces: 2 },
        { id: 3, title: '注释', no: 3, completed: false, pieces: 2 },
        { id: 4, title: '输入输出', no: 4, completed: false, pieces: 2 },
      ],
    },
    {
      unit_id: 2,
      title: 'CH2-Python序列之列表',
      description: '列表增删改、排序、数值列表、切片',
      order: 2,
      style: 'ocean',
      color: '#1CB0F6',
      piece_count: 8,
      collected_count: 8,
      percent: 100,
      complete: true,
      level_count: 4,
      next_level: null,
      levels: [
        { id: 5, title: '列表元素的增删改', no: 1, completed: true, pieces: 2 },
        { id: 6, title: '列表元素的排序', no: 2, completed: true, pieces: 2 },
        { id: 7, title: '数值列表：用数字说话', no: 3, completed: true, pieces: 2 },
        { id: 8, title: '列表切片', no: 4, completed: true, pieces: 2 },
      ],
    },
    {
      unit_id: 3,
      title: 'CH4-Python控制结构与字符串',
      description: '字符串拼接、字符转换、查找与替换',
      order: 3,
      style: 'strings',
      color: '#CE82FF',
      piece_count: 6,
      collected_count: 2,
      percent: 33,
      complete: false,
      level_count: 3,
      next_level: { id: 10, title: '字符转换', no: 2 },
      levels: [
        { id: 9, title: '字符串的拼接：名字的组成', no: 1, completed: true, pieces: 2 },
        { id: 10, title: '字符转换', no: 2, completed: false, pieces: 2 },
        { id: 11, title: '字符串查找与替换', no: 3, completed: false, pieces: 2 },
      ],
    },
  ],
}

// ===== 用 mock 替代 wx 网络/存储，真实跑一遍页面逻辑 =====
function mockModule(rel, exports) {
  const file = require.resolve(path.join(ROOT, rel))
  require.cache[file] = { id: file, filename: file, loaded: true, exports: exports }
}
mockModule('utils/request.js', {
  request: (opts) => {
    if (opts && opts.url === '/puzzles') return Promise.resolve(mock)
    return Promise.resolve({})
  },
})
mockModule('utils/auth.js', { ensureLogin: () => Promise.resolve() })
mockModule('utils/skin.js', {
  apply: () => ({ skinClass: '', skinStyle: '' }),
  getSkin: () => ({ id: 'classic' }),
  fromStats: () => null,
})
global.wx = {
  getStorageSync: () => '',
  setStorageSync: () => {},
  navigateTo: () => {},
  redirectTo: () => {},
  reLaunch: () => {},
  pageScrollTo: () => {},
  stopPullDownRefresh: () => {},
  setNavigationBarTitle: () => {},
}
let pageDef = null
global.Page = (o) => { pageDef = o }
require(path.join(ROOT, 'pages/puzzle/puzzle.js'))

pageDef.data = JSON.parse(JSON.stringify(pageDef.data))
pageDef.setData = function (patch, cb) {
  Object.assign(this.data, patch)
  if (typeof cb === 'function') cb()
}

pageDef.onLoad({})
pageDef
  .loadPuzzles()
  .then(() => {
    const html = render(pageDef.data)
    fs.writeFileSync(path.join(ROOT, 'puzzle-preview.html'), html, 'utf8')
    console.log('已生成：' + path.join(ROOT, 'puzzle-preview.html'))
  })
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })

function render(data) {
  const cards = data.puzzles
    .map((item) => {
      const cols = item.levels
        .map((lv) => {
          const cls =
            'pz-col' +
            (lv.completed ? ' on' : '') +
            (item.next_level && item.next_level.id === lv.id ? ' next' : '')
          return (
            '<div class="' + cls + '">' +
              '<div class="pz-col-icon" style="' + (lv.completed ? 'background:' + item.color : '') + '">' +
                (lv.completed ? '✓' : lv.no) +
              '</div>' +
              '<div class="pz-col-name">' + lv.title + '</div>' +
              '<div class="pz-col-sub">' + (lv.completed ? '+' + lv.pieces + ' 碎片' : '待解锁') + '</div>' +
            '</div>'
          )
        })
        .join('')

      return (
        '<div class="pz-card' + (item.complete ? ' done' : '') + '">' +
          '<div class="pz-head">' +
            '<div class="pz-dot" style="background:' + item.color + '"></div>' +
            '<div class="pz-head-main">' +
              '<div class="pz-name">第 ' + item.order + ' 章 · ' + item.title + '</div>' +
              '<div class="pz-desc">' + (item.complete ? '专属拼图已集齐，完整插画已解锁' : '每通关一关，揭开一列拼图') + '</div>' +
            '</div>' +
            '<div class="pz-badge" style="' + item.badgeStyle + '">' + item.badgeText + '</div>' +
          '</div>' +
          '<div class="pz-board-wrap">' +
            '<div class="pz-board" style="background-image:url(\'' + item.board + '\')"></div>' +
            (item.complete ? '<div class="pz-done-stamp">🎉 拼图完成</div>' : '') +
          '</div>' +
          '<div class="pz-progress-row">' +
            '<div class="pz-progress-bar"><div class="pz-progress-fill" style="width:' + item.percent + '%;background:' + item.color + '"></div></div>' +
            '<span class="pz-progress-text">' + item.collected_count + '/' + item.piece_count + ' 块</span>' +
          '</div>' +
          '<div class="pz-cols">' + cols + '</div>' +
          '<div class="pz-foot">' +
            '<div class="pz-foot-note">' + item.footText + '</div>' +
            '<div class="pz-btn" style="' + item.btnStyle + '">' + item.btnText + ' ›</div>' +
          '</div>' +
        '</div>'
      )
    })
    .join('')

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>章节拼图 · 预览</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0; padding: 20px; background: #DCE5ED;
    font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
    display: flex; align-items: flex-start; gap: 22px;
  }
  ${profileCss}
  ${resultCss}
  ${pageCss}
  .page { padding: 14px 16px 24px; background: #F7F7F9; min-height: 100%; }
  .phone {
    width: 375px; flex-shrink: 0; background: #F7F7F9;
    border-radius: 26px; overflow: hidden; box-shadow: 0 14px 34px rgba(20, 30, 45, .18);
  }
  .fake-status { height: 26px; display: flex; justify-content: space-between; align-items: center;
    padding: 0 18px; font-size: 10px; color: #333; background: #fff; }
  .fake-nav { height: 42px; line-height: 42px; text-align: center; font-size: 14px; font-weight: 700;
    color: #fff; background: linear-gradient(135deg, #58CC02, #37A000); }
  .phone-cap { text-align: center; font-size: 12px; font-weight: 700; color: #35506A; margin: 8px 0 0; }
  .side { width: 360px; flex-shrink: 0; }
  .side h2 { font-size: 13px; color: #223; margin: 0 0 10px; }
  .side-card { background: #F7F7F9; border-radius: 20px; padding: 14px 16px; box-shadow: 0 8px 22px rgba(20,30,45,.1); margin-bottom: 16px; }
  .side-label { font-size: 11px; color: #7C8EA0; margin-bottom: 8px; font-weight: 700; }
  .mini-entry { display:flex; align-items:center; }
</style>
</head>
<body>
  <div>
    <div class="phone">
      <div class="fake-status"><span>9:41</span><span>●●●</span></div>
      <div class="fake-nav">章节拼图</div>
      <div class="page">
        <div class="pz-hero">
          <div class="pz-hero-glow"></div>
          <div class="pz-hero-top">
            <div class="pz-hero-main">
              <div class="pz-hero-title">🧩 章节拼图</div>
              <div class="pz-hero-sub">通关章节关卡收集碎片，拼出专属插画</div>
            </div>
            <div class="pz-hero-seal"><span class="pz-seal-num">${data.completed}</span><span class="pz-seal-dim">/${data.total}</span></div>
          </div>
          <div class="pz-hero-stats">
            <div class="pzs-item"><div class="pzs-num">${data.collectedPieces}<span class="pzs-dim">/${data.totalPieces}</span></div><div class="pzs-lab">已收集碎片</div></div>
            <div class="pzs-divider"></div>
            <div class="pzs-item"><div class="pzs-num">${data.percent}<span class="pzs-dim">%</span></div><div class="pzs-lab">总完成度</div></div>
            <div class="pzs-divider"></div>
            <div class="pzs-item"><div class="pzs-num">${data.completed}<span class="pzs-dim">/${data.total}</span></div><div class="pzs-lab">已拼好拼图</div></div>
          </div>
          <div class="pz-hero-bar"><div class="pz-hero-fill" style="width:${data.percent}%"></div></div>
          <div class="pz-hero-tip">每通关 1 关解锁一列 2 块碎片，重复闯关不重复发放</div>
        </div>
        <div class="pz-list">${cards}</div>
        <div class="pz-tip">拼图碎片跟着章节关卡走：首次通关本章每一关，对应列的拼图碎片自动到账。</div>
        <div class="pz-back">返回学习首页</div>
      </div>
    </div>
    <div class="phone-cap">拼图页：按章节展示专属拼图，未解锁蒙薄雾</div>
  </div>

  <div class="side">
    <h2>其他入口预览</h2>
    <div class="side-card">
      <div class="side-label">我的页 · 拼图入口</div>
      <div class="pze-card" style="margin-top:0">
        <div class="pze-icon">🧩</div>
        <div class="pze-main">
          <div class="pze-title">章节拼图</div>
          <div class="pze-sub">已集齐 14/22 块碎片 · 1/3 幅已拼好</div>
        </div>
        <div class="pze-btn">去拼图 ›</div>
      </div>
    </div>
    <div class="side-card">
      <div class="side-label">结算页 · 首次通关奖励</div>
      <div class="puzzle-gain" style="animation:none;margin-top:0">
        <span class="pg-emoji">🧩</span>
        <div class="pg-main">
          <div class="pg-line"><span class="pg-plus">+2</span><span class="pg-label">拼图碎片</span></div>
          <div class="pg-note">CH1-Python基础 · 已收集 4/8 块碎片</div>
        </div>
        <div class="pg-go">去拼图 ›</div>
      </div>
    </div>
  </div>
</body>
</html>`
}
