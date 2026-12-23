/**
 * 拼图功能自检（Node 端冒烟）：
 *   1) puzzle-art：3 套专属插画 + 任意 cols×rows 的拼图板（按碎片编号露出/蒙雾带锁/集齐金边）
 *   2) 拼图总页 apply：进度徽章 / 奖励条 / 按钮（去闯关 or 开始拼图 or 查看拼图）
 *   3) 章节页拼图进度卡：未集齐 / 待拼 / 已完成三种文案
 *   4) 「我的」页入口文案与跳转
 *   5) 结算页首次通关碎片提示（只认 puzzle_earned）
 *   6) 拼图玩法页：碎片打乱、点选→放槽位、放错不固定、全放对自动领奖、未集齐/已完成两态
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
  stopPullDownRefresh: () => {},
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
    Object.assign(this.data, patch)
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

result.applySummary(reward({ puzzle_earned: false, puzzle_pieces: 0, puzzle_piece_nos: [] }), [], true, 0)
assert(result.data.hasPuzzle === false && result.data.puzzleNote === '', '重复通关 / 没发碎片：整块隐藏且无残留文案')

result.applySummary(reward({ puzzle_earned: undefined, puzzle_pieces: undefined }), [], true, 0)
assert(result.data.hasPuzzle === false, '老接口没有拼图字段：整块隐藏')

navLog.length = 0
result.data.puzzleUnitId = 1
result.onGoPuzzle()
assert(navLog.some((x) => x.url === '/pages/puzzle/puzzle?unit_id=1'), '结算页「去拼图」带本章 id')

const rWxml = fs.readFileSync(path.join(ROOT, 'pages/result/result.wxml'), 'utf8')
assert(rWxml.indexOf('puzzle-gain') > 0 && rWxml.indexOf('puzzlePieces') > 0 && rWxml.indexOf('onGoPuzzle') > 0, '结算页有「+N 拼图碎片」提示与入口')
assert(rWxml.indexOf('wx:if="{{hasPuzzle}}"') > 0, '碎片提示仅在本次发碎片时显示')

/* ========== [6] 拼图玩法页 ========== */
console.log('\n[6] 拼图玩法页：碎片打乱、点选放置、全放对领奖')
const play = loadPage('pages/puzzle-play/puzzle-play.js')
play.unitId = 3
play.applyPuzzle(puzzleData.puzzles[2])

assert(play.data.mode === 'play', '碎片集齐的章节进入玩拼模式')
assert(play.data.tiles.length === 9 && play.data.tray.length === 9, '3×3 = 9 个槽位 / 9 块托盘碎片')
assert(play.data.tiles.every((t, i) => t.no === i && t.placed === false), '槽位按 0..8 顺序排列且都为空')
const trayNos = play.data.tray.map((t) => t.no).sort((a, b) => a - b)
assert(trayNos.join() === allPieces(9).join(), '托盘是 0..8 的完整排列（不多不少）')
assert(play.data.bgW === '300% 300%' && play.data.slotW === 100 / 3 + '%', '背景裁切参数按 cols×rows 计算')
assert(play.data.artUri.indexOf('data:image/svg+xml;base64,') === 0, '整幅插画只下发一份 data URI（拼块用背景裁切复用）')
assert(play.data.rewardText === '+150 金币 + 专属称号「拼图大师」', '玩法页展示完成奖励')

// 先点槽位（未选碎片）→ 提示先选
toasts.length = 0
play.onSlotTap({ currentTarget: { dataset: { no: 0 } } })
assert(toasts.some((t) => t.indexOf('先') >= 0) && play.data.placedCount === 0, '没选碎片就点槽位：只提示，不放置')

// 选一块碎片
const pick = play.data.tray[0].no
play.onTrayTap({ currentTarget: { dataset: { no: pick } } })
assert(play.data.selected === pick, '点托盘碎片：选中')
const wrong = (pick + 1) % 9
toasts.length = 0
play.onSlotTap({ currentTarget: { dataset: { no: wrong } } })
assert(play.data.placedCount === 0 && play.data.wrongNo === wrong, '放错槽位：不固定，闪红提示')
assert(toasts.some((t) => t.indexOf('不属于这里') >= 0), '放错槽位：文案提示')
assert(play.data.selected === pick && play.data.tray.length === 9, '放错后仍保持选中、碎片还在托盘里')

// 放到正确槽位
toasts.length = 0
play.onSlotTap({ currentTarget: { dataset: { no: pick } } })
assert(play.data.tiles[pick].placed === true && play.data.placedCount === 1, '放对槽位：固定住')
assert(play.data.tray.length === 8 && play.data.tray.every((t) => t.no !== pick), '放对后碎片从托盘移除')
assert(play.data.selected === -1, '放对后清空选中态')
assert(toasts.some((t) => t.indexOf('拼对') >= 0), '放对：给一句反馈')

// 已经放好的槽位再点：提示
toasts.length = 0
play.onSlotTap({ currentTarget: { dataset: { no: pick } } })
assert(toasts.some((t) => t.indexOf('已经拼好') >= 0) && play.data.placedCount === 1, '已固定的槽位再点只提示')

// 把剩下 8 块依次放对 → 自动调领奖接口
requestLog.length = 0
;(async () => {
  for (const p of play.data.tray.slice()) {
    play.onTrayTap({ currentTarget: { dataset: { no: p.no } } })
    play.onSlotTap({ currentTarget: { dataset: { no: p.no } } })
  }
  await new Promise((r) => setTimeout(r, 0))
  assert(play.data.placedCount === 9 && play.data.tray.length === 0, '9 块全部放对，托盘清空')
  const post = requestLog.find((r) => r.method === 'POST' && r.url === '/puzzles/3/complete')
  assert(!!post, '全部拼好后自动调用 POST /puzzles/3/complete 领奖')
  assert(play.data.mode === 'done' && play.data.showReward === true, '领奖成功：切到完成态并弹奖励')
  assert(play.data.rewardResult.coinsGained === 150 && play.data.rewardResult.reward.ref === 'puzzleking', '弹层展示金币与专属称号')
  assert(decode(play.data.board).indexOf('stroke="#FFD84D" stroke-width="6"') > 0, '完成态拼图板带金边')
  play.onCloseReward()
  assert(play.data.showReward === false, '收下奖励后弹层关闭')

  // 未集齐章节：只展示进度与去闯关
  const pNotReady = loadPage('pages/puzzle-play/puzzle-play.js')
  pNotReady.unitId = 1
  pNotReady.applyPuzzle(puzzleData.puzzles[0])
  assert(pNotReady.data.mode === 'notReady' && pNotReady.data.tiles.length === 0 && pNotReady.data.tray.length === 0, '未集齐章节：不进玩法，只展示进度')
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

  // 玩法页接线
  const ppWxml = fs.readFileSync(path.join(ROOT, 'pages/puzzle-play/puzzle-play.wxml'), 'utf8')
  const ppJs = fs.readFileSync(path.join(ROOT, 'pages/puzzle-play/puzzle-play.js'), 'utf8')
  assert(ppWxml.indexOf('onTrayTap') > 0 && ppWxml.indexOf('onSlotTap') > 0, '玩法页模板绑定选碎片 / 放槽位事件')
  assert(ppJs.indexOf("url: '/puzzles/' + this.data.unitId + '/complete'") > 0 && ppJs.indexOf("method: 'POST'") > 0, '玩法页领取奖励走后端校验接口')
  assert(ppWxml.indexOf('showReward') > 0 && ppWxml.indexOf('rewardResult') > 0, '玩法页有领奖弹层')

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
