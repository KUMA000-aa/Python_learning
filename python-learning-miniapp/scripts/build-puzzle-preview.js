/**
 * 拼图功能预览：用真实页面逻辑（puzzle.js / puzzle-play.js）+ 真实 WXSS 渲染。
 * 四个手机屏：拼图总页 / 拼图玩法页（拖动中）/ 拼图完成页 / 点「再拼一次」后的重玩页，
 * 右侧再放领奖弹层、我的页入口、结算页碎片条。
 * 每一屏由页面方法跑出来的真实 data 渲染。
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
const playCss = rpxToPx(fs.readFileSync(path.join(ROOT, 'pages/puzzle-play/puzzle-play.wxss'), 'utf8'))
const profileCss = rpxToPx(fs.readFileSync(path.join(ROOT, 'pages/profile/profile.wxss'), 'utf8'))
const resultCss = rpxToPx(fs.readFileSync(path.join(ROOT, 'pages/result/result.wxss'), 'utf8'))

// ===== 模拟后端 /puzzles 返回 =====
function range(n) {
  const a = []
  for (let i = 0; i < n; i++) a.push(i)
  return a
}
function mkLevels(ids, doneCount, per) {
  return ids.map((id, i) => ({ id: id, title: '关卡 ' + id, no: i + 1, completed: i < doneCount, pieces: per }))
}

const mock = {
  total: 4,
  completed: 1,
  ready: 1,
  total_pieces: 45,
  collected_pieces: 30,
  percent: 67,
  puzzles: [
    {
      unit_id: 4, title: '新手村', description: '变量、判断、循环，14 关代码实验室', order: 1,
      style: 'snake', color: '#58CC02', cols: 4, rows: 3,
      piece_count: 12, pieces_per_level: 1, levels_per_piece: 2, level_count: 14,
      collected_count: 3, pieces: [1, 4, 9], percent: 25,
      ready: false, complete: false,
      reward: { coins: 60, kind: 'frame', ref: 'f16', name: '拼图新星', emoji: '🧩', label: '专属头像框', hint: '完成第 1 章拼图获得', claimed: false, owned: false },
      // 14 关 → 4×3 = 12 块：每关 +1 块，其中第 4、11 关本次 +0 块（要连过几关才攒到 1 块）
      levels: [1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1].map((p, i) => ({
        id: 101 + i, title: 'L' + (i + 1), no: i + 1, completed: i < 4, pieces: p,
      })),
      next_level: { id: 105, title: '第 5 关', no: 5 },
    },
    {
      unit_id: 1, title: 'CH1-Python基础', description: '缩进、标识符、注释、输入输出', order: 2,
      style: 'ocean', color: '#1CB0F6', cols: 4, rows: 3,
      piece_count: 12, pieces_per_level: 3, levels_per_piece: 1, level_count: 4,
      collected_count: 6, pieces: [0, 2, 5, 7, 9, 11], percent: 50,
      ready: false, complete: false,
      reward: { coins: 100, kind: 'skin', ref: 'puzzle_ocean', name: '拼图·深海蓝', emoji: '🌊', label: '专属皮肤', hint: '完成第 2 章拼图获得', claimed: false, owned: false },
      levels: mkLevels([1, 2, 3, 4], 2, 3),
      next_level: { id: 3, title: '注释', no: 3 },
    },
    {
      unit_id: 2, title: 'CH2-Python序列之列表', description: '增删改、排序、数值列表、切片', order: 3,
      style: 'strings', color: '#CE82FF', cols: 4, rows: 3,
      piece_count: 12, pieces_per_level: 3, levels_per_piece: 1, level_count: 4,
      collected_count: 12, pieces: range(12), percent: 100,
      ready: false, complete: true,
      reward: { coins: 150, kind: 'title', ref: 'puzzleking', name: '拼图大师', emoji: '👑', label: '专属称号', hint: '完成第 3 章拼图获得', claimed: true, owned: true },
      levels: mkLevels([5, 6, 7, 8], 4, 3),
      next_level: null,
    },
    {
      unit_id: 3, title: 'CH4-Python控制结构与字符串', description: '拼接、字符转换、查找替换', order: 4,
      style: 'snake', color: '#58CC02', cols: 3, rows: 3,
      piece_count: 9, pieces_per_level: 3, levels_per_piece: 1, level_count: 3,
      collected_count: 9, pieces: range(9), percent: 100,
      ready: true, complete: false,
      reward: { coins: 60, kind: 'frame', ref: 'f16', name: '拼图新星', emoji: '🧩', label: '专属头像框', hint: '完成第 1 章拼图获得', claimed: false, owned: false },
      levels: mkLevels([9, 10, 11], 3, 3),
      next_level: null,
    },
  ],
}

// ===== 用 mock 替代 wx 网络/存储，真实跑页面逻辑 =====
function mockModule(rel, exports) {
  const file = require.resolve(path.join(ROOT, rel))
  require.cache[file] = { id: file, filename: file, loaded: true, exports: exports }
}
mockModule('utils/request.js', {
  request: (opts) => {
    if (opts && opts.url === '/puzzles') return Promise.resolve(JSON.parse(JSON.stringify(mock)))
    if (opts && /\/puzzles\/\d+\/complete$/.test(opts.url || '')) {
      return Promise.resolve({ unit_id: 3, completed: true, already: false, coins_gained: 60, coins_total: 900, reward: mock.puzzles[3].reward, message: '' })
    }
    return Promise.resolve({})
  },
  clearToken: () => {},
})
mockModule('utils/auth.js', { ensureLogin: () => Promise.resolve(), getCachedUser: () => null })
mockModule('utils/skin.js', {
  apply: () => ({ skinClass: '', skinStyle: '' }),
  getSkin: () => ({ id: 'classic' }),
  fromStats: () => null,
})
global.wx = {
  getStorageSync: () => '',
  setStorageSync: () => {},
  removeStorageSync: () => {},
  showToast: () => {},
  navigateTo: () => {},
  redirectTo: () => {},
  reLaunch: () => {},
  navigateBack: () => {},
  pageScrollTo: () => {},
  stopPullDownRefresh: () => {},
  setNavigationBarTitle: () => {},
  setNavigationBarColor: () => {},
  setBackgroundColor: () => {},
}
let pageDef = null
global.Page = (o) => { pageDef = o }
function loadPage(rel) {
  delete require.cache[require.resolve(path.join(ROOT, rel))]
  pageDef = null
  require(path.join(ROOT, rel))
  const p = pageDef
  p.data = JSON.parse(JSON.stringify(p.data))
  p.setData = function (patch, cb) {
    // 支持小程序 setData 的路径写法（如 'drag.x'）
    const data = this.data
    Object.keys(patch || {}).forEach((key) => {
      if (key.indexOf('.') > 0) {
        const parts = key.split('.')
        let obj = data
        for (let i = 0; i < parts.length - 1; i++) {
          if (!obj) break
          obj = obj[parts[i]]
        }
        if (obj) obj[parts[parts.length - 1]] = patch[key]
      } else {
        data[key] = patch[key]
      }
    })
    if (typeof cb === 'function') cb()
  }
  return p
}

const pzPage = loadPage('pages/puzzle/puzzle.js')
const playPage = loadPage('pages/puzzle-play/puzzle-play.js')
const donePage = loadPage('pages/puzzle-play/puzzle-play.js')
const replayPage = loadPage('pages/puzzle-play/puzzle-play.js')

pzPage.onLoad({})
pzPage.loadPuzzles().then(() => {
  // 玩法页：拼 CH4（9 块），先用拖动放好 2 块，再拖起第 3 块停在半路（展示拖拽中）
  playPage.applyPuzzle(mock.puzzles[3])
  const playRects = setupPlayRects(playPage, 3, 3)
  for (let i = 0; i < 2; i++) {
    const piece = playPage.data.tray[0].no
    dragTrayPiece(playPage, piece, centerOf(playRects[piece]))
  }
  const dragging = playPage.data.tray[0].no
  const hoverSlot = (dragging + 2) % 9
  playPage.onPieceTouchStart({
    currentTarget: { dataset: { no: dragging, from: 'tray' } },
    touches: [{ clientX: 34, clientY: 440 }],
  })
  playPage.onPieceTouchMove({
    touches: [{
      clientX: centerOf(playRects[hoverSlot]).x + 22,
      clientY: centerOf(playRects[hoverSlot]).y + 14,
    }],
  })

  // 完成页：CH2 已完成
  donePage.applyPuzzle(mock.puzzles[2])

  // 重玩页：已完成拼图点「再拼一次」，碎片重新打乱、格子清空
  replayPage.unitId = 2
  replayPage.applyPuzzle(mock.puzzles[2])
  replayPage.onReplay()

  const html = renderPuzzlePage(pzPage.data)
  fs.writeFileSync(path.join(ROOT, 'puzzle-preview.html'), html, 'utf8')
  console.log('已生成：' + path.join(ROOT, 'puzzle-preview.html'))
}).catch((err) => {
  console.error(err)
  process.exit(1)
})

function setupPlayRects(page, cols, rows) {
  const rects = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const left = 20 + c * 70
      const top = 100 + r * 70
      rects.push({ left: left, top: top, right: left + 68, bottom: top + 68, width: 68, height: 68 })
    }
  }
  page._slotRects = rects
  page._cellSize = { w: 68, h: 68 }
  page._trayRect = { left: 20, top: 420, right: 320, bottom: 540 }
  return rects
}

function centerOf(r) {
  return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }
}

function dragTrayPiece(page, no, point) {
  page.onPieceTouchStart({
    currentTarget: { dataset: { no: no, from: 'tray' } },
    touches: [{ clientX: 34, clientY: 440 }],
  })
  page.onPieceTouchMove({ touches: [{ clientX: point.x, clientY: point.y }] })
  page.onPieceTouchEnd({ changedTouches: [{ clientX: point.x, clientY: point.y }] })
}

function boardStyle(uri) {
  return "background-image:url('" + uri + "');background-size:100% 100%;"
}
function tileStyle(data, bgX, bgY) {
  return "background-image:url('" + data.artUri + "');background-size:" + data.bgW + ';background-position:' + bgX + '% ' + bgY + '%;'
}

function renderPuzzlePage(data) {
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
              '<div class="pz-col-sub">' + (lv.completed ? (lv.pieces > 0 ? '+' + lv.pieces + ' 碎片' : '已通关') : '未通关') + '</div>' +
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
              '<div class="pz-desc">' + item.descText + '</div>' +
            '</div>' +
            '<div class="pz-badge' + (item.ready ? ' ready' : '') + '" style="' + item.badgeStyle + '">' + item.badgeText + '</div>' +
          '</div>' +
          '<div class="pz-board-wrap">' +
            '<div class="pz-board" style="' + boardStyle(item.board) + '"></div>' +
            (item.complete ? '<div class="pz-done-stamp">🎉 拼图完成</div>' : '') +
          '</div>' +
          '<div class="pz-progress-row">' +
            '<div class="pz-progress-bar"><div class="pz-progress-fill" style="width:' + item.percent + '%;background:' + item.color + '"></div></div>' +
            '<span class="pz-progress-text">' + item.collected_count + '/' + item.piece_count + ' 块</span>' +
          '</div>' +
          '<div class="pz-reward">' +
            '<div class="pz-reward-icon">' + item.rewardEmoji + '</div>' +
            '<div class="pz-reward-main">' +
              '<div class="pz-reward-title">完成奖励：+' + item.rewardCoins + ' 金币 · ' + item.rewardLabel + '「' + item.rewardName + '」</div>' +
              '<div class="pz-reward-sub">' + (item.complete ? '奖励已发放，可在「我的 → 称号 / 头像框 / 皮肤」里找到它' : '集齐 ' + item.piece_count + ' 块碎片并亲手拼好后领取') + '</div>' +
            '</div>' +
            '<div class="pz-reward-state' + (item.complete ? ' got' : '') + '">' + item.rewardState + '</div>' +
          '</div>' +
          '<div class="pz-cols' + (item.levels.length > 4 ? ' many' : '') + '">' + cols + '</div>' +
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
    display: flex; align-items: flex-start; flex-wrap: wrap; gap: 22px;
  }
  ${pageCss}
  ${playCss}
  ${profileCss}
  ${resultCss}
  .phone-wrap .page { padding: 14px 16px 24px; background: #F7F7F9; min-height: 100%; }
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
</style>
</head>
<body>
  <div class="phone-wrap">
    <div class="phone">
      <div class="fake-status"><span>9:41</span><span>●●●</span></div>
      <div class="fake-nav">章节拼图</div>
      <div class="page">
        <div class="pz-hero">
          <div class="pz-hero-glow"></div>
          <div class="pz-hero-top">
            <div class="pz-hero-main">
              <div class="pz-hero-title">🧩 章节拼图</div>
              <div class="pz-hero-sub">通关关卡收随机碎片，亲手拼好领专属奖励</div>
            </div>
            <div class="pz-hero-seal"><span class="pz-seal-num">${data.completed}</span><span class="pz-seal-dim">/${data.total}</span></div>
          </div>
          <div class="pz-hero-stats">
            <div class="pzs-item"><div class="pzs-num">${data.collectedPieces}<span class="pzs-dim">/${data.totalPieces}</span></div><div class="pzs-lab">已收集碎片</div></div>
            <div class="pzs-divider"></div>
            <div class="pzs-item"><div class="pzs-num">${data.percent}<span class="pzs-dim">%</span></div><div class="pzs-lab">总收集度</div></div>
            <div class="pzs-divider"></div>
            <div class="pzs-item"><div class="pzs-num">${data.completed}<span class="pzs-dim">/${data.total}</span></div><div class="pzs-lab">已拼好拼图</div></div>
          </div>
          <div class="pz-hero-bar"><div class="pz-hero-fill" style="width:${data.percent}%"></div></div>
          <div class="pz-hero-tip">每关首次通关随机发不重复碎片 · 集齐后要亲手拼好才能领奖${data.ready ? ' · 有 ' + data.ready + ' 幅待拼' : ''}</div>
        </div>
        <div class="pz-list">${cards}</div>
        <div class="pz-tip">每关首次通关会从还没拥有的碎片里随机掉落（不重复）；每幅拼图最多 16 块，关卡多的章节完成多关才攒到 1 块碎片；碎片集齐后进入拼图页，拖动打乱的碎片放回原位，拼好就能领金币与专属奖励；已拼好的拼图也能点「再拼一次」重温。</div>
        <div class="pz-back">返回学习首页</div>
      </div>
    </div>
    <div class="phone-cap">① 拼图总页：每幅最多 16 块（新手村 14 关 → 4×3 = 12 块，部分关卡多关攒 1 块）</div>
  </div>

  ${renderPlayPhone(playPage.data)}
  ${renderDonePhone(donePage.data)}
  ${renderPlayPhone(replayPage.data)}

  <div class="side">
    <h2>其他状态预览</h2>
    <div class="side-card">
      <div class="side-label">领奖弹层（全部放对后）</div>
      <div class="pp-modal" style="width:100%;padding:22px 18px 18px;">
        <div class="pp-modal-emoji" style="font-size:42px">🎉</div>
        <div class="pp-modal-title" style="font-size:19px">拼图完成！</div>
        <div class="pp-modal-reward" style="margin-top:12px;padding:9px 10px;">
          <div class="pp-modal-icon">👑</div>
          <div class="pp-modal-name" style="font-size:13px">专属称号「拼图大师」</div>
        </div>
        <div class="pp-modal-coins" style="font-size:15px;margin-top:9px">+150 金币</div>
        <div class="pp-modal-note" style="font-size:10px">奖励已发放，可在「我的」里查看 / 佩戴</div>
        <div class="pp-primary" style="margin-top:14px;padding:11px 16px;font-size:13px">开心收下</div>
      </div>
    </div>
    <div class="side-card">
      <div class="side-label">我的页 · 拼图入口</div>
      <div class="pze-card" style="margin-top:0">
        <div class="pze-icon">🧩</div>
        <div class="pze-main">
          <div class="pze-title">章节拼图</div>
          <div class="pze-sub">已集齐 30/45 块碎片 · 1/4 幅已拼好</div>
        </div>
        <div class="pze-btn">去拼图 ›</div>
      </div>
    </div>
    <div class="side-card">
      <div class="side-label">结算页 · 首次通关奖励</div>
      <div class="puzzle-gain" style="animation:none;margin-top:0">
        <span class="pg-emoji">🧩</span>
        <div class="pg-main">
          <div class="pg-line"><span class="pg-plus">+3</span><span class="pg-label">拼图碎片</span></div>
          <div class="pg-note">CH1-Python基础 · 已收集 6/12 块碎片</div>
        </div>
        <div class="pg-go">去拼图 ›</div>
      </div>
    </div>
  </div>
</body>
</html>`
}

function renderPlayPhone(d) {
  const slots = d.slots
    .map((t) => {
      const inner =
        t.piece >= 0
          ? '<div class="pp-tile" style="' + tileStyle(d, t.pieceBgX, t.pieceBgY) + '"></div>'
          : '<div class="pp-hole">' + (t.no + 1) + '</div>'
      return (
        '<div class="pp-slot ' + (t.piece >= 0 ? 'filled' : '') + (t.dragging ? ' is-dragging' : '') + '" style="width:' + d.slotW + ';height:' + d.slotH + '">' +
          inner +
        '</div>'
      )
    })
    .join('')

  const tray = d.tray
    .filter((t) => !t.dragging)
    .map(
      (t) =>
        '<div class="pp-chip">' +
          '<div class="pp-chip-art" style="' + tileStyle(d, t.bgX, t.bgY) + '"></div>' +
        '</div>'
    )
    .join('')

  const drag = d.drag && d.drag.active
    ? '<div class="pp-drag-move" style="position:absolute;left:118px;top:168px;width:34px;height:34px;"><div class="pp-drag" style="background-image:url(\'' +
      d.artUri +
      '\');background-size:' +
      d.bgW +
      ';background-position:' +
      d.drag.bgX +
      '% ' +
      d.drag.bgY +
      '%;"></div></div>'
    : ''

  return `
  <div class="phone-wrap">
    <div class="phone">
      <div class="fake-status"><span>9:41</span><span>●●●</span></div>
      <div class="fake-nav">拼图挑战</div>
      <div class="page pp-root">
        <div class="pp-head">
          <div class="pp-back">‹</div>
          <div class="pp-head-main">
            <div class="pp-head-title">第 ${d.order} 章 · ${d.title}</div>
            <div class="pp-head-sub">拖动碎片放回属于它的位置</div>
          </div>
          <div class="pp-chip-count" style="color:${d.color}">${d.collected}/${d.total}</div>
        </div>
        <div class="pp-stage" style="position:relative">
          <div class="pp-guide">${d.replaying ? '再拼一次：按住下方碎片拖到拼图板的空位，放好的碎片也能拖动换位置' : '按住下方碎片拖到拼图板的空位，放好的碎片也能拖动换位置；全部拼对后自动领奖'}</div>
          <div class="pp-board-grid">${slots}</div>
          <div class="pp-placed">已放置 ${d.placedCount}/${d.total} 块</div>
          <div class="pp-tray-title">碎片托盘（${d.trayLeft} 块待拼）</div>
          <div class="pp-tray">${tray}</div>
          ${d.replaying
            ? '<div class="pp-tip">再拼一次不会重复发奖，只重温拼图过程，全部拼对仍会给你提示</div>'
            : '<div class="pp-reward-line pp-reward-line-center"><span class="pp-reward-emoji">' + d.reward.emoji + '</span><span>完成奖励：' + d.rewardText + '</span></div>'}
          ${drag}
        </div>
      </div>
    </div>
    <div class="phone-cap">${d.replaying ? '④ 再拼一次：已完成拼图重新打乱，格子清空、奖励不重复发' : '② 拼图玩法页：已拖好 2 块、正在拖动 1 块（过程中不提示对错）'}</div>
  </div>`
}

function renderDonePhone(d) {
  return `
  <div class="phone-wrap">
    <div class="phone">
      <div class="fake-status"><span>9:41</span><span>●●●</span></div>
      <div class="fake-nav">拼图挑战</div>
      <div class="page pp-root">
        <div class="pp-head">
          <div class="pp-back">‹</div>
          <div class="pp-head-main">
            <div class="pp-head-title">第 ${d.order} 章 · ${d.title}</div>
            <div class="pp-head-sub">这幅拼图已经拼好啦，可以再拼一次</div>
          </div>
          <div class="pp-chip-count" style="color:${d.color}">${d.collected}/${d.total}</div>
        </div>
        <div class="pp-card">
          <div class="pp-done-head">🎉 拼图完成</div>
          <div class="pp-board-wrap">
            <div class="pp-board" style="${boardStyle(d.board)}"></div>
          </div>
          <div class="pp-reward-box">
            <div class="pp-reward-box-icon">${d.reward.emoji}</div>
            <div class="pp-reward-box-main">
              <div class="pp-reward-box-title">完成奖励</div>
              <div class="pp-reward-box-text">${d.rewardText}</div>
            </div>
            <div class="pp-reward-box-state" style="color:${d.color}">已领取</div>
          </div>
          <div class="pp-done-note">${d.reward.hint || '奖励已发放到账号'}，可在「我的」里查看与佩戴</div>
          <div class="pp-primary pp-primary-wide">再拼一次</div>
          <div class="pp-ghost">返回拼图列表</div>
          <div class="pp-ghost">回本章看看</div>
        </div>
      </div>
    </div>
    <div class="phone-cap">③ 已完成：金边成品 + 已领取奖励，可点「再拼一次」</div>
  </div>`
}
