/**
 * 拼图功能自检（Node 端冒烟）：
 *   1) puzzle-art：3 套专属插画 + 拼图板切分（列数=关卡数、未解锁蒙雾带锁、集齐加金边）
 *   2) 拼图页 apply：进度徽章 / 底部文案 / 按钮 / 定位到本章
 *   3) 章节页拼图进度卡：按本章 id 挑出专属拼图，三种进度文案
 *   4) 「我的」页拼图入口文案与跳转
 *   5) 结算页首次通关碎片提示（只认 puzzle_earned）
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
assert(new Set(styles.map((s, i) => decode(art.artUri(s)))).size === 3, 'artUri 能编成可用的 data URI')

// 4 列拼图，前 2 列解锁
const board = decode(art.boardUri('snake', 4, [true, true, false, false], false))
assert(board.indexOf('<svg') === 0 && isAscii(board), '拼图板 SVG 纯 ASCII')
assert(count(board, '<clipPath id="pa-cp') === 8, '4 列 × 2 行 = 8 块裁剪路径')
assert(count(board, 'url(#pa-cp') === 8, '每块拼图各被裁剪路径引用 1 次')
assert(count(board, 'stroke="#7E98B2"') === 4, '未解锁的 2 列（4 块）各挂一把小锁')
assert(count(board, 'url(#pa-frost)') === 4, '未解锁的 4 块盖薄雾')
assert(count(board, 'xlink:href="#art"') === 8, '8 块都引用同一份 #art 本体（不重复存插画）')
assert(board.indexOf('xlink:href="#art" opacity=".16"') > 0, '未解锁块里的插画只剩淡影')
assert(board.indexOf('stroke="#FFD84D" stroke-width="6"') === -1, '未集齐时没有金边')

// 全部解锁：没有锁与薄雾
const open = decode(art.boardUri('ocean', 3, [true, true, true], false))
assert(count(open, 'stroke="#7E98B2"') === 0 && count(open, 'url(#pa-frost)') === 0, '全部解锁后不再有锁和薄雾')
assert(count(open, '<clipPath id="pa-cp') === 6, '3 列 × 2 行 = 6 块')

// 集齐：加金边与四角星
const done = decode(art.boardUri('strings', 4, [true, true, true, true], true))
assert(done.indexOf('stroke="#FFD84D"') > 0 && done.indexOf('fill="#FFE066"') > 0, '集齐后加金边与四角星')

// 传数字也能表达「已解锁前 n 列」
const numCols = decode(art.boardUri('snake', 4, 2, false))
assert(count(numCols, 'stroke="#7E98B2"') === 4, 'unlockedCols 传数字 2 等价于解锁前 2 列')

// 不同主题 / 不同列数画出来不一样；异常入参兜底成 1 列
assert(decode(art.boardUri('snake', 4, [true, true, false, false], false)) !== decode(art.boardUri('strings', 4, [true, true, false, false], false)), '不同章节的拼图板插画不同')
assert(decode(art.boardUri('snake', 4, [true, true, false, false], false)) !== decode(art.boardUri('snake', 3, [true, true, false], false)), '列数不同切法不同')
assert(count(decode(art.boardUri('snake', 0, [], false)), '<clipPath id="pa-cp') === 2, '列数非法时至少 1 列 2 块')

/* ========== [2] 拼图页 apply ========== */
console.log('\n[2] 拼图页：进度、文案与跳转')
global.wx = {
  getStorageSync: () => '',
  setStorageSync: () => {},
  removeStorageSync: () => {},
  showToast: () => {},
  setNavigationBarColor: () => {},
  setBackgroundColor: () => {},
  stopPullDownRefresh: () => {},
  navigateTo: () => {},
  redirectTo: () => {},
  reLaunch: () => {},
  pageScrollTo: () => {},
  login: (o) => o.success && o.success({ code: 'mock' }),
  request: (o) => o.success && o.success({ statusCode: 200, data: {} }),
}
function mockModule(rel, exports) {
  const file = require.resolve(path.join(ROOT, rel))
  require.cache[file] = { id: file, filename: file, loaded: true, exports: exports }
}
const requestMock = { request: () => Promise.resolve({}), clearToken: () => {} }
mockModule('utils/request.js', requestMock)
mockModule('utils/auth.js', { ensureLogin: () => Promise.resolve(), getCachedUser: () => null })
mockModule('utils/skin.js', { apply: () => ({}), getSkin: () => ({ id: 'classic' }), fromStats: () => null })

let captured = null
global.Page = (o) => { captured = o }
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

function puzzleFixture() {
  const mk = (ids, doneCount) =>
    ids.map((id, i) => ({ id: id, title: '关卡 ' + id, no: i + 1, completed: i < doneCount, pieces: 2 }))
  return {
    total: 3,
    completed: 1,
    total_pieces: 22,
    collected_pieces: 14,
    percent: 64,
    puzzles: [
      {
        unit_id: 1, title: 'CH1-Python基础', order: 1, style: 'snake', color: '#58CC02',
        piece_count: 8, collected_count: 4, percent: 50, complete: false,
        levels: mk([1, 2, 3, 4], 2), next_level: { id: 3, title: '第 3 关', no: 3 },
      },
      {
        unit_id: 2, title: 'CH2-Python序列之列表', order: 2, style: 'ocean', color: '#1CB0F6',
        piece_count: 6, collected_count: 6, percent: 100, complete: true,
        levels: mk([5, 6, 7], 3), next_level: null,
      },
      {
        unit_id: 4, title: 'CH4-Python控制结构与字符串', order: 3, style: 'strings', color: '#CE82FF',
        piece_count: 8, collected_count: 4, percent: 50, complete: false,
        levels: mk([8, 9, 10, 11], 2), next_level: { id: 10, title: '第 3 关', no: 3 },
      },
    ],
  }
}

const pz = loadPage('pages/puzzle/puzzle.js')
pz.setData = function (patch, cb) {
  Object.assign(this.data, patch)
  if (typeof cb === 'function') cb()
}
let scrolled = null
wx.pageScrollTo = (o) => { scrolled = o }
pz.focusId = 2
pz.apply(puzzleFixture())
let d = pz.data

assert(d.loading === false && d.error === '', '加载完成且无报错')
assert(d.total === 3 && d.completed === 1, '总览：3 章 / 已拼好 1 幅')
assert(d.totalPieces === 22 && d.collectedPieces === 14 && d.percent === 64, '总览：碎片 14/22、总进度 64%')
assert(d.puzzles.length === 3, '3 个章节各一张拼图卡')

const p1 = d.puzzles[0]
assert(p1.unlockedCols.join() === 'true,true,false,false', '第 1 章：前 2 列已解锁')
assert(p1.board.indexOf('data:image/svg+xml;base64,') === 0, '第 1 章拼图板下发 data URI')
assert(count(decode(p1.board), 'stroke="#7E98B2"') === 4, '第 1 章：未解锁的 2 列带锁')
assert(p1.badgeText === '50%' && p1.badgeStyle.indexOf('#58CC02') > 0, '未集齐徽章显示百分比并上章节主色')
assert(p1.footText === '还差 4 块碎片', '底部提示还差几块')
assert(p1.btnText === '去第 3 关', '按钮指向下一关')
assert(p1.btnStyle.indexOf('background:#58CC02') === 0, '未集齐按钮用章节主色')
assert(p1.focused === false, '非定位章节不标记 focused')

const p2 = d.puzzles[1]
assert(p2.complete === true && p2.badgeText === '✓ 已拼好' && p2.badgeStyle === '', '集齐章节：徽章换「已拼好」且不再铺主色')
assert(p2.footText === '已集齐全部 6 块碎片', '集齐章节：文案说明全部集齐')
assert(p2.btnText === '回本章复习' && p2.btnStyle.indexOf('--sk-primary-soft') > 0, '集齐章节：按钮变柔和样式 + 复习')
assert(count(decode(p2.board), 'stroke="#FFD84D"') === 1, '集齐章节：拼图板加金边')
assert(p2.focused === true, '带 unit_id 进入时标出本章')
assert(scrolled && scrolled.selector === '#pz-2', '带 unit_id 进入时自动滚到本章卡片')
assert(d.puzzles[2].style === 'strings' && decode(d.puzzles[2].board) !== decode(p1.board), '第 3 章用另一套专属插画')

// 颜色/风格缺省兜底
pz.focusId = 0
pz.apply({
  total: 1, completed: 0, total_pieces: 4, collected_pieces: 0, percent: 0,
  puzzles: [{ unit_id: 9, title: '缺省章节', piece_count: 4, collected_count: 0, percent: 0, complete: false, levels: [], next_level: null }],
})
const fallback = pz.data.puzzles[0]
assert(fallback.style === 'snake' && fallback.color === '#58CC02', '缺 style/color 时兜底到 snake 主色')
assert(fallback.btnText === '去闯关', '没下一关也没集齐时按钮写「去闯关」')
assert(fallback.unlockedCols.length === 0, '空关卡列表不报错')

// 跳转
let nav = null
wx.navigateTo = (o) => { nav = o.url }
pz.onGoChapter({ currentTarget: { dataset: { id: 2, title: 'CH2-Python序列之列表', color: '#1CB0F6' } } })
assert(nav === '/pages/chapter/chapter?id=2&title=' + encodeURIComponent('CH2-Python序列之列表') + '&color=' + encodeURIComponent('#1CB0F6'), '点「去第 N 关」带参数进章节页')
let relaunch = null
wx.reLaunch = (o) => { relaunch = o.url }
pz.onGoBackHome()
assert(relaunch === '/pages/index/index', '回首页按钮 reLaunch 到首页')

/* ========== [3] 章节页拼图进度卡 ========== */
console.log('\n[3] 章节页：本章拼图进度卡')
const chPage = loadPage('pages/chapter/chapter.js')
chPage.unitId = 1
chPage.unitColor = '#58CC02'
chPage.unitTitle = 'CH1-Python基础'
chPage.puzzles = puzzleFixture()
const unit1 = {
  id: 1, title: 'CH1-Python基础',
  levels: [{ id: 1, title: '行与缩进' }, { id: 2, title: '标识符与保留字' }, { id: 3, title: '注释' }, { id: 4, title: '输入输出' }],
}
chPage.applyData(unit1, [{ id: 1, title: '行与缩进' }, { id: 2, title: '标识符与保留字' }, { id: 3, title: '注释' }, { id: 4, title: '输入输出' }], [
  { is_completed: true, stars: 3, best_score: 100, attempts: 1 },
  { is_completed: true, stars: 2, best_score: 80, attempts: 1 },
  { is_completed: false, stars: 0, best_score: 0, attempts: 0 },
  { is_completed: false, stars: 0, best_score: 0, attempts: 0 },
])
d = chPage.data
assert(d.puzzle && d.puzzle.unit_id === 1, '按本章 id 挑出专属拼图（不是别的章节）')
assert(d.puzzle.piece_count === 8 && d.puzzle.collected_count === 4 && d.puzzle.remain === 4, '拼图进度 4/8，还差 4 块')
assert(d.puzzle.footText === '已完成 4/8 块 · 还差 4 块', '进行中：文案写清已完成与还差')

chPage.unitId = 2
chPage.unitColor = '#1CB0F6'
chPage.unitTitle = 'CH2-Python序列之列表'
chPage.applyData({ id: 2, title: 'CH2-Python序列之列表', levels: [{ id: 5, title: 'x' }] }, [{ id: 5, title: 'x' }], [{ is_completed: true, stars: 3, best_score: 90, attempts: 1 }])
assert(chPage.data.puzzle.complete === true && chPage.data.puzzle.remain === 0, '集齐章节：complete 且还差 0 块')
assert(chPage.data.puzzle.footText === '已集齐全部碎片，完整插画已解锁', '集齐章节：文案提示插画已解锁')

chPage.unitId = 7
chPage.unitColor = '#FF9600'
chPage.unitTitle = '未配拼图的章节'
chPage.applyData({ id: 7, title: '未配拼图的章节', levels: [{ id: 99, title: 'x' }] }, [{ id: 99, title: 'x' }], [{}])
assert(chPage.data.puzzle === null, '没有对应拼图的章节不显示拼图卡')

let chNav = null
wx.navigateTo = (o) => { chNav = o.url }
wx.redirectTo = (o) => { chNav = o.url }
chPage.unitId = 1
chPage.onGoPuzzle()
assert(chNav === '/pages/puzzle/puzzle?unit_id=1', '章节页「去拼图」带上本章 id')

const cWxml = fs.readFileSync(path.join(ROOT, 'pages/chapter/chapter.wxml'), 'utf8')
const cJs = fs.readFileSync(path.join(ROOT, 'pages/chapter/chapter.js'), 'utf8')
assert(cJs.indexOf("url: '/puzzles'") > 0, '章节页会拉 /puzzles（失败不影响章节内容）')
assert(cWxml.indexOf('cp-card') > 0 && cWxml.indexOf('本章专属拼图') > 0 && cWxml.indexOf('puzzle.collected_count') > 0 && cWxml.indexOf('puzzle.piece_count') > 0, '章节页拼图卡展示 x/y 块')
assert(cWxml.indexOf('puzzle.footText') > 0 && cWxml.indexOf('onGoPuzzle') > 0, '拼图卡带进度文案与跳转')

/* ========== [4] 「我的」页拼图入口 ========== */
console.log('\n[4] 「我的」页：拼图入口')
const profile = loadPage('pages/profile/profile.js')
profile.data = { puzzleSub: '完成章节关卡，收集专属拼图碎片' }
profile.setData = function (patch) { Object.assign(this.data, patch) }
profile.applyPuzzleSummary({ total: 3, completed: 1, total_pieces: 22, collected_pieces: 14, percent: 64 })
assert(profile.data.puzzleSub === '已集齐 14/22 块碎片 · 1/3 幅已拼好', '入口副标题：已集齐碎片 + 已拼好幅数')
profile.applyPuzzleSummary({})
assert(profile.data.puzzleSub === '完成章节关卡，收集专属拼图碎片', '空数据 / 老接口时保留默认文案')
let pfNav = null
wx.navigateTo = (o) => { pfNav = o.url }
profile.onGoPuzzle()
assert(pfNav === '/pages/puzzle/puzzle', '「去拼图」跳拼图页')

const pJs = fs.readFileSync(path.join(ROOT, 'pages/profile/profile.js'), 'utf8')
const pWxml = fs.readFileSync(path.join(ROOT, 'pages/profile/profile.wxml'), 'utf8')
assert(pJs.indexOf("url: '/puzzles'") > 0 && pJs.indexOf('.catch(() => null)') > 0, '我的页拉 /puzzles，失败不拖垮整页')
assert(pWxml.indexOf('pze-card') > 0 && pWxml.indexOf('章节拼图') > 0 && pWxml.indexOf('puzzleSub') > 0 && pWxml.indexOf('onGoPuzzle') > 0, '我的页有拼图入口卡')

/* ========== [5] 结算页碎片提示 ========== */
console.log('\n[5] 结算页：首次通关拼图碎片提示')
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
    puzzle_earned: true, puzzle_pieces: 2, puzzle_title: 'CH1-Python基础', puzzle_unit_id: 1,
    puzzle_collected: 6, puzzle_total: 8, puzzle_complete: false,
  }, patch)
}
result.applySummary(reward({}), [], true, 0)
assert(result.data.hasPuzzle === true, '首次通关：显示拼图碎片条')
assert(result.data.puzzlePieces === 2, '本次 +2 块碎片')
assert(result.data.puzzleUnitId === 1, '带上本章 id 供「去拼图」定位')
assert(result.data.puzzleNote === 'CH1-Python基础 · 已收集 6/8 块碎片', '文案写清章节与累计进度')

result.applySummary(reward({ puzzle_complete: true, puzzle_collected: 8, puzzle_total: 8 }), [], true, 0)
assert(result.data.puzzleNote.indexOf('拼图已集齐') > 0, '集齐章节：提示去看完整插画')

result.applySummary(reward({ puzzle_earned: false, puzzle_pieces: 0 }), [], true, 0)
assert(result.data.hasPuzzle === false && result.data.puzzleNote === '', '重复通关 / 没发碎片：整块隐藏且无残留文案')

result.applySummary(reward({ puzzle_earned: undefined, puzzle_pieces: undefined }), [], true, 0)
assert(result.data.hasPuzzle === false, '老接口没有拼图字段：整块隐藏')

let rsNav = null
wx.navigateTo = (o) => { rsNav = o.url }
result.data.puzzleUnitId = 1
result.onGoPuzzle()
assert(rsNav === '/pages/puzzle/puzzle?unit_id=1', '结算页「去拼图」带本章 id')

const rWxml = fs.readFileSync(path.join(ROOT, 'pages/result/result.wxml'), 'utf8')
assert(rWxml.indexOf('puzzle-gain') > 0 && rWxml.indexOf('puzzlePieces') > 0 && rWxml.indexOf('onGoPuzzle') > 0, '结算页有「+N 拼图碎片」提示与入口')
assert(rWxml.indexOf('wx:if="{{hasPuzzle}}"') > 0, '碎片提示仅在本次发碎片时显示')

/* ========== [6] 页面注册 ========== */
console.log('\n[6] 页面注册与四件套')
const appJson = fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8')
assert(appJson.indexOf('pages/puzzle/puzzle') > 0, 'app.json 已注册拼图页')
;['js', 'json', 'wxml', 'wxss'].forEach((ext) => {
  assert(fs.existsSync(path.join(ROOT, 'pages/puzzle/puzzle.' + ext)), '拼图页 puzzle.' + ext + ' 存在')
})

console.log('\n' + (failed === 0 ? '全部通过' : failed + ' 项失败'))
process.exit(failed ? 1 : 0)
