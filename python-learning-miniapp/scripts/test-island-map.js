/**
 * 闯关海图自检：
 *   首页 = 一章一座岛；章节页 = 一章里每关一座小岛。
 * 覆盖：节点生成、版面约束、雾岛状态、章节木牌、章节页接线、结算「下一关」顺序。
 * 用法：node scripts/test-island-map.js
 */
const path = require('path')
const fs = require('fs')
const ROOT = path.join(__dirname, '..')
const map = require(path.join(ROOT, 'utils/island-map'))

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

function makeUnits(states) {
  const titles = ['CH1-Python基础', 'CH2-Python序列之列表', 'CH4-Python控制结构与字符串']
  const colors = ['#58CC02', '#1CB0F6', '#CE82FF']
  const groups = [[0, 4], [4, 8], [8, 11]]
  let id = 1
  return groups.map((g, gi) => {
    const levels = []
    for (let i = g[0]; i < g[1]; i++) {
      const st = states[i] || 'todo'
      levels.push({
        id: id, title: '测试关卡 ' + id, state: st,
        stars: st === 'done' ? 3 : st === 'doing' ? 1 : 0,
        bestScoreText: st === 'todo' ? '0' : '90',
        nextId: '', isNext: false
      })
      id += 1
    }
    const doneCount = levels.filter((l) => l.state === 'done').length
    const startedCount = levels.filter((l) => l.state !== 'todo').length
    return {
      id: gi + 1,
      title: titles[gi], color: colors[gi], levels: levels,
      doneCount: doneCount,
      startedCount: startedCount,
      levelCount: levels.length,
      stars: levels.reduce((sum, l) => sum + l.stars, 0),
      maxStars: levels.length * 3,
      state: doneCount === levels.length ? 'done' : startedCount > 0 ? 'doing' : 'todo'
    }
  })
}

function assertInBounds(m, tag) {
  assert(m.nodes.every((n) => n.left >= 0 && n.left + map.ISL_W <= map.W), tag + '：所有岛在左右边界内')
  assert(m.nodes.every((n) => n.top >= 0 && n.top + map.ISL_H <= m.H), tag + '：所有岛在上下边界内')
  let overlap = null
  for (let i = 0; i < m.nodes.length && !overlap; i++) {
    for (let j = i + 1; j < m.nodes.length; j++) {
      const a = m.nodes[i], b = m.nodes[j]
      const hit = a.left < b.left + map.ISL_W + 8 && b.left < a.left + map.ISL_W + 8 &&
        a.top < b.top + map.ISL_H + 8 && b.top < a.top + map.ISL_H + 8
      if (hit) { overlap = [a.order, b.order]; break }
    }
  }
  assert(!overlap, tag + '：岛屿之间不重叠', overlap && ('第 ' + overlap[0] + ' 与第 ' + overlap[1]))
}

const mixed = [
  'done', 'done', 'doing', 'todo',
  'done', 'done', 'done', 'todo',
  'todo', 'todo', 'todo'
]

/* ========== [1] 首页：章节海图结构 ========== */
console.log('\n[1] buildChapterMap 结构（首页：一章一座岛）')
const units = makeUnits(mixed)
const chMap = map.buildChapterMap(units)

assert(chMap.nodes.length === 3, '3 章 → 3 座章节岛')
assert(chMap.ribbons === undefined, '章节海图不再有单独的章节木牌')
assert(chMap.nodes.every((n, i) => n.order === i + 1), '章节序号连续 1..3')
assert(chMap.nodes.every((n) => !n.levels), '节点不携带 levels 明细（控制 setData 体积）')
assert(chMap.nodes[0].art.indexOf('data:image/svg+xml;base64,') === 0, '章节岛图是 SVG data URI')

const firstSvg = decode(chMap.nodes[0].art)
assert(firstSvg.indexOf('<svg') === 0 && firstSvg.indexOf('viewBox="0 0 250 165"') > 0, '岛屿 SVG 尺寸 250×165')
assert(isAscii(firstSvg), '岛屿 SVG 纯 ASCII（base64 后不会乱码）')

const chSeaSvg = decode(chMap.sea)
assert(
  chSeaSvg.indexOf('<svg') === 0 &&
    chSeaSvg.indexOf('viewBox="0 0 ' + map.W + ' ' + chMap.H + '"') > 0,
  '章节海面 SVG 与海图同尺寸'
)
assert(isAscii(chSeaSvg), '海面 SVG 纯 ASCII')
assert(chMap.nodes[0].theme !== chMap.nodes[1].theme && chMap.nodes[1].theme !== chMap.nodes[2].theme, '每章换一个主题')
assert(chMap.nodes[0].title === 'CH1-Python基础' && chMap.nodes[0].color === '#58CC02', '章节岛保留标题与章节色')
assert(JSON.stringify(chMap).length < 90000, '章节海图数据量 ' + Math.round(JSON.stringify(chMap).length / 1024) + 'KB，可安全 setData')

/* ========== [2] 首页：版面约束 ========== */
console.log('\n[2] 章节海图版面：不出界、不互相压')
assertInBounds(chMap, '3 章')
assert(chMap.H === 808, '3 章两行，海图高度 808')
assert(chMap.nodes[0].left === 63 && chMap.nodes[1].left === 393, '第一行左右各一座')
assert(chMap.nodes[2].left === 228, '单数最后一章居中')

const oneChapter = map.buildChapterMap([units[0]])
assert(oneChapter.nodes.length === 1 && oneChapter.nodes[0].left === 228, '只有 1 章时居中')
assert(oneChapter.H === 488, '1 章海图高度 488')
const twoChapters = map.buildChapterMap(units.slice(0, 2))
assert(twoChapters.nodes.length === 2 && twoChapters.H === 488 && twoChapters.nodes[0].left < twoChapters.nodes[1].left, '2 章同一行左右排开')
const fourChapters = map.buildChapterMap(units.concat([units[0]]))
assert(fourChapters.nodes.length === 4 && fourChapters.H === 808, '4 章两行排开')
assertInBounds(fourChapters, '4 章')
assert(map.buildChapterMap([]).nodes.length === 0, '空章节列表不报错')

/* ========== [3] 章节状态：永远彩色，靠文案区分 ========== */
console.log('\n[3] 章节状态：保留主题色，用名牌文案区分')
const c0 = chMap.nodes[0]
const c1 = chMap.nodes[1]
const c2 = chMap.nodes[2]
assert(c0.state === 'doing' && c0.metaText === '已完成 2/4 关', '已完成一部分：2/4 关')
assert(c1.state === 'doing' && c1.metaText === '已完成 3/4 关', '3/4 关')
assert(c2.state === 'todo' && c2.metaText === '3 关待挑战', '未开始：3 关待挑战')
assert(c2.tint !== '#C8D9E6', '未开始的章节岛也用主题色（不褪成灰雾）')
assert(c2.art === map.dataUri(map.islandSvg(map.THEMES[2], 2 * 29 + 5, false)), '章节岛走非雾版插画')

const doneChapter = map.buildChapterMap([{
  id: 9, title: 'D', color: '#58CC02', doneCount: 4, levelCount: 4, stars: 10, state: 'done'
}]).nodes[0]
assert(doneChapter.state === 'done' && doneChapter.metaText === '已通关 · ★10/12' && doneChapter.percent === 100, '全通关章节：星级进度')
const startedChapter = map.buildChapterMap([{
  id: 9, title: 'S', color: '#58CC02', doneCount: 0, levelCount: 2, startedCount: 1, state: 'doing'
}]).nodes[0]
assert(startedChapter.metaText === '1 关进行中', '一关都没通但动过：进行中')

/* ========== [4] 主题 ========== */
console.log('\n[4] 主题：11 套各不重复')
assert(map.THEMES.length === 11, '共 11 个主题')
const ids = map.THEMES.map((t) => t.id)
assert(new Set(ids).size === 11, '主题 id 不重复')
const arts = map.THEMES.map((t, i) => map.dataUri(map.islandSvg(t, i * 13 + 7, false)))
assert(new Set(arts).size === 11, '11 个主题画出来各不相同')
assert(arts.every((u) => isAscii(decode(u))), '全部主题 SVG 纯 ASCII')
assert(map.THEMES.every((t) => t.decor && typeof t.decor === 'function'), '每个主题都有装饰绘制')
const mistArts = map.THEMES.map((t, i) => map.dataUri(map.islandSvg(t, i * 13 + 7, true)))
assert(mistArts.every((u) => isAscii(decode(u))), '雾岛 SVG 也纯 ASCII')

/* ========== [5] 章节内页：关卡小岛 ========== */
console.log('\n[5] buildMap 章节内页（一关一座小岛）')
const chapterUnit = units[0]
const compact = map.buildMap([chapterUnit], { ribbon: false })

assert(compact.nodes.length === 4, '4 关 → 4 座小岛')
assert(compact.ribbons.length === 0, '章节内页不画章节木牌')
assert(compact.nodes.every((n, i) => n.order === i + 1), '关卡序号从第 1 关开始')
assert(compact.H === 676, '4 关紧凑海图高度 676')
assert(compact.nodes[0].top === 92, '紧凑模式顶部留白收紧')
assertInBounds(compact, '章节内页')

const compactTodo = compact.nodes[3]
assert(compactTodo.state === 'todo' && compactTodo.tint === '#C8D9E6', '未探索关卡仍是雾岛（#C8D9E6）')
assert(decode(compactTodo.art).indexOf('#E9F1F8') > 0, '未探索关卡 SVG 用雾调（rim #E9F1F8）')
assert(compact.nodes[0].state === 'done' && compact.nodes[0].tint !== '#C8D9E6', '已通关关卡保留主题色')

// 默认模式（多章 + 木牌）仍可用
const full = map.buildMap(units)
assert(full.nodes.length === 11 && full.ribbons.length === 3, '默认模式仍能画多章海图')
assert(full.ribbons.map((r) => r.top).join(',') === '96,796,1436', '章节木牌位置随行变化（96 / 796 / 1436）')
assert(full.ribbons[0].title === 'CH1-Python基础' && full.ribbons[0].done === 2 && full.ribbons[0].total === 4, '木牌按章节统计进度')
const RIBBON_H = 52
const PLATE_MAX = 100
let clash = null
full.ribbons.forEach((rb) => {
  if (clash) return
  for (let i = 0; i < full.nodes.length; i++) {
    const n = full.nodes[i]
    if (rb.top < n.top + map.ISL_H + PLATE_MAX && n.top < rb.top + RIBBON_H) {
      clash = rb.title + ' × 第 ' + n.order + ' 关'
      break
    }
  }
})
assert(!clash, '木牌不压任何岛屿 / 名牌', clash)
assertInBounds(full, '11 关')
assert(JSON.stringify(full).length < 160000, '完整海图数据量 ' + Math.round(JSON.stringify(full).length / 1024) + 'KB，可安全 setData')
assert(map.buildMap([]).nodes.length === 0 && map.buildMap([]).ribbons.length === 0, '空数据不报错')

/* ========== [6] 首页接线 ========== */
console.log('\n[6] 首页接线')
const wxml = fs.readFileSync(path.join(ROOT, 'pages/index/index.wxml'), 'utf8')
const wxss = fs.readFileSync(path.join(ROOT, 'pages/index/index.wxss'), 'utf8')
const js = fs.readFileSync(path.join(ROOT, 'pages/index/index.js'), 'utf8')

assert(wxml.indexOf('item.map.nodes') > 0 && wxml.indexOf('item.map.ribbons') === -1, '首页只遍历章节岛')
assert(wxml.indexOf('onChapterTap') > 0 && wxml.indexOf('onLevelTap') === -1, '点章节岛进入章节')
assert(wxml.indexOf('第 {{node.order}} 章') > 0 && wxml.indexOf('{{node.metaText}}') > 0, '章节岛写「第 N 章」与状态文案')
assert(wxml.indexOf('node.art') > 0 && wxml.indexOf('node.left') > 0 && wxml.indexOf('node.top') > 0, '岛屿用 JS 算好的坐标和插画')
assert(wxml.indexOf('background-color: {{node.tint}}') === -1, '岛不铺整块底色（方形底会露出来）')
assert(wxml.indexOf('align-self') === -1 && wxml.indexOf('class="node ') === -1, '旧蛇形节点已移除')
assert(wxss.indexOf('.isl-art') > 0 && wxss.indexOf('.isl-count') > 0 && wxss.indexOf('.sea') > 0, '海图样式就位')
assert(js.indexOf("require('../../utils/island-map')") > 0, '首页引入海图模块')
assert(js.indexOf('course.map = islandMap.buildChapterMap(course.units)') > 0, 'applyData 里按章节生成海图')
assert(js.indexOf('pages/chapter/chapter?id=') > 0, '点岛跳转章节页')
assert(js.indexOf('levelChain.set(flat)') > 0, '首页把全部关卡顺序记下来给「下一关」用')

// 直接跑一次 applyData，确认数据链路
function mockModule(rel, exports) {
  const file = require.resolve(path.join(ROOT, rel))
  require.cache[file] = { id: file, filename: file, loaded: true, exports: exports }
}
const requestMock = { request: () => Promise.resolve([]) }
mockModule('utils/request.js', requestMock)
mockModule('utils/auth.js', { ensureLogin: () => Promise.resolve() })
mockModule('utils/skin.js', { apply: () => ({}), getSkin: () => ({ id: 'classic' }), fromStats: () => null })
global.wx = {
  getStorageSync: () => '',
  setStorageSync: () => {},
  setNavigationBarTitle: () => {},
  navigateTo: () => {},
  redirectTo: () => {},
}
let page = null
global.Page = (o) => { page = o }
require(path.join(ROOT, 'pages/index/index.js'))
page.data = {}
page.setData = function (patch) { Object.assign(this.data, patch) }

const courses = [{
  id: 1, title: 'Python 程序设计', description: '题库',
  units: [
    { id: 1, title: 'CH1-Python基础', levels: [{ id: 101, title: '行与缩进' }, { id: 102, title: '标识符与保留字' }] },
    { id: 2, title: 'CH2-Python序列之列表', levels: [{ id: 103, title: '列表元素的增删改' }] }
  ]
}]
const flat = [
  { id: 101, title: '行与缩进' },
  { id: 102, title: '标识符与保留字' },
  { id: 103, title: '列表元素的增删改' }
]
const progresses = [
  { is_completed: true, stars: 3, best_score: 100, attempts: 2 },
  { is_completed: false, stars: 0, best_score: 0, attempts: 0 },
  { is_completed: false, stars: 0, best_score: 0, attempts: 1 }
]
page.applyData(courses, flat, progresses)

const out = page.data.courses[0]
const chain = require(path.join(ROOT, 'utils/level-chain'))
assert(out.map && out.map.nodes.length === 2, 'applyData 产出 2 座章节岛（不是 3 座关卡岛）')
assert(out.units[0].doneCount === 1 && out.units[0].stars === 3 && out.units[0].maxStars === 6, '章节星星/最高星按关卡汇总')
assert(out.units[0].state === 'doing' && out.units[0].percent === 50, '章节进度/状态正确')
assert(out.units[1].state === 'doing' && out.units[1].doneCount === 0, '只挑战过一关也算进行中')
assert(out.map.nodes[0].isNext === true && out.map.nodes[1].isNext === false, '下一关所在章节带「出发」气泡')
assert(out.map.nodes[0].metaText === '已完成 1/2 关', '章节岛名牌给出进度文案')
assert(out.map.nodes[1].metaText === '1 关进行中', '未通关但挑战过的章节文案')
assert(out.units.length === 2 && out.units[0].levels.length === 2, '原单元/关卡数据仍保留')
assert(chain.nextOf(101).nextId === 102, '顺序缓存：第 1 关的下一关是第 2 关')
assert(chain.nextOf(102).nextId === 103, '顺序缓存：跨章节也能找到下一关')
assert(chain.nextOf(103).nextId === '', '顺序缓存：最后一关没有下一关')

/* ========== [7] 章节页接线 ========== */
console.log('\n[7] 章节页接线与数据链路')
const cJsPath = path.join(ROOT, 'pages/chapter/chapter.js')
const cWxml = fs.readFileSync(path.join(ROOT, 'pages/chapter/chapter.wxml'), 'utf8')
const cWxss = fs.readFileSync(path.join(ROOT, 'pages/chapter/chapter.wxss'), 'utf8')
const cJs = fs.readFileSync(cJsPath, 'utf8')
const appJson = fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8')

assert(fs.existsSync(path.join(ROOT, 'pages/chapter/chapter.json')), '章节页四件套齐全')
assert(appJson.indexOf('pages/chapter/chapter') > 0, 'app.json 已注册章节页')
assert(cWxml.indexOf('map.nodes') > 0 && cWxml.indexOf('onLevelTap') > 0, '章节页遍历关卡小岛并可点击')
assert(cWxml.indexOf('item.map.ribbons') === -1 && cWxml.indexOf('class="ribbon"') === -1, '章节页不再画章节木牌')
assert(cWxml.indexOf('ch-head') > 0 && cWxml.indexOf('第 {{node.order}} 关') > 0, '章节头 + 关卡编号')
assert(cWxss.indexOf('.ch-head') > 0 && cWxss.indexOf('.sea') > 0 && cWxss.indexOf('.isl-art') > 0, '章节页样式就位')
assert(cJs.indexOf('islandMap.buildMap([unit], { ribbon: false })') > 0, '章节页用紧凑模式画关卡小岛')
assert(cJs.indexOf('levelChain.set(flat)') > 0, '章节页把本章关卡顺序记下来')

// 直接跑一次章节页 loadData
requestMock.request = (opts) => {
  const url = opts.url || ''
  if (url === '/courses') return Promise.resolve(courses)
  if (url === '/profile/stats') return Promise.resolve({})
  if (url.indexOf('/progress/levels/') === 0) {
    const id = Number(url.split('/').pop())
    const p = { 101: progresses[0], 102: progresses[1], 103: progresses[2] }[id] || {}
    return Promise.resolve(p)
  }
  return Promise.resolve({})
}
let chapterPage = null
global.Page = (o) => { chapterPage = o }
require(cJsPath)
chapterPage.data = {}
chapterPage.setData = function (patch) { Object.assign(this.data, patch) }
chapterPage.onLoad({ id: '1', title: encodeURIComponent('CH1-Python基础'), color: encodeURIComponent('#58CC02') })

chapterPage.loadData().then(() => {
  const d = chapterPage.data
  assert(d.unit && d.unit.title === 'CH1-Python基础', '找到章节标题')
  assert(d.unit.levelCount === 2 && d.unit.doneCount === 1 && d.unit.stars === 3 && d.unit.maxStars === 6, '章节统计正确')
  assert(d.unit.color === '#58CC02' && d.unit.percent === 50, '章节主色与完成度正确')
  assert(d.map && d.map.nodes.length === 2 && d.map.ribbons.length === 0, '章节内页画出 2 座关卡小岛且无木牌')
  assert(d.map.H === 356 && d.map.nodes[0].top === 92, '紧凑海图高度 356，顶部留白收紧')
  assert(d.map.nodes[0].state === 'done' && d.map.nodes[1].isNext === true, '关卡状态与推荐关卡正确')
  assert(d.nextLevel && d.nextLevel.id === 102 && d.nextLevel.nextId === '', '继续本章指向下一关，最后一关无下一关')
  assert(chain.nextOf(101).nextId === 102 && chain.nextOf(102).nextId === '', '章节内顺序缓存只在章节内串联')
  const resultJs = fs.readFileSync(path.join(ROOT, 'pages/result/result.js'), 'utf8')
  assert(resultJs.indexOf("require('../../utils/level-chain')") > 0 && resultJs.indexOf('levelChain.nextOf(nextId)') > 0, '结算页「下一关」续带下一关与标题')
  console.log('\n' + (failed === 0 ? '全部通过' : failed + ' 项失败'))
  process.exit(failed ? 1 : 0)
}).catch((err) => {
  console.error('章节页数据链路抛错：', err)
  process.exit(1)
})
