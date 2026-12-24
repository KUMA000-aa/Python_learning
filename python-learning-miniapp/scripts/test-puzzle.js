/**
 * 拼图功能自检（Node 端冒烟）：
 *   1) puzzle-art：3 套专属插画 + 任意 cols×rows 的拼图板（按碎片编号露出/蒙雾带锁/集齐金边）
 *   2) 拼图总页 apply：进度徽章 / 奖励条 / 按钮（去闯关 or 开始拼图 or 查看拼图）
 *   3) 章节页拼图进度卡：未集齐 / 待拼 / 已完成三种文案
 *   4) 「我的」页入口文案与跳转
 *   5) 结算页首次通关碎片提示（只认 puzzle_earned）
 *   6) 拼图玩法页：碎片打乱、拖动落格、过程不提示对错、全放对自动领奖、未集齐/已完成两态、已完成可「再拼一次」
 *
 * 用法：node scripts/test-puzzle.js
 */
const path = require('path')
const fs = require('fs')
const ROOT = path.join(__dirname, '..')

let failed = 0
function assert(cond, msg, extra) {
  if (!cond) {
    console.error('  ✗ ' + msg + (extra ? '  →  ' + extra : ''))
    failed += 1
  } else {
    console.log('  ✓ ' + msg)
  }
}

function decode(uri) {
  if (!uri || uri.indexOf('data:image/svg+xml;base64,') !== 0) return ''
  return Buffer.from(uri.split(',')[1], 'base64').toString('utf8')
}
function isAscii(str) {
  for (let i = 0; i < str.length; i++) if (str.charCodeAt(i) > 126) return false
  return true
}
function count(str, token) {
  let n = 0
  let i = 0
  while ((i = str.indexOf(token, i)) !== -1) {
    n += 1
    i += token.length
  }
  return n
}

/* ========== [1] puzzle-art：插画与拼图板 ========== */
console.log('\n[1] puzzle-art 专属插画与拼图板')
const art = require(path.join(ROOT, 'utils/puzzle-art'))
const styles = ['snake', 'ocean', 'strings']
assert(styles.every((s) => art.STYLE_META[s] && art.STYLE_META[s].color), '3 套主题（snake / ocean / strings）都有主色')
assert(new Set(styles.map((s) => art.STYLE_META[s].color)).size === 3, '3 套主题主色互不相同')
assert(art.STYLE_META.snake.color === '#58CC02' && art.STYLE_META.ocean.color === '#1CB0F6' && art.STYLE_META.strings.color === '#CE82FF', '主题主色与章节色对应')

const arts = styles.map((s) => art.artSvg(s))
assert(new Set(arts).size === 3, '3 套完整插画各不相同')
assert(arts.every((svg) => isAscii(svg) && svg.indexOf('<g id="art">') > 0), '插画全是纯 ASCII 且带 #art 本体')

// 4 列 × 3 行 = 12 块，只拥有 3 块
const board = decode(art.boardUri('snake', 4, 3, [0, 4, 9], false))
assert(board.indexOf('<svg') === 0 && isAscii(board), '拼图板 SVG 纯 ASCII')
assert(count(board, '<clipPath id="pa-cp') === 12, '4 列 × 3 行 = 12 块裁剪路径')
assert(count(board, 'url(#pa-cp') === 12, '每块拼图各自被裁剪路径引用 1 次')
assert(count(board, 'stroke="#7E98B2"') === 9, '未拥有的 9 块各挂一把小锁')
assert(count(board, 'url(#pa-frost)') === 9, '未拥有的 9 块盖薄雾')
assert(count(board, 'xlink:href="#art"') === 12, '12 块都引用同一份 #art 本体（不重复存插画）')
assert(count(board, '<use xlink:href="#art" opacity=".16"') === 9, '未拥有块里的插画只剩淡影')
assert(board.indexOf('stroke="#FFD84D" stroke-width="6"') === -1, '未完成时没有金边')

// 3×3：布局不同块数不同
const b33 = decode(art.boardUri('strings', 3, 3, [], false))
assert(count(b33, '<clipPath id="pa-cp') === 9, '3 列 × 3 行 = 9 块')
assert(count(b33, 'stroke="#7E98B2"') === 9, '一块都没有时全部带锁')

// 全部拥有 + 完成：金边与四角星
const done = decode(art.boardUri('ocean', 4, 3, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], true))
assert(count(done, 'stroke="#7E98B2"') === 0 && count(done, 'url(#pa-frost)') === 0, '全部拥有后不再有锁和薄雾')
assert(done.indexOf('stroke="#FFD84D" stroke-width="6"') > 0 && done.indexOf('fill="#FFE066"') > 0, '完成时加金边与四角星')

// 兼容 ownedPieces 传数字 / 布尔数组
const numBoard = decode(art.boardUri('snake', 2, 2, 2, false))
assert(count(numBoard, 'stroke="#7E98B2"') === 2, '传数字 2 等价于前 2 块已拥有（2×2=4 块剩 2 块锁）')
const boolBoard = decode(art.boardUri('snake', 2, 3, [true, true, false, false, false, false], false))
assert(count(boolBoard, 'stroke="#7E98B2"') === 4, '传布尔数组同样能按位置解锁')

assert(decode(art.boardUri('snake', 4, 3, [0], false)) !== decode(art.boardUri('strings', 4, 3, [0], false)), '不同章节的拼图板插画不同')
assert(decode(art.boardUri('snake', 4, 3, [0], false)) !== decode(art.boardUri('snake', 3, 3, [0], false)), '行列不同切法不同')
const geo = art.geometry(4, 3)
assert(geo.cols === 4 && geo.rows === 3 && Math.round(geo.cw) === 160 && Math.round(geo.ch) === 133, 'geometry 给出 640×400 上的 4×3 切分')
assert(art.geometry(0, 0).cols === 1 && art.geometry(0, 0).rows === 1, '非法行列兜底 1×1')

/* ========== 页面 mock 环境 ========== */
const toasts = []
const navLog = []
const storage = {}
global.wx = {
  getStorageSync: (k) => storage[k],
  setStorageSync: (k, v) => { storage[k] = v },
  removeStorageSync: (k) => { delete storage[k] },
  showToast: (o) => toasts.push(o.title),
  setNavigationBarColor: () => {},
  setBackgroundColor: () => {},
  stopPullDownRefresh: () => { navLog.push({ type: 'stopPullDown' }) },
  pageScrollTo: (o) => { navLog.push({ type: 'scroll', selector: o.selector }) },
  navigateTo: (o) => { navLog.push({ type: 'navigateTo', url: o.url }); if (o.success) o.success() },
  redirectTo: (o) => { navLog.push({ type: 'redirectTo', url: o.url }) },
  reLaunch: (o) => { navLog.push({ type: 'reLaunch', url: o.url }) },
  navigateBack: (o) => { navLog.push({ type: 'navigateBack', delta: (o && o.delta) || 1 }) },
  login: (o) => o.success && o.success({ code: 'mock' }),
  request: (o) => o.success && o.success({ statusCode: 200, data: {} }),
}
function mockModule(rel, exports) {
  const file = require.resolve(path.join(ROOT, rel))
  require.cache[file] = { id: file, filename: file, loaded: true, exports: exports }
}

function mkLevels(ids, doneCount) {
  return ids.map((id, i) => ({ id: id, title: '关卡 ' + id, no: i + 1, completed: i < doneCount, pieces: 3 }))
}
function allPieces(n) {
  const arr = []
  for (let i = 0; i < n; i++) arr.push(i)
  return arr
}

const puzzleData = {
  total: 3,
  completed: 1,
  ready: 1,
  total_pieces: 33,
  collected_pieces: 24,
  percent: 73,
  puzzles: [
    {
      unit_id: 1, title: 'CH1-Python基础', description: '基础语法', order: 1,
      style: 'snake', color: '#58CC02', cols: 4, rows: 3,
      piece_count: 12, pieces_per_level: 3, level_count: 4,
      collected_count: 3, pieces: [0, 4, 9], percent: 25,
      ready: false, complete: false,
      reward: { coins: 60, kind: 'frame', ref: 'f16', name: '拼图新星', emoji: '🧩', label: '专属头像框', hint: '完成第 1 章拼图获得', claimed: false, owned: false },
      levels: mkLevels([1, 2, 3, 4], 1),
      next_level: { id: 2, title: '关卡 2', no: 2 },
    },
    {
      unit_id: 2, title: 'CH2-Python序列之列表', description: '列表', order: 2,
      style: 'ocean', color: '#1CB0F6', cols: 4, rows: 3,
      piece_count: 12, pieces_per_level: 3, level_count: 4,
      collected_count: 12, pieces: allPieces(12), percent: 100,
      ready: false, complete: true,
      reward: { coins: 100, kind: 'skin', ref: 'puzzle_ocean', name: '拼图·深海蓝', emoji: '🌊', label: '专属皮肤', hint: '完成第 2 章拼图获得', claimed: true, owned: true },
      levels: mkLevels([5, 6, 7, 8], 4),
      next_level: null,
    },
    {
      unit_id: 3, title: 'CH4-Python控制结构与字符串', description: '字符串', order: 3,
      style: 'strings', color: '#CE82FF', cols: 3, rows: 3,
      piece_count: 9, pieces_per_level: 3, level_count: 3,
      collected_count: 9, pieces: allPieces(9), percent: 100,
      ready: true, complete: false,
      reward: { coins: 150, kind: 'title', ref: 'puzzleking', name: '拼图大师', emoji: '👑', label: '专属称号', hint: '完成第 3 章拼图获得', claimed: false, owned: false },
      levels: mkLevels([9, 10, 11], 3),
      next_level: null,
    },
  ],
}

const completeResult = {
  unit_id: 3, title: 'CH4-Python控制结构与字符串', completed: true, already: false,
  coins_gained: 150, coins_total: 900,
  reward: { coins: 150, kind: 'title', ref: 'puzzleking', name: '拼图大师', emoji: '👑', label: '专属称号', hint: '完成第 3 章拼图获得', claimed: true, owned: true },
  message: '拼图完成！+150 金币 · 获得专属称号「拼图大师」',
}

const requestLog = []
const requestMock = {
  request: (opts) => {
    requestLog.push({ url: opts.url, method: opts.method || 'GET' })
    const url = opts.url || ''
    if (url === '/puzzles') return Promise.resolve(JSON.parse(JSON.stringify(puzzleData)))
    if (url.indexOf('/puzzles/') === 0 && /\/complete$/.test(url)) {
      return Promise.resolve(JSON.parse(JSON.stringify(completeResult)))
    }
    return Promise.resolve({})
  },
  clearToken: () => {},
}
mockModule('utils/request.js', requestMock)
mockModule('utils/auth.js', { ensureLogin: () => Promise.resolve(), getCachedUser: () => null })
mockModule('utils/skin.js', { apply: () => ({}), getSkin: () => ({ id: 'classic' }), fromStats: () => null })

let captured = null
global.Page = (o) => { captured = o }
global.getApp = () => ({ globalData: {} })
function loadPage(rel) {
  delete require.cache[require.resolve(path.join(ROOT, rel))]
  captured = null
  require(path.join(ROOT, rel))
  const page = captured
  page.data = JSON.parse(JSON.stringify(page.data || {}))
  page.setData = function (patch, cb) {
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
  return page
}

/* ========== [2] 拼图总页 apply ========== */
console.log('\n[2] 拼图总页：进度、奖励条与按钮')
const pz = loadPage('pages/puzzle/puzzle.js')
pz.focusId = 2
pz.apply(puzzleData)
let d = pz.data

assert(d.loading === false && d.error === '', '加载完成且无报错')
assert(d.total === 3 && d.completed === 1 && d.ready === 1, '总览：3 章 / 已拼好 1 / 待拼 1')
assert(d.totalPieces === 33 && d.collectedPieces === 24 && d.percent === 73, '总览：碎片 24/33、总收集度 73%')
assert(d.puzzles.length === 3, '3 个章节各一张拼图卡')

const p1 = d.puzzles[0]
assert(p1.badgeText === '25%' && p1.badgeStyle.indexOf('#58CC02') > 0, '未集齐徽章显示百分比并上章节主色')
assert(p1.descText === '每通关一关随机发 3 块碎片', '描述写清每关随机发几块')
assert(p1.btnText === '去第 2 关' && p1.btnType === 'chapter', '未集齐按钮去下一关')
assert(p1.footText === '已完成 3/12 块 · 还差 9 块', '底部提示还差几块')
assert(p1.board.indexOf('data:image/svg+xml;base64,') === 0, '拼图板下发 data URI')
assert(count(decode(p1.board), 'stroke="#7E98B2"') === 9, '第 1 章拼图板：3 块拥有、9 块带锁')
assert(p1.rewardCoins === 60 && p1.rewardName === '拼图新星' && p1.rewardLabel === '专属头像框', '奖励条带上金币与专属外观')
assert(p1.rewardState === '未领取', '奖励未领取状态')
assert(p1.focused === false, '非定位章节不标记 focused')

const p2 = d.puzzles[1]
assert(p2.badgeText === '✓ 已拼好' && p2.badgeStyle === '', '已完成：徽章换「已拼好」且不再铺主色')
assert(p2.btnText === '查看拼图' && p2.btnType === 'play', '已完成：按钮变「查看拼图」进玩法页')
assert(p2.rewardState === '已领取', '已完成：奖励标记已领取')
assert(decode(p2.board).indexOf('stroke="#FFD84D" stroke-width="6"') > 0, '已完成：拼图板加金边')

const p3 = d.puzzles[2]
assert(p3.badgeText === '可拼图', '碎片集齐待拼：徽章显示「可拼图」')
assert(p3.btnText === '开始拼图' && p3.btnType === 'play', '碎片集齐待拼：按钮变「开始拼图」')
assert(p3.descText.indexOf('碎片集齐') >= 0, '待拼章节描述提示去亲手拼')
assert(p3.footText.indexOf('只差最后一步') >= 0, '待拼章节底部提示只差最后一步')
assert(p2.focused === true && p1.focused === false && p3.focused === false, '带 unit_id 进入时只标出本章')
assert(navLog.some((x) => x.type === 'scroll' && x.selector === '#pz-2'), '带 unit_id 进入时自动滚到本章卡片')

// 关卡多（14 关）：每幅拼图最多 16 块，完成多关才攒 1 块
pz.focusId = 0
pz.apply({
  total: 1, completed: 0, ready: 0, total_pieces: 12, collected_pieces: 3, percent: 25,
  puzzles: [{
    unit_id: 12, title: '新手村', order: 1, style: 'snake', color: '#58CC02',
    cols: 4, rows: 3, piece_count: 12, pieces_per_level: 1, levels_per_piece: 2, level_count: 14,
    collected_count: 3, pieces: [0, 2, 5], percent: 25, ready: false, complete: false,
    reward: { coins: 60, kind: 'frame', ref: 'f16', name: '拼图新星', emoji: '🧩', label: '专属头像框', claimed: false, owned: false },
    levels: [
      { id: 1, title: 'L1', no: 1, completed: true, pieces: 1 },
      { id: 2, title: 'L2', no: 2, completed: true, pieces: 1 },
      { id: 3, title: 'L3', no: 3, completed: true, pieces: 1 },
      { id: 4, title: 'L4', no: 4, completed: true, pieces: 0 },
      { id: 5, title: 'L5', no: 5, completed: false, pieces: 1 },
    ],
    next_level: { id: 5, title: '第 5 关', no: 5 },
  }],
})
const many = pz.data.puzzles[0]
assert(many.cols === 4 && many.rows === 3 && many.btnText === '去第 5 关' && many.footText === '已完成 3/12 块 · 还差 9 块', '关卡多：4×3 = 12 块（封顶 16 块内），进度与下一关照常')
assert(many.descText === '共 14 关集齐 12 块，部分碎片要连过 2 关', '关卡多：描述写清关卡数、总块数与「多关攒 1 块」')
assert(many.levels[3].completed === true && many.levels[3].pieces === 0, '关卡多：本次 +0 块的关卡仍标记已通关')
const pzWxml = fs.readFileSync(path.join(ROOT, 'pages/puzzle/puzzle.wxml'), 'utf8')
assert(pzWxml.indexOf("lv.pieces > 0 ? '+' + lv.pieces + ' 碎片' : '已通关'") > 0, '关卡碎片为 0 时显示「已通关」而不是「+0 碎片」')

// 缺省字段兜底
pz.focusId = 0
pz.apply({
  total: 1, completed: 0, ready: 0, total_pieces: 8, collected_pieces: 0, percent: 0,
  puzzles: [{ unit_id: 9, title: '缺省章节', piece_count: 8, collected_count: 0, percent: 0, levels: [], next_level: null }],
})
const fb = pz.data.puzzles[0]
assert(fb.style === 'snake' && fb.color === '#58CC02', '缺 style/color 时兜底到 snake 主色')
assert(fb.btnText === '去闯关' && fb.btnType === 'chapter', '没下一关也没集齐时按钮写「去闯关」')
assert(fb.cols === 4 && fb.rows === 2, '缺 cols/rows 时兜底 4×2')

// 按钮跳转
navLog.length = 0
pz.onCardAction({ currentTarget: { dataset: { type: 'play', id: 3, title: 'CH4', color: '#CE82FF' } } })
assert(navLog.some((x) => x.url === '/pages/puzzle-play/puzzle-play?unit_id=3'), '点「开始拼图/查看拼图」进拼图玩法页')
navLog.length = 0
pz.onCardAction({ currentTarget: { dataset: { type: 'chapter', id: 1, title: 'CH1', color: '#58CC02' } } })
assert(navLog.some((x) => x.url === '/pages/chapter/chapter?id=1&title=CH1&color=' + encodeURIComponent('#58CC02')), '点「去第 N 关」回到章节页')
navLog.length = 0
pz.onGoBackHome()
assert(navLog.some((x) => x.type === 'reLaunch' && x.url === '/pages/index/index'), '回首页按钮 reLaunch 到首页')

/* ========== [3] 章节页拼图进度卡 ========== */
console.log('\n[3] 章节页：本章拼图进度卡三种文案')
const chPage = loadPage('pages/chapter/chapter.js')
chPage.puzzles = puzzleData
const oneLevel = (id) => [{ id: id, title: 'x' }]

chPage.unitId = 1
chPage.unitColor = '#58CC02'
chPage.unitTitle = 'CH1-Python基础'
chPage.applyData({ id: 1, title: 'CH1-Python基础', levels: oneLevel(1) }, oneLevel(1), [{ is_completed: true, stars: 3, best_score: 100, attempts: 1 }])
assert(chPage.data.puzzle && chPage.data.puzzle.unit_id === 1, '按本章 id 挑出专属拼图')
assert(chPage.data.puzzle.remain === 9 && chPage.data.puzzle.footText === '已收集 3/12 块 · 还差 9 块', '未集齐：文案写清已收集与还差')

chPage.unitId = 3
chPage.unitColor = '#CE82FF'
chPage.unitTitle = 'CH4'
chPage.applyData({ id: 3, title: 'CH4', levels: oneLevel(9) }, oneLevel(9), [{ is_completed: true, stars: 3, best_score: 90, attempts: 1 }])
assert(chPage.data.puzzle.ready === true && chPage.data.puzzle.footText.indexOf('碎片已集齐（9/9）') === 0, '待拼：文案提示已集齐、去亲手拼好领奖')

chPage.unitId = 2
chPage.unitColor = '#1CB0F6'
chPage.unitTitle = 'CH2'
chPage.applyData({ id: 2, title: 'CH2', levels: oneLevel(5) }, oneLevel(5), [{ is_completed: true, stars: 3, best_score: 90, attempts: 1 }])
assert(chPage.data.puzzle.complete === true && chPage.data.puzzle.footText === '拼图已完成，奖励已领取', '已完成：文案写奖励已领取')

chPage.unitId = 7
chPage.applyData({ id: 7, title: '未配拼图的章节', levels: oneLevel(99) }, oneLevel(99), [{}])
assert(chPage.data.puzzle === null, '没有对应拼图的章节不显示拼图卡')

// 关卡多（14 关 → 12 块）：章节页提示完成多关才攒 1 块
chPage.puzzles = {
  puzzles: [{ unit_id: 4, title: '新手村', piece_count: 12, collected_count: 0, percent: 0, levels_per_piece: 2, level_count: 14, ready: false, complete: false }],
}
chPage.unitId = 4
chPage.unitColor = '#58CC02'
chPage.unitTitle = '新手村'
chPage.applyData({ id: 4, title: '新手村', levels: oneLevel(50) }, oneLevel(50), [{}])
assert(chPage.data.puzzle.footText === '本章共 14 关 · 完成多关攒 1 块碎片', '关卡多：章节页提示完成多关攒 1 块')
chPage.puzzles = puzzleData

navLog.length = 0
chPage.unitId = 1
chPage.onGoPuzzle()
assert(navLog.some((x) => x.url === '/pages/puzzle/puzzle?unit_id=1'), '章节页「去拼图」带上本章 id')

const cWxml = fs.readFileSync(path.join(ROOT, 'pages/chapter/chapter.wxml'), 'utf8')
const cJs = fs.readFileSync(path.join(ROOT, 'pages/chapter/chapter.js'), 'utf8')
assert(cJs.indexOf("url: '/puzzles'") > 0, '章节页会拉 /puzzles（失败不影响章节内容）')
assert(cWxml.indexOf('cp-card') > 0 && cWxml.indexOf('本章专属拼图') > 0 && cWxml.indexOf('puzzle.footText') > 0, '章节页拼图卡带进度文案')

/* ========== [4] 「我的」页拼图入口 ========== */
console.log('\n[4] 「我的」页：拼图入口')
const profile = loadPage('pages/profile/profile.js')
profile.data = { puzzleSub: '完成章节关卡，收集专属拼图碎片' }
profile.setData = function (patch) { Object.assign(this.data, patch) }
profile.applyPuzzleSummary({ total: 3, completed: 1, total_pieces: 33, collected_pieces: 24, percent: 73 })
assert(profile.data.puzzleSub === '已集齐 24/33 块碎片 · 1/3 幅已拼好', '入口副标题：已集齐碎片 + 已拼好幅数')
profile.applyPuzzleSummary({})
assert(profile.data.puzzleSub === '完成章节关卡，收集专属拼图碎片', '空数据 / 老接口时保留默认文案')
navLog.length = 0
profile.onGoPuzzle()
assert(navLog.some((x) => x.url === '/pages/puzzle/puzzle'), '「去拼图」跳拼图页')
const pJs = fs.readFileSync(path.join(ROOT, 'pages/profile/profile.js'), 'utf8')
const pWxml = fs.readFileSync(path.join(ROOT, 'pages/profile/profile.wxml'), 'utf8')
assert(pJs.indexOf("url: '/puzzles'") > 0 && pJs.indexOf('.catch(() => null)') > 0, '我的页拉 /puzzles，失败不拖垮整页')
assert(pWxml.indexOf('pze-card') > 0 && pWxml.indexOf('onGoPuzzle') > 0, '我的页有拼图入口卡')

/* ========== [5] 结算页碎片提示 ========== */
console.log('\n[5] 结算页：首次通关碎片提示')
const result = loadPage('pages/result/result.js')
result.rollScore = () => {}
result.startExpBar = () => {}
result.data = {}
result.setData = function (patch) { Object.assign(this.data, patch); return Promise.resolve() }
function reward(patch) {
  return Object.assign({
    level_id: 1, score: 100, total_count: 6, correct_count: 6, stars: 3, best_stars: 3, attempts: 1,
    exp_gained: 230, exp_first_clear: true, exp_clear_bonus: 140, exp_explore_bonus: 90, exp_total: 1015,
    level: 3, prev_level: 3, exp_in_level: 100, exp_need: 300, exp_percent: 33,
    coins_gained: 11, coins_first_clear: true, coins_total: 1037,
    puzzle_earned: true, puzzle_pieces: 3, puzzle_piece_nos: [2, 5, 9],
    puzzle_title: 'CH1-Python基础', puzzle_unit_id: 1,
    puzzle_collected: 6, puzzle_total: 12, puzzle_complete: false,
  }, patch)
}
result.applySummary(reward({}), [], true, 0)
assert(result.data.hasPuzzle === true, '首次通关：显示拼图碎片条')
assert(result.data.puzzlePieces === 3, '本次 +3 块碎片')
assert(result.data.puzzleUnitId === 1, '带上本章 id 供「去拼图」定位')
assert(result.data.puzzleNote === 'CH1-Python基础 · 已收集 6/12 块碎片', '文案写清章节与累计进度')

result.applySummary(reward({ puzzle_complete: true, puzzle_collected: 12, puzzle_total: 12 }), [], true, 0)
assert(result.data.puzzleNote.indexOf('碎片已集齐') > 0 && result.data.puzzleNote.indexOf('亲手拼好') > 0, '集齐章节：提示去拼图页亲手拼好领奖励')

// 关卡多的章节：首次通关也可能本次 +0 块，进度条照样显示（不出现「+0」）
result.applySummary(reward({ puzzle_earned: false, puzzle_pieces: 0, puzzle_piece_nos: [] }), [], true, 0)
assert(result.data.hasPuzzle === true && result.data.puzzlePieces === 0, '首次通关但本关 +0 块：仍显示拼图进度条')
assert(result.data.puzzleNote === 'CH1-Python基础 · 已收集 6/12 块碎片（有的碎片要连过几关才攒到）', '本关 +0 块：文案说明累计进度与多关攒 1 块')

// 重复通关：后端不会带任何拼图字段
const noPuzzle = { puzzle_earned: false, puzzle_pieces: 0, puzzle_piece_nos: [], puzzle_title: '', puzzle_unit_id: 0, puzzle_collected: 0, puzzle_total: 0 }
result.applySummary(reward(noPuzzle), [], true, 0)
assert(result.data.hasPuzzle === false && result.data.puzzleNote === '', '重复通关：整块隐藏且无残留文案')

result.applySummary(reward(Object.assign({}, noPuzzle, { puzzle_earned: undefined, puzzle_pieces: undefined })), [], true, 0)
assert(result.data.hasPuzzle === false, '老接口没有拼图字段：整块隐藏')

navLog.length = 0
result.data.puzzleUnitId = 1
result.onGoPuzzle()
assert(navLog.some((x) => x.url === '/pages/puzzle/puzzle?unit_id=1'), '结算页「去拼图」带本章 id')

const rWxml = fs.readFileSync(path.join(ROOT, 'pages/result/result.wxml'), 'utf8')
assert(rWxml.indexOf('puzzle-gain') > 0 && rWxml.indexOf('puzzlePieces') > 0 && rWxml.indexOf('onGoPuzzle') > 0, '结算页有「+N 拼图碎片」提示与入口')
assert(rWxml.indexOf('wx:if="{{hasPuzzle}}"') > 0, '碎片提示仅在首次通关带回拼图字段时显示')
assert(rWxml.indexOf('wx:if="{{puzzlePieces > 0}}"') > 0, '本次 +0 块时不显示「+0」，只展示累计进度')

/* ========== [6] 拼图玩法页 ========== */
console.log('\n[6] 拼图玩法页：拖动碎片、过程不提示对错、全部拼对后领奖')
const play = loadPage('pages/puzzle-play/puzzle-play.js')
play.unitId = 3
play.applyPuzzle(puzzleData.puzzles[2])

assert(play.data.mode === 'play', '碎片集齐的章节进入玩拼模式')
assert(play.data.slots.length === 9 && play.data.tray.length === 9, '3×3 = 9 个格子 / 9 块托盘碎片')
assert(play.data.slots.every((s, i) => s.no === i && s.piece === -1), '格子按 0..8 顺序排列且都为空')
const trayNos = play.data.tray.map((t) => t.no).sort((a, b) => a - b)
assert(trayNos.join() === allPieces(9).join(), '托盘是 0..8 的完整排列（不多不少）')
assert(play.data.bgW === '300% 300%' && play.data.slotW === 100 / 3 + '%', '背景裁切参数按 cols×rows 计算')
assert(play.data.artUri.indexOf('data:image/svg+xml;base64,') === 0, '整幅插画只下发一份 data URI（拼块用背景裁切复用）')
assert(play.data.rewardText === '+150 金币 + 专属称号「拼图大师」', '玩法页展示完成奖励')
assert(play.data.levelsPerPiece === 1 && play.data.ruleTip === '每关首次通关随机发 3 块不重复碎片，重复闯关不会再发哦。', '关卡少：规则提示沿用每关发 N 块')
assert(play.data.selected === undefined && play.data.wrongNo === undefined, '不再有选中态 / 对错闪烁状态')

// 关卡多（新手村 14 关 → 4×3 = 12 块）：部分碎片要连过 2 关
const playMany = loadPage('pages/puzzle-play/puzzle-play.js')
playMany.unitId = 4
playMany.applyPuzzle({
  unit_id: 4, title: '新手村', order: 1, style: 'snake', color: '#58CC02',
  cols: 4, rows: 3, piece_count: 12, pieces_per_level: 1, levels_per_piece: 2, level_count: 14,
  collected_count: 4, pieces: [0, 1, 2, 3], percent: 33, ready: false, complete: false,
  reward: { coins: 60, kind: 'frame', ref: 'f16', name: '拼图新星', emoji: '🧩', label: '专属头像框' },
  levels: [], next_level: { id: 5, title: '第 5 关', no: 5 },
})
assert(playMany.data.mode === 'notReady' && playMany.data.total === 12 && playMany.data.remain === 8, '关卡多：12 块未集齐进未完成态')
assert(playMany.data.levelsPerPiece === 2 && playMany.data.perLevel === 1, '关卡多：单关最多 1 块、约 2 关攒 1 块')
assert(
  playMany.data.ruleTip === '本章共 14 关 · 12 块碎片，部分碎片要连过 2 关才攒到 1 块（每关最多 1 块），重复闯关不会再发哦。',
  '关卡多：提示写清关卡数、块数与「连过 2 关才攒 1 块」'
)
const playManyReady = loadPage('pages/puzzle-play/puzzle-play.js')
playManyReady.unitId = 4
playManyReady.applyPuzzle({
  unit_id: 4, title: '新手村', order: 1, style: 'snake', color: '#58CC02',
  cols: 4, rows: 3, piece_count: 12, pieces_per_level: 1, levels_per_piece: 2, level_count: 14,
  collected_count: 12, pieces: allPieces(12), percent: 100, ready: true, complete: false,
  reward: { coins: 60, kind: 'frame', ref: 'f16', name: '拼图新星', emoji: '🧩', label: '专属头像框' },
  levels: [], next_level: null,
})
assert(playManyReady.data.mode === 'play' && playManyReady.data.slots.length === 12 && playManyReady.data.tray.length === 12, '关卡多：集齐 12 块后按 4×3 = 12 格开拼')
assert(playManyReady.data.bgW === '400% 300%' && playManyReady.data.slotW === 25 + '%', '关卡多：4×3 拼图板裁切与槽位尺寸正确')

// 测试用：直接给页面量好的格子与托盘坐标（真实环境由 wx.createSelectorQuery 量）
function setupRects(page, cols, rows) {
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
function trayPoint(page) {
  const r = page._trayRect
  return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }
}
function dragFromTray(page, no, point) {
  page.onPieceTouchStart({
    currentTarget: { dataset: { no: no, from: 'tray' } },
    touches: [{ clientX: 34, clientY: 440 }],
  })
  page.onPieceTouchMove({ touches: [{ clientX: point.x, clientY: point.y }] })
  page.onPieceTouchEnd({ changedTouches: [{ clientX: point.x, clientY: point.y }] })
}
function dragFromSlot(page, slotIndex, point) {
  page.onPieceTouchStart({
    currentTarget: { dataset: { from: 'slot', slotIndex: slotIndex } },
    touches: [{ clientX: 34, clientY: 440 }],
  })
  page.onPieceTouchMove({ touches: [{ clientX: point.x, clientY: point.y }] })
  page.onPieceTouchEnd({ changedTouches: [{ clientX: point.x, clientY: point.y }] })
}

const rects = setupRects(play, 3, 3)
toasts.length = 0
requestLog.length = 0

// 拖一块到“错误”格子：不做对错判断，静默落在该格
const firstNo = play.data.tray[0].no
const wrongSlot = (firstNo + 1) % 9
play.onPieceTouchStart({
  currentTarget: { dataset: { no: firstNo, from: 'tray' } },
  touches: [{ clientX: 34, clientY: 440 }],
})
assert(play.data.drag.active === true && play.data.drag.no === firstNo, '按住托盘碎片：出现跟随手指的拖拽块')
assert(
  play.data.trayLeft === 8 &&
    play.data.tray.some((p) => p.no === firstNo && p.dragging) &&
    play.data.tray.length === 9,
  '拖起后碎片在托盘里只标记拖拽中（节点保留不卸载，避免触摸事件中断）'
)
play.onPieceTouchMove({ touches: [{ clientX: centerOf(rects[wrongSlot]).x, clientY: centerOf(rects[wrongSlot]).y }] })
assert(play.data.drag.x === centerOf(rects[wrongSlot]).x - 34 && play.data.drag.y === centerOf(rects[wrongSlot]).y - 34, '拖动时拖拽块跟着手指走（按碎片尺寸居中）')
assert(play.data.drag.fromSlot === -1, '从托盘拖起时记录来源为托盘（不带上一次的格子索引）')
play.onPieceTouchEnd({ changedTouches: [{ clientX: centerOf(rects[wrongSlot]).x, clientY: centerOf(rects[wrongSlot]).y }] })
assert(play.data.slots[wrongSlot].piece === firstNo, '拖到任意格子都会落进去（不判断对错）')
assert(play.data.slots[wrongSlot].pieceBgX === play._crops[firstNo].bgX, '格子里的碎片按自己的编号裁切插画')
assert(play.data.placedCount === 1 && play.data.solved === false, '已放置计数更新，尚未完成')
assert(play.data.tray.every((p) => p.no !== firstNo) && play.data.trayLeft === 8, '落进格子后才真正移出托盘')
assert(toasts.length === 0 && requestLog.length === 0, '放错位置不给提示、不发请求')

// 从错误格子拖到它的正确格子：静默移动
dragFromSlot(play, wrongSlot, centerOf(rects[firstNo]))
assert(play.data.slots[firstNo].piece === firstNo && play.data.slots[wrongSlot].piece === -1, '拖动已放好的碎片换到另一个格子')
assert(play.data.placedCount === 1 && play.data.trayLeft === 8, '移动后放置数量不变')
assert(toasts.length === 0 && requestLog.length === 0, '单块放对也不弹提示（只在最后全部正确时提示）')

// 托盘碎片拖到已有碎片的格子：原来那块退回托盘
const otherNo = play.data.tray[0].no
dragFromTray(play, otherNo, centerOf(rects[firstNo]))
assert(play.data.slots[firstNo].piece === otherNo, '拖到已有碎片的格子：新碎片占据该格')
assert(play.data.tray.some((p) => p.no === firstNo), '被替换的碎片退回托盘')
assert(toasts.length === 0, '替换过程同样没有提示')

// 从格子拖回托盘
dragFromSlot(play, firstNo, trayPoint(play))
assert(play.data.slots[firstNo].piece === -1 && play.data.tray.some((p) => p.no === otherNo), '格子里的碎片拖回托盘：格子清空、碎片回托盘')
assert(play.data.placedCount === 0, '拖回托盘后放置计数回落')

// 拖到空白处松手：回原处，不提示
const beforeTray = play.data.trayLeft
const stray = play.data.tray[0].no
play.onPieceTouchStart({
  currentTarget: { dataset: { no: stray, from: 'tray' } },
  touches: [{ clientX: 34, clientY: 440 }],
})
play.onPieceTouchEnd({ changedTouches: [{ clientX: 5, clientY: 5 }] })
assert(play.data.trayLeft === beforeTray && play.data.slots.every((s) => s.piece === -1), '拖到空白处松手：碎片回托盘')
assert(play.data.tray.every((p) => !p.dragging) && play.data.drag.active === false, '拖到空白处松手：清掉拖拽标记与浮层')
assert(toasts.length === 0, '拖到空白处不提示')

// 手势被打断：原样放回
play.onPieceTouchStart({
  currentTarget: { dataset: { no: stray, from: 'tray' } },
  touches: [{ clientX: 34, clientY: 440 }],
})
assert(
  play.data.trayLeft === beforeTray - 1 && play.data.tray.some((p) => p.no === stray && p.dragging),
  '再次拖起碎片'
)
play.onPieceTouchCancel()
assert(
  play.data.trayLeft === beforeTray &&
    play.data.tray.every((p) => !p.dragging) &&
    play.data.drag.active === false,
  '手势取消：碎片原样回托盘、拖拽态清空'
)

// 新开一页：先把 9 块全部拖到“错位”的格子里 → 不提示也不领奖
const play2 = loadPage('pages/puzzle-play/puzzle-play.js')
play2.unitId = 3
play2.applyPuzzle(puzzleData.puzzles[2])
const rects2 = setupRects(play2, 3, 3)
toasts.length = 0
requestLog.length = 0
;(async () => {
  for (const p of play2.data.tray.map((t) => t.no)) {
    // 每块放到「前一个」格子：整体错位一圈
    dragFromTray(play2, p, centerOf(rects2[(p + 8) % 9]))
  }
  assert(play2.data.tray.length === 0 && play2.data.placedCount === 9, '9 块全部放上拼图板，托盘清空')
  assert(play2.data.solved === false, '放满但位置全错：不判定完成')
  assert(play2.data.slots.every((s, i) => s.piece === (i + 1) % 9), '每块都落在松手的那个格子（不自动纠错）')
  assert(toasts.length === 0 && requestLog.length === 0, '全程放错也不给对错提示、不调领奖接口')

  // 通过互换位置把碎片逐步归位：中途一直静默，最后一块归位才提示并领奖
  dragFromSlot(play2, 8, centerOf(rects2[0])) // 8 号格的 0 与 0 号格的 1 互换
  assert(play2.data.slots[0].piece === 0 && play2.data.slots[8].piece === 1, '两个格子里的碎片可以拖动互换')
  for (let k = 1; k <= 6; k++) {
    dragFromSlot(play2, 8, centerOf(rects2[k]))
  }
  assert(play2.data.solved === false && requestLog.length === 0 && toasts.length === 0, '还差最后一块时仍不提示、不领奖')
  dragFromSlot(play2, 8, centerOf(rects2[7]))
  assert(play2.data.solved === true, '全部归位：标记完成')
  assert(toasts.length === 1 && toasts[0] === '拼图完成！', '最后一块拼对才给出完成提示')
  await new Promise((r) => setTimeout(r, 0))
  assert(play2.data.placedCount === 9 && play2.data.tray.length === 0, '9 块全部归位')
  const post = requestLog.find((r) => r.method === 'POST' && r.url === '/puzzles/3/complete')
  assert(!!post, '全部拼对后自动调用 POST /puzzles/3/complete 领奖')
  assert(play2.data.mode === 'done' && play2.data.showReward === true, '领奖成功：切到完成态并弹奖励')
  assert(play2.data.rewardResult.coinsGained === 150 && play2.data.rewardResult.reward.ref === 'puzzleking', '弹层展示金币与专属称号')
  assert(decode(play2.data.board).indexOf('stroke="#FFD84D" stroke-width="6"') > 0, '完成态拼图板带金边')
  play2.onCloseReward()
  assert(play2.data.showReward === false, '收下奖励后弹层关闭')

  // 领奖失败：保持完成态，可点按钮重试
  let failComplete = true
  const originalRequest = requestMock.request
  requestMock.request = (opts) => {
    if (failComplete && opts && /\/puzzles\/\d+\/complete$/.test(opts.url || '')) {
      return Promise.reject(new Error('网络开小差了'))
    }
    return originalRequest(opts)
  }
  const play3 = loadPage('pages/puzzle-play/puzzle-play.js')
  play3.unitId = 3
  play3.applyPuzzle(puzzleData.puzzles[2])
  const rects3 = setupRects(play3, 3, 3)
  toasts.length = 0
  for (const p of play3.data.tray.map((t) => t.no)) {
    dragFromTray(play3, p, centerOf(rects3[p]))
  }
  await new Promise((r) => setTimeout(r, 0))
  assert(play3.data.solved === true && play3.data.claimFailed === true && play3.data.submitting === false, '领奖失败：保留完成态并标记可重试')
  assert(play3.data.mode === 'play' && play3.data.showReward === false, '领奖失败不切完成态、不弹空奖励')
  assert(toasts.some((t) => t.indexOf('网络开小差了') >= 0), '领奖失败给出错误提示')
  failComplete = false
  play3.onRetryClaim()
  await new Promise((r) => setTimeout(r, 0))
  assert(play3.data.mode === 'done' && play3.data.showReward === true && play3.data.claimFailed === false, '点「重新领取奖励」重试成功')

  // 未集齐章节：只展示进度与去闯关
  const pNotReady = loadPage('pages/puzzle-play/puzzle-play.js')
  pNotReady.unitId = 1
  pNotReady.applyPuzzle(puzzleData.puzzles[0])
  assert(pNotReady.data.mode === 'notReady' && pNotReady.data.slots.length === 0 && pNotReady.data.tray.length === 0, '未集齐章节：不进玩法，只展示进度')
  assert(pNotReady.data.remain === 9 && pNotReady.data.board.indexOf('data:image/svg+xml;base64,') === 0, '未集齐章节：展示还差几块与拼图预览')
  navLog.length = 0
  pNotReady.onGoChapter()
  assert(navLog.some((x) => x.url.indexOf('/pages/chapter/chapter?id=1') === 0), '未集齐：按钮带本章参数去章节页')

  // 已完成章节：直接看成品 + 已领取
  const pDone = loadPage('pages/puzzle-play/puzzle-play.js')
  pDone.unitId = 2
  pDone.applyPuzzle(puzzleData.puzzles[1])
  assert(pDone.data.mode === 'done' && pDone.data.reward.claimed === true, '已完成章节：直接进入完成态且奖励已领取')
  assert(decode(pDone.data.board).indexOf('stroke="#FFD84D" stroke-width="6"') > 0, '已完成章节：展示拼好的金边成品')

  // 已完成章节：点「再拼一次」重新打乱再拼，拼对只提示完成、不再发奖
  const pReplay = loadPage('pages/puzzle-play/puzzle-play.js')
  pReplay.unitId = 2
  pReplay.applyPuzzle(puzzleData.puzzles[1])
  requestLog.length = 0
  toasts.length = 0
  pReplay.onReplay()
  assert(pReplay.data.mode === 'play' && pReplay.data.replaying === true, '已完成拼图点「再拼一次」重新进入拼图模式')
  assert(pReplay.data.slots.length === 12 && pReplay.data.slots.every((s) => s.piece === -1), '重玩：12 个格子全部清空重新开始')
  assert(pReplay.data.tray.length === 12 && new Set(pReplay.data.tray.map((t) => t.no)).size === 12, '重玩：12 块碎片重新打乱放回托盘')
  assert(pReplay.data.placedCount === 0 && pReplay.data.showReward === false && pReplay.data.board === '', '重玩：放置计数清零、不弹领奖层')
  const rectsReplay = setupRects(pReplay, 4, 3)
  for (const no of pReplay.data.tray.map((t) => t.no)) {
    dragFromTray(pReplay, no, centerOf(rectsReplay[no]))
  }
  await new Promise((r) => setTimeout(r, 0))
  assert(pReplay.data.mode === 'done' && pReplay.data.replaying === false, '重玩全部拼对后回到完成态')
  assert(requestLog.length === 0 && pReplay.data.showReward === false, '重玩拼对不调用领奖接口、不弹领奖层')
  assert(toasts.some((t) => t === '拼图完成！'), '重玩全部拼对同样给出完成提示')
  assert(decode(pReplay.data.board).indexOf('stroke="#FFD84D" stroke-width="6"') > 0, '重玩完成后仍展示金边成品')
  assert(pReplay.data.slots.every((s) => s.piece === s.no) && pReplay.data.tray.length === 0, '重玩完成后碎片全部归位、托盘为空')
  pReplay.onReplay()
  assert(pReplay.data.mode === 'play' && pReplay.data.replaying === true && pReplay.data.slots.every((s) => s.piece === -1), '完成页可反复点「再拼一次」')

  // 从格子拖起：源碎片留在格子里只标记 dragging（节点不卸载），多指 / 隐藏 / 节流 / 滚动换算
  const play4 = loadPage('pages/puzzle-play/puzzle-play.js')
  play4.unitId = 3
  play4.applyPuzzle(puzzleData.puzzles[2])
  const rects4 = setupRects(play4, 3, 3)
  const n4 = play4.data.tray[0].no
  dragFromTray(play4, n4, centerOf(rects4[n4]))
  assert(play4.data.slots[n4].piece === n4 && play4.data.slots[n4].dragging === false, '放好的格子默认不在拖拽中')
  play4.onPieceTouchStart({
    currentTarget: { dataset: { from: 'slot', slotIndex: n4 } },
    touches: [{ clientX: 34, clientY: 440 }],
  })
  assert(
    play4.data.slots[n4].piece === n4 && play4.data.slots[n4].dragging === true,
    '从格子拖起：原碎片仍留在格子里只标记 dragging，节点不卸载'
  )
  assert(play4.data.placedCount === 0 && play4.data.drag.active === true, '拖起格子碎片时已放置数不含拖拽中的那块')
  const other4 = play4.data.tray.find((t) => !t.dragging).no
  play4.onPieceTouchStart({
    currentTarget: { dataset: { no: other4, from: 'tray' } },
    touches: [{ clientX: 34, clientY: 440 }],
  })
  assert(
    play4.data.drag.no === n4 && play4.data.tray.every((t) => t.no !== other4 || !t.dragging),
    '拖拽进行中忽略第二根手指，不会把两块状态搅乱'
  )
  play4.onPieceTouchCancel()
  assert(
    play4.data.slots[n4].piece === n4 &&
      play4.data.slots[n4].dragging === false &&
      play4.data.placedCount === 1 &&
      play4.data.drag.active === false,
    '取消拖拽：格子里的碎片恢复原位、计数还原'
  )

  // 拖到一半页面被切走（onHide）：自动把碎片放回原处，不留浮层
  const hideNo = play4.data.tray.find((t) => !t.dragging).no
  const hideLeft = play4.data.trayLeft
  play4.onPieceTouchStart({
    currentTarget: { dataset: { no: hideNo, from: 'tray' } },
    touches: [{ clientX: 34, clientY: 440 }],
  })
  assert(play4.data.trayLeft === hideLeft - 1 && play4.data.drag.active === true, '按住托盘碎片准备拖动')
  play4.onHide()
  assert(
    play4.data.trayLeft === hideLeft &&
      play4.data.tray.every((t) => !t.dragging) &&
      play4.data.drag.active === false,
    '拖到一半被切走：松手态自动还原，碎片不会卡在拖拽层里'
  )

  // 拖动节流：16ms 内的连续 move 先合并，过后补上最新位置
  const thNo = play4.data.tray.find((t) => !t.dragging).no
  play4.onPieceTouchStart({
    currentTarget: { dataset: { no: thNo, from: 'tray' } },
    touches: [{ clientX: 34, clientY: 440 }],
  })
  play4._dragMoveAt = Date.now()
  const beforeX = play4.data.drag.x
  play4.onPieceTouchMove({ touches: [{ clientX: 200, clientY: 300 }] })
  assert(play4.data.drag.x === beforeX, '16ms 窗口内的连续 touchmove 合并，不立刻重复 setData')
  await new Promise((r) => setTimeout(r, 45))
  assert(
    Math.abs(play4.data.drag.x - (200 - play4.data.drag.w / 2)) < 0.001 &&
      Math.abs(play4.data.drag.y - (300 - play4.data.drag.h / 2)) < 0.001,
    '节流窗口结束后补上最新的拖动位置'
  )
  play4.onPieceTouchCancel()

  // 页面滚动后不用重测：按 scrollTop 差换算格子命中
  const rects4b = setupRects(play4, 3, 3)
  const c0 = centerOf(rects4b[0])
  play4._scrollTop = 80
  assert(play4.slotAt(c0.x, c0.y - 80) === 0, '页面滚动后按滚动差把量好的格子位置换算到新视口')
  assert(play4.slotAt(c0.x, c0.y) !== 0, '滚动后的旧坐标不再命中原来的格子')
  play4._scrollTop = 0

  // 还没量到格子位置就极快松手：先挂起松手点，量到后自动落位（碎片不会消失）
  const savedQuery = wx.createSelectorQuery
  const qRects = []
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const left = 20 + c * 70
      const top = 100 + r * 70
      qRects.push({ left: left, top: top, right: left + 68, bottom: top + 68, width: 68, height: 68 })
    }
  }
  const qTray = { left: 20, top: 420, right: 320, bottom: 540 }
  wx.createSelectorQuery = () => {
    const q = {
      in: () => q,
      selectAll: () => q,
      select: () => q,
      selectViewport: () => q,
      boundingClientRect: () => q,
      scrollOffset: () => q,
      exec: (cb) => setTimeout(() => cb([qRects, qTray, qRects[0], { scrollTop: 0 }]), 10),
    }
    return q
  }
  const playQuick = loadPage('pages/puzzle-play/puzzle-play.js')
  playQuick.unitId = 3
  playQuick.applyPuzzle(puzzleData.puzzles[2])
  const qNo = playQuick.data.tray[0].no
  playQuick.onPieceTouchStart({
    currentTarget: { dataset: { no: qNo, from: 'tray' } },
    touches: [{ clientX: 34, clientY: 440 }],
  })
  assert(
    playQuick.data.drag.active === true && playQuick.data.drag.w > 0 && playQuick.data.trayLeft === 8,
    '尺寸还没量到也能立刻拖起（先用估算尺寸，不卡住不丢碎片）'
  )
  playQuick.onPieceTouchEnd({
    changedTouches: [{ clientX: centerOf(qRects[qNo]).x, clientY: centerOf(qRects[qNo]).y }],
  })
  await new Promise((r) => setTimeout(r, 45))
  assert(
    playQuick.data.slots[qNo].piece === qNo &&
      playQuick.data.tray.every((t) => t.no !== qNo) &&
      playQuick.data.drag.active === false,
    '极快松手：等量到格子位置后自动落位，碎片不会悬空消失'
  )
  wx.createSelectorQuery = savedQuery
  if (savedQuery === undefined) delete wx.createSelectorQuery

  // 玩法页接线
  const ppWxml = fs.readFileSync(path.join(ROOT, 'pages/puzzle-play/puzzle-play.wxml'), 'utf8')
  const ppJs = fs.readFileSync(path.join(ROOT, 'pages/puzzle-play/puzzle-play.js'), 'utf8')
  const ppWxss = fs.readFileSync(path.join(ROOT, 'pages/puzzle-play/puzzle-play.wxss'), 'utf8').replace(/\r\n/g, '\n')
  assert(
    ppWxml.indexOf('onPieceTouchStart') > 0 &&
      ppWxml.indexOf('onPieceTouchMove') > 0 &&
      ppWxml.indexOf('onPieceTouchEnd') > 0 &&
      ppWxml.indexOf('onPieceTouchCancel') > 0,
    '玩法页模板绑定拖拽 touchstart / touchmove / touchend / touchcancel'
  )
  assert(ppWxml.indexOf('pp-drag') > 0 && ppWxml.indexOf('drag.active') > 0, '玩法页有跟随手指的拖拽块')
  assert(ppWxml.indexOf('{{ruleTip}}') > 0 && ppJs.indexOf('ruleTip') > 0 && ppWxml.indexOf('perLevel') === -1, '玩法页碎片规则提示由后端字段算出的 ruleTip 下发')
  assert(
    ppWxml.indexOf('pp-drag-move') > 0 && ppWxml.indexOf('is-dragging') > 0 && ppWxml.indexOf('trayLeft') > 0,
    '拖拽层拆成「外层位移 + 内层背景图」，源碎片用 dragging 标记保留节点'
  )
  assert(
    ppWxss.indexOf('.pp-drag-move') > 0 &&
      ppWxss.indexOf('.pp-slot.is-dragging .pp-tile') > 0 &&
      ppWxss.indexOf('.pp-chip.is-dragging .pp-chip-art') > 0,
    '拖动中的源碎片只透明不卸载，位移层走合成动画'
  )
  assert(ppWxml.indexOf('onTrayTap') === -1 && ppWxml.indexOf('onSlotTap') === -1, '旧的「点选碎片 → 点槽位」事件已移除')
  assert(ppWxml.indexOf('wrongNo') === -1 && ppWxml.indexOf('selected') === -1, '模板里不再有对错闪烁 / 选中态')
  assert(ppWxss.indexOf('.pp-slot.aim') === -1 && ppWxss.indexOf('.pp-slot.wrong') === -1 && ppWxss.indexOf('.pp-chip.on') === -1, '样式里不再有提示对错的类')
  assert(/wx\.showToast\(\{\s*title:\s*'拼图完成！'/.test(ppJs) && ppJs.indexOf('不属于这里') === -1 && ppJs.indexOf('拼对啦') === -1, 'JS 里只有全部拼对后才弹完成提示，没有逐块对错提示')
  assert(ppJs.indexOf("url: '/puzzles/' + this.data.unitId + '/complete'") > 0 && ppJs.indexOf("method: 'POST'") > 0, '玩法页领取奖励走后端校验接口')
  assert(ppWxml.indexOf('showReward') > 0 && ppWxml.indexOf('rewardResult') > 0, '玩法页有领奖弹层')
  assert(ppWxml.indexOf('bindtap="onReplay"') > 0 && ppWxml.indexOf('再拼一次') > 0, '完成页有「再拼一次」按钮')
  assert(ppWxml.indexOf('replaying') > 0 && ppJs.indexOf('onReplay()') > 0 && ppJs.indexOf('finishReplay()') > 0, '玩法页区分重玩模式，拼对后不重复领奖')

  // 拖动落点：页面滚动后 / 手指略偏出格子边沿时的换算与吸附
  const rr0 = play._slotRects[0]
  const rcx = (rr0.left + rr0.right) / 2
  assert(play.slotAt(rcx, rr0.top - 8) === 0, '手指略偏出格子上沿 8px 仍吸附放进该格（不会“放不上去”）')
  assert(play.slotAt(rcx, rr0.top - 30) === -1, '离格子太远仍判为未命中，不会乱放')

  // 拖动时锁页面滚动 + 关闭下拉刷新：避免界面跟着动 / 下拉重载清空所有碎片
  const ppJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'pages/puzzle-play/puzzle-play.json'), 'utf8'))
  assert(ppJson.enablePullDownRefresh === false, '玩法页关闭下拉刷新，避免拖动时下拉重载清空拼图')
  assert(
    ppWxml.indexOf('<page-meta') >= 0 &&
      ppWxml.indexOf("drag.active ? 'overflow: hidden;' : ''") > 0 &&
      ppWxml.indexOf('pp-locked') > 0,
    '拖动中通过 page-meta 锁页面滚动，并给托盘加锁定类'
  )
  assert(
    ppWxss.indexOf('touch-action: none') > 0 &&
      ppWxss.indexOf('.pp-tray.pp-locked') > 0 &&
      ppWxss.indexOf('.pp-tile,\n.pp-chip-art,\n.pp-hole') > 0,
    '拼图格/碎片禁用触摸手势滚动，拖动中托盘内部不滚动'
  )
  const slotsBeforePull = JSON.stringify(play.data.slots)
  const trayBeforePull = JSON.stringify(play.data.tray)
  const reqBeforePull = requestLog.length
  navLog.length = 0
  play.onPullDownRefresh()
  assert(
    play.data.mode === 'play' &&
      JSON.stringify(play.data.slots) === slotsBeforePull &&
      JSON.stringify(play.data.tray) === trayBeforePull &&
      requestLog.length === reqBeforePull,
    '拼图进行中即使触发下拉刷新也不会重载清空已放好的碎片'
  )
  assert(navLog.some((x) => x.type === 'stopPullDown') && play.data.drag.active === false, '进行中下拉刷新立即停止且不打断拖拽态')
  const reqBeforeReload = requestLog.length
  play.loadPuzzle()
  assert(
    requestLog.length === reqBeforeReload &&
      play.data.mode === 'play' &&
      JSON.stringify(play.data.slots) === slotsBeforePull &&
      JSON.stringify(play.data.tray) === trayBeforePull,
    '玩法进行中任何来源的 loadPuzzle 都不会重载清空棋盘'
  )

  /* ========== [7] 页面注册 ========== */
/* ========== [7] 页面注册 ========== */
  console.log('\n[7] 页面注册与四件套')
  const appJson = fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8')
  assert(appJson.indexOf('pages/puzzle/puzzle') > 0 && appJson.indexOf('pages/puzzle-play/puzzle-play') > 0, 'app.json 已注册拼图页与拼图玩法页')
  ;['puzzle', 'puzzle-play'].forEach((name) => {
    ;['js', 'json', 'wxml', 'wxss'].forEach((ext) => {
      assert(fs.existsSync(path.join(ROOT, 'pages/' + name + '/' + name + '.' + ext)), name + '.' + ext + ' 存在')
    })
  })

  console.log('\n' + (failed === 0 ? '全部通过' : failed + ' 项失败'))
  process.exit(failed ? 1 : 0)
})().catch((err) => {
  console.error('拼图玩法测试抛错：', err)
  process.exit(1)
})
